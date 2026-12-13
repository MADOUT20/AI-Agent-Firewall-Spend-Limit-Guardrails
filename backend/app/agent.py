from fastapi import HTTPException


def prompt_to_payment(prompt: str):
    raise HTTPException(
        status_code=503,
        detail="Agent prompt processing is reserved for the wallet integration handoff.",
    )
