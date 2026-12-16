import { useState } from "react";
import { ArrowRight, Database, Info } from "lucide-react";
import { Area, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { CustomerSelect, Metric, PageHeading, Pagination, ProductVisual, ReasonTag, ResourceNotice,
  count, decimal, formatDate, money, segmentName } from "../components/WorkspaceUI";
import { api } from "../services/api";
import { useResource } from "../services/useResource";
import type { CustomerProfile, DashboardSummary, ProductRecommendation } from "../types/api";

export interface CustomerWorkspaceProps {
  customer: CustomerProfile;
  setCustomer: (id: string) => void;
  openProduct: (item: ProductRecommendation) => void;
  compareId: string;
  setCompareId: (id: string) => void;
  summary: DashboardSummary;
}

function PurchaseHistory({ customerId, openAffinity }: { customerId: string; openAffinity: (code: string) => void }) {
  const [offset, setOffset] = useState(0);
  const purchases = useResource((signal) => api.purchases(customerId, offset, signal), customerId + ":" + offset);
  return <section className="table-section purchase-history">
    <div className="section-title"><div><p className="eyebrow">Transaction detail</p><h2>Purchase history</h2></div>
      {purchases.data && <span>{count.format(purchases.data.total)} purchase lines</span>}
    </div>
    <ResourceNotice resource={purchases} loadingText="Loading invoice lines…" />
    {purchases.data?.total === 0 && <p className="resource-notice">No invoice lines found.</p>}
    {!!purchases.data?.items.length && <>
      <div className="table-scroll" tabIndex={0} role="region" aria-label="Purchase history table">
        <table><thead><tr><th>Invoice</th><th>Date</th><th>Product</th><th>Units</th><th>Unit price</th><th>Line total</th></tr></thead>
          <tbody>{purchases.data.items.map((line, index) => <tr key={offset + index}>
            <td>{line.invoice}</td><td>{formatDate(line.date)}</td>
            <td><button className="text-link" onClick={() => openAffinity(line.productCode)}>{line.description} · {line.productCode}</button></td>
            <td>{count.format(line.quantity)}</td><td>{money.format(line.unitPrice)}</td><td>{money.format(line.lineTotal)}</td>
          </tr>)}</tbody>
        </table>
      </div>
      <Pagination page={purchases.data} onChange={setOffset} />
    </>}
  </section>;
}

function CompareCustomers({ customerId, compareId, setCompareId }: { customerId: string; compareId: string; setCompareId: (id: string) => void }) {
  const comparison = useResource((signal) => api.compare(customerId, compareId, signal), customerId + ":" + compareId);
  const difference = comparison.data?.difference;
  return <section className="comparison-band customer-compare">
    <div><p className="eyebrow">Customer comparison</p><h2>Compare historical behavior</h2>
      <p>Differences are calculated as {customerId} minus {compareId}.</p>
    </div>
    <CustomerSelect label="Comparison customer" value={compareId} onChange={setCompareId} />
    <ResourceNotice resource={comparison} loadingText="Comparing customer profiles…" />
    {difference && <div className="compare-metrics">
      <Metric label="Recency difference" value={decimal.format(difference.recency) + " days"} />
      <Metric label="Order difference" value={count.format(difference.frequency)} />
      <Metric label="Spend difference" value={money.format(difference.monetary)} />
    </div>}
  </section>;
}

export default function CustomerIntelligence({ customer, setCustomer, openProduct, compareId, setCompareId, summary, openAffinity }: CustomerWorkspaceProps & {
  openAffinity: (code: string) => void;
}) {
  const recs = useResource((signal) => api.recommendations(customer.customerId, signal, 4), customer.customerId);
  const profiles = useResource(api.segments, "segments");
  const segment = profiles.data?.find((item) => item.id === customer.segmentId);
  const rfm = [
    { label: "Recency", display: decimal.format(customer.rfm.recency) + " days", value: customer.rfm.recency, median: segment?.medianRfm.recency },
    { label: "Frequency", display: count.format(customer.rfm.frequency) + " orders", value: customer.rfm.frequency, median: segment?.medianRfm.frequency },
    { label: "Monetary", display: money.format(customer.rfm.monetary), value: customer.rfm.monetary, median: segment?.medianRfm.monetary },
  ];
  return <div className="page customer-page">
    <PageHeading eyebrow="Customer intelligence" title="Behavior within the observed period."
      description="A read-only profile built from historical transactions, RFM features, and purchase-based recommendations."
      aside={<CustomerSelect value={customer.customerId} onChange={setCustomer} />} />
    <section className="identity-band">
      <div className="customer-monogram" aria-hidden="true">{customer.customerId.slice(-2)}</div>
      <div><span>Customer identifier</span><h2>{customer.customerId}</h2><p><Database size={14} /> Online Retail II · {customer.country}</p></div>
      <div className="identity-metrics">
        <Metric label="Observed orders" value={count.format(customer.orderCount)} />
        <Metric label="Historical spend" value={money.format(customer.totalSpend)} />
        <Metric label="Distinct products" value={count.format(customer.distinctProducts)} />
      </div>
    </section>
    <section className="customer-dashboard">
      <div className="behavior-panel">
        <div className="section-title"><div><p className="eyebrow">Purchase cadence</p><h2>Behavioral overview</h2></div>
          <span>{formatDate(customer.firstPurchase, false)} – {formatDate(customer.lastPurchase, false)}</span>
        </div>
        <div className="timeline-chart" aria-label="Monthly historical spend in GBP and order count">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart data={customer.timeline}>
              <CartesianGrid stroke="var(--border)" vertical={false} />
              <XAxis dataKey="month" minTickGap={20} tickFormatter={(month) => formatDate(month + "-01", false)} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis yAxisId="spend" width={50} tickFormatter={(value) => "£" + new Intl.NumberFormat("en-GB", { notation: "compact" }).format(value)} tick={{ fontSize: 10 }} />
              <YAxis yAxisId="orders" orientation="right" allowDecimals={false} width={30} tick={{ fontSize: 10 }} />
              <Tooltip formatter={(value, name) => [name === "Spend" ? money.format(Number(value)) : count.format(Number(value)), name]}
                labelFormatter={(month) => formatDate(month + "-01", false)} contentStyle={{ borderRadius: 12, border: "1px solid #E5E9E3" }} />
              <Legend />
              <Area yAxisId="spend" type="linear" dataKey="spend" name="Spend" fill="var(--green-soft)" stroke="var(--green)" strokeWidth={2} isAnimationActive={false} />
              <Line yAxisId="orders" type="linear" dataKey="orders" name="Orders" stroke="var(--warning)" strokeWidth={2} dot={{ r: 3 }} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </div>
      <aside className="rfm-panel">
        <p className="eyebrow">RFM position</p><h2>Customer features</h2>
        {rfm.map(({ label, display, value, median }) => <div className="rfm-bar" key={label}>
          <span>{label}<strong>{display}</strong></span>
          {median !== undefined && <i title={"Group median: " + decimal.format(median)}><b style={{ width: (100 * value / (value + median || 1)) + "%" }} /></i>}
        </div>)}
        <small>Recency is measured at {formatDate(summary.snapshotDate)}. Half a bar represents the group median.</small>
      </aside>
    </section>
    <section className="customer-lower">
      <div className="segment-membership"><p className="eyebrow">Fitted DBSCAN assignment</p><h2>{segmentName(customer.segmentId)}</h2>
        <ResourceNotice resource={profiles} loadingText="Loading segment profile…" />
        {segment && <p>{count.format(segment.customerCount)} customers · {segment.summary}</p>}
        <dl className="detail-list">
          <div><dt>First observed purchase</dt><dd>{formatDate(customer.firstPurchase)}</dd></div>
          <div><dt>Last observed purchase</dt><dd>{formatDate(customer.lastPurchase)}</dd></div>
          <div><dt>Average observed order</dt><dd>{money.format(customer.averageOrderValue)}</dd></div>
        </dl>
      </div>
      <div className="crm-insights"><p className="eyebrow">Historical customer observations</p><h2>Customer insights</h2>
        <ul>{customer.observations.map((item) => <li key={item.kind}><Info size={15} />
          <span><strong>{item.kind} · {item.text}</strong> {item.evidence}</span></li>)}</ul>
      </div>
    </section>
    <PurchaseHistory key={customer.customerId} customerId={customer.customerId} openAffinity={openAffinity} />
    <section className="mini-recommendations">
      <div className="section-title"><div><p className="eyebrow">Model-derived ranking</p><h2>Personalized product suggestions</h2></div></div>
      <ResourceNotice resource={recs} loadingText="Loading recommendations…" />
      {recs.data?.length === 0 && <p className="resource-notice">No unseen candidate products for this customer.</p>}
      <div className="mini-rec-grid">
        {recs.data?.map((item) => <button key={item.product.productCode} onClick={() => openProduct(item)}>
          <ProductVisual code={item.product.productCode} /><div><ReasonTag recommendation={item} /><strong>{item.product.description}</strong><span>{item.product.productCode}</span></div><ArrowRight size={15} />
        </button>)}
      </div>
    </section>
    <CompareCustomers customerId={customer.customerId} compareId={compareId} setCompareId={setCompareId} />
  </div>;
}
