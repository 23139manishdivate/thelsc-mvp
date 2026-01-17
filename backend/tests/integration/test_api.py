import requests
import json

BASE_URL = "http://localhost:8000"

# Colors for output
class Colors:
    GREEN = '\033[92m'
    BLUE = '\033[94m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    END = '\033[0m'

def print_test(name):
    print(f"\n{Colors.BLUE}{'='*60}{Colors.END}")
    print(f"{Colors.YELLOW}Testing: {name}{Colors.END}")
    print(f"{Colors.BLUE}{'='*60}{Colors.END}")

def print_response(response):
    print(f"Status: {response.status_code}")
    try:
        print(f"Response: {json.dumps(response.json(), indent=2)}")
    except:
        print(f"Response: {response.text}")

# Test 1: Check API Root
print_test("API Root")
response = requests.get(f"{BASE_URL}/")
print_response(response)

# Test 2: Register Vendor
print_test("Register Vendor")
vendor_data = {"phone": "9876543210"}
response = requests.post(f"{BASE_URL}/auth/register-vendor", json=vendor_data)
print_response(response)
vendor_token = response.json()["token"]
vendor_user_id = response.json()["user_id"]
print(f"\n{Colors.GREEN}Vendor Token: {vendor_token[:30]}...{Colors.END}")

# Test 3: Update Vendor Profile
print_test("Update Vendor Profile")
profile_data = {
    "business_name": "Rajdhani Tiffin Service",
    "address": "123 MG Road, Bangalore",
    "service_areas": ["560001", "560002", "560003"]
}
headers = {"Authorization": f"Bearer {vendor_token}"}
response = requests.post(f"{BASE_URL}/vendor/profile", json=profile_data, headers=headers)
print_response(response)

# Test 4: Add Menu Items
print_test("Add Menu Items")
menu_items = [
    {"item_name": "Veg Thali", "price": 120.00, "description": "Complete vegetarian meal with rice, dal, sabzi, roti", "is_available": True},
    {"item_name": "Special Thali", "price": 150.00, "description": "Premium vegetarian meal with special items", "is_available": True},
    {"item_name": "Mini Meal", "price": 80.00, "description": "Quick lunch option", "is_available": True}
]

menu_item_ids = []
for item in menu_items:
    response = requests.post(f"{BASE_URL}/vendor/menu", json=item, headers=headers)
    print(f"Added: {item['item_name']} - Status: {response.status_code}")
    if response.status_code == 200:
        menu_item_ids.append(response.json()["id"])

# Test 5: Get Vendor Menu
print_test("Get Vendor Menu")
response = requests.get(f"{BASE_URL}/vendor/menu", headers=headers)
print_response(response)

# Test 6: Customer Login
print_test("Customer Login")
customer_data = {"phone": "9123456789"}
response = requests.post(f"{BASE_URL}/auth/login", json=customer_data)
print_response(response)
customer_token = response.json()["token"]
customer_user_id = response.json()["user_id"]
print(f"\n{Colors.GREEN}Customer Token: {customer_token[:30]}...{Colors.END}")

# Test 7: Discover Vendors
print_test("Discover Vendors")
customer_headers = {"Authorization": f"Bearer {customer_token}"}
response = requests.get(f"{BASE_URL}/customer/vendors?area=560001", headers=customer_headers)
print_response(response)
vendor_id = response.json()[0]["id"] if response.json() else None

# Test 8: Set Default Vendor
print_test("Set Default Vendor")
default_vendor_data = {"vendor_id": vendor_id}
response = requests.post(f"{BASE_URL}/customer/set-default", json=default_vendor_data, headers=customer_headers)
print_response(response)

# Test 9: Get Vendor Menu (Customer)
print_test("Get Vendor Menu (Customer View)")
response = requests.get(f"{BASE_URL}/customer/menu/{vendor_id}", headers=customer_headers)
print_response(response)

# Test 10: Place Order
print_test("Place Order")
order_data = {
    "vendor_id": vendor_id,
    "meal_type": "lunch",
    "items": [
        {"menu_item_id": menu_item_ids[0], "quantity": 2},
        {"menu_item_id": menu_item_ids[1], "quantity": 1}
    ]
}
response = requests.post(f"{BASE_URL}/customer/order", json=order_data, headers=customer_headers)
print_response(response)
order_id = response.json()["id"] if response.status_code == 200 else None

# Test 11: Get Customer Orders
print_test("Get Customer Orders")
response = requests.get(f"{BASE_URL}/customer/orders", headers=customer_headers)
print_response(response)

# Test 12: Get Customer Billing
print_test("Get Customer Billing")
response = requests.get(f"{BASE_URL}/customer/billing", headers=customer_headers)
print_response(response)

# Test 13: Get Vendor Orders
print_test("Get Vendor Orders (Today)")
response = requests.get(f"{BASE_URL}/vendor/orders", headers=headers)
print_response(response)

# Test 14: Update Order Status
if order_id:
    print_test("Update Order Status to 'accepted'")
    status_update = {"status": "accepted"}
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order_id}", json=status_update, headers=headers)
    print_response(response)
    
    print_test("Update Order Status to 'delivered'")
    status_update = {"status": "delivered"}
    response = requests.patch(f"{BASE_URL}/vendor/orders/{order_id}", json=status_update, headers=headers)
    print_response(response)

# Test 15: Get Vendor Billing
print_test("Get Vendor Billing")
response = requests.get(f"{BASE_URL}/vendor/billing", headers=headers)
print_response(response)

print(f"\n{Colors.GREEN}{'='*60}{Colors.END}")
print(f"{Colors.GREEN}✅ All API tests completed!{Colors.END}")
print(f"{Colors.GREEN}{'='*60}{Colors.END}")
