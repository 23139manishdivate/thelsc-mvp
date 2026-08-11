import asyncio
import sys
from pathlib import Path
from sqlalchemy import text
from src.core.database import AsyncSessionLocal

async def run_migration_v7():
    sql_path = Path("db/migrations/raw/migration_v7_vendor_linking.sql")
    if not sql_path.exists():
        print(f"Error: {sql_path} not found.")
        sys.exit(1)
        
    sql_content = sql_path.read_text()
    
    # Split into statements. simple split on ';' might break inside JSON or strings,
    # but our migration v7 is pretty standard DDL.
    statements = [s.strip() for s in sql_content.split(';') if s.strip()]
    
    async with AsyncSessionLocal() as db:
        print("Executing migration v7 on Azure Database...")
        for i, stmt in enumerate(statements):
            try:
                await db.execute(text(stmt))
                print(f"[{i+1}/{len(statements)}] Executed successfully.")
            except Exception as e:
                print(f"[{i+1}/{len(statements)}] Error: {repr(e)}")
        
        await db.commit()
        print("Migration v7 completed.")

if __name__ == "__main__":
    asyncio.run(run_migration_v7())
