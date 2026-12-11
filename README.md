# ZTransit — One Nation. Every Journey. One Platform.

ZTransit is a Pan-India public transportation discovery and bus ticket booking platform spanning all **28 Indian states and 8 union territories**. It separates **Within City (Local)**, **City to City (Intercity)**, and **State to State (Interstate)** journeys with unified search, interactive Google Maps route visualizations, seat selection, Razorpay-verified checkout, QR/PDF e-tickets, cancellation & refund management, and an honest GTFS / GTFS-RT ingestion status console.

---

## Architecture Overview

### 1. Live Full-Stack Runtime (Running Here)
- **Frontend**: React 19 + TypeScript + Vite + Tailwind CSS + React Router + `@vis.gl/react-google-maps` + `jsPDF` + `qrcode`
- **Backend**: Express + TypeScript (`server.ts`) on port `3000`
- **Database**: Cloud SQL PostgreSQL (`drizzle-orm` + `pg`) with 8 normalized tables (`users`, `bookings`, `booking_passengers`, `booking_seats`, `payments`, `cancellation_requests`, `saved_journeys`, `gtfs_feed_imports`)
- **Authentication**: Firebase Authentication (Google Sign-In + server-side token verification)

### 2. Production Deployment Blueprint (Prepared — Not Deployed)
- **Frontend Hosting**: `vercel.json` configured for Vite SPA routing and `/api/*` rewrites
- **Backend Hosting**: `render.yaml` + `backend/app/main.py` (FastAPI + Uvicorn + Pydantic + Razorpay HMAC verification)
- **Database Migration**: `supabase/migrations/001_ztransit_schema.sql` with all Pan-India transit, booking, payment, cancellation, refund, and Row Level Security (RLS) policies

---

## Transparency & Data Honesty
- **GTFS Static Reference Schedules**: Preloaded local and regional transit stops/timetables reflect structured GTFS schedules and can be extended via the built-in GTFS CSV parser (`/live-tracking`).
- **Live Vehicle Telemetry**: ZTransit **never** fabricates moving GPS vehicles. Services without an active GTFS-RT protobuf feed explicitly state: *"Live tracking is currently unavailable for this service."*
- **Booking & Payments**: Seat locking, fare calculation, Razorpay HMAC-SHA256 verification, PNR confirmation, PDF e-ticket generation, and refund calculations run end-to-end against PostgreSQL. Sandbox mode is clearly labeled until live Razorpay merchant keys (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) and authorized operator booking API credentials (e.g., eTravelSmart / TicketSimply / State RTC partner APIs) are added.

---

## Environment Variables Checklist

### Frontend & Express Server (`.env`)
- `DATABASE_URL` — PostgreSQL connection string (auto-configured in Cloud SQL)
- `VITE_GOOGLE_MAPS_API_KEY` — Google Maps JavaScript API key
- `RAZORPAY_KEY_ID` — Live/Test Razorpay Key ID (optional; runs server-verified Sandbox mode when unset)
- `RAZORPAY_KEY_SECRET` — Razorpay Key Secret for HMAC-SHA256 verification
- `RAZORPAY_WEBHOOK_SECRET` — Razorpay Webhook signing secret
- `APP_URL` — Public application origin

### FastAPI + Supabase Deployment (`backend/.env`)
See `backend/.env.example` for `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL`, `RAZORPAY_*`, and `ALLOWED_ORIGINS`.

---

## Local Verification & Testing
```bash
npm install
npm test            # Pure transit engine, fare, refund, GTFS & HMAC tests
npm run lint        # TypeScript strict typecheck
npm run build       # Production Vite bundle
npm run dev         # Express + Vite full-stack server on http://localhost:3000
```
