import asyncio
import os
from src.core.database import engine, Base

# Import ALL models so they are registered with Base.metadata before create_all
import src.shared.models
import src.modules.whatsapp.models

async def create_tables():
    print('Creating tables...')
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    print('All tables created successfully.')
    await engine.dispose()

if __name__ == "__main__":
    if os.path.exists("tiffin.db"):
        os.remove("tiffin.db")
    asyncio.run(create_tables())
