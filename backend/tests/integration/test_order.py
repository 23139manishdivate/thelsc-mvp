import requests
import json

BASE_URL = "http://localhost:8000"

def test_order_flow():
    # 1. Login/Register Customer
    print("Logging in as customer...")
    login_data = {"phone": "9999999999"}
    response = requests.post(f"{BASE_URL}/auth/login", json=login_data)
    if response.status_code != 200:
        print(f"Login failed: {response.text}")
        return
    
    token = response.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}
    print("Login successful.")

    # 2. Get Vendors
    print("Fetching vendors...")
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

    # 3. Get Menu
    print("Fetching menu...")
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

    # 4. Place Order
    print("Placing order...")
    order_data = {
        "vendor_id": vendor_id,
        "meal_type": "lunch",
        "items": [
            {
                "menu_item_id": menu_item_id,
                "quantity": 2
            }
        ]
    }
    print(f"Sending payload: {json.dumps(order_data, indent=2)}")
    
    response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=headers)
    print(f"Status Code: {response.status_code}")
    print(f"Response: {response.text}")

if __name__ == "__main__":
    test_order_flow()
