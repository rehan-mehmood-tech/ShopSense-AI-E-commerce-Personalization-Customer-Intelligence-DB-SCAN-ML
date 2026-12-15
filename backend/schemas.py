from typing import Generic, Literal, TypeVar

from pydantic import BaseModel

T = TypeVar("T")


class Page(BaseModel, Generic[T]):
    items: list[T]
    total: int
    limit: int
    offset: int


class Rfm(BaseModel):
    recency: float
    frequency: int
    monetary: float


class CustomerSummary(BaseModel):
    customerId: str
    country: str
    orderCount: int
    totalSpend: float
    lastPurchase: str
    segmentId: int


class Observation(BaseModel):
    kind: Literal["Observed fact", "Group comparison", "Rule-based observation"]
    text: str
    evidence: str


class Month(BaseModel):
    month: str
    orders: int
    spend: float


class CustomerProfile(CustomerSummary):
    firstPurchase: str
    rfm: Rfm
    distinctProducts: int
    units: int
    averageOrderValue: float
    timeline: list[Month]
    observations: list[Observation]


class PurchaseLine(BaseModel):
    invoice: str
    date: str
    productCode: str
    description: str
    quantity: int
    unitPrice: float
    lineTotal: float


class CustomerComparison(BaseModel):
    primary: CustomerSummary
    comparison: CustomerSummary
    difference: Rfm


class Product(BaseModel):
    productCode: str
    description: str
    unitPrice: float
    orderSupport: int
    customerSupport: int
    totalUnits: int
    purchaseLines: int
    historicalRevenue: float
    isCandidate: bool
    observedPriceRange: tuple[float, float]


class Reason(BaseModel):
    source: Literal["item_similarity", "global_popularity"]
    label: str
    explanation: str
    evidence: str


class Recommendation(BaseModel):
    product: Product
    score: float | None
    rank: int
    reason: Reason
    previouslyPurchased: bool


class RelatedProduct(BaseModel):
    product: Product
    score: float | None
    sharedCustomers: int


class Affinity(BaseModel):
    method: Literal["customer_cosine", "observed_overlap"]
    items: list[RelatedProduct]


class ProjectionPoint(BaseModel):
    customerId: str
    x: float
    y: float
    segmentId: int
    rfm: Rfm
