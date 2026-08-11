import asyncio
from sqlalchemy import text
from src.core.database import AsyncSessionLocal

async def check():
    async with AsyncSessionLocal() as db:
        # Check if wa_vendor_profiles table exists
        res = await db.execute(text(
            "SELECT table_name FROM information_schema.tables "
            "WHERE table_schema = 'public' AND table_name LIKE 'wa_%'"
        ))
        tables = [r[0] for r in res.all()]
        print(f"WhatsApp tables in Azure: {tables}")
        
        if "wa_vendor_profiles" in tables:
            res2 = await db.execute(text("SELECT phone_number, display_name, vendor_id FROM wa_vendor_profiles"))
            for row in res2.all():
                print(f"  Phone: {row[0]} -> Vendor: {row[1]} (ID: {row[2]})")
        else:
            print("!! wa_vendor_profiles table DOES NOT EXIST in Azure !!")
        
        # Also find the REAL AJ's Kitchen vendor
        res3 = await db.execute(text(
            "SELECT v.id, v.business_name, u.name, u.email, u.clerk_id "
            "FROM vendors v JOIN users u ON v.user_id = u.id"
        ))
        print()
        print("All vendors in Azure production DB:")
        for row in res3.all():
            print(f"  Vendor ID: {row[0]} | Kitchen: {row[1]} | Owner: {row[2]} | Email: {row[3]} | Clerk: {row[4]}")

asyncio.run(check())
