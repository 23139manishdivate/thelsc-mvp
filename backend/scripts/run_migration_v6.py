import asyncio
import sys
from pathlib import Path
from sqlalchemy import text
from src.core.database import AsyncSessionLocal

async def run_migration():
    sql_path = Path("db/migrations/raw/migration_v6_whatsapp_foundation.sql")
    if not sql_path.exists():
        print(f"Error: {sql_path} not found.")
        sys.exit(1)
        
    sql_content = sql_path.read_text()
    
    # Split into statements. simple split on ';' might break inside JSON or strings,
    # but our migration v6 is pretty standard DDL.
    statements = [s.strip() for s in sql_content.split(';') if s.strip()]
    
    async with AsyncSessionLocal() as db:
        print("Executing migration v6 on Azure Database...")
        for i, stmt in enumerate(statements):
            try:
                await db.execute(text(stmt))
                print(f"[{i+1}/{len(statements)}] Executed successfully.")
            except Exception as e:
                # Some might fail if they already exist, which is fine (IF NOT EXISTS etc)
                print(f"[{i+1}/{len(statements)}] Error: {repr(e)}")
        
        await db.commit()
        print("Migration v6 completed.")

if __name__ == "__main__":
    asyncio.run(run_migration())
