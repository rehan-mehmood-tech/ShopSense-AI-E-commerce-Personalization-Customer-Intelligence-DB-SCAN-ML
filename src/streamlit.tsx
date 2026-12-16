import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { setApiBaseUrl } from "./services/api";
import "./index.css";
import "./streamlit.css";

const icons = [
  ["icon", "favicon.ico", "image/x-icon"],
  ["icon", "favicon.png", "image/png"],
  ["icon", "favicon.svg", "image/svg+xml"],
  ["apple-touch-icon", "apple-touch-icon.png", "image/png"],
];

function installIcons(target: Document) {
  const previous = Array.from(target.head.querySelectorAll(
    'link[rel~="icon"], link[rel="apple-touch-icon"], link[rel="mask-icon"]',
  ));
  previous.forEach((link) => link.remove());
  const installed = icons.map(([rel, file, type]) => {
    const link = target.createElement("link");
    link.rel = rel;
    link.href = new URL("../" + file, import.meta.url).href;
    link.type = type;
    target.head.append(link);
    return link;
  });
  return () => {
    installed.forEach((link) => link.remove());
    target.head.append(...previous);
  };
}

export default function render({ parentElement, data }: {
  parentElement: HTMLElement;
  data: { apiBaseUrl: string };
}) {
  const container = parentElement.querySelector(".shopsense-streamlit");
  if (!container) throw new Error("ShopSense mount element is missing");

  // Use Cloud's same-origin frame for the public address and browser branding.
  // External embeds and local Streamlit keep their own viewport and history.
  const enclosingFrame = window.frameElement as HTMLIFrameElement | null;
  const cloudFrame = window.location.hostname.endsWith(".streamlit.app") &&
    window.parent === window.top && enclosingFrame?.tagName === "IFRAME"
    ? enclosingFrame : null;
  const host = cloudFrame ? window.parent : window;
  const previousStyle = cloudFrame?.style.cssText;
  if (cloudFrame) {
    Object.assign(cloudFrame.style, {
      position: "fixed", inset: "0", width: "100%", height: "100%",
      border: "0", borderRadius: "0", zIndex: "2147483647",
    });
  }
  const restoreIcons = installIcons(document);
  const restoreHostIcons = cloudFrame ? installIcons(host.document) : undefined;

  setApiBaseUrl(data.apiBaseUrl);
  const root = createRoot(container);
  root.render(<StrictMode><App navigationWindow={host} /></StrictMode>);
  return () => {
    root.unmount();
    restoreIcons();
    restoreHostIcons?.();
    if (cloudFrame) cloudFrame.style.cssText = previousStyle ?? "";
  };
}
