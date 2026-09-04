# ============================================================
# db/mongo.py — MongoDB Motor Async Client
# RondaDigital.ai Backend
# ============================================================
import os
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING
from dotenv import load_dotenv

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
MONGO_DB  = os.getenv("MONGO_DB", "rondadigital")

# Singleton client
_client: AsyncIOMotorClient | None = None


def get_client() -> AsyncIOMotorClient:
    global _client
    if _client is None:
        _client = AsyncIOMotorClient(MONGO_URI)
    return _client


def get_db():
    return get_client()[MONGO_DB]


async def init_collections():
    """
    Ensure Time-Series collection and indexes are created on startup.
    Safe to call multiple times (idempotent).
    """
    db = get_db()
    existing = await db.list_collection_names()

    # ── Time-Series collection for telemetry ─────────────────
    if "telemetry_logs" not in existing:
        await db.create_collection(
            "telemetry_logs",
            timeseries={
                "timeField": "timestamp",
                "metaField": "metadata",
                "granularity": "seconds",
            },
            expireAfterSeconds=60 * 60 * 24 * 90,  # Auto-expire after 90 days
        )
        print("[MongoDB] Created time-series collection: telemetry_logs")
    
    # ── Incident logs collection ──────────────────────────────
    if "incident_logs" not in existing:
        await db.create_collection("incident_logs")
        # Index for fast dashboard queries
        await db["incident_logs"].create_index(
            [("timestamp", DESCENDING)], name="timestamp_desc"
        )
        await db["incident_logs"].create_index(
            [("resolved", ASCENDING)], name="resolved_idx"
        )
        print("[MongoDB] Created collection: incident_logs")

    # ── Users collection (NextAuth RBAC) ─────────────────────
    if "users" not in existing:
        await db.create_collection("users")
        await db["users"].create_index(
            [("email", ASCENDING)], unique=True, name="email_unique"
        )
        print("[MongoDB] Created collection: users")

    print("[MongoDB] Collections initialised OK")


async def close_client():
    global _client
    if _client:
        _client.close()
        _client = None
