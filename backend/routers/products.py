from fastapi import APIRouter, HTTPException
from typing import List, Optional
from models import Product, ProductUpdate

router = APIRouter(prefix="/products", tags=["products"])

_products: List[Product] = [
    Product(id=1,  name="Wireless Headphones",      price=89.99),
    Product(id=2,  name="Mechanical Keyboard",       price=129.99),
    Product(id=3,  name="USB-C Hub",                 price=49.99),
    Product(id=4,  name="Webcam HD 1080p",           price=74.99),
    Product(id=5,  name="Monitor Stand",             price=39.99),
    Product(id=6,  name="Ergonomic Mouse",           price=59.99),
    Product(id=7,  name='Laptop Sleeve 15"',         price=24.99),
    Product(id=8,  name="Desk LED Lamp",             price=34.99),
    Product(id=9,  name="Portable SSD 1TB",          price=109.99),
    Product(id=10, name="Noise Cancelling Earbuds",  price=149.99),
]


@router.get("", response_model=List[Product])
def get_products():
    return _products


@router.get("/{product_id}", response_model=Optional[Product])
def get_product(product_id: int):
    for p in _products:
        if p.id == product_id:
            return p
    return None


@router.patch("/{product_id}", response_model=Product)
def update_product(product_id: int, body: ProductUpdate):
    for i, p in enumerate(_products):
        if p.id == product_id:
            updated = p.model_copy(update={
                k: v for k, v in body.model_dump().items() if v is not None
            })
            _products[i] = updated
            return updated
    raise HTTPException(status_code=404, detail="Product not found")
