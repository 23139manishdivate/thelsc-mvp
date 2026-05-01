import asyncio
import aiosqlite

async def run_sql_file():
    with open('db/migrations/raw/migration_v6_whatsapp_foundation.sql', 'r') as f:
        sql = f.read()

    # Split by semicolon and remove pg-specific stuff
    statements = [s.strip() for s in sql.split(';') if s.strip()]
    
    async with aiosqlite.connect('tiffin.db') as db:
        for stmt in statements:
            if 'TIMESTAMPTZ' in stmt or 'JSONB' in stmt or 'UUID' in stmt:
                stmt = stmt.replace('TIMESTAMPTZ', 'TEXT')
                stmt = stmt.replace('JSONB', 'TEXT')
                stmt = stmt.replace('UUID', 'TEXT')
                stmt = stmt.replace('gen_random_uuid()', "''")
            
            # Avoid constraint errors that SQLite doesn't support well in ALTER TABLE
            if 'ALTER TABLE' in stmt and 'CONSTRAINT' in stmt and 'ADD' in stmt:
                continue
            if 'ALTER TABLE' in stmt and 'DROP CONSTRAINT' in stmt:
                continue
                
            try:
                await db.execute(stmt)
            except Exception as e:
                print(f"Failed on: {stmt[:50]}... Error: {e}")
        
        await db.commit()
    print("Migration finished!")

if __name__ == '__main__':
    asyncio.run(run_sql_file())
