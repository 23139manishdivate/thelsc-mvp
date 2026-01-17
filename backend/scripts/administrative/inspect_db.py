
import sqlite3
import pandas as pd

def inspect_db():
    try:
        conn = sqlite3.connect('tiffin.db')
        
        print("=== USERS ===")
        users = pd.read_sql_query("SELECT id, name, role, email FROM users", conn)
        print(users)
        
        print("\n=== VENDORS ===")
        vendors = pd.read_sql_query("SELECT id, user_id, business_name FROM vendors", conn)
        print(vendors)
        
        print("\n=== ORDERS ===")
        orders = pd.read_sql_query("SELECT id, customer_id, vendor_id, status, total_amount FROM orders", conn)
        print(orders)

        print("\n=== CUSTOMER PROFILES ===")
        profiles = pd.read_sql_query("SELECT user_id, default_vendor_id FROM customer_profiles", conn)
        print(profiles)
        
        conn.close()
    except Exception as e:
        print(f"Error: {e}")

if __name__ == "__main__":
    inspect_db()
