"""
Migration script to convert existing order timestamps from UTC to IST.
This script updates all existing orders in the database to use IST timezone.
"""
import asyncio
import sys
from pathlib import Path

# Add parent directory to path
sys.path.insert(0, str(Path(__file__).parent.parent))

from sqlalchemy import select, update
from app.database import AsyncSessionLocal
from app.models import Order
from app.utils.timezone import utc_to_ist, IST
from datetime import datetime

async def migrate_orders_to_ist():
    """Convert all existing order timestamps from UTC to IST."""
    async with AsyncSessionLocal() as session:
        # Fetch all orders
        result = await session.execute(select(Order))
        orders = result.scalars().all()
        
        print(f"Found {len(orders)} orders to migrate...")
        
        updated_count = 0
        for order in orders:
            if order.order_date:
                # Check if timezone-aware
                if order.order_date.tzinfo is None:
                    # Naive datetime - assume it's UTC and convert to IST
                    ist_time = utc_to_ist(order.order_date)
                    # Store as naive datetime in IST
                    order.order_date = ist_time.replace(tzinfo=None)
                    updated_count += 1
                elif order.order_date.tzinfo != IST:
                    # Has timezone but not IST - convert
                    ist_time = order.order_date.astimezone(IST)
                    order.order_date = ist_time.replace(tzinfo=None)
                    updated_count += 1
        
        if updated_count > 0:
            await session.commit()
            print(f"✅ Successfully migrated {updated_count} orders to IST")
        else:
            print("ℹ️  No orders needed migration")
        
        # Verify migration
        result = await session.execute(select(Order).limit(5))
        sample_orders = result.scalars().all()
        
        if sample_orders:
            print("\n📋 Sample of migrated orders:")
            for order in sample_orders:
                print(f"  Order {str(order.id)[:8]}: {order.order_date}")

if __name__ == "__main__":
    print("🔄 Starting IST timezone migration...")
    asyncio.run(migrate_orders_to_ist())
    print("✅ Migration complete!")
