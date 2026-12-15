export interface PageResult<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface RFMFeatures {
  recency: number;
  frequency: number;
  monetary: number;
}

export interface CustomerSummary {
  customerId: string;
  country: string;
  orderCount: number;
  totalSpend: number;
  lastPurchase: string;
  segmentId: number;
}

export interface CustomerProfile extends CustomerSummary {
  firstPurchase: string;
  rfm: RFMFeatures;
  distinctProducts: number;
  units: number;
  averageOrderValue: number;
  timeline: { month: string; orders: number; spend: number }[];
  observations: { kind: string; text: string; evidence: string }[];
}

export interface CustomerComparison {
  primary: CustomerSummary;
  comparison: CustomerSummary;
  difference: RFMFeatures;
}

export interface CustomerTransaction {
  invoice: string;
  date: string;
  productCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface ProductSummary {
  productCode: string;
  description: string;
  unitPrice: number;
  orderSupport: number;
  customerSupport: number;
  totalUnits: number;
  purchaseLines: number;
  historicalRevenue: number;
  isCandidate: boolean;
  observedPriceRange: [number, number];
}

export interface ProductRecommendation {
  product: ProductSummary;
  score: number | null;
  rank: number;
  reason: {
    source: "item_similarity" | "global_popularity";
    label: string;
    explanation: string;
    evidence: string;
  };
  previouslyPurchased: boolean;
}

export interface RelatedProduct {
  product: ProductSummary;
  score: number | null;
  sharedCustomers: number;
}

export interface ProductAffinityResult {
  method: "customer_cosine" | "observed_overlap";
  items: RelatedProduct[];
}

export interface SegmentProfile {
  id: number;
  label: string;
  color: string;
  isNoise: boolean;
  customerCount: number;
  medianRfm: RFMFeatures;
  totalRevenue: number;
  customerPercent: number;
  summary: string;
}

export interface ClusterProjectionPoint {
  customerId: string;
  x: number;
  y: number;
  segmentId: number;
  rfm: RFMFeatures;
}

export interface DBSCANConfiguration {
  id: string;
  eps: number;
  minSamples: number;
  scaler: string;
  features: string[];
  matchesFittedParameters: boolean;
  clusters: number;
  noisePercent: number;
  silhouette: number | null;
  daviesBouldin: number | null;
}

export interface ClusteringDiagnostics {
  algorithm: string;
  features: string[];
  scaler: string;
  metric: string;
  eps: number;
  min_samples: number;
  total_customers: number;
  clusters: number;
  noise_customers: number;
  noise_percent: number;
  silhouette_assigned_only: number;
  davies_bouldin_assigned_only: number;
  pca_explained_variance_percent: number;
  evaluation_note: string;
}

interface RankingMetrics {
  precision: number;
  recall: number;
  hit_rate: number;
}

export interface OfflineResult {
  k: number;
  model: RankingMetrics;
  popularity_baseline: RankingMetrics;
  catalog_coverage: number;
  heldout_candidate_coverage: number;
  fallback_recommendation_fraction: number;
}

export interface RecommendationDiagnostics {
  evaluation_method: string;
  evaluation_customers: number;
  metrics_at_5: OfflineResult;
  metrics_at_10: OfflineResult;
  limitations: string[];
  candidate_products: number;
  total_products: number;
  candidate_catalog_fraction: number;
}

export interface ModelMetadata {
  project: string;
  version: string;
  dataset: string;
  dataset_source: string;
  observation_end: string;
  snapshot_date: string;
  currency: string;
  raw_rows: number;
  clean_rows: number;
  cleaning_audit: Record<string, number>;
  clustering: ClusteringDiagnostics;
  versions: Record<string, string>;
  limitations: string[];
}

export interface DashboardSummary {
  customerCount: number;
  productCount: number;
  invoiceCount: number;
  transactionCount: number;
  candidateCount: number;
  historicalRevenue: number;
  currency: string;
  observationStart: string;
  observationEnd: string;
  snapshotDate: string;
  defaultCustomerId: string;
  comparisonCustomerId: string;
  defaultProductCode: string;
}
