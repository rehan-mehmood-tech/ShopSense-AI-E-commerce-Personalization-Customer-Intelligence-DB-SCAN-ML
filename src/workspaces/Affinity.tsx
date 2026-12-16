import { useState } from "react";
import { ArrowRight, Info, Search } from "lucide-react";
import { Metric, PageHeading, Pagination, ProductVisual, ResourceNotice, count, money } from "../components/WorkspaceUI";
import { api } from "../services/api";
import { useDebounced, useResource } from "../services/useResource";
import type { ProductAffinityResult, ProductSummary } from "../types/api";

function ProductSearch({ selected, onSelect }: { selected: string; onSelect: (code: string) => void }) {
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState("all");
  const debounced = useDebounced(query);
  const result = useResource((signal) => api.products(signal, {
    q: debounced, offset, limit: 16, candidates: filter === "all" ? undefined : filter === "trained",
  }), JSON.stringify([debounced, offset, filter]));
  return <div className="catalog-panel">
    <label className="search-box"><Search size={16} /><input aria-label="Search product code or description"
      value={query} onChange={(event) => { setQuery(event.target.value); setOffset(0); }} placeholder="Search code or description" /></label>
    <label className="inline-field">Catalog<select value={filter} onChange={(event) => { setFilter(event.target.value); setOffset(0); }}>
      <option value="all">All products</option><option value="trained">Model candidates</option><option value="outside">Outside model index</option>
    </select></label>
    <div className="catalog-list">
      {debounced !== query ? <p className="resource-notice" role="status">Searching the catalog…</p> : <>
        <ResourceNotice resource={result} loadingText="Loading catalog…" />
        {result.data?.total === 0 && <p className="resource-notice">No products match these filters.</p>}
        {result.data?.items.map((product) => <button className={selected === product.productCode ? "active" : ""}
          aria-pressed={selected === product.productCode} key={product.productCode} onClick={() => onSelect(product.productCode)}>
          <span>{product.productCode}</span><strong>{product.description}</strong><small>{count.format(product.customerSupport)} customers</small>
        </button>)}
      </>}
    </div>
    {debounced === query && result.data && <Pagination page={result.data} onChange={setOffset} />}
  </div>;
}

function RelationshipMap({ product, result, select }: { product: ProductSummary; result: ProductAffinityResult; select: (code: string) => void }) {
  const maxShared = Math.max(1, ...result.items.map((item) => item.sharedCustomers));
  return <div className="network-map">
    <svg viewBox="0 0 900 420" role="group" aria-label="Related product network">
      {result.items.map((item, index) => {
        const { product: neighbor, score, sharedCustomers } = item;
        const angle = (Math.PI * 2 * index) / result.items.length - Math.PI / 2;
        const x = 450 + Math.cos(angle) * 260;
        const y = 210 + Math.sin(angle) * 145;
        const strength = score ?? sharedCustomers / maxShared;
        return <g key={neighbor.productCode}>
          <line x1="450" y1="210" x2={x} y2={y} stroke="var(--green)" strokeOpacity={0.3 + 0.5 * strength} strokeWidth={1.5 + 8 * strength} strokeLinecap="round" />
          <g className="network-node" role="button" tabIndex={0} aria-label={"Explore " + neighbor.description + " from the relationship map"}
            onClick={() => select(neighbor.productCode)} onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") { event.preventDefault(); select(neighbor.productCode); }
            }}>
            <circle cx={x} cy={y} r="39" fill={index % 2 ? "#EFF3F0" : "#F5F0E7"} stroke="#D8DED9" />
            <text x={x} y={y + 4} textAnchor="middle">{neighbor.productCode}</text>
          </g>
        </g>;
      })}
      <circle cx="450" cy="210" r="62" fill="var(--green)" />
      <text x="450" y="205" textAnchor="middle" style={{ fill: "white", fontSize: 16, fontWeight: 700 }}>{product.productCode}</text>
      <text x="450" y="228" textAnchor="middle" style={{ fill: "#DCE9E2", fontSize: 12 }}>selected product</text>
    </svg>
  </div>;
}

const strategies = [
  ["Customer purchase history", "Distinct products from historical invoices form the input for known customers."],
  ["Item-to-item similarity", "The stored graph compares binary customer purchase histories using cosine similarity."],
  ["Historical overlap", "Products outside the model index can still be explored by counting shared buyers."],
  ["Global popularity", "Recommendations can fill remaining positions with eligible candidates ranked by distinct buyers."],
];

export default function ProductAffinity({ productCode, setProduct }: { productCode: string; setProduct: (code: string) => void }) {
  const item = useResource((signal) => api.product(productCode, signal), productCode);
  const related = useResource((signal) => api.affinity(productCode, signal), productCode);
  const product = item.data;
  const relationship = related.data;
  const method = relationship?.method;
  return <div className="page">
    <PageHeading eyebrow="Product affinity" title="Explore purchasing relationships."
      description="Inspect products connected by customers who purchased both during the observation period." />
    <section className="affinity-layout">
      <ProductSearch selected={productCode} onSelect={setProduct} />
      <div className="product-focus">
        <ResourceNotice resource={item} loadingText="Loading product details…" />
        {product && <>
          <div className="focus-header"><ProductVisual code={product.productCode} />
            <div><p className="eyebrow">Selected product</p><h2>{product.description}</h2>
              <p>{product.productCode} · {product.isCandidate ? "Model candidate" : "Outside the trained candidate index"}</p>
            </div>
          </div>
          <div className="focus-metrics">
            <Metric label="Historical orders" value={count.format(product.orderSupport)} />
            <Metric label="Distinct customers" value={count.format(product.customerSupport)} />
            <Metric label="Median price" value={money.format(product.unitPrice)} />
          </div>
          <div className="focus-metrics">
            <Metric label="Units sold" value={count.format(product.totalUnits)} />
            <Metric label="Purchase lines" value={count.format(product.purchaseLines)} />
            <Metric label="Historical revenue" value={money.format(product.historicalRevenue)} />
          </div>
        </>}
      </div>
    </section>
    {product && <section className="network-section">
      <div className="section-title">
        <div><p className="eyebrow">Customer co-purchase</p><h2>Product relationship map</h2></div>
        {method && <span>{method === "customer_cosine" ? "Line width reflects stored cosine similarity" : "Line width reflects shared historical buyers"}</span>}
      </div>
      <ResourceNotice resource={related} loadingText="Loading product relationships…" />
      {relationship?.items.length === 0 && <p className="resource-notice">No historical relationships are available for this product.</p>}
      {!!relationship?.items.length && <RelationshipMap product={product} result={relationship} select={setProduct} />}
    </section>}
    <section className="affinity-lower">
      {relationship && <div className="ranked-list">
        <div className="section-title"><div><p className="eyebrow">Customer co-purchase</p><h2>{method === "customer_cosine" ? "Similar purchasing patterns" : "Products with shared buyers"}</h2></div></div>
        {method === "observed_overlap" && <p className="affinity-note"><Info size={15} /> This SKU is outside the trained candidate index. The ranking counts shared buyers in the cleaned transactions.</p>}
        {relationship.items.map(({ product: neighbor, score, sharedCustomers }, index) => <button key={neighbor.productCode} onClick={() => setProduct(neighbor.productCode)}>
          <span className="rank">{index + 1}</span><div><strong>{neighbor.description}</strong>
            <small>{neighbor.productCode} · {count.format(sharedCustomers)} shared customers</small></div>
          {score !== null && <span className="score" title="Cosine similarity">{score.toFixed(3)}</span>}<ArrowRight size={15} />
        </button>)}
      </div>}
      {product && <aside className="strategy-panel"><p className="eyebrow">Ranking logic</p><h2>Recommendation strategies</h2>
        {strategies.map(([title, copy], index) => <div key={title}><span>{index + 1}</span><p><strong>{title}</strong>{copy}</p></div>)}
        <p className="not-ai"><Info size={15} /> Shared buyers can purchase the products on different invoices.</p>
      </aside>}
    </section>
  </div>;
}
