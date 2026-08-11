from pathlib import Path
from dotenv import load_dotenv

# Load .env so scripts and imports outside server.py also work
_THIS_FILE = Path(__file__).resolve()
_BACKEND_ROOT = _THIS_FILE.parents[2]
_REPO_ROOT = _BACKEND_ROOT.parent
load_dotenv(_REPO_ROOT / ".env")
load_dotenv(_BACKEND_ROOT / ".env", override=True)

from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool, StaticPool
import os
import logging
import urllib.parse

logger = logging.getLogger(__name__)

# Environment detection
IS_PRODUCTION = os.getenv("ENVIRONMENT", "development").lower() == "production"
IS_DEVELOPMENT = not IS_PRODUCTION

# For testing/development, use SQLite if DATABASE_URL not set
# For production, use PostgreSQL
# NOTE: We keep the path relative to where it was running or adjust it.
# Since the app runs from backend/, ./tiffin.db refers to backend/tiffin.db
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")

# Validate DATABASE_URL in production
if IS_PRODUCTION:
    if not DATABASE_URL or DATABASE_URL == "sqlite+aiosqlite:///./tiffin.db":
        error_msg = (
            "ERROR: DATABASE_URL environment variable is not set in production!\n"
            "Please set DATABASE_URL in your Render dashboard:\n"
            "1. Go to your Render service dashboard\n"
            "2. Navigate to Environment tab\n"
            "3. Add DATABASE_URL with your Supabase connection string\n"
            "Format: postgresql://user:password@host:port/database"
        )
        logger.error(error_msg)
        raise ValueError(error_msg)
    
    # Relaxed validation for Production to support various potential formats
    # if not DATABASE_URL.startswith(("postgresql://", "postgresql+asyncpg://")):
    #    logger.warning(f"Production DATABASE_URL does not start with standard postgres prefix: {DATABASE_URL[:10]}...")
    
    # Log connection info (without exposing credentials)
    try:
        parsed = urllib.parse.urlparse(DATABASE_URL)
        safe_url = f"{parsed.scheme}://{parsed.hostname}:{parsed.port or 5432}{parsed.path}"
        logger.info(f"Connecting to database: {safe_url}")
    except Exception as e:
        logger.warning(f"Could not parse DATABASE_URL for logging: {e}")

# Ensure async driver is used for PostgreSQL
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)
elif DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = DATABASE_URL.replace("postgres://", "postgresql+asyncpg://", 1)
# Handle the case where user provided postgresql+asyncpg:// but no replacement needed
pass

# Remove pgbouncer=true from query params if present, as it causes issues with asyncpg
# asyncpg does not accept 'pgbouncer' as a keyword argument
if ("postgresql" in DATABASE_URL or "postgres" in DATABASE_URL) and "?" in DATABASE_URL:
    # Parse the URL
    url_parts = urllib.parse.urlparse(DATABASE_URL)
    qs = urllib.parse.parse_qs(url_parts.query)
    
    # Remove pgbouncer and sslmode params if present
    # sslmode is a libpq param, asyncpg uses 'ssl' param or connect_args
    keys_to_remove = ['pgbouncer', 'sslmode']
    for key in keys_to_remove:
        if key in qs:
            del qs[key]
        
    # Rebuild query string
    new_query = urllib.parse.urlencode(qs, doseq=True)
        
    # Rebuild URL
    DATABASE_URL = urllib.parse.urlunparse((
        url_parts.scheme,
        url_parts.netloc,
        url_parts.path,
        url_parts.params,
        new_query,
        url_parts.fragment
    ))

# Configure connection arguments based on database type
connect_args = {}
engine_kwargs = {}

if "sqlite" in DATABASE_URL:
    # SQLite-specific configuration for FAST local development
    # Use StaticPool to reuse a single connection - dramatically reduces overhead
    connect_args = {"check_same_thread": False}
    engine_kwargs = {
        # CRITICAL: echo=False for performance - SQL logging is EXTREMELY slow
        "echo": False,
        # StaticPool reuses a single connection - perfect for SQLite development
        # This eliminates connection creation overhead on every request
        "poolclass": StaticPool,
    }
    logger.info("SQLite configured with StaticPool for fast local development")
elif "postgres" in DATABASE_URL:
    # Check if using PgBouncer (default to False for Azure native/Neon)
    is_using_pgbouncer = os.getenv("IS_USING_PGBOUNCER", "false").lower() == "true"

    if is_using_pgbouncer:
        # PostgreSQL with pgbouncer - disable prepared statements
        # This is CRITICAL for pgbouncer compatibility
        # The parameter gets passed directly to asyncpg.connect()
        connect_args = {
            "statement_cache_size": 0,  # Disable prepared statements for pgbouncer
            "server_settings": {
                "jit": "off"  # Disable JIT to avoid issues with pgbouncer
            },
            "command_timeout": 30,  # 30 second timeout for queries (reduced from 120s)
            "timeout": 15,  # 15 second connection timeout (reduced from 60s)
            "ssl": "require", # Force SSL for Azure/Production
        }
        
        # Production-optimized engine settings for PostgreSQL with PgBouncer
        # Use NullPool to delegate connection pooling entirely to PgBouncer
        engine_kwargs = {
            "echo": False,  # Disable SQL logging for performance
            "poolclass": NullPool,
            "query_cache_size": 0,  # Disable SQLAlchemy query caching - CRITICAL for PgBouncer
        }
        logger.info(f"PostgreSQL configured with PgBouncer support (NullPool) + SSL")
    else:
        # PostgreSQL Direct Connection (Azure Flexible Server / Neon)
        # Use Application-side pooling (QueuePool is default in SQLAlchemy)
        connect_args = {
            "command_timeout": 30,
            "timeout": 15,
            "ssl": "require",
        }
        
        engine_kwargs = {
            "echo": False,
            "pool_size": 5,        # Maintain 5 connections open
            "max_overflow": 10,    # Allow up to 15 total connections during spikes
            "pool_pre_ping": True, # Verify connections before use (handle Azure idle disconnects)
            "pool_recycle": 300,   # Recycle connections every 5 minutes to prevent stale connections
        }
        logger.info(f"PostgreSQL configured with QueuePool (Azure Native) + SSL")

# Create engine with optimized settings
engine = create_async_engine(
    DATABASE_URL, 
    connect_args=connect_args,
    **engine_kwargs
)

AsyncSessionLocal = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

Base = declarative_base()

async def get_db():
    """
    Dependency that provides a database session.
    Properly handles session lifecycle with automatic cleanup.
    """
    async with AsyncSessionLocal() as session:
        try:
            yield session
        except Exception as e:
            await session.rollback()
            logger.error(f"Database session error: {e}")
            raise
        finally:
            await session.close()
