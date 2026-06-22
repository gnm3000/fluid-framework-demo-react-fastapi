from fastapi import APIRouter, HTTPException
from typing import Dict
from datetime import datetime, timedelta, timezone
from uuid import uuid4
import jwt
from models import FluidTokenRequest, FluidTokenResponse, FluidContainerBody
from config import FLUID_TENANT_ID, FLUID_TENANT_KEY

router = APIRouter(prefix="/api/fluid", tags=["fluid"])

# In-memory registry: product_id -> fluid_container_id
# Replace with a database table in production
_fluid_containers: Dict[str, str] = {}


@router.post("/token", response_model=FluidTokenResponse)
def get_fluid_token(req: FluidTokenRequest):
    """Signs a JWT that Tinylicious will validate."""
    user_id = str(uuid4())
    now = datetime.now(timezone.utc)
    payload = {
        "documentId": req.document_id,
        "tenantId":   FLUID_TENANT_ID,
        "userId":     user_id,
        "user": {"id": user_id, "name": req.user_name},
        "iat": now,
        "exp": now + timedelta(hours=1),
        "ver": "1.0",
    }
    token = jwt.encode(payload, FLUID_TENANT_KEY, algorithm="HS256")
    return FluidTokenResponse(token=token, tenant_id=FLUID_TENANT_ID)


@router.get("/container/{product_id}")
def get_fluid_container(product_id: str):
    return {"container_id": _fluid_containers.get(product_id)}


@router.post("/container/{product_id}")
def register_fluid_container(product_id: str, body: FluidContainerBody):
    _fluid_containers[product_id] = body.container_id
    return {"ok": True, "product_id": product_id, "container_id": body.container_id}
