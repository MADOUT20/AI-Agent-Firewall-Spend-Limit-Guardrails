import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.database import make_engine
from app.main import create_app

ADMIN_HEADERS = {"X-Admin-Secret": "test-secret"}
VALID_ADDRESS = "0x1234567890123456789012345678901234567890"


@pytest.fixture
def client(tmp_path):
    settings = Settings(
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        frontend_origin="http://localhost:5173",
        admin_api_secret="test-secret",
        chain_mode="unconfigured",
        llm_provider="disabled",
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def test_state_has_schema_but_no_seeded_wallet_or_activity_data(client):
    response = client.get("/api/state")

    assert response.status_code == 200
    state = response.json()
    assert state["walletConnected"] is False
    assert state["chainMode"] == "unconfigured"
    assert state["vaultBalance"] is None
    assert state["vaultPaused"] is None
    assert state["dailySpent"] is None
    assert state["policy"] is None
    assert state["allowlist"] == []
    assert state["activities"] == []


def test_blueprint_asyncpg_url_is_normalized_for_sync_database_engine():
    engine = make_engine(
        "postgresql+asyncpg://demo:password@localhost:5432/agentguard"
    )

    assert engine.url.drivername == "postgresql+psycopg"
    engine.dispose()


def test_health_explicitly_reports_unconfigured_wallet(client):
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "mode": "unconfigured",
        "walletConnected": False,
    }


def test_live_chain_mode_is_rejected_until_wallet_integration_exists():
    settings = Settings(chain_mode="live")

    with pytest.raises(ValueError, match="Wallet signing"):
        create_app(settings)


def test_policy_endpoint_does_not_claim_uncommitted_chain_changes(client):
    unauthorized = client.patch("/api/policy", json={"vaultPaused": True})
    pending = client.patch(
        "/api/policy",
        headers=ADMIN_HEADERS,
        json={"vaultPaused": True},
    )

    assert unauthorized.status_code == 401
    assert pending.status_code == 503
    assert "No policy changes" in pending.json()["detail"]


def test_wallet_dependent_routes_are_not_simulated(client):
    headers = ADMIN_HEADERS
    assert (
        client.post(
            "/api/allowlist",
            headers=headers,
            json={"name": "Vendor", "address": VALID_ADDRESS, "category": "Custom"},
        ).status_code
        == 503
    )
    assert (
        client.patch(
            f"/api/allowlist/{VALID_ADDRESS}",
            headers=headers,
            json={"enabled": False},
        ).status_code
        == 503
    )
    assert (
        client.post(
            "/api/sandbox/execute",
            headers=headers,
            json={
                "title": "Payment",
                "destinationName": "Vendor",
                "targetAddress": VALID_ADDRESS,
                "amount": "10.00",
            },
        ).status_code
        == 503
    )
    assert (
        client.post(
            "/api/agent/prompt",
            headers=headers,
            json={"prompt": "Pay vendor"},
        ).status_code
        == 503
    )
    assert (
        client.post(
            "/api/transactions/not-a-real-transaction/resolve",
            headers=headers,
            json={"approve": True},
        ).status_code
        == 503
    )


def test_export_contains_only_persisted_records(client):
    json_export = client.get("/api/export?format=json")
    csv_export = client.get("/api/export?format=csv")

    assert json_export.status_code == 200
    assert json_export.json()["activities"] == []
    assert json_export.json()["allowlist"] == []
    assert csv_export.status_code == 200
    assert "text/csv" in csv_export.headers["content-type"]
    assert len(csv_export.text.splitlines()) == 1
