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
    
    # Validate PostgreSQL URL format
    if not DATABASE_URL.startswith(("postgresql://", "postgresql+asyncpg://")):
        error_msg = (
            f"ERROR: Invalid DATABASE_URL format in production!\n"
            f"Expected format: postgresql://user:password@host:port/database\n"
            f"Got: {DATABASE_URL[:50]}..." if len(DATABASE_URL) > 50 else f"Got: {DATABASE_URL}"
        )
        logger.error(error_msg)
        raise ValueError(error_msg)
    
    # Log connection info (without exposing credentials)
    try:
        parsed = urllib.parse.urlparse(DATABASE_URL)
        safe_url = f"{parsed.scheme}://{parsed.hostname}:{parsed.port or 5432}{parsed.path}"
        logger.info(f"Connecting to PostgreSQL database: {safe_url}")
    except Exception as e:
        logger.warning(f"Could not parse DATABASE_URL for logging: {e}")

# Ensure async driver is used for PostgreSQL
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# Remove pgbouncer=true from query params if present, as it causes issues with asyncpg
# asyncpg does not accept 'pgbouncer' as a keyword argument
if "postgresql" in DATABASE_URL and "?" in DATABASE_URL:
    # Parse the URL
    url_parts = urllib.parse.urlparse(DATABASE_URL)
    qs = urllib.parse.parse_qs(url_parts.query)
    
    # Remove pgbouncer param if present
    if 'pgbouncer' in qs:
        del qs['pgbouncer']
        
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
elif "postgresql" in DATABASE_URL:
    # PostgreSQL with pgbouncer - disable prepared statements
    # This is CRITICAL for pgbouncer compatibility
    # The parameter gets passed directly to asyncpg.connect()
    connect_args = {
        "statement_cache_size": 0,  # Disable prepared statements for pgbouncer
        "server_settings": {
            "jit": "off"  # Disable JIT to avoid issues with pgbouncer
        },
        "command_timeout": 120,  # 120 second timeout for queries (handles slow cold starts)
        "timeout": 60,  # 60 second connection timeout (Supabase cold start can be slow)
    }
    
    # Production-optimized engine settings for PostgreSQL
    engine_kwargs = {
        # CRITICAL: echo=False for performance - SQL logging is EXTREMELY slow
        "echo": False,
        "pool_pre_ping": True,  # Check connection health before use
        "pool_size": 5,  # Base number of connections to maintain
        "max_overflow": 10,  # Allow up to 15 total connections (5 + 10)
        "pool_recycle": 300,  # Recycle connections every 5 minutes (Supabase compatibility)
        "pool_timeout": 60,  # Wait up to 60s for a connection from pool (increased from 30s)
    }
    
    logger.info(f"PostgreSQL configured - Production mode: {IS_PRODUCTION}")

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
