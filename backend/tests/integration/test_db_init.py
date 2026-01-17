import asyncio
import os
import sys

# Add the parent directory to sys.path to allow imports from app
sys.path.append(os.path.join(os.path.dirname(__file__)))

from app.database import engine, Base
from app.models import User, Vendor, MenuItem, CustomerProfile, Order, OrderItem

async def init_db():
    try:
        async with engine.begin() as conn:
            # Drop all tables first to ensure a clean state (optional, be careful in prod)
            # await conn.run_sync(Base.metadata.drop_all)
            
            # Create all tables
            print("Creating tables...")
            await conn.run_sync(Base.metadata.create_all)
            print("Tables created successfully!")
            
    except Exception as e:
        print(f"Error creating tables: {e}")
    finally:
        await engine.dispose()

if __name__ == "__main__":
    # For testing purposes, we might want to use SQLite if Postgres isn't available
    # But the code is configured for Postgres.
    # If this fails, it's likely due to missing DB connection.
    if os.name == 'nt':
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    asyncio.run(init_db())
