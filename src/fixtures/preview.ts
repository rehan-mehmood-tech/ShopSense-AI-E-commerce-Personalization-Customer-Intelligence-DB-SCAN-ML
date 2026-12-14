import type {
  ClusterProjectionPoint,
  CustomerProfile,
  DBSCANConfiguration,
  ProductRecommendation,
  ProductSummary,
  SegmentProfile,
} from "../types/api";

export const customers: CustomerProfile[] = [
  { customerId: "C-17850", country: "United Kingdom", orderCount: 34, totalSpend: 4268.45, firstPurchase: "2010-12-01", lastPurchase: "2011-11-28", segmentId: 0, rfm: { recency: 12, frequency: 34, monetary: 4268 } },
  { customerId: "C-13047", country: "United Kingdom", orderCount: 18, totalSpend: 1984.2, firstPurchase: "2010-12-01", lastPurchase: "2011-10-21", segmentId: 1, rfm: { recency: 50, frequency: 18, monetary: 1984 } },
  { customerId: "C-12583", country: "France", orderCount: 27, totalSpend: 3271.86, firstPurchase: "2010-12-02", lastPurchase: "2011-11-22", segmentId: 0, rfm: { recency: 18, frequency: 27, monetary: 3272 } },
  { customerId: "C-14688", country: "United Kingdom", orderCount: 7, totalSpend: 684.5, firstPurchase: "2011-02-11", lastPurchase: "2011-08-19", segmentId: null, rfm: { recency: 113, frequency: 7, monetary: 685 } },
];

export const products: ProductSummary[] = [
  { productCode: "85123A", description: "White Hanging Heart T-Light Holder", unitPrice: 2.95, orderSupport: 241, customerSupport: 168 },
  { productCode: "71053", description: "White Metal Lantern", unitPrice: 3.75, orderSupport: 128, customerSupport: 91 },
  { productCode: "84406B", description: "Cream Cupid Hearts Coat Hanger", unitPrice: 4.15, orderSupport: 116, customerSupport: 84 },
  { productCode: "84029G", description: "Knitted Union Flag Hot Water Bottle", unitPrice: 3.39, orderSupport: 98, customerSupport: 72 },
  { productCode: "22752", description: "Set 7 Babushka Nesting Boxes", unitPrice: 7.65, orderSupport: 87, customerSupport: 63 },
  { productCode: "21730", description: "Glass Star Frosted T-Light Holder", unitPrice: 4.25, orderSupport: 82, customerSupport: 59 },
  { productCode: "22633", description: "Hand Warmer Union Jack", unitPrice: 1.85, orderSupport: 77, customerSupport: 55 },
  { productCode: "84879", description: "Assorted Colour Bird Ornament", unitPrice: 1.69, orderSupport: 152, customerSupport: 103 },
];

const reasons = [
  { source: "item_similarity" as const, label: "Purchase affinity", explanation: "Frequently purchased by customers who bought similar items.", evidence: "Shared-customer support is available in this preview result." },
  { source: "cluster_popularity" as const, label: "Segment pattern", explanation: "Popular among customers with a similar RFM profile.", evidence: "Ranked using popularity within the assigned preview cluster." },
  { source: "global_popularity" as const, label: "Popularity fallback", explanation: "A frequently purchased item across the observed dataset.", evidence: "Used when personalized evidence is limited." },
];

export function recommendationsFor(customerId: string): ProductRecommendation[] {
  const offset = Math.max(0, customers.findIndex((customer) => customer.customerId === customerId));
  return [...products.slice(offset), ...products.slice(0, offset)].slice(0, 6).map((product, index) => ({
    product,
    score: Math.max(0.61, 0.94 - index * 0.055),
    reason: reasons[index < 3 ? 0 : index < 5 ? 1 : 2],
    previouslyPurchased: index === 4,
  }));
}

export const segments: SegmentProfile[] = [
  { id: 0, label: "Cluster 0", color: "#356B58", isNoise: false, customerCount: 1842, medianRfm: { recency: 24, frequency: 19, monetary: 2140 }, summary: "Frequent purchases and comparatively recent activity within the observed period." },
  { id: 1, label: "Cluster 1", color: "#7189A6", isNoise: false, customerCount: 1186, medianRfm: { recency: 67, frequency: 8, monetary: 840 }, summary: "Moderate purchasing cadence and spend across the observed period." },
  { id: 2, label: "Cluster 2", color: "#C9A86A", isNoise: false, customerCount: 604, medianRfm: { recency: 118, frequency: 3, monetary: 312 }, summary: "Lower order frequency with longer time since last observed purchase." },
  { id: null, label: "Unassigned / Noise", color: "#9AA19B", isNoise: true, customerCount: 269, medianRfm: { recency: 91, frequency: 5, monetary: 560 }, summary: "Profiles outside dense regions. Noise does not automatically indicate fraud." },
];

export const configurations: DBSCANConfiguration[] = [
  { id: "cfg-a", eps: 0.42, minSamples: 12, scaler: "RobustScaler", features: ["Recency", "Frequency", "Monetary"], selected: true },
  { id: "cfg-b", eps: 0.5, minSamples: 16, scaler: "RobustScaler", features: ["Recency", "Frequency", "Monetary"], selected: false },
  { id: "cfg-c", eps: 0.36, minSamples: 10, scaler: "StandardScaler", features: ["Recency", "Frequency", "Monetary"], selected: false },
];

const seeded = (n: number) => {
  const x = Math.sin(n * 999) * 10000;
  return x - Math.floor(x);
};

export const projection: ClusterProjectionPoint[] = Array.from({ length: 92 }, (_, index) => {
  const cluster = index < 42 ? 0 : index < 70 ? 1 : index < 86 ? 2 : null;
  const centers = cluster === 0 ? [-1.8, 1.1] : cluster === 1 ? [1.2, 0.4] : cluster === 2 ? [0.2, -1.7] : [2.5, -2.2];
  return {
    customerId: `C-${12000 + index * 37}`,
    x: centers[0] + (seeded(index + 2) - 0.5) * (cluster === null ? 3 : 1.8),
    y: centers[1] + (seeded(index + 21) - 0.5) * (cluster === null ? 2.5 : 1.5),
    segmentId: cluster,
    rfm: { recency: 10 + Math.round(seeded(index + 8) * 160), frequency: 2 + Math.round(seeded(index + 16) * 35), monetary: 180 + Math.round(seeded(index + 31) * 4200) },
  };
});
