from fastapi import Depends, HTTPException, Header, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from ..database import get_db
from ..models import User
from ..config import SECRET_KEY, ALGORITHM
import jwt

async def get_current_user(authorization: str = Header(...), db: AsyncSession = Depends(get_db)):
    """Extract user from JWT token."""
    try:
        token = authorization.replace("Bearer ", "")
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("user_id")
        
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
            
        result = await db.execute(select(User).where(User.id == user_id))
        user = result.scalar_one_or_none()
        
        if user is None:
            raise HTTPException(status_code=401, detail="User not found")
            
        return user
        
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
