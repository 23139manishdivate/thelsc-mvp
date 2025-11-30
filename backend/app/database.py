from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, declarative_base
from sqlalchemy.pool import NullPool
import os

# For testing/development, use SQLite if DATABASE_URL not set
# For production, use PostgreSQL
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite+aiosqlite:///./tiffin.db")

# Ensure async driver is used for PostgreSQL
if DATABASE_URL.startswith("postgresql://"):
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+asyncpg://", 1)

# For PostgreSQL with pgbouncer, disable prepared statements by adding query parameter
# This is CRITICAL for pgbouncer compatibility
if "postgresql" in DATABASE_URL and "?" not in DATABASE_URL:
    # Add prepared_statement_cache_size=0 to disable prepared statements
    DATABASE_URL += "?prepared_statement_cache_size=0"
elif "postgresql" in DATABASE_URL and "prepared_statement_cache_size" not in DATABASE_URL:
    # URL already has query params, append to them
    DATABASE_URL += "&prepared_statement_cache_size=0"

# SQLite doesn't support asyncpg, so we use aiosqlite for async SQLite
connect_args = {}
if "sqlite" in DATABASE_URL:
    connect_args = {"check_same_thread": False}

# Create engine with NullPool for pgbouncer (connection pooling handled by pgbouncer)
engine = create_async_engine(
    DATABASE_URL, 
    echo=True,
    connect_args=connect_args,
    poolclass=NullPool if "postgresql" in DATABASE_URL else None
)

AsyncSessionLocal = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

Base = declarative_base()

async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
