import requests
import json

BASE_URL = "http://127.0.0.1:8000"

# You need a valid token to test this. 
# Since I cannot easily get a token without login, I will assume the user can test this manually or I can try to login if I had credentials.
# For now, I'll just check if the endpoint exists and returns 401 (Unauthorized), which means it's registered.

def test_notifications_endpoint():
    print("Testing GET /notifications/ ...")
    try:
        response = requests.get(f"{BASE_URL}/notifications/")
        if response.status_code == 401:
            print("PASS: Endpoint exists and requires auth.")
        else:
            print(f"FAIL: Unexpected status code {response.status_code}")
            print(response.text)
    except Exception as e:
        print(f"FAIL: Connection error: {e}")

if __name__ == "__main__":
    test_notifications_endpoint()
