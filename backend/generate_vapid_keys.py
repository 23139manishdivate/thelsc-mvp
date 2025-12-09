#!/usr/bin/env python3
"""
Generate VAPID keys for push notifications
Uses cryptography library to generate proper VAPID keys
"""
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives import serialization
import base64
import json

def generate_vapid_keys():
    """Generate VAPID public and private keys in the correct format"""
    # Generate EC key pair (P-256 curve for VAPID)
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = private_key.public_key()
    
    # Serialize private key to PEM format
    private_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption()
    )
    
    # Serialize public key to uncompressed point format (65 bytes: 0x04 + 64 bytes)
    public_bytes = public_key.public_bytes(
        encoding=serialization.Encoding.X962,
        format=serialization.PublicFormat.UncompressedPoint
    )
    
    # Convert to base64url (VAPID format)
    # Remove the 0x04 prefix (first byte) for VAPID public key
    public_key_vapid = base64.urlsafe_b64encode(public_bytes[1:]).decode('utf-8').rstrip('=')
    
    # Private key in PEM format (pywebpush expects PEM)
    private_key_pem = private_pem.decode('utf-8')
    
    print("\n" + "="*60)
    print("VAPID Keys Generated Successfully!")
    print("="*60)
    print(f"\nPublic Key (NEXT_PUBLIC_VAPID_PUBLIC_KEY):")
    print(public_key_vapid)
    print(f"\nPrivate Key (VAPID_PRIVATE_KEY):")
    print(private_key_pem)
    print("\n" + "="*60)
    print("\nIMPORTANT: Keep the private key SECRET!")
    print("Add these to your environment variables:")
    print("\nBackend (.env or Render):")
    print(f"  VAPID_PRIVATE_KEY={private_key_pem}")
    print(f"  VAPID_PUBLIC_KEY={public_key_vapid}")
    print(f"  VAPID_CLAIMS_EMAIL=mailto:support@thelsc.in")
    print("\nFrontend (.env.local or Vercel):")
    print(f"  NEXT_PUBLIC_VAPID_PUBLIC_KEY={public_key_vapid}")
    print("="*60 + "\n")
    
    return {
        'public_key': public_key_vapid,
        'private_key': private_key_pem
    }

if __name__ == "__main__":
    generate_vapid_keys()

