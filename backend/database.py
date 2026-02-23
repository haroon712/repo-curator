import os
from urllib.parse import quote

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")

if not DATABASE_URL:
    raise RuntimeError("DATABASE_URL is missing. Set it in the project .env file.")

def normalize_database_url(url: str) -> str:
    if "://" not in url:
        return url

    scheme, rest = url.split("://", 1)
    if "@" not in rest:
        return url

    # Use the final "@" as the userinfo/host separator and percent-encode the password.
    userinfo, host_part = rest.rsplit("@", 1)
    if ":" not in userinfo:
        return url

    username, password = userinfo.split(":", 1)
    encoded_password = quote(password, safe="")
    return f"{scheme}://{username}:{encoded_password}@{host_part}"


engine = create_engine(normalize_database_url(DATABASE_URL), pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
