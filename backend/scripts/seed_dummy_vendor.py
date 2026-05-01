"""
Seed script for local WhatsApp testing.

Seeds:
  1. A vendor User + Vendor record with menu items and cutoff times
  2. A wa_vendor_profiles row linking a phone number to the vendor

Usage:
  $env:PYTHONPATH="."; python -m scripts.seed_dummy_vendor

After running, the vendor can message from the registered phone to test the vendor flow.
"""
import asyncio
import uuid
import sys

from sqlalchemy import select
from src.core.database import AsyncSessionLocal
from src.shared.models import Vendor, MenuItem, User
from src.modules.whatsapp.models import WhatsAppVendorProfile


VENDOR_PHONE = "917499169712"  # Change to a real second WA number for testing


async def seed():
    async with AsyncSessionLocal() as db:
        # ── Check if vendor already exists ──
        existing = await db.execute(select(User).where(User.email == "vendor_test@example.com"))
        if existing.scalar_one_or_none():
            print("Vendor user already exists. Checking for wa_vendor_profiles...")

            # Check if wa_vendor_profiles exists
            vendor_result = await db.execute(
                select(Vendor).where(Vendor.business_name == "The Heavenly Kitchen")
            )
            vendor = vendor_result.scalar_one_or_none()
            if vendor:
                # Ensure cutoff times are set
                if not vendor.lunch_cutoff_time:
                    vendor.lunch_cutoff_time = "23:59"
                    vendor.dinner_cutoff_time = "23:59"
                    print("Set cutoff times to 23:59 for testing")

                # Ensure wa_vendor_profiles row exists
                wa_profile_result = await db.execute(
                    select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.vendor_id == vendor.id)
                )
                wa_profile = wa_profile_result.scalar_one_or_none()
                if not wa_profile:
                    wa_profile = WhatsAppVendorProfile(
                        id=str(uuid.uuid4()),
                        vendor_id=vendor.id,
                        phone_number=VENDOR_PHONE,
                        display_name=vendor.business_name,
                        is_verified=True,
                        is_active=True,
                        current_state="idle",
                    )
                    db.add(wa_profile)
                    print(f"Created wa_vendor_profiles row for phone: {VENDOR_PHONE}")
                else:
                    print(f"wa_vendor_profiles already exists for vendor (phone: {wa_profile.phone_number})")

                await db.commit()
            print("Done.")
            return

        # ── Create vendor User ──
        vendor_user_id = str(uuid.uuid4())
        user = User(
            id=vendor_user_id,
            email="vendor_test@example.com",
            phone=VENDOR_PHONE,
            clerk_id=f"test_clerk_{uuid.uuid4().hex[:8]}",
            name="Test Vendor",
            role="vendor"
        )
        db.add(user)

        # ── Create Vendor profile ──
        vendor_id = str(uuid.uuid4())
        vendor = Vendor(
            id=vendor_id,
            user_id=vendor_user_id,
            business_name="The Heavenly Kitchen",
            address="123 Test St, Pune",
            service_areas=["400001", "123456", "111111", "411001", "411014", "876742"],
            is_active=True,
            lunch_cutoff_time="23:59",   # Wide open for testing
            dinner_cutoff_time="23:59",  # Wide open for testing
        )
        db.add(vendor)

        # ── Create Menu Items ──
        items = [
            ("Punjabi Veg Thali", "3 Roti, Dal, Rice, Paneer Sabzi", 150),
            ("Maharashtrian Thali", "3 Chapati, Pithla, Rice, Thecha", 120),
            ("Diet Meal", "2 Millet Roti, Sabzi, Salad", 140),
        ]

        for name, desc, price in items:
            db.add(MenuItem(
                id=str(uuid.uuid4()),
                vendor_id=vendor_id,
                item_name=name,
                description=desc,
                price=price,
                is_available=True,
            ))

        # ── Create WhatsApp Vendor Profile ──
        wa_profile = WhatsAppVendorProfile(
            id=str(uuid.uuid4()),
            vendor_id=vendor_id,
            phone_number=VENDOR_PHONE,
            display_name="The Heavenly Kitchen",
            is_verified=True,
            is_active=True,
            current_state="idle",
        )
        db.add(wa_profile)

        await db.commit()
        print(f"Seeded vendor: 'The Heavenly Kitchen' with 3 menu items")
        print(f"Vendor WA profile linked to phone: {VENDOR_PHONE}")
        print(f"Cutoff times set to 23:59 (wide open for testing)")
        print(f"Test pincodes: 400001, 123456, 111111, 411001, 411014, 876742")
        
        from src.core.database import engine
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(seed())
