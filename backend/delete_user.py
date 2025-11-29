import asyncio
from sqlalchemy import select, delete
from app.database import AsyncSessionLocal
from app.models import User, Vendor, CustomerProfile

async def delete_user():
    async with AsyncSessionLocal() as session:
        # Find user
        result = await session.execute(select(User).where(User.phone == '9876543210'))
        user = result.scalar_one_or_none()
        
        if user:
            print(f"Deleting user: {user.id}")
            # Delete related profiles first (cascade should handle this but let's be safe)
            await session.execute(delete(Vendor).where(Vendor.user_id == user.id))
            await session.execute(delete(CustomerProfile).where(CustomerProfile.user_id == user.id))
            await session.execute(delete(User).where(User.id == user.id))
            await session.commit()
            print("User deleted")
        else:
            print("User not found")

if __name__ == "__main__":
    asyncio.run(delete_user())
