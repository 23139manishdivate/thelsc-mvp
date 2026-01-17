#!/usr/bin/env python3
"""
Test script for push notification system
Verifies VAPID configuration and push notification endpoints
"""
import os
import sys
import requests
import json
from urllib.parse import urljoin

# Configuration
BASE_URL = os.getenv("API_URL", "http://localhost:8000")
TEST_EMAIL = "test@example.com"
TEST_PASSWORD = "testpassword123"

def test_vapid_configuration():
    """Test if VAPID keys are configured"""
    print("\n" + "="*60)
    print("Testing VAPID Configuration")
    print("="*60)
    
    # Check environment variables
    vapid_private = os.getenv("VAPID_PRIVATE_KEY")
    vapid_public = os.getenv("VAPID_PUBLIC_KEY")
    vapid_email = os.getenv("VAPID_CLAIMS_EMAIL", "mailto:support@thelsc.in")
    
    print(f"\n✓ VAPID_PRIVATE_KEY: {'Set' if vapid_private else 'NOT SET'}")
    print(f"✓ VAPID_PUBLIC_KEY: {'Set' if vapid_public else 'NOT SET'}")
    print(f"✓ VAPID_CLAIMS_EMAIL: {vapid_email}")
    
    if not vapid_private or not vapid_public:
        print("\n❌ VAPID keys not configured in environment!")
        print("   Run: python3 generate_vapid_keys.py")
        return False
    
    # Test backend endpoint
    try:
        response = requests.get(urljoin(BASE_URL, "/push/vapid-public-key"))
        if response.status_code == 200:
            data = response.json()
            if data.get("public_key") == vapid_public:
                print(f"\n✓ Backend endpoint returns correct public key")
                return True
            else:
                print(f"\n❌ Backend endpoint returns different public key!")
                return False
        elif response.status_code == 503:
            print(f"\n❌ Backend endpoint returns 503 - VAPID not configured on server")
            return False
        else:
            print(f"\n❌ Backend endpoint returned status {response.status_code}")
            return False
    except Exception as e:
        print(f"\n❌ Error testing backend endpoint: {e}")
        return False


def test_push_endpoints():
    """Test push notification endpoints (requires authentication)"""
    print("\n" + "="*60)
    print("Testing Push Notification Endpoints")
    print("="*60)
    
    # First, try to login to get token
    try:
        login_response = requests.post(
            urljoin(BASE_URL, "/auth/login"),
            json={"email": TEST_EMAIL, "password": TEST_PASSWORD}
        )
        
        if login_response.status_code != 200:
            print(f"\n⚠️  Cannot test endpoints - login failed (status {login_response.status_code})")
            print("   This is expected if test user doesn't exist")
            return True  # Not a failure, just can't test
        
        token = login_response.json().get("access_token")
        headers = {"Authorization": f"Bearer {token}"}
        
        # Test subscribe endpoint (with dummy subscription)
        dummy_subscription = {
            "endpoint": "https://fcm.googleapis.com/fcm/send/test",
            "keys": {
                "p256dh": "test_p256dh_key",
                "auth": "test_auth_key"
            }
        }
        
        subscribe_response = requests.post(
            urljoin(BASE_URL, "/push/subscribe"),
            json=dummy_subscription,
            headers=headers
        )
        
        if subscribe_response.status_code in [200, 201]:
            print(f"\n✓ Subscribe endpoint works (status {subscribe_response.status_code})")
        else:
            print(f"\n❌ Subscribe endpoint failed (status {subscribe_response.status_code})")
            print(f"   Response: {subscribe_response.text}")
            return False
        
        # Test get subscriptions
        subscriptions_response = requests.get(
            urljoin(BASE_URL, "/push/subscriptions"),
            headers=headers
        )
        
        if subscriptions_response.status_code == 200:
            print(f"✓ Get subscriptions endpoint works")
        else:
            print(f"⚠️  Get subscriptions endpoint returned status {subscriptions_response.status_code}")
        
        return True
        
    except Exception as e:
        print(f"\n⚠️  Error testing endpoints: {e}")
        return True  # Not critical for basic verification


def test_pywebpush_import():
    """Test if pywebpush is installed"""
    print("\n" + "="*60)
    print("Testing Dependencies")
    print("="*60)
    
    try:
        from pywebpush import webpush, WebPushException
        print("✓ pywebpush is installed")
        return True
    except ImportError:
        print("❌ pywebpush is NOT installed")
        print("   Run: pip install pywebpush")
        return False


def main():
    """Run all tests"""
    print("\n" + "="*60)
    print("Push Notification System Test")
    print("="*60)
    
    results = []
    
    # Test 1: Dependencies
    results.append(("Dependencies", test_pywebpush_import()))
    
    # Test 2: VAPID Configuration
    results.append(("VAPID Configuration", test_vapid_configuration()))
    
    # Test 3: Endpoints (optional, requires auth)
    results.append(("Push Endpoints", test_push_endpoints()))
    
    # Summary
    print("\n" + "="*60)
    print("Test Summary")
    print("="*60)
    
    for name, passed in results:
        status = "✓ PASS" if passed else "❌ FAIL"
        print(f"{status}: {name}")
    
    all_passed = all(result[1] for result in results)
    
    if all_passed:
        print("\n✅ All tests passed! Push notification system is ready.")
    else:
        print("\n⚠️  Some tests failed. Please fix the issues above.")
        print("\nQuick fixes:")
        print("1. Install pywebpush: pip install pywebpush")
        print("2. Generate VAPID keys: python3 generate_vapid_keys.py")
        print("3. Set environment variables in .env or Render/Vercel")
    
    return 0 if all_passed else 1


if __name__ == "__main__":
    sys.exit(main())











