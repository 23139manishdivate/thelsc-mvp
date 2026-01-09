# IMPORTANT: Load environment variables FIRST, before any other imports
# that might need them (like routers that read VAPID keys)
from dotenv import load_dotenv
from pathlib import Path

# Load environment variables from .env file
# Try multiple paths to find .env file
backend_dir = Path(__file__).parent.parent
env_paths = [
    backend_dir / '.env',  # Relative to app directory
    Path.cwd() / '.env',   # Current working directory
    Path.cwd() / 'backend' / '.env',  # If running from project root
]

for env_path in env_paths:
    if env_path.exists():
        load_dotenv(dotenv_path=env_path, override=True)
        break
else:
    # Fallback: try loading from current directory
    load_dotenv(override=True)

# Now import everything else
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
from .database import engine, Base, get_db, AsyncSessionLocal
from .routers import auth, vendor, customer, notifications, push, users, realtime
from sqlalchemy import text

# Configure logging - use INFO level even in dev to avoid aiosqlite DEBUG spam
# The DEBUG logging for aiosqlite was causing MASSIVE slowdowns
log_level = logging.INFO  # Always INFO - DEBUG is too noisy and slow
log_format = "%(asctime)s - %(name)s - %(levelname)s - %(message)s"

# Simple but effective logging configuration
logging.basicConfig(
    level=log_level,
    format=log_format,
    handlers=[
        logging.StreamHandler(sys.stdout)  # Ensure logs go to stdout for Render
    ]
)

# Silence noisy loggers that slow down development
logging.getLogger("aiosqlite").setLevel(logging.WARNING)
logging.getLogger("sqlalchemy.engine").setLevel(logging.WARNING)

logger = logging.getLogger(__name__)

# Environment detection
IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"

app = FastAPI(
    title="Tiffin Management System",
    description="Backend API for Tiffin Management MVP",
    version="1.0.0",
    docs_url=None if IS_PRODUCTION else "/docs",  # Disable docs in production for security
    redoc_url=None if IS_PRODUCTION else "/redoc",
)

# CORS middleware for frontend integration
# Get allowed origins from environment variable or use defaults
allowed_origins_str = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
allowed_origins = [origin.strip() for origin in allowed_origins_str.split(",")]

# Add support for Vercel preview deployments
# You can add your specific Vercel domain if needed
cors_origins = allowed_origins

# In development mode, allow all origins for easier testing (mobile, etc.)
if not IS_PRODUCTION:
    cors_origins = ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_credentials=True if IS_PRODUCTION else False,  # credentials require specific origins
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"]
)

# Include routers
app.include_router(auth.router)
app.include_router(vendor.router)
app.include_router(customer.router)
app.include_router(notifications.router)
app.include_router(push.router)
app.include_router(users.router)  # Clerk user sync and profile management
app.include_router(realtime.router)  # Real-time SSE notifications

# Include scheduled notifications router
try:
    from .routers import scheduled_notifications
    app.include_router(scheduled_notifications.router)
except ImportError as e:
    logger.warning(f"Could not load scheduled notifications router: {e}")


# ===== GLOBAL EXCEPTION HANDLERS =====
# These ensure all errors are properly logged and returned in consistent format

@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(request: Request, exc: StarletteHTTPException):
    """Handle HTTP exceptions with proper logging."""
    request_id = str(uuid.uuid4())[:8]
    
    # Log error with context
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
    """Handle validation errors with clear error messages."""
    request_id = str(uuid.uuid4())[:8]
    
    # Extract validation errors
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
    """Handle all unhandled exceptions with proper logging."""
    request_id = str(uuid.uuid4())[:8]
    
    # Log full traceback for debugging
    logger.error(
        f"[{request_id}] UNHANDLED EXCEPTION - {request.method} {request.url.path}\n"
        f"Exception Type: {type(exc).__name__}\n"
        f"Exception Message: {str(exc)}\n"
        f"Traceback:\n{traceback.format_exc()}"
    )
    
    # In production, don't expose internal error details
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
        # In development, show full error details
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
    """Health check endpoint for monitoring and deployment platforms.
    
    This is a lightweight check that returns quickly.
    For a more thorough check including database, use /health/deep
    """
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}


@app.get("/health/deep")
async def deep_health_check():
    """Deep health check that verifies database connectivity.
    
    Use this endpoint for thorough health monitoring.
    Also serves as a keep-alive endpoint to prevent cold starts.
    """
    db_status = "unknown"
    db_latency_ms = None
    
    try:
        start_time = datetime.utcnow()
        
        # Test database connection with a simple query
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
    """Ultra-lightweight ping endpoint for keep-alive services.
    
    This endpoint is designed for external cron/monitoring services
    to prevent Render cold starts. It returns immediately with minimal overhead.
    
    Recommended: Set up a free cron service (like cron-job.org or UptimeRobot)
    to ping this endpoint every 5-10 minutes.
    """
    return "pong"


@app.on_event("startup")
async def startup():
    """Application startup: Initialize database tables and warm up connections."""
    import asyncio
    
    logger.info("Starting up application...")
    
    # Database connection with retry logic for cold starts (Supabase/Render)
    # This is critical for production deployments where DB may need to wake up
    max_retries = 3
    retry_delays = [5, 15, 30]  # Exponential backoff: 5s, 15s, 30s
    db_connected = False
    last_error = None
    
    for attempt in range(max_retries):
        try:
            logger.info(f"Database connection attempt {attempt + 1}/{max_retries}...")
            async with AsyncSessionLocal() as session:
                await session.execute(text("SELECT 1"))
            logger.info("Database connection test successful")
            db_connected = True
            
            # Apply SQLite performance optimizations for local development
            from .database import DATABASE_URL
            if "sqlite" in DATABASE_URL:
                async with AsyncSessionLocal() as session:
                    # WAL mode - allows concurrent reads during writes (HUGE speedup)
                    await session.execute(text("PRAGMA journal_mode=WAL"))
                    # NORMAL sync - safe but faster than FULL (default)
                    await session.execute(text("PRAGMA synchronous=NORMAL"))
                    # Increase cache size to 64MB for faster queries
                    await session.execute(text("PRAGMA cache_size=-64000"))
                    # Memory-mapped I/O for faster reads (256MB)
                    await session.execute(text("PRAGMA mmap_size=268435456"))
                    # Temp tables in memory
                    await session.execute(text("PRAGMA temp_store=MEMORY"))
                    await session.commit()
                logger.info("SQLite PRAGMA optimizations applied (WAL mode, cache, mmap)")
            
            break  # Success - exit retry loop
            
        except Exception as e:
            last_error = e
            if attempt < max_retries - 1:
                delay = retry_delays[attempt]
                logger.warning(
                    f"Database connection attempt {attempt + 1} failed: {str(e)[:100]}. "
                    f"Retrying in {delay} seconds..."
                )
                await asyncio.sleep(delay)
            else:
                # Final attempt failed
                error_msg = (
                    f"\n{'='*80}\n"
                    f"CRITICAL: Failed to connect to database after {max_retries} attempts!\n"
                    f"{'='*80}\n"
                    f"Error: {str(e)}\n\n"
                    f"TROUBLESHOOTING STEPS:\n"
                    f"1. Verify DATABASE_URL environment variable is set in Render Dashboard\n"
                    f"2. Check that DATABASE_URL uses correct format:\n"
                    f"   postgresql://postgres:[PASSWORD]@db.[PROJECT-REF].supabase.co:5432/postgres\n"
                    f"3. For Supabase: Use DIRECT connection (port 5432), NOT pooler (port 6543)\n"
                    f"4. Verify database password is correct in Supabase Dashboard\n"
                    f"5. Ensure database server is accessible and not paused\n"
                    f"6. Check Render logs for more details\n"
                    f"{'='*80}\n"
                )
                logger.error(error_msg)
    
    # Handle connection failure in production
    if not db_connected and IS_PRODUCTION:
        raise RuntimeError(
            "Application cannot start without database connection in production. "
            f"Please check DATABASE_URL environment variable and database accessibility. "
            f"Last error: {last_error}"
        )
    
    # Create tables on startup (if connection succeeded)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        logger.info("Database tables initialized successfully")
    except Exception as e:
        # In production, if table creation fails, log warning but don't crash
        # (tables might already exist, or there might be permission issues)
        logger.warning(f"Could not create database tables (they may already exist or permissions issue): {e}")
        if IS_PRODUCTION:
            logger.warning("Continuing startup - verify tables exist manually if needed")
    
    logger.info(f"Application started in {'PRODUCTION' if IS_PRODUCTION else 'DEVELOPMENT'} mode")
    
    # Start scheduled notification service (in production only or if explicitly enabled)
    enable_scheduler = os.getenv("ENABLE_NOTIFICATION_SCHEDULER", "true").lower() == "true"
    if enable_scheduler:
        try:
            from .services.scheduled_notifications import start_scheduler
            await start_scheduler()
            logger.info("Scheduled notification service started")
        except Exception as e:
            logger.warning(f"Could not start notification scheduler: {e}")


@app.on_event("shutdown")
async def shutdown():
    """Application shutdown: Clean up resources."""
    logger.info("Shutting down application...")
    
    # Stop scheduled notification service
    try:
        from .services.scheduled_notifications import stop_scheduler
        await stop_scheduler()
        logger.info("Scheduled notification service stopped")
    except Exception as e:
        logger.warning(f"Could not stop notification scheduler: {e}")
    
    # Close Redis connections
    try:
        from .services.redis_pubsub import close_redis
        await close_redis()
        logger.info("Redis connections closed")
    except Exception as e:
        logger.warning(f"Could not close Redis: {e}")
    
    await engine.dispose()
    logger.info("Database connections closed")
