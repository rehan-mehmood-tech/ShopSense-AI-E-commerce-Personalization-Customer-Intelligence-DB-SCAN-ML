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

export default function render({ parentElement, data }: {
  parentElement: HTMLElement;
  data: { apiBaseUrl: string };
}) {
  const container = parentElement.querySelector(".shopsense-streamlit");
  if (!container) throw new Error("ShopSense mount element is missing");

  const previousIcons = Array.from(document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]'));
  previousIcons.forEach((link) => link.remove());
  const componentIcons = icons.map(([rel, file, type]) => {
    const link = document.createElement("link");
    link.rel = rel;
    link.href = new URL("../" + file, import.meta.url).href;
    link.type = type;
    document.head.append(link);
    return link;
  });

  setApiBaseUrl(data.apiBaseUrl);
  const root = createRoot(container);
  root.render(<StrictMode><App /></StrictMode>);
  return () => {
    root.unmount();
    componentIcons.forEach((link) => link.remove());
    document.head.append(...previousIcons);
  };
}
