import asyncio
from app.database import AsyncSessionLocal
from app.models import Notification, User
from sqlalchemy import select

async def check_notifications():
    async with AsyncSessionLocal() as session:
        result = await session.execute(select(Notification))
        notifications = result.scalars().all()
        print("\n" + "="*50)
        print(f"Total Notifications: {len(notifications)}")
        for n in notifications:
            print(f"ID: {n.id}, UserID: {n.user_id}, Msg: {n.message}, Type: {n.type}")
        print("="*50 + "\n")

        result = await session.execute(select(User))
        users = result.scalars().all()
        print(f"Total Users: {len(users)}")
        for u in users:
            print(f"ID: {u.id}, Name: {u.name}, Role: {u.role}")

if __name__ == "__main__":
    asyncio.run(check_notifications())
