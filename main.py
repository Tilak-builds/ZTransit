
"""ZTransit Pan-India FastAPI Production Backend Blueprint (Render + Supabase)."""

import csv
import hashlib
import hmac
import io
import os
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(
    title="ZTransit India API",
    version="1.0.0",
    description="Pan-India public transit discovery, GTFS ingestion, and Razorpay-verified bus booking API.",
)

allowed_origins = [
    origin.strip()
    for origin in os.getenv("ALLOWED_ORIGINS", "http://localhost:3000").split(",")
    if origin.strip()
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ROOT ENDPOINT
@app.get("/")
async def root() -> Dict[str, str]:
    return {
        "status": "success",
        "service": "ZTransit Backend API",
        "message": "Backend is running successfully",
        "documentation": "/docs",
        "health_check": "/api/health",
    }


class GtfsParsePayload(BaseModel):
    agency_csv: str = Field(..., min_length=1)
    routes_csv: str = Field(..., min_length=1)
    stops_csv: str = Field(..., min_length=1)
    state_code: str = Field(..., min_length=2, max_length=4)
    city_name: str = Field(..., min_length=2)


class RazorpayVerifyPayload(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


def verify_hmac_signature(order_id: str, payment_id: str, signature: str, secret: str) -> bool:
    expected = hmac.new(
        secret.encode("utf-8"),
        f"{order_id}|{payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    return hmac.compare_digest(expected, signature)


@app.get("/api/health")
async def health_check() -> Dict[str, str]:
    return {
        "status": "ok",
        "service": "ztransit-fastapi",
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/gtfs/parse")
async def parse_gtfs_bundle(payload: GtfsParsePayload) -> Dict[str, object]:
    def parse_csv(raw: str) -> List[Dict[str, str]]:
        reader = csv.DictReader(io.StringIO(raw.strip()))
        return [dict(row) for row in reader]

    agencies = parse_csv(payload.agency_csv)
    routes = parse_csv(payload.routes_csv)
    stops = parse_csv(payload.stops_csv)

    return {
        "stateCode": payload.state_code.upper(),
        "cityName": payload.city_name,
        "summary": {
            "agenciesCount": len(agencies),
            "routesCount": len(routes),
            "stopsCount": len(stops),
            "parsedAt": datetime.now(timezone.utc).isoformat(),
        },
        "parsed": {
            "agencies": agencies,
            "routes": routes,
            "stops": stops,
        },
    }


@app.get("/api/live-tracking")
async def live_tracking_status(service_id: Optional[str] = None) -> Dict[str, object]:
    return {
        "liveFeedAvailable": False,
        "serviceId": service_id,
        "message": "Live tracking is currently unavailable for this service.",
        "detail": (
            "Connect an authorized GTFS-RT vehicle position protobuf feed "
            "(e.g. Delhi OTD, BMTC, or MTC real-time endpoint) to enable live vehicle markers."
        ),
        "checkedAt": datetime.now(timezone.utc).isoformat(),
    }


@app.post("/api/payments/razorpay/verify")
async def verify_razorpay_payment(payload: RazorpayVerifyPayload) -> Dict[str, object]:
    secret = os.getenv("RAZORPAY_KEY_SECRET", "")
    if not secret:
        raise HTTPException(
            status_code=503,
            detail="RAZORPAY_KEY_SECRET is not configured on the server.",
        )

    is_valid = verify_hmac_signature(
        payload.razorpay_order_id,
        payload.razorpay_payment_id,
        payload.razorpay_signature,
        secret,
    )
    if not is_valid:
        raise HTTPException(status_code=400, detail="Invalid Razorpay HMAC-SHA256 signature.")

    return {
        "verified": True,
        "razorpayOrderId": payload.razorpay_order_id,
        "razorpayPaymentId": payload.razorpay_payment_id,
    }


@app.post("/api/payments/razorpay/webhook")
async def razorpay_webhook(
    request: Request,
    x_razorpay_signature: Optional[str] = Header(default=None),
) -> Dict[str, bool]:
    webhook_secret = os.getenv("RAZORPAY_WEBHOOK_SECRET", "")
    if not webhook_secret or not x_razorpay_signature:
        raise HTTPException(status_code=400, detail="Missing webhook signature or secret.")

    body = await request.body()
    expected = hmac.new(webhook_secret.encode("utf-8"), body, hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected, x_razorpay_signature):
        raise HTTPException(status_code=400, detail="Invalid webhook signature.")

    return {"received": True}
if __name__ == "__main__":
    uvicorn.run(
        app,
        host="0.0.0.0",
        port=int(os.environ.get("PORT", 10000)),
    )