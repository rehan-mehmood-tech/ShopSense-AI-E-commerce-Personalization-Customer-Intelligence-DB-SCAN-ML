import type {
  ClusterProjectionPoint,
  ClusteringDiagnostics,
  CustomerComparison,
  CustomerProfile,
  CustomerSummary,
  CustomerTransaction,
  DashboardSummary,
  DBSCANConfiguration,
  ModelMetadata,
  PageResult,
  ProductAffinityResult,
  ProductRecommendation,
  ProductSummary,
  RecommendationDiagnostics,
  SegmentProfile,
} from "../types/api";

let base = (import.meta.env.VITE_API_BASE_URL || "/api/v1").replace(/\/$/, "");

export function setApiBaseUrl(url: string) {
  base = url;
}
const encoded = encodeURIComponent;
type Query = Record<string, string | number | boolean | undefined>;

async function request<T>(path: string, signal: AbortSignal, query: Query = {}): Promise<T> {
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value != null && value !== "") params.set(key, String(value));
  });
  const suffix = params.size ? "?" + params : "";
  const timeout = AbortSignal.timeout(90_000);
  let response: Response;
  try {
    response = await fetch(base + path + suffix, {
      signal: AbortSignal.any([signal, timeout]),
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(timeout.aborted ? "The historical data service took too long to respond." : "The historical data service could not be reached.");
  }
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new Error("The historical data service is unavailable.");
  }
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(typeof payload.detail === "string" ? payload.detail : "The request could not be completed (" + response.status + ").");
  }
  return payload as T;
}

export const api = {
  summary: (signal: AbortSignal) => request<DashboardSummary>("/dashboard/summary", signal),
  customers: (signal: AbortSignal, query: Query) => request<PageResult<CustomerSummary>>("/customers", signal, query),
  customer: (id: string, signal: AbortSignal) => request<CustomerProfile>("/customers/" + encoded(id), signal),
  compare: (primary: string, comparison: string, signal: AbortSignal) =>
    request<CustomerComparison>("/customers/compare", signal, { primary, comparison }),
  purchases: (id: string, offset: number, signal: AbortSignal) =>
    request<PageResult<CustomerTransaction>>("/customers/" + encoded(id) + "/purchases", signal, { offset, limit: 12 }),
  recommendations: (id: string, signal: AbortSignal, limit = 6) =>
    request<ProductRecommendation[]>("/customers/" + encoded(id) + "/recommendations", signal, { limit }),
  products: (signal: AbortSignal, query: Query) => request<PageResult<ProductSummary>>("/products", signal, query),
  product: (code: string, signal: AbortSignal) => request<ProductSummary>("/products/" + encoded(code), signal),
  affinity: (code: string, signal: AbortSignal) => request<ProductAffinityResult>("/products/" + encoded(code) + "/affinity", signal),
  segments: (signal: AbortSignal) => request<SegmentProfile[]>("/segments", signal),
  projection: (signal: AbortSignal) => request<ClusterProjectionPoint[]>("/segments/projection", signal),
  configurations: (signal: AbortSignal) => request<DBSCANConfiguration[]>("/segments/configurations", signal),
  clustering: (signal: AbortSignal) => request<ClusteringDiagnostics>("/segments/diagnostics", signal),
  modelInfo: (signal: AbortSignal) => request<ModelMetadata>("/model-info", signal),
  recommendationDiagnostics: (signal: AbortSignal) => request<RecommendationDiagnostics>("/diagnostics/recommendations", signal),
};
