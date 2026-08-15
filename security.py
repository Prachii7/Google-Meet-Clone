from passlib.context import CryptContext

pwd_context = CryptContext(  #creates a tool that knows how to- Hash passwords & Verify passwords
    schemes=["bcrypt"],
    deprecated="auto"
)

def hash_password(password): #function
    return pwd_context.hash(password)

def verify_password(plain_password, hashed_password): #function 
    return pwd_context.verify(
        plain_password,
        hashed_password
    )