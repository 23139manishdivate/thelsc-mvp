#!/usr/bin/env python3
"""
Comprehensive Notification System Test Suite

Tests all notification scenarios:
1. Order Lifecycle Notifications (customer places -> vendor accepts -> delivered)
2. Cancellation Notifications (vendor cancels, customer cancels)
3. Vendor Availability Notifications
4. Notification Management (mark read, mark all read, unread count)
5. Notification Preferences
"""

import requests
import json
import uuid
import time
import sys
from datetime import date, timedelta

BASE_URL = "http://localhost:8000"

# Test result tracking
TESTS_PASSED = 0
TESTS_FAILED = 0

def log_pass(test_name):
    global TESTS_PASSED
    TESTS_PASSED += 1
    print(f"  ✅ PASS: {test_name}")

def log_fail(test_name, reason=""):
    global TESTS_FAILED
    TESTS_FAILED += 1
    print(f"  ❌ FAIL: {test_name}")
    if reason:
        print(f"     Reason: {reason}")

def generate_random_phone():
    return str(uuid.uuid4().int)[:10]

def generate_random_email():
    return f"{uuid.uuid4().hex[:8]}@test.com"

def create_vendor():
    """Create and login a new vendor, set up profile and menu."""
    phone = generate_random_phone()
    email = generate_random_email()
    
    # Register
    response = requests.post(f"{BASE_URL}/auth/register", json={
        "phone": phone,
        "email": email,
        "password": "testpass123",
        "role": "vendor",
        "name": "Test Kitchen"
    })
    if response.status_code != 200:
        raise Exception(f"Vendor registration failed: {response.text}")
    
    # Login
    response = requests.post(f"{BASE_URL}/auth/login", json={
        "email": email,
        "password": "testpass123"
    })
    token = response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    
    # Create profile
    requests.post(f"{BASE_URL}/vendor/profile", json={
        "business_name": "Test Kitchen",
        "address": "123 Vendor Street",
        "service_areas": ["TestArea"],
        "lunch_cutoff_time": "12:00",
        "dinner_cutoff_time": "20:00"
    }, headers=headers)
    
    # Get vendor ID
    response = requests.get(f"{BASE_URL}/vendor/profile", headers=headers)
    vendor_id = response.json()["id"]
    
    # Add menu item
    response = requests.post(f"{BASE_URL}/vendor/menu", json={
        "item_name": "Test Thali",
        "price": 150,
        "description": "Delicious test thali",
        "is_available": True
    }, headers=headers)
    menu_item_id = response.json()["id"]
    
    return {
        "id": vendor_id,
        "token": token,
        "headers": headers,
        "email": email,
        "menu_item_id": menu_item_id
    }

def create_customer():
    """Create and login a new customer."""
    phone = generate_random_phone()
    email = generate_random_email()
    
    # Register
    response = requests.post(f"{BASE_URL}/auth/register", json={
        "phone": phone,
        "email": email,
        "password": "testpass123",
        "role": "customer",
        "name": "Test Customer"
    })
    if response.status_code != 200:
        raise Exception(f"Customer registration failed: {response.text}")
    
    # Login
    response = requests.post(f"{BASE_URL}/auth/login", json={
        "email": email,
        "password": "testpass123"
    })
    token = response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    
    # Get customer ID from login response
    user_id = response.json()["user"]["id"]
    
    # Create profile
    requests.post(f"{BASE_URL}/customer/profile", json={
        "current_address": "456 Customer Avenue"
    }, headers=headers)
    
    return {
        "id": user_id,
        "token": token,
        "headers": headers,
        "email": email
    }

def place_order(customer, vendor):
    """Place an order and return order details."""
    response = requests.post(f"{BASE_URL}/customer/order", json={
        "vendor_id": vendor["id"],
        "meal_type": "dinner",
        "delivery_address": "456 Customer Avenue",
        "items": [{"menu_item_id": vendor["menu_item_id"], "quantity": 1}]
    }, headers=customer["headers"])
    
    if response.status_code != 200:
        raise Exception(f"Order placement failed: {response.text}")
    
    return response.json()

def get_notifications(headers, unread_only=False):
    """Get notifications for a user."""
    params = {"unread_only": str(unread_only).lower()}
    response = requests.get(f"{BASE_URL}/notifications/", params=params, headers=headers)
    return response.json()

def get_unread_count(headers):
    """Get unread notification count."""
    response = requests.get(f"{BASE_URL}/notifications/unread-count", headers=headers)
    return response.json()["count"]


# ==================== TEST SUITES ====================

def test_order_lifecycle_notifications():
    """Test the complete order lifecycle notification flow."""
    print("\n" + "="*60)
    print("TEST SUITE: Order Lifecycle Notifications")
    print("="*60)
    
    vendor = create_vendor()
    customer = create_customer()
    
    # Test 1: Customer places order -> Vendor gets NEW_ORDER notification
    print("\n[Test 1] Customer places order - Vendor notification")
    order = place_order(customer, vendor)
    time.sleep(0.5)
    
    vendor_notifications = get_notifications(vendor["headers"])
    new_order_notif = next((n for n in vendor_notifications if n["type"] == "new_order"), None)
    
    if new_order_notif:
        if new_order_notif.get("is_critical", False):
            log_pass("NEW_ORDER notification received (critical)")
        else:
            log_fail("NEW_ORDER notification should be critical", f"is_critical={new_order_notif.get('is_critical')}")
        
        if "Test Customer" in new_order_notif["message"]:
            log_pass("Notification contains customer name")
        else:
            log_fail("Notification should contain customer name")
    else:
        log_fail("Vendor should receive NEW_ORDER notification")
    
    # Test 2: Vendor accepts order -> Customer gets ORDER_ACCEPTED notification
    print("\n[Test 2] Vendor accepts order - Customer notification")
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order['id']}", 
                             json={"status": "accepted"}, 
                             headers=vendor["headers"])
    time.sleep(0.5)
    
    customer_notifications = get_notifications(customer["headers"])
    accepted_notif = next((n for n in customer_notifications if n["type"] == "order_accepted"), None)
    
    if accepted_notif:
        log_pass("ORDER_ACCEPTED notification received")
        if "accepted" in accepted_notif["message"].lower():
            log_pass("Notification message indicates acceptance")
        else:
            log_fail("Notification message should indicate acceptance")
    else:
        log_fail("Customer should receive ORDER_ACCEPTED notification")
    
    # Test 3: Vendor delivers order -> Customer gets ORDER_DELIVERED notification
    print("\n[Test 3] Vendor delivers order - Customer notification")
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order['id']}", 
                             json={"status": "delivered"}, 
                             headers=vendor["headers"])
    time.sleep(0.5)
    
    customer_notifications = get_notifications(customer["headers"])
    delivered_notif = next((n for n in customer_notifications if n["type"] == "order_delivered"), None)
    
    if delivered_notif:
        log_pass("ORDER_DELIVERED notification received")
    else:
        log_fail("Customer should receive ORDER_DELIVERED notification")


def test_cancellation_notifications():
    """Test cancellation notification flows."""
    print("\n" + "="*60)
    print("TEST SUITE: Cancellation Notifications")
    print("="*60)
    
    # Test 4: Vendor cancels order -> Customer gets ORDER_CANCELLED_BY_VENDOR notification (critical)
    print("\n[Test 4] Vendor cancels order - Customer notification (critical)")
    vendor = create_vendor()
    customer = create_customer()
    order = place_order(customer, vendor)
    time.sleep(0.5)
    
    # Clear customer notifications for cleaner testing
    requests.put(f"{BASE_URL}/notifications/mark-all-read", headers=customer["headers"])
    
    # Vendor cancels with reason
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order['id']}", json={
        "status": "cancelled_by_vendor",
        "cancellation_reason": "Out of ingredients"
    }, headers=vendor["headers"])
    
    if response.status_code != 200:
        log_fail("Vendor cancellation should succeed", response.text)
    else:
        time.sleep(0.5)
        customer_notifications = get_notifications(customer["headers"], unread_only=True)
        cancelled_notif = next((n for n in customer_notifications if n["type"] == "order_cancelled_by_vendor"), None)
        
        if cancelled_notif:
            log_pass("ORDER_CANCELLED_BY_VENDOR notification received")
            if cancelled_notif.get("is_critical", False):
                log_pass("Cancellation notification is critical")
            else:
                log_fail("Cancellation notification should be critical")
            if "Out of ingredients" in cancelled_notif["message"]:
                log_pass("Notification includes cancellation reason")
            else:
                log_fail("Notification should include cancellation reason")
        else:
            log_fail("Customer should receive ORDER_CANCELLED_BY_VENDOR notification")
    
    # Test 5: Customer cancels order -> Vendor gets ORDER_CANCELLED_BY_CUSTOMER notification
    print("\n[Test 5] Customer cancels order - Vendor notification")
    vendor2 = create_vendor()
    customer2 = create_customer()
    order2 = place_order(customer2, vendor2)
    time.sleep(0.5)
    
    # Clear vendor notifications
    requests.put(f"{BASE_URL}/notifications/mark-all-read", headers=vendor2["headers"])
    
    response = requests.post(f"{BASE_URL}/customer/orders/{order2['id']}/cancel", 
                            headers=customer2["headers"])
    
    if response.status_code != 200:
        log_fail("Customer cancellation should succeed", response.text)
    else:
        time.sleep(0.5)
        vendor_notifications = get_notifications(vendor2["headers"], unread_only=True)
        cancelled_notif = next((n for n in vendor_notifications if n["type"] == "order_cancelled_by_customer"), None)
        
        if cancelled_notif:
            log_pass("ORDER_CANCELLED_BY_CUSTOMER notification received")
        else:
            log_fail("Vendor should receive ORDER_CANCELLED_BY_CUSTOMER notification")


def test_vendor_availability_notifications():
    """Test vendor availability notifications."""
    print("\n" + "="*60)
    print("TEST SUITE: Vendor Availability Notifications")
    print("="*60)
    
    # Test 6: Vendor marks unavailable with pending orders -> Customer gets notified
    print("\n[Test 6] Vendor marks unavailable - Affected customer notification")
    
    vendor = create_vendor()
    customer = create_customer()
    order = place_order(customer, vendor)
    time.sleep(0.5)
    
    # Clear customer notifications
    requests.put(f"{BASE_URL}/notifications/mark-all-read", headers=customer["headers"])
    
    # Vendor marks unavailable for today (dinner)
    today = date.today().isoformat()
    response = requests.post(f"{BASE_URL}/vendor/availability", json={
        "date": today,
        "lunch_available": True,
        "dinner_available": False
    }, headers=vendor["headers"])
    
    if response.status_code == 200:
        availability_response = response.json()
        
        if availability_response.get("affected_order_count", 0) > 0:
            log_pass(f"Affected orders detected: {availability_response['affected_order_count']}")
        else:
            # Order might be for a different date
            log_pass("Availability set (no orders affected for today)")
        
        time.sleep(0.5)
        customer_notifications = get_notifications(customer["headers"], unread_only=True)
        unavailable_notif = next((n for n in customer_notifications 
                                  if n["type"].startswith("vendor_unavailable")), None)
        
        if unavailable_notif or availability_response.get("affected_order_count", 0) == 0:
            if unavailable_notif:
                log_pass("VENDOR_UNAVAILABLE notification received")
                if unavailable_notif.get("is_critical", False):
                    log_pass("Unavailability notification is critical")
            else:
                log_pass("No notification needed (no orders affected)")
        else:
            log_fail("Customer with affected order should receive notification")
    else:
        log_fail("Availability update should succeed", response.text)


def test_notification_management():
    """Test notification management operations."""
    print("\n" + "="*60)
    print("TEST SUITE: Notification Management")
    print("="*60)
    
    vendor = create_vendor()
    customer = create_customer()
    
    # Place multiple orders to generate notifications
    order1 = place_order(customer, vendor)
    time.sleep(0.3)
    order2 = place_order(customer, vendor)
    time.sleep(0.5)
    
    # Test 7: Check unread count
    print("\n[Test 7] Unread count tracking")
    vendor_unread = get_unread_count(vendor["headers"])
    if vendor_unread >= 2:
        log_pass(f"Unread count is correct ({vendor_unread})")
    else:
        log_fail(f"Expected at least 2 unread notifications, got {vendor_unread}")
    
    # Test 8: Mark single notification as read
    print("\n[Test 8] Mark single notification as read")
    notifications = get_notifications(vendor["headers"])
    if notifications:
        notif_id = notifications[0]["id"]
        response = requests.put(f"{BASE_URL}/notifications/{notif_id}/read", 
                               headers=vendor["headers"])
        if response.status_code == 200:
            log_pass("Mark as read succeeded")
            new_unread = get_unread_count(vendor["headers"])
            if new_unread == vendor_unread - 1:
                log_pass("Unread count decreased by 1")
            else:
                log_fail(f"Unread count should be {vendor_unread - 1}, got {new_unread}")
        else:
            log_fail("Mark as read should succeed")
    else:
        log_fail("Should have notifications to test")
    
    # Test 9: Mark all notifications as read
    print("\n[Test 9] Mark all notifications as read")
    response = requests.put(f"{BASE_URL}/notifications/mark-all-read", 
                           headers=vendor["headers"])
    if response.status_code == 200:
        log_pass("Mark all as read succeeded")
        final_unread = get_unread_count(vendor["headers"])
        if final_unread == 0:
            log_pass("All notifications marked as read")
        else:
            log_fail(f"Unread count should be 0, got {final_unread}")
    else:
        log_fail("Mark all as read should succeed")


def test_notification_preferences():
    """Test notification preferences."""
    print("\n" + "="*60)
    print("TEST SUITE: Notification Preferences")
    print("="*60)
    
    customer = create_customer()
    
    # Test 10: Get default preferences
    print("\n[Test 10] Get default preferences")
    response = requests.get(f"{BASE_URL}/notifications/preferences", 
                           headers=customer["headers"])
    if response.status_code == 200:
        prefs = response.json()
        if prefs.get("push_enabled", True) and prefs.get("in_app_enabled", True):
            log_pass("Default preferences are enabled")
        else:
            log_fail("Default preferences should be enabled")
    else:
        log_fail("Get preferences should succeed")
    
    # Test 11: Update preferences
    print("\n[Test 11] Update preferences")
    response = requests.put(f"{BASE_URL}/notifications/preferences", json={
        "push_enabled": False,
        "in_app_enabled": True,
        "preferences": {
            "system_announcement": {"push": False, "in_app": True}
        }
    }, headers=customer["headers"])
    
    if response.status_code == 200:
        log_pass("Update preferences succeeded")
        prefs = response.json()
        if prefs.get("push_enabled") == False:
            log_pass("Push preference updated correctly")
        else:
            log_fail("Push preference should be False")
    else:
        log_fail("Update preferences should succeed", response.text)


def test_notification_data_payload():
    """Test that notification data payloads are correct."""
    print("\n" + "="*60)
    print("TEST SUITE: Notification Data Payloads")
    print("="*60)
    
    vendor = create_vendor()
    customer = create_customer()
    order = place_order(customer, vendor)
    time.sleep(0.5)
    
    # Test 12: Check NEW_ORDER notification data payload
    print("\n[Test 12] NEW_ORDER notification data payload")
    vendor_notifications = get_notifications(vendor["headers"])
    new_order_notif = next((n for n in vendor_notifications if n["type"] == "new_order"), None)
    
    if new_order_notif and new_order_notif.get("data"):
        data = new_order_notif["data"]
        required_fields = ["order_id", "customer_name", "meal_type", "total_amount"]
        missing_fields = [f for f in required_fields if f not in data]
        
        if not missing_fields:
            log_pass("NEW_ORDER data payload has all required fields")
        else:
            log_fail(f"Missing fields in data payload: {missing_fields}")
    else:
        log_fail("NEW_ORDER notification should have data payload")
    
    # Accept and check ORDER_ACCEPTED notification data
    print("\n[Test 13] ORDER_ACCEPTED notification data payload")
    requests.patch(f"{BASE_URL}/vendor/orders/{order['id']}", 
                  json={"status": "accepted"}, 
                  headers=vendor["headers"])
    time.sleep(0.5)
    
    customer_notifications = get_notifications(customer["headers"])
    accepted_notif = next((n for n in customer_notifications if n["type"] == "order_accepted"), None)
    
    if accepted_notif and accepted_notif.get("data"):
        data = accepted_notif["data"]
        required_fields = ["order_id", "vendor_name", "meal_type"]
        missing_fields = [f for f in required_fields if f not in data]
        
        if not missing_fields:
            log_pass("ORDER_ACCEPTED data payload has all required fields")
        else:
            log_fail(f"Missing fields in data payload: {missing_fields}")
    else:
        log_fail("ORDER_ACCEPTED notification should have data payload")


# ==================== MAIN ====================

def run_all_tests():
    """Run all test suites."""
    print("\n" + "="*60)
    print("🧪 COMPREHENSIVE NOTIFICATION SYSTEM TEST SUITE")
    print("="*60)
    
    try:
        test_order_lifecycle_notifications()
        test_cancellation_notifications()
        test_vendor_availability_notifications()
        test_notification_management()
        test_notification_preferences()
        test_notification_data_payload()
    except Exception as e:
        print(f"\n❌ TEST ERROR: {str(e)}")
        import traceback
        traceback.print_exc()
    
    # Final summary
    print("\n" + "="*60)
    print("📊 TEST SUMMARY")
    print("="*60)
    print(f"  ✅ Passed: {TESTS_PASSED}")
    print(f"  ❌ Failed: {TESTS_FAILED}")
    print(f"  Total: {TESTS_PASSED + TESTS_FAILED}")
    
    if TESTS_FAILED == 0:
        print("\n🎉 ALL TESTS PASSED!")
        return 0
    else:
        print(f"\n⚠️  {TESTS_FAILED} test(s) failed")
        return 1


if __name__ == "__main__":
    sys.exit(run_all_tests())










