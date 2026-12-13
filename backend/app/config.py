from functools import lru_cache

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "sqlite:///./agentguard.db"
    frontend_origin: str = "http://localhost:5173"
    admin_api_secret: SecretStr = SecretStr("")

    chain_mode: str = "unconfigured"
    rpc_url: str = ""
    chain_id: int = 0
    vault_contract_address: str = ""
    owner_address: str = ""
    owner_private_key: SecretStr = SecretStr("")
    agent_address: str = ""
    agent_private_key: SecretStr = SecretStr("")

    llm_provider: str = "disabled"
    gemini_api_key: SecretStr = SecretStr("")
    oci_config_profile: str = "DEFAULT"
    oci_compartment_id: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.frontend_origin.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
