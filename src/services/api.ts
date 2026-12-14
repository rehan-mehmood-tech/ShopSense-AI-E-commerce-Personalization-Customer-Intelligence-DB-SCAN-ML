import { configurations, customers, products, projection, recommendationsFor, segments } from "../fixtures/preview";
import type { ApiResponse, CustomerProfile, ProductRecommendation } from "../types/api";

const PREVIEW_MODE = import.meta.env.VITE_PREVIEW_FIXTURES !== "false";
const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "/api";
const pause = (ms = 260) => new Promise((resolve) => window.setTimeout(resolve, ms));

async function request<T>(path: string, fixture: () => T): Promise<ApiResponse<T>> {
  if (PREVIEW_MODE) {
    await pause();
    return { data: fixture(), mode: "preview", generatedAt: new Date().toISOString() };
  }
  const response = await fetch(`${API_BASE}${path}`, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Request failed (${response.status})`);
  return { data: (await response.json()) as T, mode: "production", generatedAt: new Date().toISOString() };
}

export const api = {
  getCustomers: () => request("/customers", () => customers),
  getCustomer: (id: string) => request<CustomerProfile>(`/customers/${id}`, () => customers.find((customer) => customer.customerId === id) ?? customers[0]),
  getRecommendations: (id: string) => request<ProductRecommendation[]>(`/customers/${id}/recommendations`, () => recommendationsFor(id)),
  getProducts: () => request("/products", () => products),
  getSegments: () => request("/segments", () => segments),
  getProjection: () => request("/segments/projection", () => projection),
  getConfigurations: () => request("/segments/configurations", () => configurations),
};
