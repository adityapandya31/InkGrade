"""
Application configuration.

Everything the app depends on lives here and is loaded from environment
variables (or a local .env file). This is the standard "12-factor app"
pattern: config lives in the environment, not hardcoded in the code, so
the exact same code can run against SQLite locally and Postgres in
production just by changing DATABASE_URL.
"""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # SQLite by default so the project runs with zero setup. Point this
    # at Postgres for anything beyond local development, e.g.:
    #   postgresql://user:password@localhost:5432/inkgrade
    database_url: str = "sqlite:///./inkgrade.db"

    secret_key: str = "change-this-to-a-random-secret-in-production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60

    upload_dir: str = "./uploads"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
