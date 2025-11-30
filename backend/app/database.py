from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
from urllib.parse import urlparse, parse_qs, urlencode, urlunparse
import os

# For testing/development, use SQLite if DATABASE_URL not set
# For production, use PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")

# Ensure async driver is used for PostgreSQL
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# For PostgreSQL with pgbouncer, disable prepared statements
# This is CRITICAL for pgbouncer compatibility with asyncpg
if "postgresql" in DATABASE_URL:
    # Parse the URL to safely add query parameters
    parsed = urlparse(DATABASE_URL)
    query_params = parse_qs(parsed.query)
    
    # Add prepared_statement_cache_size=0 to disable prepared statements
    query_params['prepared_statement_cache_size'] = ['0']
    
    # Rebuild the URL with the new parameter
    new_query = urlencode(query_params, doseq=True)
    DATABASE_URL = urlunparse((
        parsed.scheme,
        parsed.netloc,
        parsed.path,
        parsed.params,
        new_query,
        parsed.fragment
    ))

# SQLite doesn't support asyncpg, so we use aiosqlite for async SQLite  
connect_args = {}
if "sqlite" in DATABASE_URL:
    connect_args = {"check_same_thread": False}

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
