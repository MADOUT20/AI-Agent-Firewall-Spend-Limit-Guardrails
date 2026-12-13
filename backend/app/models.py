from datetime import datetime
from decimal import Decimal
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Address = str


def validate_address(value: str) -> str:
    if len(value) != 42 or not value.startswith("0x"):
        raise ValueError("Address must be a 42-character 0x-prefixed EVM address.")
    if any(character not in "0123456789abcdefABCDEF" for character in value[2:]):
        raise ValueError("Address must contain only hexadecimal characters.")
    return value


class PolicyPatch(BaseModel):
    perTxCap: Decimal | None = Field(default=None, gt=0, le=1_000_000)
    dailyLimit: Decimal | None = Field(default=None, gt=0, le=10_000_000)
    velocityLimit: int | None = Field(default=None, ge=0, le=1000)
    allowlistMode: Literal["strict", "open"] | None = None
    vaultPaused: bool | None = None


class AllowlistCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    address: Address
    category: str = Field(default="Custom", min_length=1, max_length=80)

    @field_validator("name", "category")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank.")
        return value

    @field_validator("address")
    @classmethod
    def check_address(cls, value: str) -> str:
        return validate_address(value)


class AllowlistPatch(BaseModel):
    enabled: bool


class SandboxExecute(BaseModel):
    title: str = Field(min_length=1, max_length=160)
    destinationName: str = Field(min_length=1, max_length=120)
    targetAddress: Address
    amount: Decimal = Field(gt=0, le=10_000_000, max_digits=12, decimal_places=2)
    customCalldata: str | None = Field(default=None, max_length=20_000)
    agentPrompt: str = Field(default="Sandbox payment request", max_length=2000)

    @field_validator("title", "destinationName", "agentPrompt")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Value cannot be blank.")
        return value

    @field_validator("targetAddress")
    @classmethod
    def check_address(cls, value: str) -> str:
        return validate_address(value)

    @field_validator("customCalldata")
    @classmethod
    def check_calldata(cls, value: str | None) -> str | None:
        if value is not None and (
            not value.startswith("0x")
            or len(value) % 2 != 0
            or any(character not in "0123456789abcdefABCDEF" for character in value[2:])
        ):
            raise ValueError("Calldata must be 0x-prefixed even-length hexadecimal.")
        return value


class AgentPrompt(BaseModel):
    prompt: str = Field(min_length=1, max_length=2000)

    @field_validator("prompt")
    @classmethod
    def strip_prompt(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Prompt cannot be blank.")
        return value


class ResolvePending(BaseModel):
    approve: bool


class ActivityResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    onchain_tx_hash: str | None
    timestamp: datetime
    title: str
    destination_name: str
    target_address: str
    amount: Decimal
    status: Literal["ALLOWED", "PENDING", "BLOCKED"]
    rule_evaluated: str
    calldata: str
    latency_ms: int
    agent_prompt: str
