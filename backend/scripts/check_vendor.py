import asyncio
from sqlalchemy import select, cast, String
from src.core.database import AsyncSessionLocal
from src.shared.models import Vendor

async def check():
    async with AsyncSessionLocal() as db:
        vendors = (await db.execute(select(Vendor))).scalars().all()
        print(f"Total vendors: {len(vendors)}")
        for v in vendors:
            print(f"- {v.business_name}: {v.service_areas}")
            
        # Test the query that customer_onboarding.py uses
        pincode = "123456"
        query = select(Vendor).where(Vendor.is_active == True)
        query = query.where(cast(Vendor.service_areas, String).like(f'%"{pincode}"%'))
        result = (await db.execute(query)).scalars().all()
        print(f"Vendors found for {pincode}: {len(result)}")

asyncio.run(check())
