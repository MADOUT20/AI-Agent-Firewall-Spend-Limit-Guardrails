from .config import Settings


def require_live_signing(settings: Settings) -> None:
    if settings.chain_mode != "live":
        raise RuntimeError("Live signing is disabled until wallet integration is configured.")
    raise NotImplementedError(
        "Implement external wallet signing before enabling live transaction submission."
    )
