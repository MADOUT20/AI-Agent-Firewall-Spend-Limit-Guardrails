import csv
import io
import logging
import secrets
from contextlib import asynccontextmanager
from datetime import UTC, timedelta

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .database import init_database, make_engine, make_session_factory, utc_now
from .db_models import (
    AllowlistDestination,
    FirewallActivity,
    PolicySettings,
    RecentRequest,
    VaultState,
)
from .models import (
    AgentPrompt,
    AllowlistCreate,
    AllowlistPatch,
    PolicyPatch,
    ResolvePending,
    SandboxExecute,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("agentguard")


def _activity_dict(activity: FirewallActivity) -> dict:
    timestamp = activity.timestamp
    if timestamp.tzinfo is None:
        timestamp = timestamp.replace(tzinfo=UTC)
    local_display_time = timestamp.astimezone().strftime("%I:%M %p").lstrip("0")
    return {
        "id": activity.id,
        "txHash": activity.onchain_tx_hash,
        "timestamp": local_display_time,
        "createdAt": timestamp.isoformat(),
        "title": activity.title,
        "destinationName": activity.destination_name,
        "targetAddress": activity.target_address,
        "shortAddress": (
            f"{activity.target_address[:6]}...{activity.target_address[-4:]}"
        ),
        "amount": float(activity.amount),
        "status": activity.status,
        "reason": activity.rule_evaluated,
        "calldata": activity.calldata,
        "latencyMs": activity.latency_ms,
        "agentPrompt": activity.agent_prompt,
    }


def _allowlist_dict(destination: AllowlistDestination) -> dict:
    return {
        "id": destination.id,
        "name": destination.name,
        "address": destination.address,
        "category": destination.category,
        "enabled": destination.enabled,
        "createdAt": destination.created_at.isoformat(),
        "shortAddress": f"{destination.address[:6]}...{destination.address[-4:]}",
    }


def _state_dict(db: Session) -> dict:
    now = utc_now()
    policy = db.get(PolicySettings, 1)
    vault = db.get(VaultState, 1)
    activities = db.scalars(
        select(FirewallActivity).order_by(FirewallActivity.timestamp.desc()).limit(100)
    ).all()
    destinations = db.scalars(
        select(AllowlistDestination).order_by(AllowlistDestination.created_at)
    ).all()
    recent_count = int(
        db.scalar(
            select(func.count(RecentRequest.id)).where(
                RecentRequest.requested_at >= now - timedelta(seconds=60)
            )
        )
        or 0
    )
    return {
        "vaultPaused": vault.paused if vault else None,
        "vaultBalance": float(vault.balance) if vault else None,
        "dailySpent": None,
        "blockedToday": None,
        "blockedTotal": None,
        "recentBurstCount": recent_count,
        "policy": (
            {
                "perTxCap": float(policy.per_tx_cap),
                "dailyLimit": float(policy.daily_limit),
                "velocityLimit": policy.velocity_limit,
                "allowlistMode": policy.allowlist_mode,
                "strictAllowlist": policy.allowlist_mode == "strict",
            }
            if policy
            else None
        ),
        "perTxCap": float(policy.per_tx_cap) if policy else None,
        "dailyLimit": float(policy.daily_limit) if policy else None,
        "strictAllowlist": policy.allowlist_mode == "strict" if policy else None,
        "allowlist": [_allowlist_dict(item) for item in destinations],
        "activities": [_activity_dict(item) for item in activities],
        "events": [_activity_dict(item) for item in activities],
        "chainMode": "unconfigured",
        "walletConnected": False,
    }


def _integration_pending() -> None:
    raise HTTPException(
        status_code=503,
        detail=(
            "Wallet and smart-contract integration is not configured. "
            "No policy changes or payment decisions were made."
        ),
    )


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    if settings.chain_mode != "unconfigured":
        raise ValueError(
            "Wallet signing and live chain access are not implemented. "
            "Set CHAIN_MODE=unconfigured until the wallet integration is completed."
        )

    engine = make_engine(settings.database_url)
    session_factory = make_session_factory(engine)

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_database(engine)
        if settings.app_env.lower() == "production" and not settings.admin_api_secret.get_secret_value():
            raise RuntimeError("ADMIN_API_SECRET must be configured in production.")
        if not settings.admin_api_secret.get_secret_value():
            logger.warning(
                "ADMIN_API_SECRET is unset: write endpoints are unauthenticated for local demo use."
            )
        yield
        engine.dispose()

    app = FastAPI(
        title="AgentGuard API",
        description="Unconfigured AgentGuard API and database schema.",
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.settings = settings
    app.state.session_factory = session_factory
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH"],
        allow_headers=["Content-Type", "X-Admin-Secret"],
    )

    def get_db(request: Request):
        db = request.app.state.session_factory()
        try:
            yield db
        finally:
            db.close()

    def require_admin(
        request: Request,
        x_admin_secret: str | None = Header(default=None, alias="X-Admin-Secret"),
    ) -> None:
        expected = request.app.state.settings.admin_api_secret.get_secret_value()
        if expected and (x_admin_secret is None or not secrets.compare_digest(x_admin_secret, expected)):
            raise HTTPException(status_code=401, detail="Invalid or missing admin secret.")

    @app.get("/health")
    def health():
        return {"status": "ok", "mode": "unconfigured", "walletConnected": False}

    @app.get("/api/state")
    def get_state(db: Session = Depends(get_db)):
        return _state_dict(db)

    @app.patch("/api/policy", dependencies=[Depends(require_admin)])
    def patch_policy(payload: PolicyPatch):
        _integration_pending()

    @app.post("/api/allowlist", status_code=201, dependencies=[Depends(require_admin)])
    def add_allowlist(payload: AllowlistCreate):
        _integration_pending()

    @app.patch(
        "/api/allowlist/{address}",
        dependencies=[Depends(require_admin)],
    )
    def toggle_allowlist(
        address: str,
        payload: AllowlistPatch,
    ):
        _integration_pending()

    @app.post("/api/sandbox/execute", dependencies=[Depends(require_admin)])
    def sandbox_execute(payload: SandboxExecute):
        _integration_pending()

    @app.post("/api/agent/prompt", dependencies=[Depends(require_admin)])
    def agent_prompt(
        payload: AgentPrompt,
    ):
        _integration_pending()

    @app.post(
        "/api/transactions/{tx_id}/resolve",
        dependencies=[Depends(require_admin)],
    )
    def resolve_transaction(
        tx_id: str,
        payload: ResolvePending,
    ):
        _integration_pending()

    @app.get("/api/export")
    def export_logs(
        format: str = Query(default="json", pattern="^(json|csv)$"),
        db: Session = Depends(get_db),
    ):
        state = _state_dict(db)
        if format == "json":
            return state
        output = io.StringIO()
        fieldnames = [
            "id",
            "txHash",
            "timestamp",
            "createdAt",
            "title",
            "destinationName",
            "targetAddress",
            "shortAddress",
            "amount",
            "status",
            "reason",
            "calldata",
            "latencyMs",
            "agentPrompt",
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(
            {field: activity.get(field, "") for field in fieldnames}
            for activity in state["activities"]
        )
        return Response(
            content=output.getvalue(),
            media_type="text/csv",
            headers={"Content-Disposition": 'attachment; filename="agentguard-audit.csv"'},
        )

    return app


app = create_app()
