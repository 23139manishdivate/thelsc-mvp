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
from fastapi import FastAPI, Depends
from fastapi.responses import JSONResponse
import os
import logging
from datetime import datetime
from fastapi.middleware.cors import CORSMiddleware
from .database import engine, Base, get_db, AsyncSessionLocal
from .routers import auth, vendor, customer, notifications, push, users
from sqlalchemy import text

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Environment detection
IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"

app = FastAPI(
    title="Tiffin Management System",
    description="Backend API for Tiffin Management MVP",
    version="1.0.0"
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
    logger.info("Starting up application...")
    
    # Test database connection first
    try:
        async with AsyncSessionLocal() as session:
            await session.execute(text("SELECT 1"))
        logger.info("Database connection test successful")
    except Exception as e:
        error_msg = (
            f"\n{'='*80}\n"
            f"CRITICAL: Failed to connect to database during startup!\n"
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
        
        # In production, fail fast if database is unavailable
        if IS_PRODUCTION:
            raise RuntimeError(
                "Application cannot start without database connection in production. "
                "Please check DATABASE_URL environment variable and database accessibility."
            ) from e
    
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


@app.on_event("shutdown")
async def shutdown():
    """Application shutdown: Clean up resources."""
    logger.info("Shutting down application...")
    await engine.dispose()
    logger.info("Database connections closed")
