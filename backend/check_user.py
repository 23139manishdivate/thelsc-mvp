import asyncio
from sqlalchemy import select
from app.database import AsyncSessionLocal
from app.models import User, CustomerProfile
from uuid import UUID

async def check_user():
    async with AsyncSessionLocal() as session:
        user_id_str = "b39addf4-e803-473f-aa70-f4e250fc58fd"
        
        print(f"Testing query with String ID: {user_id_str}")
        result = await session.execute(select(User).where(User.id == user_id_str))
        user = result.scalar_one_or_none()
        if user:
            print("Found with String ID")
        else:
            print("NOT found with String ID")
            
        print(f"Testing query with UUID object")
        try:
            user_id_uuid = UUID(user_id_str)
            result = await session.execute(select(User).where(User.id == user_id_uuid))
            user = result.scalar_one_or_none()
            if user:
                print("Found with UUID object")
            else:
                print("NOT found with UUID object")
        except Exception as e:
            print(f"Error querying with UUID: {e}")

if __name__ == "__main__":
    asyncio.run(check_user())
