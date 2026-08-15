from sqlalchemy import Column, Integer, String, ForeignKey, DateTime #column created(name,email,passwrd), only num(for id),string for text(name) 
from app.database import Base  #Every table starts from Base
from datetime import datetime

class User(Base):  #Create a table named User
    __tablename__ = "users"  #Inside SQLite it becomes
    id = Column(Integer, primary_key=True)
    name = Column(String)  #Stores the name
    email = Column(String, unique=True) #Stores the email
    password = Column(String)  #Stores the password

class Meeting(Base):
    __tablename__ = "meetings"
    id = Column(Integer, primary_key=True, index=True)
    meeting_code = Column(String, unique=True, nullable=False)
    host_id = Column(Integer, ForeignKey("users.id"))
    created_at = Column(DateTime, default=datetime.utcnow)