import os
from pathlib import Path
from urllib.parse import urlsplit

import streamlit as st
from streamlit.errors import StreamlitSecretNotFoundError

from shopsense_component import mount

st.set_page_config(
    page_title="ShopSense AI | Customer Intelligence",
    page_icon=str(Path(__file__).with_name("public") / "favicon.png"),
    layout="wide",
)


def api_url() -> str:
    value = os.environ.get("SHOPSENSE_API_BASE_URL", "")
    if not value:
        try:
            value = st.secrets.get("SHOPSENSE_API_BASE_URL", "")
        except StreamlitSecretNotFoundError:
            pass
    if not isinstance(value, str):
        raise ValueError("Set SHOPSENSE_API_BASE_URL to the public API address ending in /api/v1.")
    value = value.strip().rstrip("/")
    url = urlsplit(value)
    local = url.hostname in {"127.0.0.1", "localhost", "::1"}
    if (
        not url.hostname or (url.scheme != "https" and not (local and url.scheme == "http"))
        or url.path != "/api/v1" or url.username or url.password or url.query or url.fragment
    ):
        raise ValueError("Set SHOPSENSE_API_BASE_URL to the public HTTPS API address ending in /api/v1.")
    return value


try:
    mount(api_url())
except (FileNotFoundError, ValueError) as error:
    st.error(str(error))
