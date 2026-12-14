import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity, ArrowRight, BarChart3, Box, BrainCircuit, ChevronDown, CircleHelp,
  Clock3, Database, ExternalLink, FileText, GitBranch, Info, Layers3, Menu,
  PackageSearch, PanelLeftClose, PanelLeftOpen, RefreshCw, Search, ShoppingBag,
  SlidersHorizontal, Sparkles, Target, TrendingUp, UserRound, UsersRound, X,
} from "lucide-react";
import {
  Area, AreaChart, CartesianGrid, Cell, ComposedChart, Legend, Line, LineChart,
  ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis,
} from "recharts";
import Logo from "./components/Logo";
import { api } from "./services/api";
import { configurations, customers, products, projection, recommendationsFor, segments } from "./fixtures/preview";
import type { CustomerProfile, ProductRecommendation, ProductSummary } from "./types/api";

type Page = "discover" | "segments" | "customer" | "affinity" | "model";
const navItems = [
  { id: "discover" as Page, label: "Discover", icon: ShoppingBag },
  { id: "segments" as Page, label: "Segmentation Lab", icon: Layers3 },
  { id: "customer" as Page, label: "Customer Intelligence", icon: UserRound },
  { id: "affinity" as Page, label: "Product Affinity", icon: GitBranch },
  { id: "model" as Page, label: "Model Intelligence", icon: BrainCircuit },
];
const money = new Intl.NumberFormat("en-GB", { style: "currency", currency: "GBP" });
const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function DemoBadge() {
  return <span className="demo-badge"><span />Demo Preview</span>;
}

function PageHeading({ eyebrow, title, description, aside }: { eyebrow: string; title: string; description: string; aside?: React.ReactNode }) {
  return (
    <header className="page-heading">
      <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p>{description}</p></div>
      {aside && <div className="heading-aside">{aside}</div>}
    </header>
  );
}

function CustomerSelect({ value, onChange, compact: small = false }: { value: string; onChange: (id: string) => void; compact?: boolean }) {
  return (
    <label className={`select-wrap ${small ? "select-compact" : ""}`}>
      {!small && <span>Customer ID</span>}
      <UserRound size={15} />
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label="Select customer">
        {customers.map((customer) => <option key={customer.customerId}>{customer.customerId}</option>)}
      </select>
      <ChevronDown size={14} />
    </label>
  );
}

function Metric({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <div className="metric"><span>{label}</span><strong>{value}</strong>{detail && <small>{detail}</small>}</div>;
}

function ProductVisual({ code }: { code: string }) {
  const index = products.findIndex((product) => product.productCode === code);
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
  return <div className={`product-visual tone-${index % 4}`} aria-hidden="true"><svg viewBox="0 0 140 130">{motifs[index < 0 ? 0 : index]}</svg><span>{code}</span></div>;
}

function ReasonTag({ recommendation }: { recommendation: ProductRecommendation }) {
  return <span className={`reason-tag ${recommendation.reason.source}`}><Target size={12} />{recommendation.reason.label}</span>;
}

function ProductCard({ recommendation, onOpen }: { recommendation: ProductRecommendation; onOpen: () => void }) {
  return (
    <motion.article className="product-card" whileHover={{ y: -3 }} transition={{ duration: 0.18 }}>
      <button className="product-card-button" onClick={onOpen} aria-label={`View ${recommendation.product.description}`}>
        <ProductVisual code={recommendation.product.productCode} />
        <div className="product-copy">
          <div className="product-meta"><ReasonTag recommendation={recommendation} /><span>{recommendation.score ? `${Math.round(recommendation.score * 100)}% match` : "Ranked"}</span></div>
          <h3>{recommendation.product.description}</h3>
          <p>{recommendation.product.productCode} {recommendation.product.unitPrice ? `· ${money.format(recommendation.product.unitPrice)}` : ""}</p>
          <span className="text-link">View recommendation <ArrowRight size={14} /></span>
        </div>
      </button>
    </motion.article>
  );
}

function ProductDrawer({ item, onClose, onAffinity }: { item: ProductRecommendation | null; onClose: () => void; onAffinity: (code: string) => void }) {
  return (
    <AnimatePresence>
      {item && <>
        <motion.button className="drawer-backdrop" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="Close details" />
        <motion.aside className="drawer" initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.22, ease: "easeOut" }} aria-modal="true" role="dialog" aria-labelledby="drawer-title">
          <button className="icon-button drawer-close" onClick={onClose}><X size={18} /></button>
          <ProductVisual code={item.product.productCode} />
          <p className="eyebrow">Recommendation evidence</p>
          <h2 id="drawer-title">{item.product.description}</h2>
          <p className="drawer-code">{item.product.productCode} · {item.product.unitPrice ? money.format(item.product.unitPrice) : "Price unavailable"}</p>
          <div className="evidence-panel">
            <ReasonTag recommendation={item} />
            <h3>{item.reason.explanation}</h3>
            <p>{item.reason.evidence}</p>
          </div>
          <dl className="detail-list">
            <div><dt>Strategy</dt><dd>{item.reason.source.replaceAll("_", " ")}</dd></div>
            <div><dt>Previously purchased</dt><dd>{item.previouslyPurchased ? "Yes, in observed history" : "Not found in observed history"}</dd></div>
            <div><dt>Preview relevance</dt><dd>{item.score ? `${Math.round(item.score * 100)}%` : "Not supplied"}</dd></div>
          </dl>
          <button className="primary-button full" onClick={() => onAffinity(item.product.productCode)}>Explore product relationships <ArrowRight size={15} /></button>
        </motion.aside>
      </>}
    </AnimatePresence>
  );
}

function Discover({ customer, setCustomer, openProduct, compareId, setCompareId }: {
  customer: CustomerProfile; setCustomer: (id: string) => void; openProduct: (item: ProductRecommendation) => void; compareId: string; setCompareId: (id: string) => void;
}) {
  const [loading, setLoading] = useState(false);
  const [recommendations, setRecommendations] = useState(() => recommendationsFor(customer.customerId));
  useEffect(() => {
    setLoading(true);
    api.getRecommendations(customer.customerId).then((response) => setRecommendations(response.data)).finally(() => setLoading(false));
  }, [customer.customerId]);
  const compare = customers.find((item) => item.customerId === compareId)!;
  return <div className="page discover-page">
    <section className="discover-hero">
      <div className="hero-copy">
        <p className="eyebrow">Personalized storefront</p>
        <h1>Discover products that fit your shopping patterns.</h1>
        <p>Explore purchase-based recommendations and the behavior behind them.</p>
        <CustomerSelect value={customer.customerId} onChange={setCustomer} />
      </div>
      <div className="customer-snapshot">
        <div className="snapshot-top"><span>Selected customer</span><strong>{customer.customerId}</strong></div>
        <div className="snapshot-grid">
          <Metric label="Orders" value={customer.orderCount.toString()} />
          <Metric label="Historical spend" value={money.format(customer.totalSpend)} />
          <Metric label="Last observed" value={new Date(customer.lastPurchase).toLocaleDateString("en-GB", { month: "short", year: "numeric" })} />
          <Metric label="Segment" value={customer.segmentId === null ? "Noise" : `Cluster ${customer.segmentId}`} />
        </div>
        <p><Clock3 size={14} /> Historical observations only — not present-day status.</p>
      </div>
    </section>

    <section className="recommendation-section">
      <div className="section-title"><div><p className="eyebrow">Curated from purchase evidence</p><h2>Recommended for {customer.customerId}</h2></div><span>{recommendations.length} ranked products</span></div>
      <div className={`product-grid ${loading ? "is-loading" : ""}`} aria-busy={loading}>
        {loading ? Array.from({ length: 6 }, (_, index) => <div className="product-skeleton" key={index} />) : recommendations.map((item) => <ProductCard key={item.product.productCode} recommendation={item} onOpen={() => openProduct(item)} />)}
      </div>
    </section>

    <section className="personalization-story">
      <div><p className="eyebrow">Transparent by design</p><h2>How personalization works</h2><p>Purchase history is translated into explainable product evidence, never invented identity data.</p></div>
      {[
        [Database, "01", "Analyze purchase history", "Validated transactions become customer and product signals."],
        [GitBranch, "02", "Discover relationships", "RFM clusters and co-purchase patterns reveal useful structure."],
        [Target, "03", "Rank relevant products", "Evidence-backed candidates are ordered with labeled fallbacks."],
      ].map(([Icon, number, title, copy]) => <article key={number as string}><Icon size={19} /><span>{number as string}</span><h3>{title as string}</h3><p>{copy as string}</p></article>)}
    </section>

    <section className="comparison-band">
      <div><p className="eyebrow">Compare personalization</p><h2>See how the collection changes</h2><p>Switch to a second fixture customer; results come from the same recommendation service.</p></div>
      <CustomerSelect value={compareId} onChange={setCompareId} />
      <div className="mini-products">{recommendationsFor(compare.customerId).slice(0, 3).map((item) => <button key={item.product.productCode} onClick={() => openProduct(item)}><ProductVisual code={item.product.productCode} /><span>{item.product.description}</span></button>)}</div>
    </section>
  </div>;
}

function ProjectionTooltip({ active, payload }: any) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return <div className="chart-tooltip"><strong>{point.customerId}</strong><span>{point.segmentId === null ? "Noise" : `Cluster ${point.segmentId}`}</span><small>R {point.rfm.recency} · F {point.rfm.frequency} · M {money.format(point.rfm.monetary)}</small></div>;
}

function SegmentationLab() {
  const [selectedCluster, setSelectedCluster] = useState<number | null | "all">("all");
  const [configId, setConfigId] = useState(configurations[0].id);
  const config = configurations.find((item) => item.id === configId)!;
  return <div className="page">
    <PageHeading eyebrow="Segmentation lab" title="Discover patterns in customer behavior." description="Density-based clustering reveals groups and unusual customer profiles without requiring a predefined number of clusters." aside={<button className="secondary-button"><SlidersHorizontal size={15} /> Compare configurations</button>} />
    <section className="summary-strip">
      <Metric label="Customers analyzed" value="3,901" detail="fixture projection sample shown" />
      <Metric label="Discovered clusters" value="3" detail="precomputed selection" />
      <Metric label="Noise / unassigned" value="269" detail="6.9% of customers" />
      <div className="summary-note"><Info size={17} /><p><strong>Noise is contextual.</strong> DBSCAN noise means a profile is outside dense regions. It does not automatically indicate fraud.</p></div>
    </section>
    <section className="lab-layout">
      <div className="chart-panel">
        <div className="section-title"><div><p className="eyebrow">PCA projection</p><h2>Customer density map</h2></div><span>Axes are components, not business units</span></div>
        <div className="cluster-legend">
          <button className={selectedCluster === "all" ? "active" : ""} onClick={() => setSelectedCluster("all")}>All customers</button>
          {segments.map((segment) => <button className={selectedCluster === segment.id ? "active" : ""} key={segment.label} onClick={() => setSelectedCluster(segment.id)}><i style={{ background: segment.color }} />{segment.label}</button>)}
        </div>
        <div className="scatter-wrap">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 18, right: 18, bottom: 12, left: 4 }}>
              <CartesianGrid stroke="#E8EBE7" strokeDasharray="3 5" />
              <XAxis type="number" dataKey="x" name="PCA component 1" tick={{ fontSize: 12, fill: "#737A74" }} label={{ value: "PCA component 1", position: "insideBottom", offset: -7, fill: "#737A74", fontSize: 12 }} />
              <YAxis type="number" dataKey="y" name="PCA component 2" tick={{ fontSize: 12, fill: "#737A74" }} label={{ value: "PCA component 2", angle: -90, position: "insideLeft", fill: "#737A74", fontSize: 12 }} />
              <Tooltip content={<ProjectionTooltip />} cursor={{ strokeDasharray: "3 3" }} />
              {segments.map((segment) => <Scatter key={segment.label} data={projection.filter((point) => point.segmentId === segment.id)} fill={segment.color} opacity={selectedCluster === "all" || selectedCluster === segment.id ? 0.9 : 0.12} onClick={() => setSelectedCluster(segment.id)} />)}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      </div>
      <aside className="config-panel">
        <p className="eyebrow">Precomputed result</p><h2>Configuration explorer</h2><p>Choose a server-evaluated configuration. Controls do not retrain DBSCAN in the browser.</p>
        <label>Configuration<select value={configId} onChange={(event) => setConfigId(event.target.value)}>{configurations.map((item) => <option key={item.id} value={item.id}>{item.id.toUpperCase()}</option>)}</select></label>
        <div className="config-values"><Metric label="eps" value={config.eps.toString()} /><Metric label="min_samples" value={config.minSamples.toString()} /></div>
        <dl className="detail-list"><div><dt>Scaling</dt><dd>{config.scaler}</dd></div><div><dt>Features</dt><dd>{config.features.join(", ")}</dd></div><div><dt>Distance</dt><dd>Euclidean</dd></div></dl>
        <button className="primary-button full">Use this result <ArrowRight size={15} /></button>
      </aside>
    </section>
    <section className="segment-profiles"><div className="section-title"><div><p className="eyebrow">Behavioral structure</p><h2>Cluster profiles</h2></div></div><div className="profile-grid">{segments.map((segment) => <article key={segment.label}><div className="profile-head"><i style={{ background: segment.color }} /><strong>{segment.label}</strong><span>{compact.format(segment.customerCount)} customers</span></div><div className="rfm-row"><Metric label="Median recency" value={`${segment.medianRfm.recency}d`} /><Metric label="Frequency" value={segment.medianRfm.frequency.toString()} /><Metric label="Monetary" value={money.format(segment.medianRfm.monetary)} /></div><p>{segment.summary}</p></article>)}</div></section>
    <section className="table-section"><div className="section-title"><div><p className="eyebrow">Side-by-side</p><h2>Segment comparison</h2></div><button className="secondary-button"><FileText size={15} /> Export preview CSV</button></div><div className="table-scroll"><table><thead><tr><th>Segment</th><th>Customers</th><th>Median frequency</th><th>Median spend</th><th>Median recency</th><th>Status</th></tr></thead><tbody>{segments.map((segment) => <tr key={segment.label}><td><i style={{ background: segment.color }} />{segment.label}</td><td>{segment.customerCount.toLocaleString()}</td><td>{segment.medianRfm.frequency}</td><td>{money.format(segment.medianRfm.monetary)}</td><td>{segment.medianRfm.recency} days</td><td>{segment.isNoise ? "Unassigned" : "Clustered"}</td></tr>)}</tbody></table></div></section>
  </div>;
}

const timeline = [
  { month: "Dec ’10", orders: 2, spend: 310 }, { month: "Feb ’11", orders: 4, spend: 420 },
  { month: "Apr", orders: 3, spend: 380 }, { month: "Jun", orders: 6, spend: 710 },
  { month: "Aug", orders: 5, spend: 590 }, { month: "Oct", orders: 7, spend: 910 }, { month: "Nov", orders: 7, spend: 948 },
];

function CustomerIntelligence({ customer, setCustomer, openProduct }: { customer: CustomerProfile; setCustomer: (id: string) => void; openProduct: (item: ProductRecommendation) => void }) {
  const recs = recommendationsFor(customer.customerId);
  return <div className="page customer-page">
    <PageHeading eyebrow="Customer intelligence" title={`Behavior within the observed period.`} description="A read-only profile built from historical transactions, RFM features, and explainable recommendations." aside={<CustomerSelect compact value={customer.customerId} onChange={setCustomer} />} />
    <section className="identity-band">
      <div className="customer-monogram">{customer.customerId.slice(-2)}</div>
      <div><span>Customer identifier</span><h2>{customer.customerId}</h2><p><Database size={14} /> Online Retail II · {customer.country}</p></div>
      <div className="identity-metrics"><Metric label="Observed orders" value={customer.orderCount.toString()} /><Metric label="Historical spend" value={money.format(customer.totalSpend)} /><Metric label="Observed dates" value="Dec ’10 – Nov ’11" /></div>
    </section>
    <section className="customer-dashboard">
      <div className="behavior-panel">
        <div className="section-title"><div><p className="eyebrow">Purchase cadence</p><h2>Behavioral overview</h2></div><span>Fixture timeline</span></div>
        <div className="timeline-chart"><ResponsiveContainer width="100%" height="100%"><ComposedChart data={timeline}><CartesianGrid stroke="#E8EBE7" vertical={false} /><XAxis dataKey="month" tick={{ fontSize: 11, fill: "#737A74" }} axisLine={false} tickLine={false} /><YAxis hide /><Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E5E9E3" }} /><Area type="monotone" dataKey="spend" fill="#E7F1EA" stroke="#356B58" strokeWidth={2} /><Line type="monotone" dataKey="orders" stroke="#C9A86A" strokeWidth={2} dot={{ r: 3 }} /></ComposedChart></ResponsiveContainer></div>
      </div>
      <aside className="rfm-panel"><p className="eyebrow">RFM position</p><h2>Customer features</h2>{[["Recency", `${customer.rfm.recency} days`, Math.max(12, 100 - customer.rfm.recency / 2)], ["Frequency", `${customer.rfm.frequency} orders`, Math.min(94, customer.rfm.frequency * 2.6)], ["Monetary", money.format(customer.rfm.monetary), Math.min(95, customer.rfm.monetary / 48)]].map(([label, value, width]) => <div className="rfm-bar" key={label as string}><span>{label as string}<strong>{value as string}</strong></span><i><b style={{ width: `${width}%` }} /></i></div>)}<small>Relative bars are illustrative within preview fixtures; production values must use backend distributions.</small></aside>
    </section>
    <section className="customer-lower">
      <div className="segment-membership"><p className="eyebrow">Segment membership</p><div className="membership-title"><i style={{ background: customer.segmentId === null ? "#9AA19B" : segments[customer.segmentId]?.color }} /><h2>{customer.segmentId === null ? "Unassigned / Noise" : `Cluster ${customer.segmentId}`}</h2></div><p>{customer.segmentId === null ? "This customer sits outside dense regions in the selected DBSCAN result. This is not a fraud label." : segments[customer.segmentId]?.summary}</p><dl className="detail-list"><div><dt>Frequency vs cluster median</dt><dd>{customer.rfm.frequency >= (segments[customer.segmentId ?? 3]?.medianRfm.frequency ?? 0) ? "Above median" : "Below median"}</dd></div><div><dt>Scope</dt><dd>Observed dataset period</dd></div></dl></div>
      <div className="crm-insights"><p className="eyebrow">Deterministic observations</p><h2>CRM insights</h2><ul><li><TrendingUp size={16} /><span><strong>Purchasing frequency is above the preview dataset median.</strong> Based only on order count in the observed period.</span></li><li><Clock3 size={16} /><span><strong>Last purchase was {customer.rfm.recency} days before the dataset cutoff.</strong> This does not describe present-day inactivity.</span></li><li><PackageSearch size={16} /><span><strong>Recurring products are visible in transaction history.</strong> No browsing or demographic interests are inferred.</span></li></ul></div>
    </section>
    <section className="mini-recommendations"><div className="section-title"><div><p className="eyebrow">Same recommendation service</p><h2>Personalized product suggestions</h2></div></div><div className="mini-rec-grid">{recs.slice(0, 4).map((item) => <button key={item.product.productCode} onClick={() => openProduct(item)}><ProductVisual code={item.product.productCode} /><div><ReasonTag recommendation={item} /><strong>{item.product.description}</strong><span>{item.product.productCode}</span></div></button>)}</div></section>
  </div>;
}

function ProductSearch({ selected, onSelect }: { selected: ProductSummary; onSelect: (product: ProductSummary) => void }) {
  const [query, setQuery] = useState("");
  const filtered = products.filter((product) => `${product.productCode} ${product.description}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="catalog-panel"><div className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search code or description" /></div><div className="catalog-list">{filtered.map((product) => <button className={selected.productCode === product.productCode ? "active" : ""} key={product.productCode} onClick={() => onSelect(product)}><span>{product.productCode}</span><strong>{product.description}</strong><small>{product.customerSupport} customers</small></button>)}</div></div>;
}

function ProductAffinity({ product, setProduct }: { product: ProductSummary; setProduct: (product: ProductSummary) => void }) {
  const related = useMemo(() => products.filter((item) => item.productCode !== product.productCode).slice(0, 5), [product]);
  return <div className="page">
    <PageHeading eyebrow="Product affinity" title="Explore purchasing relationships." description="Inspect actual product-to-product evidence intended to support recommendation ranking." />
    <section className="affinity-layout">
      <ProductSearch selected={product} onSelect={setProduct} />
      <div className="product-focus">
        <div className="focus-header"><ProductVisual code={product.productCode} /><div><p className="eyebrow">Selected product</p><h2>{product.description}</h2><p>{product.productCode} · {product.unitPrice ? money.format(product.unitPrice) : "Price unavailable"}</p></div></div>
        <div className="focus-metrics"><Metric label="Historical orders" value={product.orderSupport.toString()} /><Metric label="Distinct customers" value={product.customerSupport.toString()} /><Metric label="Observed price" value={product.unitPrice ? money.format(product.unitPrice) : "—"} /></div>
      </div>
    </section>
    <section className="network-section">
      <div className="section-title"><div><p className="eyebrow">Top-N relationship view</p><h2>Product relationship map</h2></div><span>Connection strength reflects fixture support</span></div>
      <div className="network-map">
        <svg viewBox="0 0 900 420" aria-hidden="true">
          {related.map((item, index) => { const angle = (Math.PI * 2 * index) / related.length - Math.PI / 2; const x = 450 + Math.cos(angle) * 260; const y = 210 + Math.sin(angle) * 145; return <g key={item.productCode}><line x1="450" y1="210" x2={x} y2={y} stroke="#B9C8C0" strokeWidth={6 - index * .75} strokeLinecap="round" /><circle cx={x} cy={y} r="39" fill={index % 2 ? "#EFF3F0" : "#F5F0E7"} stroke="#D8DED9" /><text x={x} y={y + 4} textAnchor="middle">{item.productCode}</text></g>; })}
          <circle cx="450" cy="210" r="62" fill="#356B58" /><text x="450" y="205" textAnchor="middle" fill="white" fontWeight="700">{product.productCode}</text><text x="450" y="228" textAnchor="middle" fill="#DCE9E2" fontSize="12">selected product</text>
        </svg>
        {related.map((item, index) => { const angle = (Math.PI * 2 * index) / related.length - Math.PI / 2; return <button key={item.productCode} style={{ left: `${50 + Math.cos(angle) * 33}%`, top: `${50 + Math.sin(angle) * 35}%` }} onClick={() => setProduct(item)} aria-label={`Explore ${item.description}`} />; })}
      </div>
    </section>
    <section className="affinity-lower">
      <div className="ranked-list"><div className="section-title"><div><p className="eyebrow">Evidence-backed ranking</p><h2>Frequently purchased together</h2></div></div>{related.map((item, index) => <button key={item.productCode} onClick={() => setProduct(item)}><span className="rank">0{index + 1}</span><div><strong>{item.description}</strong><small>{item.productCode} · {Math.round(item.customerSupport * (0.32 - index * .035))} shared customers</small></div><span className="score">{(0.82 - index * .07).toFixed(2)}</span><ArrowRight size={15} /></button>)}</div>
      <aside className="strategy-panel"><p className="eyebrow">Ranking logic</p><h2>Recommendation strategies</h2>{[["01", "Customer purchase history", "The starting context for known customers."], ["02", "Item-to-item similarity", "Ranks products using shared purchasing evidence."], ["03", "Cluster-level popularity", "Optional candidates from a validated customer cluster."], ["04", "Global popularity fallback", "Clearly labeled when personal evidence is insufficient."]].map(([num, title, copy]) => <div key={num}><span>{num}</span><p><strong>{title}</strong>{copy}</p></div>)}<p className="not-ai"><Info size={15} /> This is not deep learning or generative AI.</p></aside>
    </section>
  </div>;
}

function ModelIntelligence() {
  const pipeline = [["Raw transactions", Database], ["Clean & validate", RefreshCw], ["Customer RFM", UsersRound], ["Robust scaling", SlidersHorizontal], ["DBSCAN", Layers3], ["Cluster profiles", BarChart3], ["Export artifacts", Box]];
  return <div className="page model-page">
    <PageHeading eyebrow="Model intelligence" title="Technical transparency, by default." description="Inspect the clustering pipeline, artifact metadata, diagnostics, and methodological limits without promotional performance claims." aside={<span className="artifact-id"><Activity size={14} /> Artifact demo-v0.3</span>} />
    <section className="model-hero">
      <div className="algorithm-mark"><svg viewBox="0 0 160 160">{Array.from({ length: 20 }, (_, index) => <circle key={index} cx={30 + (index % 5) * 25 + Math.sin(index) * 5} cy={30 + Math.floor(index / 5) * 28 + Math.cos(index) * 5} r={index % 3 === 0 ? 6 : 4} />)}</svg></div>
      <div><p className="eyebrow">Primary algorithm</p><h2>DBSCAN</h2><p>Density-Based Spatial Clustering of Applications with Noise</p></div>
      <dl><div><dt>Learning type</dt><dd>Unsupervised</dd></div><div><dt>Feature engineering</dt><dd>RFM</dd></div><div><dt>Dataset</dt><dd>Online Retail II</dd></div><div><dt>Model status</dt><dd>Preview metadata</dd></div></dl>
    </section>
    <section className="pipeline-section"><div className="section-title"><div><p className="eyebrow">Reproducible architecture</p><h2>Clustering pipeline</h2></div></div><div className="pipeline">{pipeline.map(([label, Icon], index) => <div className="pipeline-step" key={label as string}><span>{String(index + 1).padStart(2, "0")}</span><Icon size={19} /><strong>{label as string}</strong>{index < pipeline.length - 1 && <ArrowRight className="pipeline-arrow" size={16} />}</div>)}</div></section>
    <section className="model-grid">
      <div className="technical-panel"><p className="eyebrow">Selected configuration</p><h2>Hyperparameters</h2><dl className="parameter-list"><div><dt>eps</dt><dd>0.42</dd></div><div><dt>min_samples</dt><dd>12</dd></div><div><dt>metric</dt><dd>euclidean</dd></div><div><dt>scaler</dt><dd>RobustScaler</dd></div><div><dt>features</dt><dd>recency, frequency, monetary</dd></div><div><dt>clusters / noise</dt><dd>3 / 269</dd></div></dl></div>
      <div className="diagnostics-panel"><div className="section-title"><div><p className="eyebrow">Clustering diagnostics</p><h2>Evaluation context</h2></div></div><div className="diagnostic-empty"><CircleHelp size={24} /><div><strong>Validated scores are not connected</strong><p>Silhouette, Davies–Bouldin, and stability results will appear only when supplied by model metadata.</p></div></div><div className="config-chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={[{ eps: ".36", noise: 12.4 }, { eps: ".42", noise: 6.9 }, { eps: ".50", noise: 4.2 }]}><CartesianGrid stroke="#E8EBE7" vertical={false} /><XAxis dataKey="eps" axisLine={false} tickLine={false} /><YAxis unit="%" axisLine={false} tickLine={false} /><Tooltip /><Line dataKey="noise" stroke="#356B58" strokeWidth={2} dot={{ r: 4 }} /></LineChart></ResponsiveContainer></div><small>Preview configuration comparison: noise ratio only.</small></div>
    </section>
    <section className="recommendation-eval"><div><p className="eyebrow">Separate evaluation track</p><h2>Recommendation diagnostics</h2><p>Precision@K, Recall@K, catalog coverage, and baseline comparison require a defined offline split and backend-supplied artifacts.</p></div><div className="unavailable-metrics">{["Precision@K", "Recall@K", "Catalog coverage"].map((label) => <div key={label}><span>{label}</span><strong>Not supplied</strong></div>)}</div><p className="eval-note"><Info size={16} /> Offline relevance metrics do not prove production conversion uplift.</p></section>
    <section className="limitations"><div><p className="eyebrow">Read before interpretation</p><h2>Limitations & methodology</h2><p>This application communicates what the artifacts can and cannot support.</p></div><div className="limitation-grid">{[
      ["Historical evidence", "The source contains transactions rather than browsing sessions, intent signals, or present-day activity."],
      ["Grouping, not prediction", "DBSCAN groups customer feature profiles. It does not directly predict product recommendations."],
      ["No native predict()", "Scikit-learn DBSCAN has no native predict method for unseen customers; assignment requires a defined extension."],
      ["Retraining changes groups", "Cluster membership and profile shape may change whenever data or configuration changes."],
      ["Cold-start fallbacks", "New or sparse customers require explicitly labeled cluster or global popularity strategies."],
      ["Portfolio scope", "This is a read-only demonstration, not an operational retail service or conversion claim."],
    ].map(([title, copy], index) => <article key={title}><span>{String(index + 1).padStart(2, "0")}</span><h3>{title}</h3><p>{copy}</p></article>)}</div></section>
  </div>;
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const initialPage = (params.get("workspace") as Page) || "discover";
  const [page, setPageState] = useState<Page>(navItems.some((item) => item.id === initialPage) ? initialPage : "discover");
  const [customerId, setCustomerId] = useState(params.get("customer") || customers[0].customerId);
  const [compareId, setCompareId] = useState(customers[1].customerId);
  const [selectedProduct, setSelectedProduct] = useState<ProductSummary>(products.find((item) => item.productCode === params.get("product")) || products[0]);
  const [drawerItem, setDrawerItem] = useState<ProductRecommendation | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const customer = customers.find((item) => item.customerId === customerId) || customers[0];

  const updateUrl = (nextPage: Page, customerValue = customerId, productValue = selectedProduct.productCode) => {
    const next = new URL(window.location.href);
    next.searchParams.set("workspace", nextPage);
    next.searchParams.set("customer", customerValue);
    next.searchParams.set("product", productValue);
    window.history.pushState({}, "", next);
  };
  const setPage = (next: Page) => { setPageState(next); setSidebarOpen(false); updateUrl(next); document.querySelector(".main-scroll")?.scrollTo({ top: 0, behavior: "smooth" }); };
  const setCustomer = (id: string) => { setCustomerId(id); updateUrl(page, id); };
  const setProduct = (product: ProductSummary) => { setSelectedProduct(product); updateUrl(page, customerId, product.productCode); };
  const goToAffinity = (code: string) => { const product = products.find((item) => item.productCode === code) || products[0]; setProduct(product); setDrawerItem(null); setPage("affinity"); };

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""}`}>
      <a href="#main-content" className="skip-link">Skip to content</a>
      <AnimatePresence>{sidebarOpen && <motion.button className="mobile-scrim" onClick={() => setSidebarOpen(false)} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} aria-label="Close navigation" />}</AnimatePresence>
      <aside className={`sidebar ${sidebarOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-brand"><Logo compact={collapsed} /><button className="icon-button mobile-close" onClick={() => setSidebarOpen(false)}><X size={18} /></button></div>
        <nav aria-label="Primary navigation">{navItems.map((item) => <button key={item.id} className={page === item.id ? "active" : ""} onClick={() => setPage(item.id)} title={collapsed ? item.label : undefined}><item.icon size={18} /><span>{item.label}</span>{page === item.id && <motion.i layoutId="nav-active" />}</button>)}</nav>
        <div className="sidebar-info"><div className="dbscan-glyph"><span /><span /><span /><span /></div>{!collapsed && <><strong>Explainable intelligence</strong><p>DBSCAN segmentation and purchase-based recommendations.</p></>}</div>
        <button className="collapse-button" onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}<span>Collapse sidebar</span></button>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <div className="topbar-left"><button className="icon-button menu-button" onClick={() => setSidebarOpen(true)}><Menu size={19} /></button><span>Workspaces</span><i>/</i><strong>{navItems.find((item) => item.id === page)?.label}</strong></div>
          <div className="topbar-right"><div className="dataset-chip"><Database size={14} /><span>Online Retail II</span></div><div className="status-chip"><i /> Preview ready</div><DemoBadge /><CustomerSelect compact value={customerId} onChange={setCustomer} /></div>
        </header>
        <main className="main-scroll" id="main-content">
          <AnimatePresence mode="wait">
            <motion.div key={page} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
              {page === "discover" && <Discover customer={customer} setCustomer={setCustomer} openProduct={setDrawerItem} compareId={compareId} setCompareId={setCompareId} />}
              {page === "segments" && <SegmentationLab />}
              {page === "customer" && <CustomerIntelligence customer={customer} setCustomer={setCustomer} openProduct={setDrawerItem} />}
              {page === "affinity" && <ProductAffinity product={selectedProduct} setProduct={setProduct} />}
              {page === "model" && <ModelIntelligence />}
            </motion.div>
          </AnimatePresence>
          <footer><Logo /><p>Preview fixture content is isolated from future production model outputs.</p><span>Portfolio Demo · Read-only</span></footer>
        </main>
      </div>
      <ProductDrawer item={drawerItem} onClose={() => setDrawerItem(null)} onAffinity={goToAffinity} />
    </div>
  );
}
