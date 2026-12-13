class BlockchainIntegration:
    """Integration point reserved for the wallet and contract implementation."""

    mode = "unconfigured"

    @staticmethod
    def require_configured() -> None:
        raise NotImplementedError(
            "Wallet signing, contract reads, and transaction submission are not implemented."
        )
