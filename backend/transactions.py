"""Reproducible read-only SQLite index of the cleaned transaction export."""

import csv
import gzip
import sqlite3
from contextlib import closing, contextmanager
from datetime import date
from itertools import islice
from pathlib import Path
from tempfile import NamedTemporaryFile


def transaction_rows(source: Path):
    with gzip.open(source, "rt", encoding="utf-8-sig", newline="") as stream:
        for row in csv.DictReader(stream):
            yield (
                row["CustomerID"], row["Invoice"], row["InvoiceDate"],
                row["ProductCode"], row["Description"], int(row["Quantity"]),
                float(row["Price"]), float(row["Revenue"]),
            )


def prepare_index(source: Path, cache: Path, digest: str) -> Path:
    cache.mkdir(parents=True, exist_ok=True)
    target = cache / f"transactions-v1-{digest}.sqlite3"
    if target.is_file():
        return target

    with NamedTemporaryFile(dir=cache, suffix=".sqlite3", delete=False) as tmp:
        pending = Path(tmp.name)
    try:
        with closing(sqlite3.connect(pending)) as db, db:
            db.execute("PRAGMA temp_store = FILE")
            db.execute("""
                CREATE TABLE lines (
                    customer TEXT NOT NULL, invoice TEXT NOT NULL, date TEXT NOT NULL,
                    product TEXT NOT NULL, description TEXT NOT NULL,
                    quantity INTEGER CHECK(quantity > 0) NOT NULL,
                    price REAL CHECK(price > 0 AND price < 1e9) NOT NULL,
                    revenue REAL CHECK(revenue > 0 AND revenue < 1e12) NOT NULL
                )
            """)
            rows = transaction_rows(source)
            while batch := list(islice(rows, 20_000)):
                db.executemany("INSERT INTO lines VALUES (?, ?, ?, ?, ?, ?, ?, ?)", batch)
            db.executescript("""
                CREATE INDEX lines_customer_date ON lines(customer, date DESC, invoice);
                CREATE INDEX lines_customer_product ON lines(customer, product);
                CREATE INDEX lines_product_customer ON lines(product, customer);
                CREATE TABLE product_stats AS
                    SELECT product, count(*) AS purchase_lines, count(DISTINCT customer) AS customers,
                           count(DISTINCT invoice) AS orders, sum(quantity) AS units,
                           sum(revenue) AS revenue, min(price) AS min_price, max(price) AS max_price
                    FROM lines GROUP BY product;
                CREATE TABLE dataset_stats AS
                    SELECT count(*) AS lines, count(DISTINCT customer) AS customers,
                           count(DISTINCT product) AS products, count(DISTINCT invoice) AS invoices,
                           sum(revenue) AS revenue, min(date) AS start, max(date) AS end
                    FROM lines;
            """)
        try:
            pending.replace(target)
        except PermissionError:
            if not target.is_file():
                raise
    finally:
        pending.unlink(missing_ok=True)
    return target


@contextmanager
def connect(path: Path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro&immutable=1", uri=True)) as db:
        db.row_factory = sqlite3.Row
        yield db


def history(path: Path, customer: str) -> set[str]:
    with connect(path) as db:
        return {row[0] for row in db.execute(
            "SELECT DISTINCT product FROM lines WHERE customer = ?", (customer,)
        )}


def purchase_lines(path: Path, customer: str, limit: int, offset: int) -> dict:
    with connect(path) as db:
        rows = db.execute("""
            SELECT invoice, replace(date, ' ', 'T') AS date, product AS productCode,
                   description, quantity, price AS unitPrice, round(revenue, 2) AS lineTotal
            FROM lines WHERE customer = ?
            ORDER BY date DESC, invoice, rowid LIMIT ? OFFSET ?
        """, (customer, limit, offset))
        total = db.execute("SELECT count(*) FROM lines WHERE customer = ?", (customer,)).fetchone()[0]
        return {"items": [dict(row) for row in rows], "total": total, "limit": limit, "offset": offset}


def timeline(path: Path, customer: str) -> list[dict]:
    with connect(path) as db:
        observed = {row["month"]: dict(row) for row in db.execute("""
            SELECT substr(date, 1, 7) AS month, count(DISTINCT invoice) AS orders,
                   round(sum(revenue), 2) AS spend
            FROM lines WHERE customer = ? GROUP BY month ORDER BY month
        """, (customer,))}
    first = date.fromisoformat(next(iter(observed)) + "-01")
    last = date.fromisoformat(next(reversed(observed)) + "-01")
    months = []
    current = first
    while current <= last:
        key = current.strftime("%Y-%m")
        months.append(observed.get(key, {"month": key, "orders": 0, "spend": 0}))
        current = date(current.year + (current.month == 12), current.month % 12 + 1, 1)
    return months


def shared_customers(path: Path, source: str, neighbors: list[str]) -> dict[str, int]:
    if not neighbors:
        return {}
    placeholders = ", ".join("?" for _ in neighbors)
    with connect(path) as db:
        return dict(db.execute(f"""
            SELECT related.product, count(DISTINCT related.customer)
            FROM lines AS related
            WHERE related.product IN ({placeholders})
              AND EXISTS (SELECT 1 FROM lines WHERE product = ? AND customer = related.customer)
            GROUP BY related.product
        """, (*neighbors, source)).fetchall())
