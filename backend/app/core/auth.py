"""JWT authentication, PBKDF2 password hashing, and 5-Role RBAC enforcement."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import uuid
from datetime import datetime, timedelta
from typing import Any, Callable, Dict, List, Optional

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models.rbac import RBACRole, RBACUser, RevokedToken

security_scheme = HTTPBearer(auto_error=False)

ROLE_DEFINITIONS: Dict[str, Dict[str, Any]] = {
    "Admin": {
        "description": "Full system access: manage users/roles, projects, ICPs, agents, prompts, scoring, approvals, policies, and audit logs.",
        "permissions": ["*"],
    },
    "Management Viewer": {
        "description": "Read-only access to dashboards, projects, leads, agent performance, and analytics.",
        "permissions": [
            "growth:read", "projects:read", "leads:read", "agents:read",
            "reports:read", "approvals:read", "campaigns:read", "scheduler:read", "prompts:read",
        ],
    },
    "Reviewer": {
        "description": "Review lead candidates and outreach/media drafts; approve, reject, or revoke authorized actions.",
        "permissions": [
            "growth:read", "projects:read", "leads:read", "leads:review",
            "approvals:read", "approvals:decide", "outreach:draft", "reports:read",
        ],
    },
    "Sales Owner": {
        "description": "View assigned leads, update sales status/notes, confirm Sales-Qualified Hot, and prepare outreach drafts.",
        "permissions": [
            "growth:read", "projects:read", "leads:read", "leads:update",
            "leads:sales_qualify", "outreach:draft", "approvals:read", "reports:read",
        ],
    },
    "Developer": {
        "description": "Monitor agent runs, prompt versions, scheduler health, integrations, and audit/error logs.",
        "permissions": [
            "growth:read", "agents:read", "agents:run", "prompts:read",
            "scheduler:read", "audit:read", "integrations:read", "reports:read",
        ],
    },
}


def _jwt_secret() -> bytes:
    secret = getattr(settings, "SECRET_KEY", None) or os.environ.get("SECRET_KEY") or "mindmanthan-dev-jwt-secret-change-in-prod"
    return secret.encode("utf-8")


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), 120000)
    return f"pbkdf2_sha256$120000${salt}${dk.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        alg, iters_s, salt, hex_dk = stored_hash.split("$", 3)
        if alg != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt.encode("utf-8"), int(iters_s))
        return hmac.compare_digest(dk.hex(), hex_dk)
    except Exception:
        return False


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(s: str) -> bytes:
    pad = "=" * (-len(s) % 4)
    return base64.urlsafe_b64decode((s + pad).encode("ascii"))


def create_token(user: RBACUser, token_type: str = "access", expires_minutes: int = 480) -> str:
    now = datetime.utcnow()
    exp = now + timedelta(minutes=expires_minutes)
    header = {"alg": "HS256", "typ": "JWT"}
    payload = {
        "sub": str(user.id),
        "email": user.email,
        "name": user.name,
        "role": user.role_name,
        "type": token_type,
        "jti": uuid.uuid4().hex,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    h_b64 = _b64url_encode(json.dumps(header, separators=(",", ":")).encode("utf-8"))
    p_b64 = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    signing_input = f"{h_b64}.{p_b64}".encode("ascii")
    sig = hmac.new(_jwt_secret(), signing_input, hashlib.sha256).digest()
    return f"{h_b64}.{p_b64}.{_b64url_encode(sig)}"


def decode_token(token: str, db: Optional[Session] = None) -> Dict[str, Any]:
    try:
        parts = token.split(".")
        if len(parts) != 3:
            raise ValueError("Malformed JWT")
        h_b64, p_b64, s_b64 = parts
        signing_input = f"{h_b64}.{p_b64}".encode("ascii")
        expected_sig = hmac.new(_jwt_secret(), signing_input, hashlib.sha256).digest()
        if not hmac.compare_digest(expected_sig, _b64url_decode(s_b64)):
            raise ValueError("Invalid signature")
        payload = json.loads(_b64url_decode(p_b64).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(datetime.utcnow().timestamp()):
            raise ValueError("Token expired")
        if db is not None and payload.get("jti"):
            revoked = db.query(RevokedToken).filter(RevokedToken.jti == payload["jti"]).first()
            if revoked:
                raise ValueError("Token revoked")
        return payload
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Invalid or expired token: {e}",
            headers={"WWW-Authenticate": "Bearer"},
        )


def seed_rbac_defaults(db: Session) -> None:
    """Idempotently seed the 5 MindManthan RBAC roles and default users."""
    roles_by_name: Dict[str, RBACRole] = {}
    for r_name, r_def in ROLE_DEFINITIONS.items():
        role = db.query(RBACRole).filter(RBACRole.name == r_name).first()
        if not role:
            role = RBACRole(
                name=r_name,
                description=r_def["description"],
                permissions_json=json.dumps(r_def["permissions"]),
            )
            db.add(role)
            db.flush()
        roles_by_name[r_name] = role

    default_pw = os.environ.get("DEFAULT_ADMIN_PASSWORD", "MindManthan@2026")
    seed_users = [
        ("MindManthan Admin", "admin@mindmanthan.in", "Admin"),
        ("Management Viewer", "viewer@mindmanthan.in", "Management Viewer"),
        ("Outreach Reviewer", "reviewer@mindmanthan.in", "Reviewer"),
        ("Senior Sales Owner", "sales@mindmanthan.in", "Sales Owner"),
        ("Platform Developer", "dev@mindmanthan.in", "Developer"),
    ]
    for u_name, u_email, u_role in seed_users:
        existing = db.query(RBACUser).filter(RBACUser.email == u_email).first()
        if not existing:
            db.add(
                RBACUser(
                    name=u_name,
                    email=u_email,
                    password_hash=hash_password(default_pw),
                    role_id=roles_by_name[u_role].id,
                    role_name=u_role,
                    status="active",
                )
            )
    db.commit()


def get_permissions_for_role(role_name: str) -> List[str]:
    return ROLE_DEFINITIONS.get(role_name, {}).get("permissions", [])


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(get_db),
) -> RBACUser:
    seed_rbac_defaults(db)
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    payload = decode_token(credentials.credentials, db=db)
    if payload.get("type") != "access":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Access token required")
    user = db.query(RBACUser).filter(RBACUser.id == uuid.UUID(payload["sub"])).first()
    if not user or user.status != "active":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User inactive or not found")
    return user


def require_permission(permission: str) -> Callable:
    def _checker(user: RBACUser = Depends(get_current_user)) -> RBACUser:
        perms = get_permissions_for_role(user.role_name)
        if "*" in perms or permission in perms:
            return user
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Role '{user.role_name}' lacks required permission '{permission}'",
        )
    return _checker
