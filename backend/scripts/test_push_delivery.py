#!/usr/bin/env python3
"""
Test Push Delivery Script

Sends a real push notification to a user's stored subscription via pywebpush.
This tests the full backend → push service → browser → OS notification flow.

Usage:
    python backend/scripts/test_push_delivery.py <USER_EMAIL>

Requires:
    - DATABASE_URL environment variable
    - VAPID_PRIVATE_KEY + VAPID_PUBLIC_KEY + VAPID_CLAIMS_EMAIL set
    - pywebpush installed
"""
import os
import sys
import json
import asyncio
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Add project root to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))

async def test_push(user_email: str):
    """Send a test push notification to a specific user."""
    
    # Check VAPID config
    vapid_private = os.getenv("VAPID_PRIVATE_KEY", "")
    vapid_public = os.getenv("VAPID_PUBLIC_KEY", "")
    vapid_email = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")
    
    if not vapid_private or not vapid_public:
        print("❌ VAPID keys not configured!")
        print("   Set VAPID_PRIVATE_KEY and VAPID_PUBLIC_KEY environment variables")
        return False
    
    # Clean VAPID private key (handle escaped newlines)
    vapid_private = vapid_private.replace("\\n", "\n")
    
    print(f"\n📧 Looking up push subscriptions for: {user_email}")
    print(f"🔑 VAPID public key starts with: {vapid_public[:20]}...")
    print(f"📨 VAPID claims: {vapid_email}")
    
    # Connect to database
    from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy import select, text
    
    database_url = os.getenv("DATABASE_URL", "")
    if not database_url:
        print("❌ DATABASE_URL not set!")
        return False
    
    # Convert postgres:// to postgresql+asyncpg://
    if database_url.startswith("postgres://"):
        database_url = database_url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif database_url.startswith("postgresql://"):
        database_url = database_url.replace("postgresql://", "postgresql+asyncpg://", 1)
    
    engine = create_async_engine(database_url)
    async_session = sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    
    async with async_session() as session:
        # Find user by email
        result = await session.execute(
            text("SELECT id, name, email FROM users WHERE email = :email"),
            {"email": user_email}
        )
        user = result.fetchone()
        
        if not user:
            print(f"❌ User not found: {user_email}")
            return False
        
        user_id, user_name, email = user
        print(f"✅ Found user: {user_name} (ID: {user_id})")
        
        # Get push subscriptions
        result = await session.execute(
            text("SELECT id, endpoint, p256dh_key, auth_key, device_type, created_at, last_used_at FROM push_subscriptions WHERE user_id = :uid"),
            {"uid": str(user_id)}
        )
        subscriptions = result.fetchall()
        
        if not subscriptions:
            print(f"\n❌ NO push subscriptions found for this user!")
            print("   The user needs to:")
            print("   1. Visit thelsc.in and log in")
            print("   2. Accept the notification permission prompt")
            print("   3. The browser will auto-subscribe and store the subscription")
            return False
        
        print(f"\n📱 Found {len(subscriptions)} push subscription(s):")
        for sub in subscriptions:
            sub_id, endpoint, p256dh, auth, device_type, created, last_used = sub
            print(f"\n   Subscription #{sub_id}:")
            print(f"   - Endpoint: {endpoint[:80]}...")
            print(f"   - Device type: {device_type or 'unknown'}")
            print(f"   - Created: {created}")
            print(f"   - Last used: {last_used}")
            print(f"   - p256dh key: {'✅ Present' if p256dh else '❌ Missing'}")
            print(f"   - auth key: {'✅ Present' if auth else '❌ Missing'}")
        
        # Send test push to each subscription
        from pywebpush import webpush, WebPushException
        
        test_payload = {
            "title": "🚀 Backend Push Test",
            "body": f"This was sent from the backend via pywebpush to {user_name}!",
            "type": "system_announcement",
            "url": "/customer",
            "is_critical": True,
            "notification_id": "test-push-001",
            "tag": "test-push-" + str(int(asyncio.get_event_loop().time())),
        }
        
        success_count = 0
        for sub in subscriptions:
            sub_id, endpoint, p256dh, auth, device_type, _, _ = sub
            
            if not p256dh or not auth:
                print(f"\n   ⚠️  Skipping subscription #{sub_id}: missing keys")
                continue
            
            subscription_info = {
                "endpoint": endpoint,
                "keys": {
                    "p256dh": p256dh,
                    "auth": auth,
                }
            }
            
            print(f"\n   📤 Sending push to subscription #{sub_id} ({device_type or 'web'})...")
            
            try:
                response = webpush(
                    subscription_info=subscription_info,
                    data=json.dumps(test_payload),
                    vapid_private_key=vapid_private,
                    vapid_claims={"sub": vapid_email}
                )
                print(f"   ✅ Push sent successfully! HTTP {response.status_code}")
                success_count += 1
            except WebPushException as e:
                print(f"   ❌ Push FAILED: {e}")
                if hasattr(e, 'response') and e.response:
                    print(f"      HTTP Status: {e.response.status_code}")
                    print(f"      Response: {e.response.text[:200]}")
                    
                    if e.response.status_code == 410:
                        print(f"      ⚠️  Subscription EXPIRED (410 Gone) — user needs to re-subscribe")
                    elif e.response.status_code == 401:
                        print(f"      ⚠️  VAPID key mismatch (401 Unauthorized)")
                        print(f"      Check that backend's VAPID_PUBLIC_KEY matches frontend's NEXT_PUBLIC_VAPID_PUBLIC_KEY")
            except Exception as e:
                print(f"   ❌ Unexpected error: {type(e).__name__}: {e}")
        
        print(f"\n{'='*60}")
        if success_count > 0:
            print(f"✅ Successfully sent {success_count}/{len(subscriptions)} push notifications!")
            print(f"   Check your browser/device for the notification.")
        else:
            print(f"❌ ALL push sends failed. Check the errors above.")
        print(f"{'='*60}")
        
        return success_count > 0
    
    await engine.dispose()

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print("Usage: python backend/scripts/test_push_delivery.py <USER_EMAIL>")
        print("")
        print("Example:")
        print("  python backend/scripts/test_push_delivery.py aniruddhabhavsar4@gmail.com")
        sys.exit(1)
    
    result = asyncio.run(test_push(sys.argv[1]))
    sys.exit(0 if result else 1)
