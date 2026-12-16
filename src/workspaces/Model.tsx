import { useState } from "react";
import { Activity, ArrowRight, BarChart3, Box, Database, GitBranch, Info, Layers3, RefreshCw, SlidersHorizontal, UsersRound } from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Metric, PageHeading, ResourceNotice, count, formatDate, money, percent } from "../components/WorkspaceUI";
import { api } from "../services/api";
import { useResource } from "../services/useResource";
import type { DashboardSummary, OfflineResult } from "../types/api";

const pipeline = [
  { label: "Raw transactions", Icon: Database }, { label: "Clean & validate", Icon: RefreshCw },
  { label: "Customer RFM", Icon: UsersRound }, { label: "log1p + scaling", Icon: SlidersHorizontal },
  { label: "DBSCAN", Icon: Layers3 }, { label: "Cluster profiles", Icon: BarChart3 },
  { label: "Export artifacts", Icon: Box },
];

function EvaluationTable({ results }: { results: OfflineResult[] }) {
  return <div className="table-scroll" tabIndex={0} role="region" aria-label="Offline model and popularity baseline comparison">
    <table><thead><tr><th>K</th><th>Method</th><th>Precision</th><th>Recall</th><th>Hit rate</th></tr></thead>
      <tbody>{results.flatMap((item) => [
        { label: "Item similarity", value: item.model }, { label: "Popularity baseline", value: item.popularity_baseline },
      ].map(({ label, value }) => <tr key={item.k + label}>
        <td>{item.k}</td><td>{label}</td><td>{percent.format(value.precision)}</td><td>{percent.format(value.recall)}</td><td>{percent.format(value.hit_rate)}</td>
      </tr>))}</tbody>
    </table>
  </div>;
}

export default function ModelIntelligence({ summary }: { summary: DashboardSummary }) {
  const model = useResource(api.modelInfo, "model");
  const configurations = useResource(api.configurations, "configurations");
  const recommendations = useResource(api.recommendationDiagnostics, "recommendation-diagnostics");
  const [minSamples, setMinSamples] = useState<number>();
  const info = model.data;
  const fit = info?.clustering;
  const comparisonMin = minSamples ?? fit?.min_samples;
  const experiments = configurations.data?.filter((item) => item.minSamples === comparisonMin);
  const evaluation = recommendations.data;
  return <div className="page model-page">
    <PageHeading eyebrow="Model intelligence" title="Technical transparency, by default."
      description="Inspect the fitted clustering model, the recommendation pipeline, and their historical evaluation."
      aside={info && <span className="artifact-id"><Activity size={14} /> Artifact {info.version}</span>} />
    <ResourceNotice resource={model} loadingText="Loading model metadata…" />
    {info && fit && <>
      <section className="model-hero">
        <div className="algorithm-mark" aria-hidden="true"><svg viewBox="0 0 160 160">{Array.from({ length: 20 }, (_, index) => <circle key={index}
          cx={30 + (index % 5) * 25 + Math.sin(index) * 5} cy={30 + Math.floor(index / 5) * 28 + Math.cos(index) * 5} r={index % 3 === 0 ? 6 : 4} />)}</svg></div>
        <div><p className="eyebrow">Primary algorithm</p><h2>{fit.algorithm}</h2><p>Density-Based Spatial Clustering of Applications with Noise</p></div>
        <dl><div><dt>Learning type</dt><dd>Unsupervised</dd></div><div><dt>Feature engineering</dt><dd>RFM</dd></div>
          <div><dt>Dataset</dt><dd><a href={info.dataset_source}>{info.dataset}</a></dd></div><div><dt>RFM snapshot</dt><dd>{formatDate(info.snapshot_date)}</dd></div></dl>
      </section>
      <section className="dataset-summary summary-strip">
        <Metric label="Cleaned purchase lines" value={count.format(summary.transactionCount)} detail={count.format(info.raw_rows) + " original rows"} />
        <Metric label="Historical invoices" value={count.format(summary.invoiceCount)} detail={count.format(summary.customerCount) + " customers"} />
        <Metric label="Historical revenue" value={money.format(summary.historicalRevenue)} detail={count.format(summary.productCount) + " products"} />
        <div className="summary-note"><Database size={16} /><p><strong>Observation window</strong> {formatDate(summary.observationStart)} – {formatDate(summary.observationEnd)}</p></div>
      </section>
      <section className="pipeline-section">
        <div className="section-title"><div><p className="eyebrow">Saved training pipeline</p><h2>Clustering pipeline</h2></div></div>
        <div className="pipeline">{pipeline.map(({ label, Icon }, index) => <div className="pipeline-step" key={label}>
          <Icon size={19} /><strong>{label}</strong>{index < pipeline.length - 1 && <ArrowRight className="pipeline-arrow" size={16} />}
        </div>)}</div>
      </section>
      <section className="model-grid">
        <div className="technical-panel"><p className="eyebrow">Full dataset fit</p><h2>Hyperparameters</h2>
          <dl className="parameter-list">
            <div><dt>eps</dt><dd>{fit.eps}</dd></div><div><dt>min_samples</dt><dd>{fit.min_samples}</dd></div>
            <div><dt>Distance</dt><dd>{fit.metric}</dd></div><div><dt>Preprocessing</dt><dd>log1p → {fit.scaler}</dd></div>
            <div><dt>Features</dt><dd>{fit.features.join(", ")}</dd></div>
            <div><dt>Clusters / noise</dt><dd>{fit.clusters} / {count.format(fit.noise_customers)}</dd></div>
            <div><dt>scikit-learn</dt><dd>{info.versions.scikit_learn}</dd></div>
            <div><dt>Training Python</dt><dd>{info.versions.python}</dd></div>
            <div><dt>Training Pandas</dt><dd>{info.versions.pandas}</dd></div>
            <div><dt>Training NumPy</dt><dd>{info.versions.numpy}</dd></div>
          </dl>
        </div>
        <div className="diagnostics-panel">
          <div className="section-title"><div><p className="eyebrow">Clustering diagnostics</p><h2>Evaluation context</h2></div></div>
          <div className="diagnostic-empty"><Info size={22} /><div>
            <strong>Silhouette {fit.silhouette_assigned_only} · Davies–Bouldin {fit.davies_bouldin_assigned_only}</strong>
            <p>{fit.evaluation_note} The first two PCA components explain {fit.pca_explained_variance_percent}% of scaled variance.</p>
          </div></div>
          <ResourceNotice resource={configurations} />
          {experiments?.length ? <>
            <label className="inline-field">Tuning sample min_samples
              <select value={comparisonMin} onChange={(event) => setMinSamples(Number(event.target.value))}>
                {[...new Set(configurations.data?.map((item) => item.minSamples))].map((value) => <option key={value}>{value}</option>)}
              </select>
            </label>
            <div className="config-chart" aria-label="Tuning sample noise ratio by eps">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <LineChart data={experiments}><CartesianGrid stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="eps" axisLine={false} tickLine={false} />
                  <YAxis unit="%" width={44} axisLine={false} tickLine={false} />
                  <Tooltip labelFormatter={(value) => "eps " + value} formatter={(value) => [value + "%", "Noise"]} />
                  <Line dataKey="noisePercent" stroke="var(--green)" strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <small>Noise by eps across the historical 2,500-customer tuning sample.</small>
          </> : null}
        </div>
      </section>
    </>}
    <section className="recommendation-eval">
      <div><p className="eyebrow">Offline evaluation</p><h2>Recommendation diagnostics</h2>
        {evaluation && <p>The notebook held out the last historical invoice separately for each evaluated customer.
          The item model sums stored similarities over distinct purchases and uses popularity to fill remaining positions.</p>}
      </div>
      <ResourceNotice resource={recommendations} loadingText="Loading offline recommendation metrics…" />
      {evaluation && <>
        <div className="unavailable-metrics">
          <Metric label="Evaluated customers" value={count.format(evaluation.evaluation_customers)} />
          <Metric label="Candidate catalog" value={count.format(evaluation.candidate_products) + " / " + count.format(evaluation.total_products)} />
          <Metric label="Catalog coverage @10" value={percent.format(evaluation.metrics_at_10.catalog_coverage)} />
        </div>
        <div className="model-eval-table"><EvaluationTable results={[evaluation.metrics_at_5, evaluation.metrics_at_10]} /></div>
        <p className="eval-note"><Info size={16} /> {percent.format(evaluation.metrics_at_10.heldout_candidate_coverage)} of held-out product occurrences were eligible; evaluation used historical purchases and a per-customer holdout.</p>
      </>}
    </section>
    {info && <section className="limitations">
      <div><p className="eyebrow">Interpretation</p><h2>Limitations &amp; methodology</h2>
        <p>DBSCAN assigns historical segments. A separate item-to-item model provides product relationships.</p>
      </div>
      <div className="limitation-grid">{info.limitations.map((text) => <article key={text}><p>{text}</p></article>)}
        <article><GitBranch size={15} /><p>The item model stores up to 40 outgoing neighbors per candidate. Scores measure overlap in historical buyer sets, so outgoing neighbors can differ by direction.</p></article>
      </div>
    </section>}
  </div>;
}
