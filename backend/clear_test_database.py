"""
Clear all users from the local testing database.
This script removes all users and their related data (profiles, notifications, etc.)
to prepare for fresh testing with Clerk authentication.

Run with: python clear_test_database.py
"""
import asyncio
import os
from sqlalchemy import select, delete, text
from app.database import AsyncSessionLocal, engine
from app.models import (
    User, Vendor, CustomerProfile, MenuItem, Order, OrderItem, 
    Notification, PasswordResetToken, PushSubscription,
    VendorAvailability, NotificationPreference
)

async def clear_all_users():
    """Clear all users and related data from the database."""
    async with AsyncSessionLocal() as session:
        print("=" * 50)
        print("🗑️  Clearing local test database for Clerk migration")
        print("=" * 50)
        
        # Count users before deletion
        result = await session.execute(select(User))
        users = result.scalars().all()
        print(f"\n📊 Found {len(users)} users to delete:")
        for user in users:
            print(f"   - {user.email} (role: {user.role})")
        
        if not users:
            print("\n✅ Database is already clean. No users to delete.")
            return
        
        print("\n🔄 Deleting in order of dependencies...")
        
        # 1. Delete Order Items (depends on Orders)
        result = await session.execute(delete(OrderItem))
        print(f"   ✓ Deleted {result.rowcount} order items")
        
        # 2. Delete Orders (depends on Users and Vendors)
        result = await session.execute(delete(Order))
        print(f"   ✓ Deleted {result.rowcount} orders")
        
        # 3. Delete Menu Items (depends on Vendors)
        result = await session.execute(delete(MenuItem))
        print(f"   ✓ Deleted {result.rowcount} menu items")
        
        # 4. Delete Notifications (depends on Users)
        result = await session.execute(delete(Notification))
        print(f"   ✓ Deleted {result.rowcount} notifications")
        
        # 5. Delete Push Subscriptions (depends on Users)
        try:
            result = await session.execute(delete(PushSubscription))
            print(f"   ✓ Deleted {result.rowcount} push subscriptions")
        except Exception as e:
            print(f"   ⚠️ Push subscriptions table may not exist: {e}")
        
        # 6. Delete Password Reset Tokens (depends on Users)
        result = await session.execute(delete(PasswordResetToken))
        print(f"   ✓ Deleted {result.rowcount} password reset tokens")
        
        # 7. Delete Notification Preferences (depends on Users)
        try:
            result = await session.execute(delete(NotificationPreference))
            print(f"   ✓ Deleted {result.rowcount} notification preferences")
        except Exception as e:
            print(f"   ⚠️ Notification preferences table may not exist: {e}")
        
        # 8. Delete Vendor Availability (depends on Vendors)
        try:
            result = await session.execute(delete(VendorAvailability))
            print(f"   ✓ Deleted {result.rowcount} vendor availability records")
        except Exception as e:
            print(f"   ⚠️ Vendor availability table may not exist: {e}")
        
        # 9. Delete Vendor Profiles (depends on Users)
        result = await session.execute(delete(Vendor))
        print(f"   ✓ Deleted {result.rowcount} vendor profiles")
        
        # 10. Delete Customer Profiles (depends on Users)
        result = await session.execute(delete(CustomerProfile))
        print(f"   ✓ Deleted {result.rowcount} customer profiles")
        
        # 11. Finally, delete Users
        result = await session.execute(delete(User))
        print(f"   ✓ Deleted {result.rowcount} users")
        
        # Commit all changes
        await session.commit()
        
        print("\n" + "=" * 50)
        print("✅ Database cleared successfully!")
        print("=" * 50)
        print("\n📝 You can now test with fresh Clerk authentication.")
        print("   All previous users have been removed.")

async def main():
    # Confirm before proceeding
    print("\n⚠️  WARNING: This will delete ALL users from the local database!")
    print("   Database: tiffin.db (SQLite)")
    
    confirm = input("\n   Type 'yes' to continue: ")
    
    if confirm.lower() == 'yes':
        await clear_all_users()
    else:
        print("\n❌ Aborted. No changes made.")

if __name__ == "__main__":
    asyncio.run(main())
