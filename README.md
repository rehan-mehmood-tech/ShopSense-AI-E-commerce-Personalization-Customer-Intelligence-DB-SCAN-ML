# ShopSense AI — E-commerce Personalization & Customer Intelligence

Explore historical purchases, compare customer behavior, and inspect the evidence behind product recommendations. ShopSense AI brings the saved models from the training notebook into the original React storefront and analytics workspaces.

[GitHub repository](https://github.com/rehan-mehmood-tech/ShopSense-AI-E-commerce-Personalization-Customer-Intelligence-DB-SCAN-ML)

## Workspaces

| Workspace | What you can do |
| --- | --- |
| Discover | Select a historical customer, compare recommended products, sort by rank or historical median price, and inspect the strongest purchase evidence. |
| Segmentation Lab | Explore all 5,852 PCA points, filter by cluster or noise, select a customer, compare saved tuning experiments, and export segment profiles. |
| Customer Intelligence | Review RFM, historical invoice lines, monthly orders and spend, group comparisons, and recommendations. |
| Product Affinity | Search the catalog, explore customer-level cosine similarity, and find products with shared historical buyers for SKUs outside the trained index. |
| Model Intelligence | Inspect data provenance, fitted features and parameters, performance on the historical tuning sample, and the offline comparison with popularity. |

### Screenshots

![Discover with recommendations for a historical customer](docs/screenshots/01-discover.png)

<details>
<summary>Other workspaces and mobile view</summary>

| Segmentation Lab | Customer Intelligence |
| --- | --- |
| ![PCA scatter of the fitted clusters and noise](docs/screenshots/02-segmentation-lab.png) | ![Historical customer profile, RFM, and purchase cadence](docs/screenshots/03-customer-intelligence.png) |
| Product Affinity | Model Intelligence |
| ![Selected SKU and ranked customer co-purchase graph](docs/screenshots/04-product-affinity.png) | ![Fitted DBSCAN settings and historical tuning diagnostics](docs/screenshots/05-model-intelligence.png) |

![Discover at a 390-pixel viewport](docs/screenshots/06-mobile-view.png)

</details>

## Dataset and preprocessing

Online Retail II contains transactions from a UK-based online retailer. The [training notebook](ShopSense_AI_DBSCAN_Training.ipynb) processed **1,067,371 source rows** and retained **775,543 purchase lines** across **36,593 invoices, 5,852 customers, and 4,616 products**. The cleaned data spans **1 December 2009 to 9 December 2011**. Recorded line revenue totals **£17,011,271.70** in nominal historical GBP. It sums the retained purchase lines after exclusions. [UCI Online Retail II](https://archive.ics.uci.edu/dataset/502/online+retail+ii) · [Kaggle source used in the notebook](https://www.kaggle.com/datasets/mashlyn/online-retail-ii-uci)

Cleaning removed exact duplicates, missing required fields, cancellations, nonpositive quantities and prices, and unsupported SKU formats. The export preserves customer IDs, product codes, and invoice identifiers as strings. The [metadata](%20ml%20model/model_metadata.json) contains the cleaning audit, package versions, model settings, and offline results.

Data attribution is to Daqing Chen's Online Retail II dataset. This repository includes cleaned data and derived artifacts from the notebook. [Dataset DOI](https://doi.org/10.24432/C5CG6D) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)

| RFM feature | Definition |
| --- | --- |
| Recency | Days from the customer's last observed purchase to the fixed snapshot on 10 December 2011 at 12:50. |
| Frequency | Count of distinct retained invoices for the customer. |
| Monetary | Sum of retained line revenue in GBP for the customer. |

The notebook applied `log1p` to all three features and fit a `StandardScaler` to the transformed data. DBSCAN was chosen to identify dense groups without predefining their number and to retain sparse profiles as noise. PCA projects the scaled features for visualization. At startup, the API checks the ordered customer labels against the saved DBSCAN model and reproduces the exported PCA coordinates using the saved scaler and PCA. Existing customers use their exported assignments.

| Fitted DBSCAN result | Value |
| --- | ---: |
| eps / min_samples | 0.45 / 25 |
| Distance | Euclidean |
| Cluster 0 | 4,075 customers |
| Cluster 1 | 1,579 customers |
| Noise (label −1) | 198 customers (3.38%) |
| Silhouette, assigned customers only | 0.2859 |
| Davies–Bouldin, assigned customers only | 1.0019 |
| Variance explained by two PCA components | 95.11% |

The 15 tuning experiments used a reproducible 2,500-customer subset. The run at the final fitted settings has a 9.44% noise rate on that subset. The full fit has a 3.38% noise rate and supplies the PCA chart and customer assignments. Silhouette used a reproducible sample of assigned customers where applicable.

### Recommendations

The notebook built a sparse binary customer–product matrix. Product similarity is the cosine between two products' buyer vectors, equivalent to shared buyers divided by the geometric mean of their buyer counts. The saved graph contains the 1,200 most-supported eligible products and up to 40 outgoing neighbors per product. The API preserves the exported matrix order, sums stored similarities from distinct purchases, excludes previously purchased SKUs, and fills remaining positions by distinct-customer popularity. The rank score can exceed one because it sums multiple similarities.

Products outside the trained index can still be explored through observed shared-buyer counts. The relationship graph and these counts aggregate purchases across customers and invoices. Customer insights summarize observed invoices, compare against fitted segment medians, and identify the busiest observed purchase month using a fixed rule.

| K | Method | Precision@K | Recall@K | Hit rate@K |
| --- | --- | ---: | ---: | ---: |
| 5 | Item similarity | 0.0426 | 0.01413 | 0.158 |
| 5 | Popularity baseline | 0.0286 | 0.01109 | 0.123 |
| 10 | Item similarity | 0.0364 | 0.02191 | 0.229 |
| 10 | Popularity baseline | 0.0268 | 0.01732 | 0.210 |

The notebook held out the last invoice for each eligible historical customer and evaluated 1,000 sampled customers. Precision measures hits per recommended position, recall measures the share of held-out products retrieved, and hit rate measures the share of customers with at least one hit. The metrics average across evaluated customers. Recommendation coverage was **31.92% of the candidate catalog at K=5** and **46.42% at K=10**. **73.05%** of held-out product occurrences were in the evaluation candidate catalog. These figures measure offline performance on historical purchases.

## Architecture

```mermaid
flowchart LR
  U["Browser"] --> R["React + TypeScript / Vite"]
  R -->|"/api/v1 JSON"| A["FastAPI + Pydantic"]
  A --> C["Read-only SQLite transaction index"]
  A --> M["Validated RFM, DBSCAN, PCA, and sparse similarity exports"]
  T["Online Retail II training notebook"] --> M
  T --> G["Clean transactions CSV.gz"]
  G --> C
```

React 19, Tailwind CSS 4, Recharts, Framer Motion, and Lucide preserve the original Figma Make interface. FastAPI runs on Uvicorn and uses scikit-learn 1.6.1, NumPy, SciPy, pandas, and joblib. The service streams the compressed CSV into a derived SQLite index on first preparation, then uses indexed SQL for purchase history and shared-buyer counts. The SQLite filename incorporates the compressed input hash. Each API process holds the small in-memory exports and opens SQLite read-only for transaction lookups. The service exposes OpenAPI at `/docs` and startup readiness at `/api/v1/health`.

```text
src/                                Original frontend and typed API client
backend/                            API routes, schemas, artifact validation, and services
backend/tests/                      Artifact and API integration tests
public/                             Original ShopSense browser icons
docs/screenshots/                   Desktop and mobile screenshots
scripts/browser-smoke.cjs           Responsive and end-to-end browser verification
 ml model/                          Eleven supplied exports (leading space in directory name)
ShopSense_AI_DBSCAN_Training.ipynb  Training and offline evaluation notebook
render.yaml / vercel.json           Deployment configuration
```

## Run locally

Use Python 3.13, Node.js 22.12 or later on the 22.x line (or Node.js 24), and pnpm 10. Run from the repository root. The artifact loader accepts the supplied bundle in ` ml model/`, a normalized `ml_artifacts/` directory, or an explicit `SHOPSENSE_ARTIFACT_DIR`. Keep the entire bundle together, including the sparse matrix and ordered product index. Load joblib artifacts from the trusted training export.

PowerShell, API terminal:

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements-dev.txt
.\.venv\Scripts\python.exe -m backend.validate
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

If Python is available directly as `python`, use `python -m venv .venv`. On macOS or Linux the virtual environment's executable is `./.venv/bin/python`.

PowerShell, frontend terminal:

```powershell
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

Open `http://localhost:8443`. If the project preview already runs Vite, open that preview after starting FastAPI. The development and preview servers proxy `/api` to the local backend. A URL such as `/?workspace=customer&customer=12347` restores the workspace and record on refresh.

| Setting | Where to set it | Purpose |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Frontend `.env.local` or Vercel build environment | Absolute API URL ending in `/api/v1` on Vercel. Local default is `/api/v1`. |
| `VITE_API_PROXY_TARGET` | Frontend `.env.local` or shell | Local proxy upstream, default `http://127.0.0.1:8000`. |
| `SHOPSENSE_CORS_ORIGINS` | Backend shell or Render environment | Comma-separated allowed frontend origins, including scheme and host. Local same-origin proxy works with an empty list. |
| `SHOPSENSE_ARTIFACT_DIR` | Backend shell or Render environment | Optional artifact directory override. |
| `SHOPSENSE_CACHE_DIR` | Backend shell or Render environment | Writable SQLite preparation cache, default `.cache/`. |

### Verification

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
corepack pnpm typecheck
corepack pnpm build
npm.cmd install --prefix .cache/browser-tools --no-save --no-package-lock playwright-core@1.66.0
node scripts/browser-smoke.cjs
```

The browser script uses local Chrome and the running backend. It checks six viewport widths from 320 to 1440 pixels, customer and product selection, navigation and history, CSV export, keyboard behavior, chart interactions, and loading and retry. It saves all six screenshots above. Set `SHOPSENSE_CHROME_PATH` if Chrome is installed elsewhere. To use a separate Vite preview of the production build, run `corepack pnpm preview --port 4173` and set `$env:SHOPSENSE_FRONTEND_URL = 'http://127.0.0.1:4173'`.

## Deploy on Render and Vercel

1. Push the React source, backend source, deployment configs, and the eleven supplied artifacts to the repository branch connected to hosting.
2. Create a Render Blueprint from `render.yaml`. The build installs dependencies and runs `backend.validate`. The web process binds to Render's `PORT` and reports readiness at `/api/v1/health`. Inspect the build logs and verify that endpoint returns `status: ready`. [Render Blueprint reference](https://render.com/docs/blueprint-spec)
3. Import the root project into Vercel with the Vite preset. Set `VITE_API_BASE_URL` to the actual Render HTTPS origin followed by `/api/v1`. Vercel builds `dist/` and serves workspace deep links using the rewrite in `vercel.json`. [Vercel Vite guide](https://vercel.com/docs/frameworks/frontend/vite)
4. Set Render's `SHOPSENSE_CORS_ORIGINS` to the deployed Vercel HTTPS origin, including any additional origins you intend to use. Redeploy or restart the API after changing this value. Verify the frontend loads records, including when opening a customer or product URL directly.
5. Check Render logs for startup validation errors and Vercel logs for build issues. Render's Free plan is intended for demonstrations and can spin down when idle. Its filesystem changes are ephemeral. The transaction index is reproducible from the versioned export. [Render Free services](https://render.com/docs/free)

Public deployment is pending.

## Limitations and future work

The source records historical UK retail purchases. It supplies no browsing, ratings, customer names, product images, current inventory, or real conversion outcomes. The profile spend is observed revenue. DBSCAN has no native prediction method for unseen customers. The last-invoice test is a per-customer historical holdout, and the measured comparison is limited to that evaluation design. Future evaluation could add a global chronological cutoff and compare recall and catalog coverage across customer cohorts.

**Author** · [Rehan Mehmood](https://github.com/rehan-mehmood-tech)
