"""Authentication & Five-Role RBAC User Management API."""

from __future__ import annotations

import uuid
from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.core.auth import (
    ROLE_DEFINITIONS,
    create_token,
    decode_token,
    get_current_user,
    get_permissions_for_role,
    hash_password,
    require_permission,
    security_scheme,
    seed_rbac_defaults,
    verify_password,
)
from app.core.database import get_db
from app.models.rbac import RBACRole, RBACUser, RevokedToken
from app.services.growth_department_service import log_audit

router = APIRouter(prefix="/auth", tags=["Authentication & RBAC"])


class LoginReq(BaseModel):
    email: str
    password: str


class RefreshReq(BaseModel):
    refresh_token: str


class UserCreateReq(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    email: str
    password: str = Field(..., min_length=6)
    role_name: str


class UserUpdateReq(BaseModel):
    role_name: Optional[str] = None
    status: Optional[str] = None
    name: Optional[str] = None


@router.post("/login")
def login(payload: LoginReq, db: Session = Depends(get_db)):
    seed_rbac_defaults(db)
    user = db.query(RBACUser).filter(RBACUser.email == payload.email.strip().lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        log_audit(db, actor_type="system", actor_id=payload.email, action="auth.login_failed", entity_type="rbac_user", entity_id=payload.email)
        db.commit()
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if user.status != "active":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    user.last_login_at = datetime.utcnow()
    access_token = create_token(user, token_type="access", expires_minutes=480)
    refresh_token = create_token(user, token_type="refresh", expires_minutes=10080)
    log_audit(db, actor_type="admin" if user.role_name == "Admin" else "user", actor_id=user.email, action="auth.login", entity_type="rbac_user", entity_id=str(user.id), after={"role": user.role_name})
    db.commit()
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user": {
            "id": str(user.id),
            "name": user.name,
            "email": user.email,
            "role": user.role_name,
            "permissions": get_permissions_for_role(user.role_name),
        },
    }


@router.post("/refresh")
def refresh_token(payload: RefreshReq, db: Session = Depends(get_db)):
    data = decode_token(payload.refresh_token, db=db)
    if data.get("type") != "refresh":
        raise HTTPException(status_code=401, detail="Refresh token required")
    user = db.query(RBACUser).filter(RBACUser.id == uuid.UUID(data["sub"])).first()
    if not user or user.status != "active":
        raise HTTPException(status_code=401, detail="User inactive or not found")
    return {
        "access_token": create_token(user, token_type="access", expires_minutes=480),
        "token_type": "bearer",
    }


@router.post("/logout")
def logout(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    user: RBACUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        payload = decode_token(credentials.credentials, db=db)
        if payload.get("jti"):
            db.add(RevokedToken(jti=payload["jti"], expires_at=datetime.utcfromtimestamp(payload["exp"])))
    log_audit(db, actor_type="user", actor_id=user.email, action="auth.logout", entity_type="rbac_user", entity_id=str(user.id))
    db.commit()
    return {"status": "logged_out"}


@router.get("/me")
def get_me(user: RBACUser = Depends(get_current_user)):
    return {
        "id": str(user.id),
        "name": user.name,
        "email": user.email,
        "role": user.role_name,
        "status": user.status,
        "permissions": get_permissions_for_role(user.role_name),
    }


@router.get("/roles")
def list_roles(_: RBACUser = Depends(get_current_user)):
    return {
        "items": [
            {"name": k, "description": v["description"], "permissions": v["permissions"]}
            for k, v in ROLE_DEFINITIONS.items()
        ]
    }


@router.get("/users")
def list_users(_: RBACUser = Depends(require_permission("*")), db: Session = Depends(get_db)):
    users = db.query(RBACUser).order_by(RBACUser.created_at).all()
    return {
        "items": [
            {
                "id": str(u.id),
                "name": u.name,
                "email": u.email,
                "role": u.role_name,
                "status": u.status,
                "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
            }
            for u in users
        ]
    }


@router.post("/users")
def create_user(payload: UserCreateReq, admin: RBACUser = Depends(require_permission("*")), db: Session = Depends(get_db)):
    if payload.role_name not in ROLE_DEFINITIONS:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {list(ROLE_DEFINITIONS.keys())}")
    email = payload.email.strip().lower()
    if db.query(RBACUser).filter(RBACUser.email == email).first():
        raise HTTPException(status_code=409, detail="Email already exists")
    role = db.query(RBACRole).filter(RBACRole.name == payload.role_name).first()
    u = RBACUser(
        name=payload.name.strip(),
        email=email,
        password_hash=hash_password(payload.password),
        role_id=role.id,
        role_name=payload.role_name,
        status="active",
    )
    db.add(u)
    db.flush()
    log_audit(db, actor_type="admin", actor_id=admin.email, action="rbac.user_created", entity_type="rbac_user", entity_id=str(u.id), after={"email": email, "role": payload.role_name})
    db.commit()
    return {"id": str(u.id), "email": u.email, "role": u.role_name}


@router.patch("/users/{user_id}")
def update_user(user_id: uuid.UUID, payload: UserUpdateReq, admin: RBACUser = Depends(require_permission("*")), db: Session = Depends(get_db)):
    u = db.query(RBACUser).filter(RBACUser.id == user_id).first()
    if not u:
        raise HTTPException(status_code=404, detail="User not found")
    before = {"role": u.role_name, "status": u.status}
    if payload.role_name:
        if payload.role_name not in ROLE_DEFINITIONS:
            raise HTTPException(status_code=400, detail="Invalid role")
        role = db.query(RBACRole).filter(RBACRole.name == payload.role_name).first()
        u.role_id = role.id
        u.role_name = payload.role_name
    if payload.status in ("active", "disabled"):
        u.status = payload.status
    if payload.name:
        u.name = payload.name.strip()
    log_audit(db, actor_type="admin", actor_id=admin.email, action="rbac.user_updated", entity_type="rbac_user", entity_id=str(u.id), before=before, after={"role": u.role_name, "status": u.status})
    db.commit()
    return {"id": str(u.id), "email": u.email, "role": u.role_name, "status": u.status}
