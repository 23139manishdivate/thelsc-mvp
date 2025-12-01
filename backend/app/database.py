from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
import os

# For testing/development, use SQLite if DATABASE_URL not set
# For production, use PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")

# Ensure async driver is used for PostgreSQL
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# Remove pgbouncer=true from query params if present, as it causes issues with asyncpg
# asyncpg does not accept 'pgbouncer' as a keyword argument
if "postgresql" in DATABASE_URL and "?" in DATABASE_URL:
    import urllib.parse
    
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
if "sqlite" in DATABASE_URL:
    # SQLite-specific configuration
    connect_args = {"check_same_thread": False}
elif "postgresql" in DATABASE_URL:
    # PostgreSQL with pgbouncer - disable prepared statements
    # This is CRITICAL for pgbouncer compatibility
    # The parameter gets passed directly to asyncpg.connect()
    connect_args = {
        "statement_cache_size": 0,  # Disable prepared statements for pgbouncer
        "server_settings": {
            "jit": "off"  # Disable JIT to avoid issues with pgbouncer
        }
    }

# Create engine
engine = create_async_engine(
    DATABASE_URL, 
    echo=True,
    connect_args=connect_args
)

AsyncSessionLocal = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
