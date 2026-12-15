import { useState } from "react";
import { Clock3, Database, GitBranch, Target } from "lucide-react";
import { CustomerSelect, Metric, ProductCard, ProductVisual, ResourceNotice, count, formatDate, money, segmentName } from "../components/WorkspaceUI";
import { api } from "../services/api";
import { useResource } from "../services/useResource";
import type { CustomerWorkspaceProps } from "./Customers";

const story = [
  { Icon: Database, title: "Analyze purchase history", copy: "Cleaned invoices establish the customer's purchased products." },
  { Icon: GitBranch, title: "Find related products", copy: "The model stores each candidate's strongest customer co-purchase relationships." },
  { Icon: Target, title: "Rank unseen products", copy: "Scores combine evidence across distinct purchases. Popularity fills remaining positions." },
];

export default function Discover({ customer, setCustomer, openProduct, compareId, setCompareId }: CustomerWorkspaceProps) {
  const [sort, setSort] = useState("rank");
  const recs = useResource((signal) => api.recommendations(customer.customerId, signal), customer.customerId);
  const comparison = useResource((signal) => api.recommendations(compareId, signal, 3), compareId);
  const recommendations = recs.data?.slice().sort((a, b) => sort === "price"
    ? a.product.unitPrice - b.product.unitPrice
    : a.rank - b.rank);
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
          <Metric label="Orders" value={count.format(customer.orderCount)} />
          <Metric label="Historical spend" value={money.format(customer.totalSpend)} />
          <Metric label="Last observed" value={formatDate(customer.lastPurchase, false)} />
          <Metric label="Segment" value={segmentName(customer.segmentId)} />
        </div>
        <p><Clock3 size={14} /> Purchase history from Online Retail II</p>
      </div>
    </section>
    <section className="recommendation-section">
      <div className="section-title">
        <div><p className="eyebrow">Purchase evidence</p><h2>Recommended for {customer.customerId}</h2></div>
        <label className="inline-field">Sort by<select value={sort} onChange={(event) => setSort(event.target.value)}>
          <option value="rank">Recommendation rank</option><option value="price">Lowest historical price</option>
        </select></label>
      </div>
      <ResourceNotice resource={recs} loadingText="Ranking products from historical purchases…" />
      {recommendations?.length === 0 && <p className="resource-notice">This customer has already purchased every available candidate.</p>}
      <div className="product-grid" aria-busy={recs.loading}>
        {recommendations?.map((item) => <ProductCard key={item.product.productCode} recommendation={item} onOpen={() => openProduct(item)} />)}
      </div>
    </section>
    <section className="personalization-story">
      <div><p className="eyebrow">Recommendation method</p><h2>How personalization works</h2></div>
      {story.map(({ Icon, title, copy }) => <article key={title}><Icon size={19} /><h3>{title}</h3><p>{copy}</p></article>)}
    </section>
    <section className="comparison-band">
      <div><p className="eyebrow">Compare personalization</p><h2>See how the collection changes</h2><p>Choose another historical customer to compare the top three recommendations.</p></div>
      <CustomerSelect label="Comparison customer" value={compareId} onChange={setCompareId} />
      <div className="mini-products">
        <ResourceNotice resource={comparison} loadingText="Loading comparison recommendations…" />
        {comparison.data?.length === 0 && <p className="resource-notice">No unseen candidate products for this customer.</p>}
        {comparison.data?.map((item) => <button key={item.product.productCode} onClick={() => openProduct(item)}>
          <ProductVisual code={item.product.productCode} /><span>{item.product.description}</span>
        </button>)}
      </div>
    </section>
  </div>;
}

