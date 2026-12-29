import os
import secrets

class Config:

    SECRET_KEY = os.getenv("SECRET_KEY") or secrets.token_hex(32)

    SQLALCHEMY_DATABASE_URI = os.getenv(
        "DATABASE_URL",
        "sqlite:///freshbasket.db"
    )

    for prefix in ("postgres://", "postgresql://"):
        if SQLALCHEMY_DATABASE_URI.startswith(prefix):
            SQLALCHEMY_DATABASE_URI = "postgresql+psycopg://" + SQLALCHEMY_DATABASE_URI[len(prefix):]

    SQLALCHEMY_TRACK_MODIFICATIONS = False
