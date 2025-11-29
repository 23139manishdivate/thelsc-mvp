"""
Database migration script to add customer_address column to orders table.
Run this script to update existing database schema.
"""
import asyncio
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import text
from app.database import engine

async def migrate():
    """Add customer_address column to orders table if it doesn't exist."""
    async with engine.begin() as conn:
        # Check if column exists
        result = await conn.execute(text("""
            SELECT COUNT(*) 
            FROM pragma_table_info('orders') 
            WHERE name='customer_address'
        """))
        
        row = result.fetchone()
        column_exists = row[0] > 0
        
        if not column_exists:
            print("Adding customer_address column to orders table...")
            await conn.execute(text("""
                ALTER TABLE orders 
                ADD COLUMN customer_address TEXT
            """))
            print("✓ Migration completed successfully!")
        else:
            print("✓ Column customer_address already exists, skipping migration.")

if __name__ == "__main__":
    print("Starting database migration...")
    asyncio.run(migrate())
    print("Migration process completed.")
