import json
from pathlib import Path

import streamlit as st

ASSETS = Path(__file__).with_name("web")


@st.cache_resource
def component():
    manifest = ASSETS / "manifest.json"
    if not manifest.is_file():
        raise FileNotFoundError("ShopSense assets are missing. Build them with pnpm build:streamlit before installing the app.")
    entry = json.loads(manifest.read_text(encoding="utf-8"))["src/streamlit.tsx"]
    return st.components.v2.component(
        "shopsense-component.react",
        html='<div class="shopsense-streamlit"></div>',
        js=entry["file"],
        css=entry["css"][0],
        isolate_styles=False,
    )


def mount(api_base_url: str):
    component()(key="shopsense-ui", data={"apiBaseUrl": api_base_url})
