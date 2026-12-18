from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://immo_admin:password@localhost:5434/portail_immo"
    elasticsearch_url: str = "http://localhost:9200"
    es_index_properties: str = "properties"
    es_index_percolator: str = "saved_searches_percolator"
    jwt_secret: str = "dev-secret-change-in-env"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 720
    smtp_host: str = "localhost"
    smtp_port: int = 1025
    smtp_user: str = ""
    smtp_password: str = ""
    smtp_use_tls: bool = False
    mail_from: str = "alertes@atlasimmo.ma"
    worker_poll_interval: float = 1.5
    worker_batch_size: int = 250
    worker_max_retries: int = 3
    worker_backoff_base: float = 1.0
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:3000,http://localhost:8000"
    rate_limit_enabled: bool = True
    rate_limit_requests_per_minute: int = 300
    rate_limit_auth_per_minute: int = 40

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
