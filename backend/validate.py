"""Validate the local bundle and prepare the reusable transaction index."""

import json

from .artifacts import load_artifacts
from .config import artifact_dir, cache_dir

if __name__ == "__main__":
    data = load_artifacts(artifact_dir(), cache_dir())
    print(json.dumps(data.summary, indent=2))
