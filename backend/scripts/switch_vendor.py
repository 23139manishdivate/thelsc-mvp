import asyncio
import uuid
from sqlalchemy import select, update
from src.core.database import AsyncSessionLocal
from src.shared.models import Vendor, User, MenuItem
from src.modules.whatsapp.models import WhatsAppVendorProfile

async def switch_vendor():
    phone_number = "+918767427161"
    vendor_name = "AJ's Kitchen"
    
    async with AsyncSessionLocal() as db:
        # 1. Check if vendor exists
        result = await db.execute(select(Vendor).where(Vendor.business_name == vendor_name))
        vendor = result.scalar_one_or_none()
        
        if not vendor:
            print(f"Vendor '{vendor_name}' not found. Creating it now...")
            
            # Create user for vendor
            user_id = str(uuid.uuid4())
            user = User(
                id=user_id,
                email="ajs_kitchen@example.com",
                phone="0000000000",
                clerk_id=f"clerk_{uuid.uuid4().hex[:8]}",
                name="AJ",
                role="vendor"
            )
            db.add(user)
            
            # Create vendor
            vendor_id = str(uuid.uuid4())
            vendor = Vendor(
                id=vendor_id,
                user_id=user_id,
                business_name=vendor_name,
                address="456 Food Street, Pune",
                service_areas=["400001", "123456", "111111", "411001", "411014", "876742"],
                is_active=True,
                lunch_cutoff_time="23:59",
                dinner_cutoff_time="23:59",
            )
            db.add(vendor)
            
            # Add some menu items
            items = [
                ("Special Chicken Thali", "Chicken Curry, 3 Roti, Rice", 200),
                ("Veg Delux Thali", "Paneer, Dal, 3 Roti, Rice", 180),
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
            await db.flush()
        else:
            print(f"Vendor '{vendor_name}' already exists.")
            vendor_id = vendor.id

        # 2. Check if a WhatsApp vendor profile already exists for this phone number
        wa_profile_result = await db.execute(
            select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.phone_number == phone_number)
        )
        wa_profile = wa_profile_result.scalar_one_or_none()
        
        if wa_profile:
            # Update the existing profile to point to the new vendor
            print(f"Updating existing phone number {phone_number} to link to {vendor_name}...")
            wa_profile.vendor_id = vendor_id
            wa_profile.display_name = vendor_name
        else:
            # Create a new profile
            print(f"Creating new WA vendor profile for {phone_number} -> {vendor_name}...")
            new_profile = WhatsAppVendorProfile(
                id=str(uuid.uuid4()),
                vendor_id=vendor_id,
                phone_number=phone_number,
                display_name=vendor_name,
                is_verified=True,
                is_active=True,
                current_state="idle",
            )
            db.add(new_profile)
            
        await db.commit()
        print(f"Successfully linked phone number {phone_number} to vendor '{vendor_name}' (ID: {vendor_id}).")

if __name__ == "__main__":
    asyncio.run(switch_vendor())
