from sqlalchemy import create_engine  #importing a tool called create_engine, creates the connection engine to your database.
from sqlalchemy.orm import sessionmaker 
from sqlalchemy.orm import declarative_base

DATABASE_URL = "sqlite:///google_meet.db" #:/// means Create the database in the current project folder

engine = create_engine(DATABASE_URL)

SessionLocal = sessionmaker(bind=engine)  #This creates a session factory

Base = declarative_base()  
