import requests
import json
import uuid
from datetime import datetime, timezone, timedelta

BASE_URL = "http://localhost:8000"

# Indian Standard Time is UTC+5:30
IST = timezone(timedelta(hours=5, minutes=30))

def get_ist_now():
    """Get current datetime in IST timezone."""
    return datetime.now(IST)

def generate_random_phone():
    return str(uuid.uuid4().int)[:10]

def generate_random_email():
    return f"{uuid.uuid4().hex[:8]}@example.com"

def test_cutoff_time_validation():
    print("=== TESTING CUTOFF TIME VALIDATION ===\n", flush=True)
    
    current_time = get_ist_now()
    current_time_str = current_time.strftime('%H:%M')
    print(f"Current IST Time: {current_time_str}\n", flush=True)
    
    # 1. Register & Login Vendor
    print("1. Setting up Vendor...", flush=True)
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
        print(f"❌ Vendor registration failed: {response.text}", flush=True)
        return
    
    login_data = {"email": vendor_email, "password": "password123"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"❌ Vendor login failed: {response.text}", flush=True)
        return
    vendor_token = response.json()["access_token"]
    vendor_headers = {"Authorization": f"Bearer {vendor_token}"}
    
    # Create Vendor Profile with specific cutoff times
    # For testing: lunch cutoff at 14:00 (2 PM), dinner cutoff at 20:00 (8 PM)
    profile_data = {
        "business_name": "Test Kitchen",
        "address": "123 Vendor St",
        "service_areas": ["Downtown"],
        "lunch_cutoff_time": "14:00",
        "dinner_cutoff_time": "20:00"
    }
    requests.post(f"{BASE_URL}/vendor/profile", json=profile_data, headers=vendor_headers)
    
    response = requests.get(f"{BASE_URL}/vendor/profile", headers=vendor_headers)
    vendor_id = response.json()["id"]
    print(f"✓ Vendor created with lunch_cutoff_time=14:00, dinner_cutoff_time=20:00", flush=True)
    
    # Add Menu Item
    menu_item_data = {
        "item_name": "Test Thali",
        "price": 100,
        "description": "Delicious thali",
        "is_available": True
    }
    response = requests.post(f"{BASE_URL}/vendor/menu", json=menu_item_data, headers=vendor_headers)
    menu_item_id = response.json()["id"]
    print(f"✓ Menu item added\n", flush=True)

    # 2. Register & Login Customer
    print("2. Setting up Customer...", flush=True)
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
        print(f"❌ Customer registration failed: {response.text}", flush=True)
        return

    login_data = {"email": customer_email, "password": "password123"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"❌ Customer login failed: {response.text}", flush=True)
        return
    customer_token = response.json()["access_token"]
    customer_headers = {"Authorization": f"Bearer {customer_token}"}
    
    profile_data = {"current_address": "456 Customer Ave"}
    requests.post(f"{BASE_URL}/customer/profile", json=profile_data, headers=customer_headers)
    print(f"✓ Customer created\n", flush=True)

    # 3. Test Order Placement
    print("3. Testing Order Placement with Cutoff Times...\n", flush=True)
    
    # Determine which test to run based on current time
    current_hour = current_time.hour
    current_minute = current_time.minute
    
    # Test Lunch Order
    print(f"TEST A: Lunch Order (cutoff at 14:00)", flush=True)
    order_data = {
        "vendor_id": vendor_id,
        "meal_type": "lunch",
        "delivery_address": "456 Customer Ave",
        "items": [{"menu_item_id": menu_item_id, "quantity": 1}]
    }
    response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=customer_headers)
    
    if current_hour < 14 or (current_hour == 14 and current_minute == 0):
        # Should succeed
        if response.status_code == 200:
            print(f"✓ PASS: Lunch order accepted (current time {current_time_str} is before 14:00)", flush=True)
        else:
            print(f"❌ FAIL: Lunch order rejected but should be accepted. Response: {response.text}", flush=True)
    else:
        # Should fail
        if response.status_code == 400:
            error_detail = response.json().get("detail", "")
            if "must be placed before 14:00" in error_detail:
                print(f"✓ PASS: Lunch order correctly rejected (current time {current_time_str} is after 14:00)", flush=True)
                print(f"  Error message: {error_detail}", flush=True)
            else:
                print(f"❌ FAIL: Wrong error message. Got: {error_detail}", flush=True)
        else:
            print(f"❌ FAIL: Lunch order should be rejected but got status {response.status_code}", flush=True)
    
    print()
    
    # Test Dinner Order
    print(f"TEST B: Dinner Order (cutoff at 20:00)", flush=True)
    order_data = {
        "vendor_id": vendor_id,
        "meal_type": "dinner",
        "delivery_address": "456 Customer Ave",
        "items": [{"menu_item_id": menu_item_id, "quantity": 1}]
    }
    response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=customer_headers)
    
    if current_hour < 20 or (current_hour == 20 and current_minute == 0):
        # Should succeed
        if response.status_code == 200:
            print(f"✓ PASS: Dinner order accepted (current time {current_time_str} is before 20:00)", flush=True)
            order_id = response.json()["id"]
            print(f"  Order ID: {order_id}", flush=True)
        else:
            print(f"❌ FAIL: Dinner order rejected but should be accepted. Response: {response.text}", flush=True)
    else:
        # Should fail
        if response.status_code == 400:
            error_detail = response.json().get("detail", "")
            if "must be placed before 20:00" in error_detail:
                print(f"✓ PASS: Dinner order correctly rejected (current time {current_time_str} is after 20:00)", flush=True)
                print(f"  Error message: {error_detail}", flush=True)
            else:
                print(f"❌ FAIL: Wrong error message. Got: {error_detail}", flush=True)
        else:
            print(f"❌ FAIL: Dinner order should be rejected but got status {response.status_code}", flush=True)
    
    print("\n=== TEST COMPLETE ===", flush=True)

if __name__ == "__main__":
    test_cutoff_time_validation()
