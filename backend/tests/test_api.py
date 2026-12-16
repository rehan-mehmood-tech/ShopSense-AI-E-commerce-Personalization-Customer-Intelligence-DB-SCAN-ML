import gzip
import math
import tempfile
import unittest
from collections import Counter
from datetime import datetime
from pathlib import Path

from fastapi.testclient import TestClient

from backend.artifacts import FILES, load_artifacts
from backend.config import artifact_dir, cache_dir
from backend.main import app
from backend.transactions import connect, history

PREFIX = "/api/v1"


class ShopSenseApiTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)
        cls.client.__enter__()
        cls.addClassCleanup(cls.client.__exit__, None, None, None)
        cls.data = app.state.artifacts

    def get(self, path, **query):
        response = self.client.get(PREFIX + path, params=query)
        self.assertEqual(response.status_code, 200, response.text[:350])
        self.assertNotIn(":NaN", response.text)
        return response.json()

    def test_artifact_inventory_and_metadata(self):
        self.assertTrue(all((artifact_dir() / name).is_file() for name in FILES))
        with tempfile.TemporaryDirectory() as temp:
            with self.assertRaisesRegex(FileNotFoundError, "model_metadata.json"):
                load_artifacts(Path(temp), cache_dir())
        metadata = self.get("/model-info")
        self.assertEqual(self.get("/health")["version"], metadata["version"])
        self.assertEqual(metadata["clustering"]["scaler"], "StandardScaler")
        self.assertEqual(metadata["clustering"]["min_samples"], 25)
        self.assertEqual(metadata["clustering"]["eps"], .45)
        self.assertEqual(metadata["clustering"]["pca_explained_variance_percent"], 95.11)
        self.assertEqual(metadata["clustering"]["features"], ["recency", "frequency", "monetary"])

    def test_artifact_validation_reports_pointer_and_corrupt_gzip(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            for name in FILES:
                (root / name).write_bytes(b"{}")
            archive = root / "transactions.csv.gz"
            archive.write_bytes(gzip.compress(b""))
            matrix = root / "product_similarity.npz"
            matrix.write_bytes(b"version https://git-lfs.github.com/spec/v1\n")
            with self.assertRaisesRegex(ValueError, r"product_similarity\.npz is a Git LFS pointer"):
                load_artifacts(root, root / "cache")
            matrix.write_bytes(b"{}")
            archive.write_bytes(b"invalid")
            with self.assertRaisesRegex(ValueError, "not a gzip file"):
                load_artifacts(root, root / "cache")
            archive.write_bytes(gzip.compress(b"")[:-4])
            with self.assertRaisesRegex(ValueError, "corrupt or truncated gzip data"):
                load_artifacts(root, root / "cache")

    def test_dashboard_and_projection_counts(self):
        summary = self.get("/dashboard/summary")
        self.assertEqual(summary["invoiceCount"], 36593)
        self.assertEqual(summary["transactionCount"], 775543)
        points = self.get("/segments/projection")
        counts = Counter(point["segmentId"] for point in points)
        self.assertEqual(counts, {0: 4075, 1: 1579, -1: 198})
        self.assertEqual(len({p["customerId"] for p in points}), 5852)
        self.assertTrue(all(math.isfinite(point["x"]) and math.isfinite(point["y"]) for point in points))
        segments = self.get("/segments")
        self.assertEqual(sum(item["totalRevenue"] for item in segments), summary["historicalRevenue"])
        self.assertEqual([item["id"] for item in segments if item["isNoise"]], [-1])
        self.assertEqual(self.get("/segments/-1/customers", limit=1)["total"], 198)

    def test_customer_rfm_dates_comparison_and_purchases(self):
        customer = self.get("/customers/12347")
        purchases = self.get("/customers/12347/purchases", limit=100)
        self.assertIsInstance(customer["customerId"], str)
        self.assertEqual(customer["segmentId"], 0)
        self.assertEqual(self.get("/customers/12346")["segmentId"], -1)
        self.assertEqual(customer["orderCount"], sum(month["orders"] for month in customer["timeline"]))
        self.assertAlmostEqual(customer["totalSpend"], sum(month["spend"] for month in customer["timeline"]))
        with connect(self.data.database) as db:
            row = db.execute("""
                SELECT count(DISTINCT invoice), count(DISTINCT product), sum(revenue), min(date), max(date)
                FROM lines WHERE customer = ?
            """, (customer["customerId"],)).fetchone()
        self.assertEqual(customer["rfm"]["frequency"], row[0])
        self.assertEqual(customer["distinctProducts"], row[1])
        self.assertAlmostEqual(customer["rfm"]["monetary"], row[2])
        self.assertEqual(customer["firstPurchase"], datetime.fromisoformat(row[3]).isoformat())
        self.assertEqual(customer["lastPurchase"], datetime.fromisoformat(row[4]).isoformat())
        snapshot = datetime.fromisoformat(self.get("/dashboard/summary")["snapshotDate"])
        self.assertAlmostEqual(customer["rfm"]["recency"],
                               (snapshot - datetime.fromisoformat(customer["lastPurchase"])).total_seconds() / 86400)
        self.assertEqual(purchases["items"][0]["date"], customer["lastPurchase"])
        self.assertIsInstance(purchases["items"][0]["invoice"], str)
        compared = self.get("/customers/compare", primary="12347", comparison="12346")
        self.assertEqual(compared["difference"]["frequency"], 5)

    def test_recommendation_ranking_exclusion_and_personalization(self):
        previous = history(self.data.database, "12347")
        recs = self.get("/customers/12347/recommendations", limit=10)
        codes = [rec["product"]["productCode"] for rec in recs]
        self.assertEqual(len(codes), len(set(codes)))
        self.assertFalse(previous.intersection(codes))
        scores = [rec["score"] for rec in recs if rec["score"] is not None]
        self.assertTrue(scores)
        self.assertEqual(scores, sorted(scores, reverse=True))
        self.assertEqual([rec["rank"] for rec in recs], list(range(1, 11)))
        self.assertFalse(any(rec["previouslyPurchased"] for rec in recs))
        other = self.get("/customers/12348/recommendations", limit=10)
        self.assertNotEqual(codes, [rec["product"]["productCode"] for rec in other])

    def test_popularity_fallback_uses_real_support(self):
        candidates = set(self.data.candidate_codes)
        sparse_customer = next(
            code for code, buyer in self.data.customers.items()
            if buyer["distinctProducts"] < 5 and history(self.data.database, code).isdisjoint(candidates)
        )
        recs = self.get(f"/customers/{sparse_customer}/recommendations")
        self.assertTrue(all(rec["score"] is None and rec["reason"]["source"] == "global_popularity" for rec in recs))
        supports = [rec["product"]["customerSupport"] for rec in recs]
        self.assertEqual(supports, sorted(supports, reverse=True))

    def test_matrix_ordering_by_transaction_evidence(self):
        self.assertEqual(self.data.similarity.shape, (1200, 1200))
        for index in (0, 99, 599, 1199):
            code = self.data.candidate_codes[index]
            product = self.get(f"/products/{code}")
            related = self.get(f"/products/{code}/affinity", limit=8)
            self.assertTrue(product["isCandidate"])
            self.assertEqual(related["method"], "customer_cosine")
            self.assertEqual(len(related["items"]), 8)
            scores = [edge["score"] for edge in related["items"]]
            self.assertEqual(scores, sorted(scores, reverse=True))
            for edge in related["items"]:
                neighbor = edge["product"]
                cosine = edge["sharedCustomers"] / math.sqrt(product["customerSupport"] * neighbor["customerSupport"])
                self.assertAlmostEqual(edge["score"], cosine, places=5)
                position = self.data.candidate_positions[neighbor["productCode"]]
                self.assertAlmostEqual(edge["score"], self.data.similarity[index, position], places=5)

    def test_non_candidate_overlap_diagnostics_and_missing_values(self):
        product = self.get("/products/10080")
        self.assertFalse(product["isCandidate"])
        related = self.get("/products/10080/affinity")
        self.assertEqual(related["method"], "observed_overlap")
        self.assertTrue(all(edge["sharedCustomers"] > 0 and edge["score"] is None for edge in related["items"]))
        config = next(row for row in self.get("/segments/configurations") if row["matchesFittedParameters"])
        self.assertNotEqual(config["noisePercent"], self.get("/segments/diagnostics")["noise_percent"])
        self.assertTrue(any(row["silhouette"] is None for row in self.get("/segments/configurations")))
        offline = self.get("/diagnostics/recommendations")
        self.assertEqual(offline["evaluation_customers"], 1000)
        self.assertEqual(offline["metrics_at_10"]["model"]["hit_rate"], .229)
        self.assertEqual(offline["metrics_at_10"]["popularity_baseline"]["hit_rate"], .21)

    def test_search_pagination_and_errors(self):
        self.assertEqual(self.get("/customers", q="12347", limit=1)["items"][0]["customerId"], "12347")
        self.assertEqual(self.get("/customers", q="01999999")["total"], 0)
        first = self.get("/products", q="heart", candidates=True, limit=4)
        second = self.get("/products", q="heart", candidates=True, limit=4, offset=4)
        self.assertGreater(first["total"], 4)
        seen = {p["productCode"] for p in first["items"]}
        self.assertTrue(all(p["isCandidate"] and p["productCode"] not in seen for p in second["items"]))
        for route, status in (
            ("/customers/00000", 404), ("/products/99999", 404),
            ("/customers?limit=101", 422), ("/segments/2/customers", 404),
            ("/products?offset=-1", 422), ("/customers/invalid!", 422),
        ):
            response = self.client.get(PREFIX + route)
            self.assertEqual(response.status_code, status)
            self.assertTrue(response.json()["detail"])
        response = self.client.get(PREFIX + "/health", headers={"Origin": "https://unconfigured.example"})
        self.assertNotIn("access-control-allow-origin", response.headers)


if __name__ == "__main__":
    unittest.main()
