from collections import defaultdict
from dataclasses import dataclass

from .artifacts import Artifacts, group_label
from .transactions import connect, history, shared_customers, timeline


@dataclass(frozen=True)
class Pagination:
    limit: int
    offset: int

    def page(self, items: list) -> dict:
        return {"items": items[self.offset:self.offset + self.limit], "total": len(items),
                "limit": self.limit, "offset": self.offset}


def search_customers(data: Artifacts, paging: Pagination, query: str, segment: int | None) -> dict:
    search = query.strip().casefold()
    items = [
        item for key, item in data.customers.items()
        if (segment is None or item["segmentId"] == segment) and
        (search in key.casefold() or search in item["country"].casefold())
    ]
    if search:
        items.sort(key=lambda item: (not item["customerId"].startswith(search), item["customerId"]))
    return paging.page(items)


def search_products(data: Artifacts, paging: Pagination, query: str, candidates: bool | None) -> dict:
    search = query.strip().casefold()
    items = [
        item for code, item in data.products.items()
        if (candidates is None or item["isCandidate"] == candidates) and
        (search in code.casefold() or search in item["description"].casefold())
    ]
    items.sort(key=lambda item: (not item["productCode"].casefold().startswith(search),
                                -item["customerSupport"], item["productCode"]))
    return paging.page(items)


def profile(data: Artifacts, customer: dict) -> dict:
    customer_id = customer["customerId"]
    cluster = customer["segmentId"]
    rfm = customer["rfm"]
    segment = next(item for item in data.segments if item["id"] == cluster)
    typical_orders = segment["medianRfm"]["frequency"]
    difference = rfm["frequency"] - typical_orders
    relative = "matches" if difference == 0 else "is above" if difference > 0 else "is below"
    period = timeline(data.database, customer_id)
    busiest = max(period, key=lambda month: month["orders"])
    return {
        **customer, "timeline": period,
        "observations": [
            {"kind": "Observed fact", "text": f"{customer['distinctProducts']:,} distinct products",
             "evidence": f"Counted across {customer['orderCount']:,} cleaned invoices."},
            {"kind": "Group comparison", "text": f"Order count {relative} the group median",
             "evidence": f"{rfm['frequency']} observed orders versus {typical_orders:g} for {group_label(cluster)}."},
            {"kind": "Rule-based observation", "text": f"Busiest observed month: {busiest['month']}",
             "evidence": f"Highest monthly distinct invoice count ({busiest['orders']}); ties use the earliest month."},
        ],
    }


def compare(primary: dict, comparison: dict) -> dict:
    return {
        "primary": primary, "comparison": comparison,
        "difference": {key: round(primary["rfm"][key] - comparison["rfm"][key], 6)
                       for key in ("recency", "frequency", "monetary")},
    }


def recommend(data: Artifacts, customer_id: str, limit: int) -> list[dict]:
    purchased = history(data.database, customer_id)
    source_positions = sorted(data.candidate_positions[code] for code in purchased if code in data.candidate_positions)
    scores = defaultdict(float)
    strongest = {}
    for source in source_positions:
        row = data.similarity.getrow(source)
        for target, similarity in zip(row.indices, row.data, strict=True):
            if data.candidate_codes[target] in purchased:
                continue
            score = float(similarity)
            scores[target] += score
            if target not in strongest or score > strongest[target][0]:
                strongest[target] = (score, source)

    results, used = [], set()
    for index in sorted(scores, key=lambda key: (-scores[key], key))[:limit]:
        code = data.candidate_codes[index]
        evidence_score, source = strongest[index]
        evidence_product = data.products[data.candidate_codes[source]]
        results.append({
            "product": data.products[code], "score": round(scores[index], 6), "rank": len(results) + 1,
            "previouslyPurchased": False,
            "reason": {
                "source": "item_similarity", "label": "Item similarity",
                "explanation": f"Related to {evidence_product['description']}",
                "evidence": f"Strongest purchased neighbor {evidence_product['productCode']} has cosine similarity "
                            f"{evidence_score:.3f}. The ranking sums stored similarities across distinct purchased products.",
            },
        })
        used.add(code)

    for code in data.candidate_codes:
        if len(results) >= limit:
            break
        if code in purchased or code in used:
            continue
        product = data.products[code]
        results.append({
            "product": product, "score": None, "rank": len(results) + 1, "previouslyPurchased": False,
            "reason": {
                "source": "global_popularity", "label": "Global popularity",
                "explanation": "Ranked by distinct historical customers",
                "evidence": f"{product['customerSupport']:,} distinct customers purchased this candidate. "
                            "Popularity fills remaining positions after eligible similarity results.",
            },
        })
    return results


def affinity(data: Artifacts, code: str, limit: int) -> dict:
    position = data.candidate_positions.get(code)
    if position is None:
        with connect(data.database) as db:
            rows = db.execute("""
                WITH buyers AS (SELECT DISTINCT customer FROM lines WHERE product = ?)
                SELECT other.product, count(DISTINCT buyers.customer) AS shared
                FROM buyers JOIN lines AS other ON other.customer = buyers.customer
                WHERE other.product <> ?
                GROUP BY other.product ORDER BY shared DESC, other.product LIMIT ?
            """, (code, code, limit))
            items = [{"product": data.products[row["product"]], "score": None, "sharedCustomers": row["shared"]}
                     for row in rows]
        return {"method": "observed_overlap", "items": items}
    neighbors = data.similarity.getrow(position)
    ranked = sorted(zip(neighbors.indices, neighbors.data, strict=True), key=lambda item: (-item[1], item[0]))[:limit]
    codes = [data.candidate_codes[index] for index, _ in ranked]
    overlaps = shared_customers(data.database, code, codes)
    return {"method": "customer_cosine", "items": [
        {"product": data.products[related], "score": round(float(score), 6), "sharedCustomers": overlaps.get(related, 0)}
        for related, (_, score) in zip(codes, ranked, strict=True)
    ]}
