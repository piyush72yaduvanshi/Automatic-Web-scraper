"""Database configuration and session management."""

import logging
from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker, Session

from app.core.config import settings

logger = logging.getLogger(__name__)

# Register SQLite cross-dialect compilers for PostgreSQL-specific types (JSONB, UUID, Vector)
# Ensures seamless fallback and test suite compatibility without crashing on SQLite.
try:
    from sqlalchemy.ext.compiler import compiles
    from sqlalchemy.dialects.postgresql import JSONB, UUID

    @compiles(JSONB, "sqlite")
    def compile_jsonb_sqlite(type_, compiler, **kw):
        return "TEXT"

    @compiles(UUID, "sqlite")
    def compile_uuid_sqlite(type_, compiler, **kw):
        return "CHAR(36)"

    try:
        from pgvector.sqlalchemy import Vector
        @compiles(Vector, "sqlite")
        def compile_vector_sqlite(type_, compiler, **kw):
            return "TEXT"
    except ImportError:
        pass
except Exception as e:
    logger.debug(f"Cross-dialect compiler registration notice: {e}")

db_url = str(settings.DATABASE_URL)

# Configure engine arguments safely based on dialect (disable noisy SQL echo for fast throughput)
engine_kwargs = {
    "echo": False,
}

if db_url.startswith("sqlite"):
    engine_kwargs["connect_args"] = {"check_same_thread": False}
else:
    engine_kwargs.update({
        "pool_pre_ping": True,
        "pool_size": max(15, settings.DATABASE_POOL_SIZE),
        "max_overflow": max(25, settings.DATABASE_MAX_OVERFLOW),
        "pool_recycle": getattr(settings, "DATABASE_POOL_RECYCLE", 3600),
    })

# Create database engine with fallback handling
try:
    engine = create_engine(db_url, **engine_kwargs)
    # Test connection eagerly if non-sqlite to detect credentials or offline service
    if not db_url.startswith("sqlite"):
        with engine.connect() as test_conn:
            pass
except Exception as e:
    logger.warning(f"Configured database engine ({db_url}) unavailable ({e}). Falling back to SQLite.")
    fallback_url = "sqlite:///./crm_leads.db"
    engine = create_engine(fallback_url, connect_args={"check_same_thread": False}, echo=settings.DEBUG)

# Create session factory
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Create base class for declarative models using modern SQLAlchemy 2.0 API
Base = declarative_base()


def get_db() -> Generator[Session, None, None]:
    """
    Dependency function to get database session.
    
    Yields:
        Database session
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Initialize database tables and pgvector extension."""
    import app.models  # Ensure all model tables are registered in Base.metadata
    if not db_url.startswith("sqlite"):
        try:
            with engine.connect() as conn:
                conn.execute(text("CREATE EXTENSION IF NOT EXISTS vector;"))
                conn.commit()
                logger.info("pgvector extension initialized successfully in PostgreSQL.")
        except Exception as e:
            logger.warning(f"Could not enable pgvector extension on database engine: {e}")

    Base.metadata.create_all(bind=engine)
    _ensure_outreach_tracking_columns()
    try:
        from app.services.automation_settings_service import AutomationSettingsService
        with SessionLocal() as _db:
            AutomationSettingsService.load_api_keys_into_runtime(_db)
    except Exception as e:
        logger.debug(f"Runtime API key preload notice: {e}")


def _ensure_outreach_tracking_columns() -> None:
    """Idempotently add email-tracking & 3-week follow-up columns to existing tables."""
    column_migrations = [
        ("business_leads", "outreach_stage", "VARCHAR(50) DEFAULT 'NEW'"),
        ("business_leads", "followup_count", "INTEGER DEFAULT 0"),
        ("business_leads", "last_email_sent_at", "TIMESTAMP"),
        ("business_leads", "next_followup_at", "TIMESTAMP"),
        ("business_leads", "last_opened_at", "TIMESTAMP"),
        ("business_leads", "email_open_count", "INTEGER DEFAULT 0"),
        ("business_leads", "replied_at", "TIMESTAMP"),
        ("business_leads", "reply_snippet", "TEXT"),
        ("business_leads", "human_takeover_at", "TIMESTAMP"),
        ("business_leads", "moved_to_remove_at", "TIMESTAMP"),
        ("emails", "lead_id", "UUID"),
        ("emails", "followup_number", "INTEGER DEFAULT 0"),
        ("conversations", "lead_id", "UUID"),
        ("conversations", "recipient_email", "VARCHAR(255)"),
        ("conversations", "human_manual", "BOOLEAN DEFAULT FALSE"),
        ("business_leads", "project_id", "UUID"),
        ("business_leads", "icp_id", "UUID"),
        ("business_leads", "lead_disposition", "VARCHAR(64) DEFAULT 'Cold / Unqualified'"),
        ("business_leads", "sales_qualified_hot", "BOOLEAN DEFAULT FALSE"),
        ("business_leads", "sales_qualified_at", "TIMESTAMP"),
        ("business_leads", "sales_qualified_by", "VARCHAR(120)"),
        ("business_leads", "gate_results_json", "TEXT"),
    ]
    is_sqlite = db_url.startswith("sqlite")
    try:
        with engine.connect() as conn:
            for table_name, col_name, col_def in column_migrations:
                try:
                    if is_sqlite:
                        existing = [
                            row[1]
                            for row in conn.execute(text(f"PRAGMA table_info({table_name})")).fetchall()
                        ]
                        if col_name not in existing:
                            sqlite_def = col_def.replace("UUID", "CHAR(36)").replace("TIMESTAMP", "DATETIME")
                            conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {sqlite_def}"))
                    else:
                        conn.execute(
                            text(f"ALTER TABLE {table_name} ADD COLUMN IF NOT EXISTS {col_name} {col_def}")
                        )
                except Exception as col_err:
                    logger.debug(f"Column migration notice ({table_name}.{col_name}): {col_err}")
            if not is_sqlite:
                conn.commit()
    except Exception as e:
        logger.warning(f"Outreach tracking column migration notice: {e}")

    if not is_sqlite:
        try:
            with engine.connect().execution_options(isolation_level="AUTOCOMMIT") as ac_conn:
                for val in ("WHATSAPP", "TELEGRAM", "YOUTUBE"):
                    try:
                        ac_conn.execute(text(f"ALTER TYPE socialplatform ADD VALUE IF NOT EXISTS '{val}'"))
                    except Exception:
                        pass
        except Exception as enum_err:
            logger.debug(f"SocialPlatform enum migration notice: {enum_err}")
