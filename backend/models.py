from pydantic import BaseModel
from typing import Optional


class Product(BaseModel):
    id: int
    name: str
    price: float


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    price: Optional[float] = None


class FluidTokenRequest(BaseModel):
    document_id: str
    user_name: str = "Anonymous"


class FluidTokenResponse(BaseModel):
    token: str
    tenant_id: str


class FluidContainerBody(BaseModel):
    container_id: str
