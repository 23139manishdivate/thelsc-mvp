import asyncio
from sqlalchemy import select
from src.core.database import AsyncSessionLocal
from src.shared.models import Vendor, User

async def debug():
    async with AsyncSessionLocal() as db:
        print("=== ALL USERS ===")
        users = await db.execute(select(User))
        for u in users.scalars():
            print(f"ID: {u.id} | Name: {u.name} | Email: {u.email} | Role: {u.role} | Clerk: {u.clerk_id}")
            
        print("\n=== ALL VENDORS ===")
        vendors = await db.execute(select(Vendor))
        for v in vendors.scalars():
            print(f"ID: {v.id} | Name: {v.business_name} | User ID: {v.user_id}")

if __name__ == "__main__":
    asyncio.run(debug())
