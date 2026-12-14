export type DataStatus = "ready" | "loading" | "unavailable";
export type RecommendationSource =
  | "item_similarity"
  | "cluster_popularity"
  | "global_popularity";

export interface RFMFeatures {
  recency: number;
  frequency: number;
  monetary: number;
}

export interface CustomerSummary {
  customerId: string;
  country?: string;
  orderCount: number;
  totalSpend: number;
  lastPurchase: string;
  segmentId: number | null;
}

export interface CustomerProfile extends CustomerSummary {
  firstPurchase: string;
  rfm: RFMFeatures;
}

export interface CustomerTransaction {
  invoice: string;
  date: string;
  productCode: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface ProductSummary {
  productCode: string;
  description: string;
  unitPrice?: number;
  orderSupport: number;
  customerSupport: number;
}

export interface ProductDetails extends ProductSummary {
  observedPriceRange?: [number, number];
}

export interface RecommendationReason {
  source: RecommendationSource;
  label: string;
  explanation: string;
  evidence?: string;
}

export interface ProductRecommendation {
  product: ProductSummary;
  score?: number;
  reason: RecommendationReason;
  previouslyPurchased: boolean;
}

export interface CustomerSegment {
  id: number | null;
  label: string;
  color: string;
  isNoise: boolean;
}

export interface SegmentProfile extends CustomerSegment {
  customerCount: number;
  medianRfm: RFMFeatures;
  summary: string;
}

export interface ClusterProjectionPoint {
  customerId: string;
  x: number;
  y: number;
  segmentId: number | null;
  rfm: RFMFeatures;
}

export interface DBSCANConfiguration {
  id: string;
  eps: number;
  minSamples: number;
  scaler: string;
  features: string[];
  selected: boolean;
}

export interface ClusteringDiagnostics {
  customersAnalyzed: number;
  clusters: number;
  noiseCount: number;
  noiseRatio: number;
  silhouetteScore?: number;
  daviesBouldin?: number;
}

export interface RecommendationDiagnostics {
  precisionAtK?: number;
  recallAtK?: number;
  catalogCoverage?: number;
  methodology: string;
}

export interface ModelMetadata {
  algorithm: "DBSCAN";
  learningType: "Unsupervised Learning";
  dataset: "Online Retail II";
  featureEngineering: "RFM";
  version: string;
  processedAt?: string;
  metric: string;
  scaler: string;
}

export interface APIError {
  code: string;
  message: string;
  status?: number;
}

export interface ApiResponse<T> {
  data: T;
  mode: "preview" | "production";
  generatedAt: string;
}
