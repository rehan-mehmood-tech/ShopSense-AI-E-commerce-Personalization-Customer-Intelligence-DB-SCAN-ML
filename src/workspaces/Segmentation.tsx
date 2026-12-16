import { useMemo, useRef, useState } from "react";
import { ArrowRight, FileText, Info, SlidersHorizontal } from "lucide-react";
import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from "recharts";
import { CustomerSelect, Metric, PageHeading, ResourceNotice, count, decimal, money, segmentName } from "../components/WorkspaceUI";
import { api } from "../services/api";
import { useResource } from "../services/useResource";
import type { ClusterProjectionPoint, DBSCANConfiguration, SegmentProfile } from "../types/api";

function exportProfiles(segments: SegmentProfile[]) {
  const rows = [
    ["segment_id", "customers", "median_frequency", "median_monetary_gbp", "median_recency_days", "historical_revenue_gbp"],
    ...segments.map((item) => [item.id, item.customerCount, item.medianRfm.frequency,
      item.medianRfm.monetary, item.medianRfm.recency, item.totalRevenue]),
  ];
  const url = URL.createObjectURL(new Blob([rows.map((row) => row.join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "shopsense-segment-profiles.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ProjectionTooltip({ active, payload }: { active?: boolean; payload?: readonly { payload?: unknown }[] }) {
  const point = payload?.[0]?.payload as ClusterProjectionPoint | undefined;
  if (!active || !point?.rfm) return null;
  return <div className="chart-tooltip"><strong>{point.customerId}</strong><span>{segmentName(point.segmentId)}</span>
    <small>R {decimal.format(point.rfm.recency)}d · F {point.rfm.frequency} · M {money.format(point.rfm.monetary)}</small>
  </div>;
}

function ConfigurationStats({ config }: { config: DBSCANConfiguration }) {
  return <>
    <div className="config-values"><Metric label="eps" value={String(config.eps)} /><Metric label="min_samples" value={String(config.minSamples)} /></div>
    <dl className="detail-list">
      <div><dt>Preprocessing</dt><dd>log1p + {config.scaler}</dd></div>
      <div><dt>Features</dt><dd>{config.features.join(", ")}</dd></div>
      <div><dt>Clusters / noise</dt><dd>{config.clusters} / {config.noisePercent}%</dd></div>
      <div><dt>Silhouette</dt><dd>{config.silhouette ?? "Undefined for one cluster"}</dd></div>
      <div><dt>Davies–Bouldin</dt><dd>{config.daviesBouldin ?? "Undefined for one cluster"}</dd></div>
    </dl>
    {config.matchesFittedParameters && <p>These parameters were used for the full fit. The metrics here describe the tuning sample.</p>}
  </>;
}

export default function SegmentationLab({ customerId, selectCustomer, openCustomer }: {
  customerId: string; selectCustomer: (id: string) => void; openCustomer: (id: string) => void;
}) {
  const [selectedCluster, setSelectedCluster] = useState<number | "all">("all");
  const [configId, setConfigId] = useState("");
  const [showComparison, setShowComparison] = useState(false);
  const comparisons = useRef<HTMLDetailsElement>(null);
  const configs = useResource(api.configurations, "configurations");
  const clusters = useResource(api.segments, "segments");
  const diagnostics = useResource(api.clustering, "clustering");
  const projection = useResource(api.projection, "projection");
  const config = configs.data?.find((item) => item.id === configId) ??
    configs.data?.find((item) => item.matchesFittedParameters) ?? configs.data?.[0];
  const groups = useMemo(() => {
    const result = new Map<number, ClusterProjectionPoint[]>();
    projection.data?.forEach((point) => {
      const group = result.get(point.segmentId) ?? [];
      group.push(point);
      result.set(point.segmentId, group);
    });
    return result;
  }, [projection.data]);
  const chosen = projection.data?.find((point) => point.customerId === customerId);
  const fitted = diagnostics.data;
  function showExperiments() {
    setShowComparison(true);
    requestAnimationFrame(() => {
      comparisons.current?.scrollIntoView({ block: "start" });
      comparisons.current?.querySelector("summary")?.focus({ preventScroll: true });
    });
  }

  return <div className="page">
    <PageHeading eyebrow="Segmentation lab" title="Discover patterns in customer behavior."
      description="Density-based clustering groups similar recency, frequency, and monetary profiles."
      aside={<button className="secondary-button" onClick={showExperiments}><SlidersHorizontal size={15} /> Compare configurations</button>} />
    <ResourceNotice resource={diagnostics} loadingText="Loading fitted diagnostics…" />
    {fitted && <section className="summary-strip">
      <Metric label="Customers analyzed" value={count.format(fitted.total_customers)} detail="Full historical fit" />
      <Metric label="Discovered clusters" value={String(fitted.clusters)} detail={"Silhouette " + fitted.silhouette_assigned_only} />
      <Metric label="Noise / unassigned" value={count.format(fitted.noise_customers)} detail={fitted.noise_percent + "% of customers"} />
      <div className="summary-note"><Info size={17} /><p><strong>Noise is contextual.</strong> DBSCAN assigns label −1 to profiles outside the fitted dense regions.</p></div>
    </section>}
    <section className="lab-layout">
      <div className="chart-panel">
        <div className="section-title"><div><p className="eyebrow">PCA projection</p><h2>Customer density map</h2></div>
          {fitted && <span>{fitted.pca_explained_variance_percent}% variance across two components</span>}
        </div>
        <ResourceNotice resource={clusters} loadingText="Loading cluster profiles…" />
        <ResourceNotice resource={projection} loadingText="Loading customer coordinates…" />
        {clusters.data && <div className="cluster-legend" aria-label="Visible segments">
          <button className={selectedCluster === "all" ? "active" : ""} aria-pressed={selectedCluster === "all"} onClick={() => setSelectedCluster("all")}>All customers</button>
          {clusters.data.map((segment) => <button className={selectedCluster === segment.id ? "active" : ""}
            aria-pressed={selectedCluster === segment.id} key={segment.id} onClick={() => setSelectedCluster(segment.id)}><i style={{ background: segment.color }} />{segment.label}</button>)}
        </div>}
        {projection.data && clusters.data && <>
          <div className="scatter-wrap" aria-label="Customer PCA scatter plot">
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ScatterChart margin={{ top: 14, right: 12, bottom: 15, left: 9 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 5" />
                <XAxis type="number" dataKey="x" name="PCA component 1" domain={["dataMin", "dataMax"]}
                  tickFormatter={(value) => decimal.format(value)} tick={{ fontSize: 11 }}
                  label={{ value: "PCA component 1", position: "insideBottom", offset: -8, fontSize: 11 }} />
                <YAxis type="number" dataKey="y" name="PCA component 2" width={52} domain={["dataMin", "dataMax"]}
                  tickFormatter={(value) => decimal.format(value)} tick={{ fontSize: 11 }}
                  label={{ value: "PCA component 2", angle: -90, position: "insideLeft", fontSize: 11 }} />
                <ZAxis range={[24, 24]} />
                <Tooltip content={<ProjectionTooltip />} cursor={{ strokeDasharray: "3 3" }} isAnimationActive={false} />
                {clusters.data.filter((segment) => selectedCluster === "all" || selectedCluster === segment.id).map((segment) => <Scatter
                  key={segment.id} name={segment.label} data={groups.get(segment.id) ?? []} fill={segment.color}
                  opacity={segment.isNoise ? .68 : .42} isAnimationActive={false}
                  onClick={(entry) => {
                    const point = entry.payload as ClusterProjectionPoint | undefined;
                    if (point) selectCustomer(point.customerId);
                  }} />)}
                {chosen && (selectedCluster === "all" || chosen.segmentId === selectedCluster) && <Scatter
                  name="Selected customer" data={[chosen]} fill="var(--gold)" stroke="var(--ink)" isAnimationActive={false}
                  shape="diamond" onClick={() => openCustomer(chosen.customerId)} />}
              </ScatterChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-selection">
            <CustomerSelect label="Find a plotted customer" value={chosen?.customerId}
              segment={selectedCluster === "all" ? undefined : selectedCluster} onChange={selectCustomer} />
            {chosen && <div><span>{segmentName(chosen.segmentId)} · PCA ({decimal.format(chosen.x)}, {decimal.format(chosen.y)})</span>
              <button className="secondary-button" onClick={() => openCustomer(chosen.customerId)}>View customer profile <ArrowRight size={14} /></button></div>}
          </div>
        </>}
      </div>
      <aside className="config-panel">
        <p className="eyebrow">Historical tuning</p><h2>Configuration explorer</h2>
        <p>Inspect runs on the same 2,500-customer tuning sample. The scatter plot shows the saved full fit.</p>
        <ResourceNotice resource={configs} loadingText="Loading tuning experiments…" />
        {config && <>
          <label>Configuration<select value={config.id} onChange={(event) => setConfigId(event.target.value)}>
            {configs.data?.map((item) => <option key={item.id} value={item.id}>{item.eps} / {item.minSamples}</option>)}
          </select></label>
          <ConfigurationStats config={config} />
          <button className="primary-button full" onClick={showExperiments}>View experiment table <ArrowRight size={15} /></button>
        </>}
      </aside>
    </section>
    {clusters.data && <>
      <section className="segment-profiles">
        <div className="section-title"><div><p className="eyebrow">Behavioral structure</p><h2>Cluster profiles</h2></div></div>
        <div className="profile-grid">{clusters.data.map((segment) => <article key={segment.id}>
          <div className="profile-head"><i style={{ background: segment.color }} /><strong>{segment.label}</strong><span>{count.format(segment.customerCount)} customers</span></div>
          <div className="rfm-row">
            <Metric label="Median recency" value={decimal.format(segment.medianRfm.recency) + "d"} />
            <Metric label="Frequency" value={decimal.format(segment.medianRfm.frequency)} />
            <Metric label="Monetary" value={money.format(segment.medianRfm.monetary)} />
          </div><p>{segment.summary}</p>
        </article>)}</div>
      </section>
      <section className="table-section">
        <div className="section-title"><div><p className="eyebrow">Side-by-side</p><h2>Segment comparison</h2></div>
          <button className="secondary-button" onClick={() => exportProfiles(clusters.data!)}><FileText size={15} /> Export CSV</button>
        </div>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Segment comparison table">
          <table><thead><tr><th>Segment</th><th>Customers</th><th>Median orders</th><th>Median spend</th><th>Median recency</th><th>Historical revenue</th></tr></thead>
            <tbody>{clusters.data.map((item) => <tr key={item.id}>
              <td><i style={{ background: item.color }} />{item.label}</td><td>{count.format(item.customerCount)}</td>
              <td>{decimal.format(item.medianRfm.frequency)}</td><td>{money.format(item.medianRfm.monetary)}</td>
              <td>{decimal.format(item.medianRfm.recency)} days</td><td>{money.format(item.totalRevenue)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </section>
    </>}
    <details className="table-section tuning-table" ref={comparisons} open={showComparison} onToggle={(event) => setShowComparison(event.currentTarget.open)}>
      <summary>Historical configuration comparison</summary>
      <ResourceNotice resource={configs} />
      {configs.data && <div className="table-scroll" tabIndex={0} role="region" aria-label="Historical tuning results">
        <table><thead><tr><th>eps</th><th>min_samples</th><th>Clusters</th><th>Noise</th><th>Silhouette</th><th>Davies–Bouldin</th></tr></thead>
          <tbody>{configs.data.map((item) => <tr key={item.id} className={item.id === config?.id ? "selected-config" : undefined}>
            <td>{item.eps}</td><td>{item.minSamples}</td><td>{item.clusters}</td><td>{item.noisePercent}%</td>
            <td>{item.silhouette ?? "—"}</td><td>{item.daviesBouldin ?? "—"}</td>
          </tr>)}</tbody>
        </table>
      </div>}
    </details>
  </div>;
}
