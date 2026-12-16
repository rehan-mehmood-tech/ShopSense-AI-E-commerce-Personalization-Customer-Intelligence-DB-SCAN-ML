"""Load and cross-check trusted exports once per API process."""

import csv
import gzip
import hashlib
import json
import warnings
import zlib
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from statistics import median

import joblib
import numpy as np
import pandas as pd
from scipy.sparse import csr_matrix, load_npz
from sklearn.cluster import DBSCAN
from sklearn.decomposition import PCA
from sklearn.exceptions import InconsistentVersionWarning
from sklearn.preprocessing import StandardScaler

from .transactions import connect, prepare_index, shared_customers

FILES = (
    "dbscan_model.joblib", "rfm_scaler.joblib", "pca_model.joblib",
    "product_similarity.npz", "product_index.json", "customers.csv",
    "cluster_profiles.csv", "products.csv", "transactions.csv.gz",
    "dbscan_tuning_results.csv", "model_metadata.json",
)
COLORS = {-1: "#A36D35", 0: "#356B58", 1: "#7189A6"}


@dataclass(frozen=True)
class Artifacts:
    metadata: dict
    customers: dict[str, dict]
    products: dict[str, dict]
    segments: list[dict]
    projection: list[dict]
    configurations: list[dict]
    candidate_codes: list[str]
    candidate_positions: dict[str, int]
    similarity: csr_matrix
    database: Path
    summary: dict


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def read_csv(root: Path, name: str) -> list[dict]:
    with (root / name).open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def read_json(root: Path, name: str):
    return json.loads((root / name).read_text(encoding="utf-8"), parse_constant=reject_constant)


def reject_constant(token: str):
    raise ValueError(f"Invalid JSON number: {token}")


def number(value: str) -> float:
    result = float(value)
    require(np.isfinite(result), "Non-finite number in CSV export")
    return result


def group_label(cluster: int) -> str:
    return "Noise / Unassigned" if cluster == -1 else f"Cluster {cluster}"


def load_customers(root: Path, metadata: dict) -> tuple[dict, list, list]:
    raw = read_csv(root, "customers.csv")
    cluster = metadata["clustering"]
    features = cluster["features"]
    require(features == ["recency", "frequency", "monetary"], "Unexpected RFM feature order")
    frame = pd.DataFrame([{key: number(row[key]) for key in features} for row in raw])
    labels = np.array([int(row["cluster"]) for row in raw])
    projection = np.array([(number(row["pca_x"]), number(row["pca_y"])) for row in raw])
    with warnings.catch_warnings():
        warnings.simplefilter("error", InconsistentVersionWarning)
        dbscan, scaler, pca = (joblib.load(root / name) for name in FILES[:3])
    require(isinstance(dbscan, DBSCAN) and isinstance(scaler, StandardScaler) and isinstance(pca, PCA),
            "Unexpected saved estimator type")
    require(dbscan.eps == cluster["eps"] and dbscan.min_samples == cluster["min_samples"],
            "DBSCAN settings disagree with metadata")
    require(list(scaler.feature_names_in_) == features and np.array_equal(labels, dbscan.labels_),
            "Saved model does not match ordered customer assignments")
    scaled = scaler.transform(np.log1p(frame))
    require(np.allclose(pca.transform(scaled), projection, atol=1e-8),
            "Saved PCA coordinates disagree with scaler and model")
    require(round(float(pca.explained_variance_ratio_.sum()) * 100, 2) ==
            cluster["pca_explained_variance_percent"], "PCA variance disagrees with metadata")
    cluster.update({"scaler": type(scaler).__name__, "metric": dbscan.metric})
    snapshot = datetime.fromisoformat(metadata["snapshot_date"])
    customers, points = {}, []
    seen_groups = defaultdict(list)
    for row, label, point, (_, rfm) in zip(raw, labels, projection, frame.iterrows(), strict=True):
        identifier = row["CustomerID"]
        first = datetime.fromisoformat(row["first_purchase"])
        last = datetime.fromisoformat(row["last_purchase"])
        require(identifier and identifier not in customers and first <= last < snapshot and
                np.isclose((snapshot - last).total_seconds() / 86400, rfm.recency),
                f"Invalid customer identifier or historical dates for {identifier}")
        cluster_id = int(label)
        values = {"recency": float(rfm.recency), "frequency": int(rfm.frequency),
                  "monetary": round(float(rfm.monetary), 2)}
        customers[identifier] = {
            "customerId": identifier, "country": row["country"], "orderCount": values["frequency"],
            "totalSpend": values["monetary"], "firstPurchase": first.isoformat(),
            "lastPurchase": last.isoformat(), "segmentId": cluster_id, "rfm": values,
            "distinctProducts": int(row["distinct_products"]), "units": int(row["total_units"]),
            "averageOrderValue": round(number(row["avg_order_value"]), 2),
        }
        points.append({"customerId": identifier, "segmentId": cluster_id, "rfm": values,
                       "x": round(float(point[0]), 6), "y": round(float(point[1]), 6)})
        seen_groups[cluster_id].append(values)
    counts = Counter(labels)
    require(len(customers) == metadata["total_customers"] == cluster["total_customers"] and
            len(counts.keys() - {-1}) == cluster["clusters"] and counts[-1] == cluster["noise_customers"],
            "Customer and cluster counts disagree with metadata")

    segments = []
    for row in read_csv(root, "cluster_profiles.csv"):
        label = int(row["cluster"])
        population = seen_groups[label]
        rfm = {key: number(row[f"median_{key}"]) for key in features}
        revenue = number(row["total_historical_revenue"])
        require(int(row["customers"]) == len(population) and
                all(np.isclose(rfm[key], median(item[key] for item in population), atol=.01)
                    for key in features) and np.isclose(revenue, sum(item["monetary"] for item in population)),
                f"Segment profile disagrees with customer data for {label}")
        segments.append({
            "id": label, "label": group_label(label), "color": COLORS.get(label, "#737A74"),
            "isNoise": label == -1, "customerCount": len(population),
            "medianRfm": rfm, "totalRevenue": round(revenue, 2),
            "customerPercent": round(number(row["customer_percent"]), 2),
            "summary": "Profiles outside the fitted dense regions." if label == -1 else
                       f"{number(row['median_distinct_products']):g} distinct products per customer at the median.",
        })
    require(Counter(item["id"] for item in segments) == Counter({key: 1 for key in counts}),
            "Segment profiles do not cover every assignment")
    return customers, points, sorted(segments, key=lambda item: (item["isNoise"], item["id"]))


def load_products(root: Path, database: Path, metadata: dict) -> tuple[dict, list, csr_matrix, dict]:
    with connect(database) as db:
        stats = {row["product"]: row for row in db.execute("SELECT * FROM product_stats")}
        dataset = db.execute("SELECT * FROM dataset_stats").fetchone()
    products = {}
    for row in read_csv(root, "products.csv"):
        code = row["ProductCode"]
        actual = stats[code]
        price = number(row["median_price"])
        revenue = number(row["historical_revenue"])
        require(code not in products and actual["units"] == int(row["total_units"]) and
                actual["customers"] == int(row["unique_customers"]) and
                actual["purchase_lines"] == int(row["purchase_lines"]) and
                actual["min_price"] <= price <= actual["max_price"] and
                np.isclose(actual["revenue"], revenue), f"Product export disagrees with transactions for {code}")
        products[code] = {
            "productCode": code, "description": row["description"], "unitPrice": price,
            "orderSupport": actual["orders"], "customerSupport": actual["customers"],
            "totalUnits": actual["units"], "purchaseLines": actual["purchase_lines"],
            "historicalRevenue": round(revenue, 2), "isCandidate": row["is_recommendation_candidate"] == "True",
            "observedPriceRange": [actual["min_price"], actual["max_price"]],
        }
    require(dataset["lines"] == metadata["clean_rows"] and dataset["customers"] == metadata["total_customers"] and
            len(products) == dataset["products"] == metadata["total_products"] and
            datetime.fromisoformat(dataset["end"]).isoformat() == metadata["observation_end"],
            "Transaction counts or dates disagree with metadata")
    codes = read_json(root, "product_index.json")
    require(isinstance(codes, list) and all(isinstance(code, str) for code in codes) and
            len(codes) == len(set(codes)) == metadata["recommendation_candidate_products"] and
            set(codes) == {code for code, product in products.items() if product["isCandidate"]},
            "Product index does not agree with catalog eligibility")
    support = [products[code]["customerSupport"] for code in codes]
    require(support == sorted(support, reverse=True), "Product index support order is invalid")
    sparse = load_npz(root / "product_similarity.npz")
    require(sparse.format == "csr", "Expected a CSR product similarity export")
    similarity = csr_matrix(sparse)
    similarity.check_format(full_check=True)
    require(similarity.shape == (len(codes), len(codes)) and similarity.has_canonical_format and
            np.all(similarity.diagonal() == 0) and np.all(np.diff(similarity.indptr) <= 40) and
            np.isfinite(similarity.data).all() and np.all((similarity.data > 0) & (similarity.data <= 1.000001)),
            "Invalid sparse product similarity matrix")
    for index in (0, len(codes) // 2, len(codes) - 1):
        entries = similarity.getrow(index)
        neighbors = [codes[position] for position in entries.indices]
        shared = shared_customers(database, codes[index], neighbors)
        for neighbor, score in zip(neighbors, entries.data, strict=True):
            expected = shared.get(neighbor, 0) / np.sqrt(
                support[index] * products[neighbor]["customerSupport"]
            )
            require(np.isclose(expected, score, atol=1e-7),
                    f"Product similarity does not match the ordered history for {codes[index]} and {neighbor}")
    summary = {
        "customerCount": dataset["customers"], "productCount": dataset["products"],
        "invoiceCount": dataset["invoices"], "transactionCount": dataset["lines"],
        "historicalRevenue": round(dataset["revenue"], 2), "currency": metadata["currency"],
        "observationStart": datetime.fromisoformat(dataset["start"]).isoformat(),
        "observationEnd": metadata["observation_end"], "snapshotDate": metadata["snapshot_date"],
        "candidateCount": len(codes), "defaultProductCode": codes[0],
    }
    return products, codes, similarity, summary


def check_artifact_files(root: Path) -> None:
    missing = [name for name in FILES if not (root / name).is_file()]
    if missing:
        raise FileNotFoundError(
            f"Missing required ShopSense artifacts in {root}: {', '.join(missing)}. "
            "Restore the complete export or correct SHOPSENSE_ARTIFACT_DIR."
        )
    pointer_header = b"version https://git-lfs.github.com/spec/v1"
    for name in FILES:
        with (root / name).open("rb") as artifact:
            prefix = artifact.read(len(pointer_header))
        if prefix == pointer_header:
            raise ValueError(
                f"{root / name} is a Git LFS pointer. Restore the original artifact bytes "
                "and ensure the deployment checkout contains the full file."
            )
        if name == "transactions.csv.gz" and not prefix.startswith(b"\x1f\x8b"):
            raise ValueError(f"{root / name} is not a gzip file. Restore the original transaction export.")


def load_artifacts(root: Path, cache: Path) -> Artifacts:
    check_artifact_files(root)
    metadata = read_json(root, "model_metadata.json")
    archive = root / "transactions.csv.gz"
    with archive.open("rb") as compressed:
        digest = hashlib.file_digest(compressed, "sha256").hexdigest()
    try:
        database = prepare_index(archive, cache, digest)
    except (gzip.BadGzipFile, EOFError, zlib.error) as error:
        raise ValueError(
            f"{archive} contains corrupt or truncated gzip data. Restore the original transaction export."
        ) from error
    customers, points, segments = load_customers(root, metadata)
    products, codes, similarity, summary = load_products(root, database, metadata)
    sample_customers = [key for key, profile in customers.items() if profile["segmentId"] >= 0]
    summary.update(defaultCustomerId=sample_customers[0], comparisonCustomerId=sample_customers[1])
    cluster = metadata["clustering"]
    configurations = []
    for row in read_csv(root, "dbscan_tuning_results.csv"):
        eps, minimum = number(row["eps"]), int(row["min_samples"])
        configurations.append({
            "id": f"{eps:g}-{minimum}", "eps": eps, "minSamples": minimum,
            "scaler": cluster["scaler"], "features": cluster["features"],
            "matchesFittedParameters": (eps, minimum) == (cluster["eps"], cluster["min_samples"]),
            "clusters": int(row["clusters"]), "noisePercent": number(row["noise_percent"]),
            "silhouette": number(row["silhouette"]) if row["silhouette"] else None,
            "daviesBouldin": number(row["davies_bouldin"]) if row["davies_bouldin"] else None,
        })
    return Artifacts(metadata, customers, products, segments, points, configurations, codes,
                     {code: index for index, code in enumerate(codes)}, similarity, database, summary)
