import requests
import json
import uuid
import time
import sys

BASE_URL = "http://localhost:8000"

def generate_random_phone():
    return str(uuid.uuid4().int)[:10]

def generate_random_email():
    return f"{uuid.uuid4().hex[:8]}@example.com"

def test_notification_flow():
    print("=== STARTING NOTIFICATION FLOW TEST ===", flush=True)
    
    # 1. Register & Login Vendor
    print("\n1. Registering Vendor...", flush=True)
    vendor_phone = generate_random_phone()
    vendor_email = generate_random_email()
    vendor_data = {
        "phone": vendor_phone,
        "email": vendor_email,
        "password": "password123",
        "role": "vendor",
        "name": "Test Vendor"
    }
    response = requests.post(f"{BASE_URL}/auth/register", json=vendor_data)
    if response.status_code != 200:
        print(f"Vendor registration failed: {response.text}", flush=True)
        sys.exit(1)
    
    print("Logging in Vendor...", flush=True)
    login_data = {"email": vendor_email, "password": "password123"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"Vendor login failed: {response.text}", flush=True)
        sys.exit(1)
    vendor_token = response.json()["access_token"]
    vendor_headers = {"Authorization": f"Bearer {vendor_token}"}
    
    # Create Vendor Profile
    print("Creating Vendor Profile...", flush=True)
    profile_data = {
        "business_name": "Test Kitchen",
        "address": "123 Vendor St",
        "service_areas": ["Downtown"],
        "lunch_cutoff_time": "12:00",
        "dinner_cutoff_time": "20:00"
    }
    requests.post(f"{BASE_URL}/vendor/profile", json=profile_data, headers=vendor_headers)
    
    # Get Vendor ID
    response = requests.get(f"{BASE_URL}/vendor/profile", headers=vendor_headers)
    vendor_id = response.json()["id"]
    print(f"Vendor ID: {vendor_id}", flush=True)

    # Add Menu Item
    print("Adding Menu Item...", flush=True)
    menu_item_data = {
        "item_name": "Test Thali",
        "price": 100,
        "description": "Delicious thali",
        "is_available": True
    }
    response = requests.post(f"{BASE_URL}/vendor/menu", json=menu_item_data, headers=vendor_headers)
    menu_item_id = response.json()["id"]

    # 2. Register & Login Customer
    print("\n2. Registering Customer...", flush=True)
    customer_phone = generate_random_phone()
    customer_email = generate_random_email()
    customer_data = {
        "phone": customer_phone,
        "email": customer_email,
        "password": "password123",
        "role": "customer",
        "name": "Test Customer"
    }
    response = requests.post(f"{BASE_URL}/auth/register", json=customer_data)
    if response.status_code != 200:
        print(f"Customer registration failed: {response.text}", flush=True)
        sys.exit(1)

    print("Logging in Customer...", flush=True)
    login_data = {"email": customer_email, "password": "password123"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"Customer login failed: {response.text}", flush=True)
        sys.exit(1)
    customer_token = response.json()["access_token"]
    customer_headers = {"Authorization": f"Bearer {customer_token}"}
    
    # Create Customer Profile
    print("Creating Customer Profile...", flush=True)
    profile_data = {"current_address": "456 Customer Ave"}
    requests.post(f"{BASE_URL}/customer/profile", json=profile_data, headers=customer_headers)

    # 3. Customer Places Order
    print("\n3. Placing Order...", flush=True)
    order_data = {
        "vendor_id": vendor_id,
        "meal_type": "dinner",
        "delivery_address": "456 Customer Ave",
        "items": [{"menu_item_id": menu_item_id, "quantity": 1}]
    }
    response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=customer_headers)
    if response.status_code != 200:
        print(f"Place order failed: {response.text}", flush=True)
        sys.exit(1)
    order_id = response.json()["id"]
    print(f"Order placed. ID: {order_id}", flush=True)

    # 4. Check Vendor Notifications
    print("\n4. Checking Vendor Notifications...", flush=True)
    time.sleep(1) # Give DB a moment
    response = requests.get(f"{BASE_URL}/notifications/", headers=vendor_headers)
    notifications = response.json()
    if notifications:
        message = notifications[0]['message'].lower()
        if "new" in message and "order" in message:
            print("PASS: Vendor received order notification.", flush=True)
        else:
            print(f"FAIL: Notification message mismatch. Got: {notifications[0]['message']}", flush=True)
            sys.exit(1)
    else:
        print("FAIL: No notifications for vendor.", flush=True)
        sys.exit(1)

    # 5. Vendor Updates Order Status
    print("\n5. Vendor Updates Order Status...", flush=True)
    update_data = {"status": "accepted"}
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order_id}", json=update_data, headers=vendor_headers)
    if response.status_code != 200:
        print(f"Update status failed: {response.text}", flush=True)
        sys.exit(1)
    print("Order status updated to 'accepted'.", flush=True)

    # 6. Check Customer Notifications
    print("\n6. Checking Customer Notifications...", flush=True)
    time.sleep(1)
    response = requests.get(f"{BASE_URL}/notifications/", headers=customer_headers)
    notifications = response.json()
    if notifications:
        if "accepted" in notifications[0]['message']:
            print("PASS: Customer received status update notification.", flush=True)
        else:
            print(f"FAIL: Notification message mismatch. Got: {notifications[0]['message']}", flush=True)
            sys.exit(1)
    else:
        print("FAIL: No notifications for customer.", flush=True)
        sys.exit(1)

    print("\n=== TEST COMPLETE: SUCCESS ===", flush=True)

if __name__ == "__main__":
    test_notification_flow()
