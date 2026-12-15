from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request

from . import intelligence as service
from . import transactions
from .artifacts import Artifacts
from .schemas import (
    Affinity, CustomerComparison, CustomerProfile, CustomerSummary, Page, Product,
    ProjectionPoint, PurchaseLine, Recommendation,
)

router = APIRouter(prefix="/api/v1")


def artifacts(request: Request) -> Artifacts:
    return request.app.state.artifacts


def pagination(limit: Annotated[int, Query(ge=1, le=100)] = 24,
               offset: Annotated[int, Query(ge=0, le=10_000)] = 0) -> service.Pagination:
    return service.Pagination(limit, offset)


Data = Annotated[Artifacts, Depends(artifacts)]
Paging = Annotated[service.Pagination, Depends(pagination)]
Search = Annotated[str, Query(max_length=100)]
Identifier = Annotated[str, Path(min_length=1, max_length=24, pattern=r"^[A-Za-z0-9_-]+$")]
CustomerQuery = Annotated[str, Query(min_length=1, max_length=24, pattern=r"^[A-Za-z0-9_-]+$")]


def find_record(records: dict, identifier: str, entity: str) -> dict:
    if identifier not in records:
        raise HTTPException(404, f"{entity} {identifier} was not found in the historical dataset.")
    return records[identifier]


@router.get("/health")
def health(data: Data):
    return {"status": "ready", "version": data.metadata["version"]}


@router.get("/model-info")
def model_info(data: Data):
    return data.metadata


@router.get("/dashboard/summary")
def dashboard_summary(data: Data):
    return data.summary


@router.get("/customers", response_model=Page[CustomerSummary])
def customers(data: Data, paging: Paging, q: Search = "", segment: int | None = None):
    return service.search_customers(data, paging, q, segment)


@router.get("/customers/compare", response_model=CustomerComparison)
def compare(data: Data, primary: CustomerQuery, comparison: CustomerQuery):
    return service.compare(find_record(data.customers, primary, "Customer"),
                           find_record(data.customers, comparison, "Customer"))


@router.get("/customers/{customer_id}", response_model=CustomerProfile)
def customer(data: Data, customer_id: Identifier):
    return service.profile(data, find_record(data.customers, customer_id, "Customer"))


@router.get("/customers/{customer_id}/purchases", response_model=Page[PurchaseLine])
def purchases(data: Data, customer_id: Identifier, paging: Paging):
    find_record(data.customers, customer_id, "Customer")
    return transactions.purchase_lines(data.database, customer_id, paging.limit, paging.offset)


@router.get("/customers/{customer_id}/recommendations", response_model=list[Recommendation])
def recommendations(data: Data, customer_id: Identifier, limit: Annotated[int, Query(ge=1, le=20)] = 6):
    find_record(data.customers, customer_id, "Customer")
    return service.recommend(data, customer_id, limit)


@router.get("/segments")
def segments(data: Data):
    return data.segments


@router.get("/segments/projection", response_model=list[ProjectionPoint])
def projection(data: Data):
    return data.projection


@router.get("/segments/configurations")
def configurations(data: Data):
    return data.configurations


@router.get("/segments/diagnostics")
def clustering_diagnostics(data: Data):
    return data.metadata["clustering"]


@router.get("/segments/{cluster_id}/customers", response_model=Page[CustomerSummary])
def segment_customers(data: Data, cluster_id: int, paging: Paging, q: Search = ""):
    if not any(segment["id"] == cluster_id for segment in data.segments):
        raise HTTPException(404, f"Historical segment {cluster_id} does not exist.")
    return service.search_customers(data, paging, q, cluster_id)


@router.get("/products", response_model=Page[Product])
def products(data: Data, paging: Paging, q: Search = "", candidates: bool | None = None):
    return service.search_products(data, paging, q, candidates)


@router.get("/products/{product_code}", response_model=Product)
def product(data: Data, product_code: Identifier):
    return find_record(data.products, product_code, "Product")


@router.get("/products/{product_code}/affinity", response_model=Affinity)
def affinity(data: Data, product_code: Identifier, limit: Annotated[int, Query(ge=1, le=40)] = 5):
    find_record(data.products, product_code, "Product")
    return service.affinity(data, product_code, limit)


@router.get("/diagnostics/recommendations")
def recommendation_diagnostics(data: Data):
    summary = data.summary
    return {
        **data.metadata["recommendation"], "candidate_products": summary["candidateCount"],
        "total_products": summary["productCount"],
        "candidate_catalog_fraction": summary["candidateCount"] / summary["productCount"],
    }
