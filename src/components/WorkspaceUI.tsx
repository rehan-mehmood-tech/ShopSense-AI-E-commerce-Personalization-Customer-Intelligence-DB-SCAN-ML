import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import { ArrowRight, ChevronDown, RefreshCw, Search, Target, UserRound, X } from "lucide-react";
import { api } from "../services/api";
import { useDebounced, useResource, type Resource } from "../services/useResource";
import type { CustomerSummary, PageResult, ProductRecommendation } from "../types/api";

export const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
export const count = new Intl.NumberFormat("en-GB");
export const percent = new Intl.NumberFormat("en-GB", { style: "percent", maximumFractionDigits: 2 });
export const decimal = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

export function formatDate(iso: string, withDay = true) {
  return new Date(iso.slice(0, 10) + "T00:00:00Z").toLocaleDateString("en-GB", {
    ...(withDay ? { day: "numeric" } : {}), month: "short", year: "numeric", timeZone: "UTC",
  });
}

export function segmentName(id: number) {
  return id === -1 ? "Noise / Unassigned" : "Cluster " + id;
}

export function PageHeading({ eyebrow, title, description, aside }: { eyebrow: string; title: string; description: string; aside?: ReactNode }) {
  return <header className="page-heading">
    <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
    {aside && <div className="heading-aside">{aside}</div>}
  </header>;
}

export function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

export function ResourceNotice({ resource, loadingText = "Loading historical data…" }: {
  resource: Pick<Resource<unknown>, "loading" | "error" | "retry">; loadingText?: string;
}) {
  if (resource.error) {
    return <div className="resource-notice" role="alert">
      <p>{resource.error}</p>
      <button className="secondary-button" onClick={resource.retry}><RefreshCw size={14} /> Retry</button>
    </div>;
  }
  return resource.loading ? <p className="resource-notice" role="status">{loadingText}</p> : null;
}

export function Pagination({ page, onChange }: {
  page: PageResult<unknown>; onChange: (offset: number) => void;
}) {
  if (page.total <= page.limit && page.offset === 0) return null;
  return <div className="page-controls">
    <button className="secondary-button" disabled={!page.offset} onClick={() => onChange(Math.max(0, page.offset - page.limit))}>Previous</button>
    <span>{count.format(page.offset + 1)}–{count.format(page.offset + page.items.length)} of {count.format(page.total)}</span>
    <button className="secondary-button" disabled={page.offset + page.items.length >= page.total} onClick={() => onChange(page.offset + page.limit)}>Next</button>
  </div>;
}

function CustomerOptions({ select, segment }: { select: (customer: CustomerSummary) => void; segment?: number }) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const debounced = useDebounced(query);
  const results = useResource((signal) => api.customers(signal, { q: debounced, segment, limit: 8, offset }),
    JSON.stringify([debounced, segment, offset]));
  return <>
    <label className="search-box">
      <Search size={15} />
      <input autoFocus aria-label="Search customer ID or country" placeholder="Search customer ID or country"
        value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} />
    </label>
    <div className="customer-results">
      {query !== debounced ? <p className="resource-notice" role="status">Searching customers…</p> : <>
        <ResourceNotice resource={results} loadingText="Loading customers…" />
        {results.data?.items.map((customer) => <button key={customer.customerId} onClick={() => select(customer)}>
          <strong>{customer.customerId}</strong><span>{customer.country}</span>
        </button>)}
        {results.data?.total === 0 && <p className="resource-notice">No customers match this search.</p>}
        {results.data && <Pagination page={results.data} onChange={setOffset} />}
      </>}
    </div>
  </>;
}

export function CustomerSelect({ value, onChange, compact = false, label = "Customer ID", segment }: {
  value?: string; onChange: (id: string) => void; compact?: boolean; label?: string; segment?: number;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!wrapper.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  return <div className="customer-select" ref={wrapper}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => { if (event.key === "Escape" && open) { event.stopPropagation(); close(); } }}>
    <button ref={button} className={"select-wrap " + (compact ? "select-compact" : "")}
      aria-label={label + (value ? ", " + value : "")} aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(!open)}>
      {!compact && <span>{label}</span>}<UserRound size={15} /><strong>{value || "Find customer"}</strong><ChevronDown size={14} />
    </button>
    {open && <div className="customer-popover" id={id} role="group" aria-label={label + " search"}>
      <CustomerOptions segment={segment} select={(customer) => { close(); onChange(customer.customerId); }} />
    </div>}
  </div>;
}

export function ProductVisual({ code }: { code: string }) {
  const index = Array.from(code).reduce((hash, character) => (hash * 31 + character.charCodeAt(0)) % 8, 0);
  const motifs = [
    <><path d="M48 37h44l-4 58H52z"/><path d="M59 38c0-20 22-20 22 0"/></>,
    <><path d="M55 26h30v73H55z"/><path d="M61 20h18M63 45h14M63 73h14"/></>,
    <><path d="M43 35h54v52H43z"/><path d="M53 35c0-17 34-17 34 0M48 88l-8 12M92 88l8 12"/></>,
    <><path d="M49 42h42l-3 50H52z"/><path d="M57 42c0-24 26-24 26 0M61 58h18"/></>,
    <><ellipse cx="70" cy="70" rx="34" ry="25"/><ellipse cx="70" cy="70" rx="23" ry="16"/><path d="M70 44V30M43 55l-12-7M97 55l12-7"/></>,
    <><path d="M70 25l12 27 29 3-22 19 7 29-26-15-26 15 7-29-22-19 29-3z"/></>,
    <><path d="M46 38h48v57H46z"/><path d="M57 38c0-19 26-19 26 0M47 62h46"/></>,
    <><path d="M70 28c22 0 35 15 35 35S90 99 70 108C50 99 35 84 35 63S48 28 70 28z"/><path d="M55 55c9 0 14 7 15 19 2-12 8-19 17-19"/></>,
  ];
  return <div className={"product-visual tone-" + index % 4} aria-hidden="true">
    <svg viewBox="0 0 140 130">{motifs[index]}</svg><span>{code}</span>
  </div>;
}

export function ReasonTag({ recommendation }: { recommendation: ProductRecommendation }) {
  return <span className={"reason-tag " + recommendation.reason.source}><Target size={12} />{recommendation.reason.label}</span>;
}

export function ProductCard({ recommendation, onOpen }: { recommendation: ProductRecommendation; onOpen: () => void }) {
  const { product, rank } = recommendation;
  return <motion.article className="product-card" whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
    <button className="product-card-button" onClick={onOpen} aria-label={"View " + product.description}>
      <ProductVisual code={product.productCode} />
      <div className="product-copy">
        <div className="product-meta"><ReasonTag recommendation={recommendation} /><span>Rank {rank}</span></div>
        <h3>{product.description}</h3>
        <p>{product.productCode} · {money.format(product.unitPrice)} median</p>
        <span className="text-link">View recommendation <ArrowRight size={14} /></span>
      </div>
    </button>
  </motion.article>;
}

export function ProductDrawer({ item, onClose, onAffinity }: {
  item: ProductRecommendation | null; onClose: () => void; onAffinity: (code: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (item && element && !element.open) element.showModal();
    if (!item && element?.open) element.close();
  }, [item]);
  return <dialog ref={dialog} className="drawer" aria-labelledby="drawer-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    {item && <motion.div className="drawer-content" initial={{ x: 22, opacity: 0 }} animate={{ x: 0, opacity: 1 }}
      transition={{ duration: .18 }}>
      <button className="icon-button drawer-close" onClick={onClose} aria-label="Close product details" autoFocus><X size={18} /></button>
      <ProductVisual code={item.product.productCode} />
      <p className="eyebrow">Recommendation evidence</p>
      <h2 id="drawer-title">{item.product.description}</h2>
      <p className="drawer-code">{item.product.productCode} · {money.format(item.product.unitPrice)} historical median</p>
      <div className="evidence-panel">
        <ReasonTag recommendation={item} /><h3>{item.reason.explanation}</h3><p>{item.reason.evidence}</p>
      </div>
      <dl className="detail-list">
        <div><dt>Ranking position</dt><dd>{item.rank}</dd></div>
        {item.score !== null && <div><dt>Summed similarity score</dt><dd>{item.score.toFixed(3)}</dd></div>}
        <div><dt>Observed price range</dt><dd>{item.product.observedPriceRange.map((price) => money.format(price)).join(" – ")}</dd></div>
        <div><dt>Distinct buyers</dt><dd>{count.format(item.product.customerSupport)}</dd></div>
      </dl>
      <button className="primary-button full" onClick={() => onAffinity(item.product.productCode)}>Explore product relationships <ArrowRight size={15} /></button>
    </motion.div>}
  </dialog>;
}
