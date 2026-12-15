import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def artifact_dir() -> Path:
    configured = os.getenv("SHOPSENSE_ARTIFACT_DIR")
    if configured:
        return Path(configured).resolve()
    canonical = ROOT / "ml_artifacts"
    return canonical if canonical.is_dir() else ROOT / " ml model"


def cache_dir() -> Path:
    return Path(os.getenv("SHOPSENSE_CACHE_DIR", str(ROOT / ".cache"))).resolve()


def cors_origins() -> list[str]:
    return [
        origin.strip().rstrip("/")
        for origin in os.getenv("SHOPSENSE_CORS_ORIGINS", "").split(",")
        if origin.strip()
    ]
