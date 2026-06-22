import os
from dotenv import load_dotenv

load_dotenv()

FLUID_TENANT_ID: str = os.getenv("FLUID_TENANT_ID", "project-local")
FLUID_TENANT_KEY: str = os.getenv("FLUID_TENANT_KEY", "dev-secret")
