from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Boolean, Date, DateTime, Integer, Numeric, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class PolicySettings(Base):
    __tablename__ = "policy_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    per_tx_cap: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    daily_limit: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    velocity_limit: Mapped[int] = mapped_column(Integer, nullable=False, default=3)
    allowlist_mode: Mapped[str] = mapped_column(String(12), nullable=False, default="strict")


class VaultState(Base):
    __tablename__ = "vault_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    balance: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    paused: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class AllowlistDestination(Base):
    __tablename__ = "allowlist_destinations"

    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    address: Mapped[str] = mapped_column(String(42), unique=True, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String(80), nullable=False, default="Custom")
    enabled: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class FirewallActivity(Base):
    __tablename__ = "firewall_activities"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    onchain_tx_hash: Mapped[str | None] = mapped_column(String(66), nullable=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    destination_name: Mapped[str] = mapped_column(String(120), nullable=False)
    target_address: Mapped[str] = mapped_column(String(42), index=True, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False)
    status: Mapped[str] = mapped_column(String(10), index=True, nullable=False)
    rule_evaluated: Mapped[str] = mapped_column(String(240), nullable=False)
    calldata: Mapped[str] = mapped_column(Text, nullable=False)
    latency_ms: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    agent_prompt: Mapped[str] = mapped_column(Text, nullable=False, default="")


class DailyMetric(Base):
    __tablename__ = "daily_metrics"

    date_key: Mapped[date] = mapped_column(Date, primary_key=True)
    blocked_today: Mapped[Decimal] = mapped_column(Numeric(12, 2), nullable=False, default=Decimal(0))


class RecentRequest(Base):
    __tablename__ = "recent_requests"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), index=True, nullable=False)
