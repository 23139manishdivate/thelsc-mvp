"""
Database migration script to add cutoff time columns to vendors table.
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
    """Add lunch_cutoff_time and dinner_cutoff_time columns to vendors table."""
    async with engine.begin() as conn:
        # Check if lunch_cutoff_time column exists
        result = await conn.execute(text("""
            SELECT COUNT(*) 
            FROM pragma_table_info('vendors') 
            WHERE name='lunch_cutoff_time'
        """))
        
        row = result.fetchone()
        lunch_exists = row[0] > 0
        
        if not lunch_exists:
            print("Adding lunch_cutoff_time column to vendors table...")
            await conn.execute(text("""
                ALTER TABLE vendors 
                ADD COLUMN lunch_cutoff_time TEXT
            """))
            print("✓ Added lunch_cutoff_time column")
        else:
            print("✓ Column lunch_cutoff_time already exists")
        
        # Check if dinner_cutoff_time column exists
        result = await conn.execute(text("""
            SELECT COUNT(*) 
            FROM pragma_table_info('vendors') 
            WHERE name='dinner_cutoff_time'
        """))
        
        row = result.fetchone()
        dinner_exists = row[0] > 0
        
        if not dinner_exists:
            print("Adding dinner_cutoff_time column to vendors table...")
            await conn.execute(text("""
                ALTER TABLE vendors 
                ADD COLUMN dinner_cutoff_time TEXT
            """))
            print("✓ Added dinner_cutoff_time column")
        else:
            print("✓ Column dinner_cutoff_time already exists")

if __name__ == "__main__":
    print("Starting database migration...")
    asyncio.run(migrate())
    print("Migration process completed.")
