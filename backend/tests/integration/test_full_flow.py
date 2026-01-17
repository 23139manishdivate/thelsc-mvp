import requests
import json
import uuid

BASE_URL = "http://localhost:8000"

def test_full_flow():
    print("=== STARTING FULL FLOW TEST ===")
    
    # 1. Login/Register Customer
    print("\n1. Logging in as customer...")
    login_data = {"phone": "8888888888"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"Login failed: {response.text}")
        return
    
    token = response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print("Login successful.")

    # 2. Get Vendors
    print("\n2. Fetching vendors...")
    response = requests.get(f"{BASE_URL}/customer/vendors", headers=headers)
    if response.status_code != 200:
        print(f"Get vendors failed: {response.text}")
        return
    
    vendors = response.json()
    if not vendors:
        print("No vendors found. Cannot proceed.")
        return
    
    vendor = vendors[0]
    vendor_id = vendor["id"]
    print(f"Selected vendor: {vendor['business_name']} ({vendor_id})")

    # 3. Set Default Vendor
    print("\n3. Setting default vendor...")
    set_default_data = {"vendor_id": vendor_id}
    response = requests.post(f"{BASE_URL}/customer/set-default", json=set_default_data, headers=headers)
    if response.status_code != 200:
        print(f"Set default vendor failed: {response.text}")
    else:
        print("Set default vendor successful.")
        
    # 4. Get Default Vendor
    print("\n4. Verifying default vendor...")
    response = requests.get(f"{BASE_URL}/customer/default-vendor", headers=headers)
    if response.status_code == 200:
        default_vendor = response.json()
        if default_vendor and default_vendor["id"] == vendor_id:
            print("Default vendor verified.")
        else:
            print(f"Default vendor mismatch or not found: {default_vendor}")
    else:
        print(f"Get default vendor failed: {response.text}")

    # 5. Get Menu
    print("\n5. Fetching menu...")
    response = requests.get(f"{BASE_URL}/customer/menu/{vendor_id}", headers=headers)
    if response.status_code != 200:
        print(f"Get menu failed: {response.text}")
        return
    
    menu = response.json()
    if not menu:
        print("No menu items found. Cannot proceed.")
        return
    
    menu_item = menu[0]
    menu_item_id = menu_item["id"]
    print(f"Selected menu item: {menu_item['item_name']} ({menu_item_id})")

    # 6. Place Order
    print("\n6. Placing order...")
    order_data = {
        "vendor_id": vendor_id,
        "meal_type": "lunch",
        "items": [
            {
                "menu_item_id": menu_item_id,
                "quantity": 1
            }
        ]
    }
    response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=headers)
    if response.status_code != 200:
        print(f"Place order failed: {response.text}")
        return
    
    order = response.json()
    order_id = order["id"]
    print(f"Order placed successfully. Order ID: {order_id}")

    # 7. Get My Orders
    print("\n7. Fetching my orders...")
    response = requests.get(f"{BASE_URL}/customer/orders", headers=headers)
    if response.status_code != 200:
        print(f"Get orders failed: {response.text}")
    else:
        orders = response.json()
        found = any(o["id"] == order_id for o in orders)
        if found:
            print("Order found in history.")
        else:
            print("Order NOT found in history!")

    # 8. Get Billing
    print("\n8. Fetching billing...")
    response = requests.get(f"{BASE_URL}/customer/billing", headers=headers)
    if response.status_code != 200:
        print(f"Get billing failed: {response.text}")
    else:
        billing = response.json()
        print(f"Total Due: {billing['total_due']}")
        print(f"Order Count: {billing['order_count']}")
        found = any(o["id"] == order_id for o in billing["orders"])
        if found:
            print("Order found in billing.")
        else:
            print("Order NOT found in billing!")

    print("\n=== TEST COMPLETE ===")

if __name__ == "__main__":
    test_full_flow()
