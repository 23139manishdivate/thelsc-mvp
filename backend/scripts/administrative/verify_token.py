import jwt
from app.config import SECRET_KEY, ALGORITHM

def verify_token():
    try:
        with open("token.txt", "r") as f:
            token = f.read().strip()
        
        print(f"Verifying token: {token[:20]}...")
        print(f"Using SECRET_KEY: {SECRET_KEY}")
        print(f"Using ALGORITHM: {ALGORITHM}")
        
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        print("Token is VALID")
        print(f"Payload: {payload}")
        
    except Exception as e:
        print(f"Token is INVALID: {e}")

if __name__ == "__main__":
    verify_token()
