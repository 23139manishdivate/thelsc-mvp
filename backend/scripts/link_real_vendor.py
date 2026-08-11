import asyncio
from sqlalchemy import select, update
from src.core.database import AsyncSessionLocal
from src.shared.models import Vendor, User
from src.modules.whatsapp.models import WhatsAppVendorProfile
import uuid

async def link_real_vendor():
    # The phone number you use on WhatsApp
    phone_number = "+918767427161"
    
    async with AsyncSessionLocal() as db:
        # Find the real User (Manish Divate) who logged in via Clerk
        # They should have the role 'vendor' or at least own a Vendor record.
        # We search by name or look for the real AJ's Kitchen
        
        # Let's get ALL vendors and their users to see what's what
        print("Finding the real vendor...")
        result = await db.execute(select(Vendor, User).join(User, Vendor.user_id == User.id))
        all_records = result.all()
        
        real_vendor_id = None
        real_vendor_name = None
        
        for v, u in all_records:
            print(f"Found Vendor: '{v.business_name}' | Owner: '{u.name}' (Email: {u.email})")
            # We want the one owned by Manish (or at least NOT the dummy 'AJ' I made)
            if v.business_name == "AJ's Kitchen" and u.name != "AJ":
                real_vendor_id = v.id
                real_vendor_name = v.business_name
                print(f"--> THIS is the real one! ID: {real_vendor_id}")
                
        if not real_vendor_id:
            print("Could not find a real AJ's Kitchen owned by you! Did you name it exactly 'AJ's Kitchen'?")
            return
            
        # Update wa_vendor_profiles to point to THIS real vendor
        wa_result = await db.execute(
            select(WhatsAppVendorProfile).where(WhatsAppVendorProfile.phone_number == phone_number)
        )
        wa_profile = wa_result.scalar_one_or_none()
        
        if wa_profile:
            wa_profile.vendor_id = real_vendor_id
            wa_profile.display_name = real_vendor_name
            print(f"Updated existing WhatsApp profile to point to Real Vendor: {real_vendor_id}")
        else:
            new_profile = WhatsAppVendorProfile(
                id=str(uuid.uuid4()),
                vendor_id=real_vendor_id,
                phone_number=phone_number,
                display_name=real_vendor_name,
                is_verified=True,
                is_active=True,
                current_state="idle",
            )
            db.add(new_profile)
            print(f"Created new WhatsApp profile for Real Vendor: {real_vendor_id}")
            
        await db.commit()
        print("Done! You are now linked to your real website account.")

if __name__ == "__main__":
    asyncio.run(link_real_vendor())
