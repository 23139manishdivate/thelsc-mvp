"""
FastAPI Application Server

This is the main application server. It has been moved from backend/app/main.py 
to backend/src/core/server.py as part of the architectural refactoring.

All routers are now imported directly from src/modules/ instead of app/routers/.
"""

# Load environment variables FIRST, before any other imports.
# Prefer backend/.env so local runs work from either the repo root or backend/.
from pathlib import Path
from dotenv import load_dotenv

CURRENT_FILE = Path(__file__).resolve()
BACKEND_ROOT = CURRENT_FILE.parents[2]
REPO_ROOT = BACKEND_ROOT.parent

load_dotenv(REPO_ROOT / ".env")
load_dotenv(BACKEND_ROOT / ".env", override=True)

from fastapi import FastAPI, Depends, Request
from fastapi.responses import JSONResponse
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
import os
import logging
import sys
import traceback
import uuid
from datetime import datetime
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from src.core.database import engine, Base, get_db, AsyncSessionLocal
from src.core.config import ALGORITHM

# Import routers directly from modules (COMPLETED MIGRATION)
from src.modules.auth.router import router as auth_router
from src.modules.vendor.router import router as vendor_router
from src.modules.customer.router import router as customer_router
from src.modules.notifications.api.notification_router import router as notifications_router
from src.modules.notifications.api.push_router import router as push_router
from src.modules.users.router import router as users_router
from src.modules.realtime.router import router as realtime_router
from src.modules.whatsapp.router import router as whatsapp_router

# Configure logging
log_level = logging.INFO
log_format = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"

logging.basicConfig(
    level=log_level,
    format=log_format,
    handlers=[
        logging.StreamHandler(sys.stdout)
    ]
)

# logging.getLogger("aiosqlite").setLevel(logging.WARNING)
# logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)

# Environment detection
IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"

# ===== SENTRY INITIALIZATION =====
# Initialize Sentry for error tracking BEFORE app creation
if IS_PRODUCTION:
    try:
        import sentry_sdk
        sentry_dsn = os.getenv("SENTRY_DSN")
        if sentry_dsn:
            sentry_sdk.init(
                dsn=sentry_dsn,
                environment="production",
                traces_sample_rate=0.1,  # 10% of requests for performance monitoring
                profiles_sample_rate=0.1,  # 10% for profiling
                send_default_pii=False,  # Don't send user emails/IPs
                attach_stacktrace=True,
            )
            logger.info("Sentry error tracking initialized")
        else:
            logger.warning("SENTRY_DSN not configured - error tracking disabled")
    except ImportError:
        logger.warning("sentry-sdk not installed - error tracking disabled")
    except Exception as e:
        logger.warning(f"Failed to initialize Sentry: {e}")

app = FastAPI(
    title="Tiffin Management System",
    description="Backend API for Tiffin Management MVP",
    version="1.0.0",
    docs_url=None if IS_PRODUCTION else "/docs",
    redoc_url=None if IS_PRODUCTION else "/redoc",
)

# CORS middleware
allowed_origins_str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in allowed_origins_str.split(",")]

# Automatically include www/non-www variants of production domains
# This prevents CORS preflight errors when users access via www.thelsc.in vs thelsc.in
expanded_origins = set(allowed_origins)
for origin in allowed_origins:
    if origin == "*":
        continue
    if "://www." in origin:
        # Also allow the non-www variant
        expanded_origins.add(origin.replace("://www.", "://"))
    elif "://" in origin and "://www." not in origin and "localhost" not in origin and "127.0.0.1" not in origin:
        # Also allow the www variant
        scheme_rest = origin.split("://", 1)
        if len(scheme_rest) == 2:
            expanded_origins.add(f"{scheme_rest[0]}://www.{scheme_rest[1]}")

cors_origins = list(expanded_origins)

if not IS_PRODUCTION:
    cors_origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True if IS_PRODUCTION else False,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*", "X-Request-ID", "X-Response-Time"]  # Expose timing headers
)

# ===== CUSTOM MIDDLEWARE =====
# Add timing middleware (request ID, response time headers)
# Add security headers middleware (X-Content-Type-Options, X-Frame-Options, etc.)
from src.core.middleware import TimingMiddleware, SecurityHeadersMiddleware

app.add_middleware(TimingMiddleware)
app.add_middleware(SecurityHeadersMiddleware, is_production=IS_PRODUCTION)

# ===== API VERSIONING =====
# All API routes are grouped under /api/v1 for mobile app compatibility
# Legacy routes (without /api/v1) are kept for backward compatibility
# Mobile app should ALWAYS use /api/v1/* endpoints

from fastapi import APIRouter

# Create v1 API router
v1_router = APIRouter(prefix="/api/v1", tags=["API v1"])

# Mount all feature routers under v1
v1_router.include_router(auth_router)
v1_router.include_router(vendor_router)
v1_router.include_router(customer_router)
v1_router.include_router(notifications_router)
v1_router.include_router(push_router)
v1_router.include_router(users_router)
v1_router.include_router(realtime_router)
v1_router.include_router(whatsapp_router)

# Optional: Scheduled Notifications
try:
    from src.modules.notifications.api import scheduled_notifications_router
    v1_router.include_router(scheduled_notifications_router.router)
except ImportError as e:
    logger.warning(f"Could not load scheduled notifications router: {e}")

# Include versioned router
app.include_router(v1_router)

# ===== LEGACY ROUTES (Backward Compatibility) =====
# These routes are kept for existing frontend until it's updated to use /api/v1
# TODO: Remove legacy routes after frontend migration to /api/v1
# WARNING: Mobile app should NOT use legacy routes

app.include_router(auth_router)
app.include_router(vendor_router)
app.include_router(customer_router)
app.include_router(notifications_router)
app.include_router(push_router)
app.include_router(users_router)
app.include_router(realtime_router)
app.include_router(whatsapp_router)

try:
    from src.modules.notifications.api import scheduled_notifications_router
    app.include_router(scheduled_notifications_router.router)
except ImportError:
    pass  # Already logged above


# ===== GLOBAL EXCEPTION HANDLERS =====

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    request_id = str(uuid.uuid4())[:8]
    logger.warning(
        f"[{request_id}] HTTP {exc.status_code} - {request.method} {request.url.path} - {exc.detail}"
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": True,
            "message": exc.detail,
            "status_code": exc.status_code,
            "request_id": request_id,
        },
    )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    request_id = str(uuid.uuid4())[:8]
    errors = []
    for error in exc.errors():
        field = ".".join(str(loc) for loc in error["loc"])
        errors.append({
            "field": field,
            "message": error["msg"],
            "type": error["type"],
        })
    logger.warning(
        f"[{request_id}] Validation Error - {request.method} {request.url.path} - {errors}"
    )
    return JSONResponse(
        status_code=422,
        content={
            "error": True,
            "message": "Validation failed",
            "errors": errors,
            "request_id": request_id,
        },
    )


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    request_id = str(uuid.uuid4())[:8]
    logger.error(
        f"[{request_id}] UNHANDLED EXCEPTION - {request.method} {request.url.path}\n"
        f"Exception Type: {type(exc).__name__}\n"
        f"Exception Message: {str(exc)}\n"
        f"Traceback:\n{traceback.format_exc()}"
    )
    if IS_PRODUCTION:
        return JSONResponse(
            status_code=500,
            content={
                "error": True,
                "message": "An internal server error occurred. Please try again later.",
                "request_id": request_id,
            },
        )
    else:
        return JSONResponse(
            status_code=500,
            content={
                "error": True,
                "message": str(exc),
                "exception_type": type(exc).__name__,
                "request_id": request_id,
                "traceback": traceback.format_exc().split("\n"),
            },
        )


@app.get("/")
async def root():
    return {
        "message": "Welcome to Tiffin Management System API",
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


@app.get("/health/deep")
async def deep_health_check():
    db_status = "unknown"
    db_latency_ms = None
    try:
        start_time = datetime.utcnow()
        async with AsyncSessionLocal() as session:
            result = await session.execute(text("SELECT 1"))
            result.scalar()
        end_time = datetime.utcnow()
        db_latency_ms = (end_time - start_time).total_seconds() * 1000
        db_status = "connected"
    except Exception as e:
        db_status = f"error: {str(e)}"
        logger.error(f"Database health check failed: {e}")
    return {
        "status": "healthy" if db_status == "connected" else "degraded",
        "timestamp": datetime.utcnow().isoformat(),
        "database": {
            "status": db_status,
            "latency_ms": round(db_latency_ms, 2) if db_latency_ms else None
        }
    }


@app.get("/ping")
async def ping():
    return "pong"


@app.on_event("startup")
async def startup():
    import asyncio
    logger.info("Starting up application...")
    max_retries = 3
    retry_delays = [5, 15, 30]
    db_connected = False
    last_error = None
    for attempt in range(max_retries):
        try:
            logger.info(f"Database connection attempt {attempt + 1}/{max_retries}...")
            async with AsyncSessionLocal() as session:
                await session.execute(text("SELECT 1"))
            logger.info("Database connection test successful")
            db_connected = True
            from src.core.database import DATABASE_URL
            if "sqlite" in DATABASE_URL:
                async with AsyncSessionLocal() as session:
                    await session.execute(text("PRAGMA journal_mode=WAL"))
                    await session.execute(text("PRAGMA synchronous=NORMAL"))
                    await session.execute(text("PRAGMA cache_size=-64000"))
                    await session.execute(text("PRAGMA mmap_size=268435456"))
                    await session.execute(text("PRAGMA temp_store=MEMORY"))
                    await session.commit()
                logger.info("SQLite PRAGMA optimizations applied")
            break
        except Exception as e:
            last_error = e
            if attempt < max_retries - 1:
                delay = retry_delays[attempt]
                logger.warning(f"Database connection attempt {attempt + 1} failed: {str(e)[:100]}. Retrying in {delay} seconds...")
                await asyncio.sleep(delay)
            else:
                logger.error(f"CRITICAL: Failed to connect to database after {max_retries} attempts! Error: {str(e)}")
    
    if not db_connected and IS_PRODUCTION:
        raise RuntimeError(f"Application cannot start without database connection. Last error: {last_error}")
    
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info("Database tables initialized successfully")
    except Exception as e:
        logger.warning(f"Could not create database tables: {e}")
        if IS_PRODUCTION:
            logger.warning("Continuing startup")
    
    logger.info(f"Application started in {'PRODUCTION' if IS_PRODUCTION else 'DEVELOPMENT'} mode")
    
    enable_scheduler = os.getenv("ENABLE_NOTIFICATION_SCHEDULER", "true").lower() == "true"
    if enable_scheduler:
        try:
            from src.modules.notifications.services.scheduled_notifications import start_scheduler
            await start_scheduler()
            logger.info("Scheduled notification service started")
        except Exception as e:
            logger.warning(f"Could not start notification scheduler: {e}")

    # Start the WhatsApp outbound retry sweep (retries failed vendor notifications)
    try:
        from src.modules.whatsapp.router import start_retry_sweep_background
        start_retry_sweep_background()
    except Exception as e:
        logger.warning(f"Could not start WhatsApp retry sweep: {e}")


@app.on_event("shutdown")
async def shutdown():
    logger.info("Shutting down application...")
    try:
        from src.modules.notifications.services.scheduled_notifications import stop_scheduler
        await stop_scheduler()
        logger.info("Scheduled notification service stopped")
    except Exception as e:
        logger.warning(f"Could not stop notification scheduler: {e}")
    try:
        from src.modules.realtime.services.redis_pubsub import close_redis
        await close_redis()
        logger.info("Redis connections closed")
    except Exception as e:
        logger.warning(f"Could not close Redis: {e}")
    await engine.dispose()
    logger.info("Database connections closed")
