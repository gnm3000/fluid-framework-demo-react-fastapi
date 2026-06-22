from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from collections import defaultdict
from typing import Dict, Set, List, Optional
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import json
import os
import jwt
from dotenv import load_dotenv

load_dotenv()

# ── Fluid config from .env ────────────────────────────────────────────────────
FLUID_TENANT_ID  = os.getenv("FLUID_TENANT_ID",  "project-local")
FLUID_TENANT_KEY = os.getenv("FLUID_TENANT_KEY",  "dev-secret")

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Products
# ---------------------------------------------------------------------------

class Product(BaseModel):
    id: int
    name: str
    price: float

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

@app.get("/products", response_model=List[Product])
def get_products():
    return _products

@app.get("/products/{product_id}", response_model=Optional[Product])
def get_product(product_id: int):
    for p in _products:
        if p.id == product_id:
            return p
    return None


class ProductUpdate(BaseModel):
    name: Optional[str] = None
    price: Optional[float] = None


@app.patch("/products/{product_id}", response_model=Product)
def update_product(product_id: int, body: ProductUpdate):
    for i, p in enumerate(_products):
        if p.id == product_id:
            updated = p.model_copy(update={
                k: v for k, v in body.model_dump().items() if v is not None
            })
            _products[i] = updated
            return updated
    raise HTTPException(status_code=404, detail="Product not found")

# ---------------------------------------------------------------------------
# Fluid Framework — TokenProvider + Container Registry
# ---------------------------------------------------------------------------

class FluidTokenRequest(BaseModel):
    document_id: str
    user_name: str = "Anonymous"


class FluidTokenResponse(BaseModel):
    token: str
    tenant_id: str


@app.post("/api/fluid/token", response_model=FluidTokenResponse)
def get_fluid_token(req: FluidTokenRequest):
    """
    Signs a JWT that Tinylicious / Routerlicious / Azure Fluid Relay will validate.
    The frontend calls this endpoint when using BackendTokenProvider (production mode).
    """
    user_id = str(uuid4())
    now = datetime.now(timezone.utc)
    payload = {
        "documentId": req.document_id,
        "tenantId":   FLUID_TENANT_ID,
        "userId":     user_id,
        "user": {
            "id":   user_id,
            "name": req.user_name,
        },
        "iat": now,
        "exp": now + timedelta(hours=1),
        "ver": "1.0",
    }
    token = jwt.encode(payload, FLUID_TENANT_KEY, algorithm="HS256")
    return FluidTokenResponse(token=token, tenant_id=FLUID_TENANT_ID)


# In-memory container registry: product_id -> fluid_container_id
# Replace with a database table in production
_fluid_containers: Dict[str, str] = {}


@app.get("/api/fluid/container/{product_id}")
def get_fluid_container(product_id: str):
    """Returns the Fluid container ID mapped to this product, or null if none yet."""
    return {"container_id": _fluid_containers.get(product_id)}


@app.post("/api/fluid/container/{product_id}")
def register_fluid_container(product_id: str, body: dict):
    """Stores the Fluid container ID for a product after first creation."""
    container_id = body.get("container_id")
    if not container_id:
        raise HTTPException(status_code=422, detail="container_id is required")
    _fluid_containers[product_id] = container_id
    return {"ok": True, "product_id": product_id, "container_id": container_id}


# ---------------------------------------------------------------------------
# WebSocket signaling (WebRTC)
# ---------------------------------------------------------------------------

rooms: Dict[str, Set[WebSocket]] = defaultdict(set)

async def _broadcast_presence(room_id: str):
    count = len(rooms[room_id])
    msg = json.dumps({"type": "presence", "count": count})
    for client in list(rooms[room_id]):
        try:
            await client.send_text(msg)
        except Exception:
            pass

@app.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    await websocket.accept()

    existing_peers = list(rooms[room_id])
    rooms[room_id].add(websocket)

    # Notify all (including new user) of updated presence count
    await _broadcast_presence(room_id)

    # Tell existing peers to initiate a WebRTC offer to the new user
    peer_joined_msg = json.dumps({"type": "peer-joined"})
    for peer in existing_peers:
        try:
            await peer.send_text(peer_joined_msg)
        except Exception:
            pass

    try:
        while True:
            data = await websocket.receive_text()
            # Relay signaling messages to all other peers in the room
            for client in list(rooms[room_id]):
                if client != websocket:
                    try:
                        await client.send_text(data)
                    except Exception:
                        pass
    except (WebSocketDisconnect, RuntimeError):
        rooms[room_id].discard(websocket)
        if not rooms[room_id]:
            del rooms[room_id]
        else:
            await _broadcast_presence(room_id)
