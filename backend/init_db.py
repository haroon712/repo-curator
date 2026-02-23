from database import Base, engine
import models  # noqa: F401


def main():
    Base.metadata.create_all(bind=engine)
    print("Database initialized successfully.")


if __name__ == "__main__":
    main()
