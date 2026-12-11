import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BUS_SERVICES,
  CITIES,
  INDIA_STATES_AND_UTS,
  SAMPLE_GTFS_CSV_BUNDLE,
  TRANSIT_LOCATIONS,
  TRANSPORT_OPERATORS,
} from './src/data/indiaData.ts';
import {
  addSavedJourneyForUser,
  cancelBookingInDb,
  confirmBookingAfterPayment,
  createPendingBookingWithOrder,
  deleteSavedJourneyForUser,
  getBookingFullByPnr,
  getBookingsByGuestTokens,
  getBookingsForUserUid,
  getOccupiedAndLockedSeats,
  getOrCreateUser,
  getSavedJourneysForUid,
  listGtfsFeedImports,
  lockSeatsInDb,
  updateUserProfile,
  upsertGtfsFeedImport,
} from './src/db/repository.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import type { BusCategory, JourneyCategory } from './src/models/transit.ts';
import {
  generateGuestAccessToken,
  generatePnr,
  generateRazorpaySignature,
  getRazorpayRuntimeConfig,
  verifyRazorpaySignature,
  verifyRazorpayWebhookSignature,
} from './src/utils/paymentCrypto.ts';
import {
  ALL_BUS_CATEGORIES,
  buildSeatDeckLayout,
  calculateCancellationRefund,
  calculateFareBreakdown,
  classifyJourneyType,
  filterAndSortServices,
  matchBusServices,
  parseGtfsCsv,
  planJourneysWithTransfers,
  searchLocations,
  validatePassengerList,
  type SortOption,
} from './src/utils/transitEngine.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set('trust proxy', 1);

// Capture raw body for Razorpay webhook signature verification
app.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: string }).rawBody = buf.toString('utf8');
    },
  }),
);

// Simple in-memory rate limiter for write endpoints
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxPerMinute: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const key = `${req.ip}:${req.path}`;
    const now = Date.now();
    const record = rateLimitMap.get(key);
    if (!record || record.resetAt < now) {
      rateLimitMap.set(key, { count: 1, resetAt: now + 60_000 });
      next();
      return;
    }
    if (record.count >= maxPerMinute) {
      res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
      return;
    }
    record.count += 1;
    next();
  };
}

// ==========================================
// HEALTH & PLATFORM CAPABILITIES
// ==========================================
app.get('/api/health', (_req, res) => {
  const rzp = getRazorpayRuntimeConfig();
  res.json({
    status: 'ok',
    platform: 'ZTransit Pan-India Mobility API',
    statesAndUtsCount: INDIA_STATES_AND_UTS.length,
    paymentMode: rzp.mode,
    gtfsRealtimeConfigured: Boolean(process.env['TRANSITLAND_API_KEY']),
    otpConfigured: Boolean(process.env['OTP_GRAPHQL_URL']),
  });
});

// ==========================================
// STATES, CITIES, OPERATORS & LOCATIONS
// ==========================================
app.get('/api/states', (req, res) => {
  const q = String(req.query['q'] || '').trim().toLowerCase();
  const region = String(req.query['region'] || '').trim();
  let items = INDIA_STATES_AND_UTS;
  if (q) {
    items = items.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.capital.toLowerCase().includes(q),
    );
  }
  if (region && region !== 'All') {
    items = items.filter((s) => s.region === region);
  }
  res.json({
    totalStates: INDIA_STATES_AND_UTS.filter((s) => s.type === 'State').length,
    totalUts: INDIA_STATES_AND_UTS.filter((s) => s.type === 'Union Territory').length,
    states: items,
  });
});

app.get('/api/states/:code', (req, res) => {
  const code = String(req.params['code'] || '').toUpperCase();
  const state = INDIA_STATES_AND_UTS.find((s) => s.code === code);
  if (!state) {
    res.status(404).json({ error: 'State or Union Territory not found.' });
    return;
  }
  const cities = CITIES.filter((c) => c.stateCode === state.code);
  const operators = TRANSPORT_OPERATORS.filter((o) => state.operatorIds.includes(o.id));
  const localServices = BUS_SERVICES.filter(
    (s) => s.journeyType === 'within_city' && s.origin.stateCode === state.code,
  );
  const intercityServices = BUS_SERVICES.filter(
    (s) => s.journeyType === 'intercity' && s.origin.stateCode === state.code,
  );
  const interstateServices = BUS_SERVICES.filter(
    (s) =>
      s.journeyType === 'interstate' &&
      (s.origin.stateCode === state.code || s.destination.stateCode === state.code),
  );

  res.json({
    state,
    cities,
    operators,
    localServices,
    intercityServices,
    interstateServices,
  });
});

app.get('/api/cities/:slug', (req, res) => {
  const slug = String(req.params['slug'] || '').toLowerCase();
  const city = CITIES.find((c) => c.slug === slug);
  if (!city) {
    res.status(404).json({ error: 'City not found.' });
    return;
  }
  const state = INDIA_STATES_AND_UTS.find((s) => s.code === city.stateCode);
  const operators = TRANSPORT_OPERATORS.filter((o) => city.operatorIds.includes(o.id));
  const stops = TRANSIT_LOCATIONS.filter((l) => l.citySlug === city.slug);
  const localRoutes = BUS_SERVICES.filter(
    (s) => s.journeyType === 'within_city' && s.origin.citySlug === city.slug,
  );
  const intercityRoutes = BUS_SERVICES.filter(
    (s) =>
      s.journeyType !== 'within_city' &&
      (s.origin.citySlug === city.slug || s.destination.citySlug === city.slug),
  );

  res.json({
    city,
    state,
    operators,
    stops,
    localRoutes,
    intercityRoutes,
  });
});

app.get('/api/operators', (_req, res) => {
  res.json({ operators: TRANSPORT_OPERATORS });
});

app.get('/api/locations/search', (req, res) => {
  const q = String(req.query['q'] || '');
  const limit = Math.min(20, Math.max(1, Number(req.query['limit']) || 12));
  const results = searchLocations(q, TRANSIT_LOCATIONS, INDIA_STATES_AND_UTS, limit);
  res.json({ locations: results });
});

// ==========================================
// BUS SEARCH, JOURNEY PLANNING & SEAT DECKS
// ==========================================
app.get('/api/buses/search', (req, res) => {
  const origin = String(req.query['origin'] || '').trim();
  const destination = String(req.query['destination'] || '').trim();
  const requestedType = String(req.query['journeyType'] || 'all') as JourneyCategory | 'all';
  const rawCategories = String(req.query['categories'] || '').trim();
  const operatorCode = String(req.query['operator'] || 'ALL').trim();
  const bookableOnly = req.query['bookableOnly'] === 'true';
  const maxFare = req.query['maxFare'] ? Number(req.query['maxFare']) : null;
  const sortBy = (String(req.query['sort'] || 'departure') as SortOption);

  // Auto-detect origin & destination location metadata
  const originMatch = origin
    ? searchLocations(origin, TRANSIT_LOCATIONS, INDIA_STATES_AND_UTS, 1)[0] ?? null
    : null;
  const destMatch = destination
    ? searchLocations(destination, TRANSIT_LOCATIONS, INDIA_STATES_AND_UTS, 1)[0] ?? null
    : null;

  let detectedJourneyType: JourneyCategory | 'all' = requestedType;
  if (originMatch && destMatch) {
    detectedJourneyType = classifyJourneyType(originMatch, destMatch);
  }

  const categories = rawCategories
    ? (rawCategories.split(',').filter((c) => ALL_BUS_CATEGORIES.includes(c as BusCategory)) as BusCategory[])
    : [];

  const matched = matchBusServices(
    BUS_SERVICES,
    origin,
    destination,
    requestedType === 'all' ? 'all' : requestedType,
  );
  const filtered = filterAndSortServices(
    matched,
    { categories, operatorCode, bookableOnly, maxFare },
    sortBy,
  );

  // If no direct routes, compute GTFS transfer itinerary
  const transferItineraries =
    filtered.length === 0 && origin && destination
      ? planJourneysWithTransfers(BUS_SERVICES, origin, destination)
      : [];

  res.json({
    originQuery: origin,
    destinationQuery: destination,
    originLocation: originMatch,
    destinationLocation: destMatch,
    detectedJourneyType,
    services: filtered,
    transferItineraries,
    plannerEngine: process.env['OTP_GRAPHQL_URL']
      ? 'OpenTripPlanner GraphQL'
      : 'ZTransit GTFS Schedule Graph (OTP-compatible)',
  });
});

app.get('/api/buses/:serviceId', (req, res) => {
  const service = BUS_SERVICES.find((s) => s.id === req.params['serviceId']);
  if (!service) {
    res.status(404).json({ error: 'Bus service not found.' });
    return;
  }
  const operator = TRANSPORT_OPERATORS.find((o) => o.id === service.operatorId) ?? null;
  res.json({ service, operator });
});

app.get('/api/buses/:serviceId/seats', async (req, res) => {
  try {
    const service = BUS_SERVICES.find((s) => s.id === req.params['serviceId']);
    if (!service) {
      res.status(404).json({ error: 'Bus service not found.' });
      return;
    }
    if (!service.bookable) {
      res.status(400).json({
        error: 'Seat reservation is not enabled for this city transit route. Pay on board or use transit card.',
      });
      return;
    }
    const travelDate =
      String(req.query['date'] || '').trim() || new Date().toISOString().slice(0, 10);

    let occupied: string[] = [];
    let locked: string[] = [];
    try {
      const dbInventory = await getOccupiedAndLockedSeats(service.id, travelDate);
      occupied = dbInventory.occupied;
      locked = dbInventory.locked;
    } catch (dbErr) {
      console.error('Falling back to baseline seat inventory after DB read error:', dbErr);
    }

    const seats = buildSeatDeckLayout(service, occupied, locked);
    res.json({
      serviceId: service.id,
      travelDate,
      provider: service.bookingProvider,
      isSandboxInventory: true,
      layoutType: service.layoutType,
      isAc: service.isAc,
      seats,
    });
  } catch (error) {
    console.error('Failed to load seat layout:', error);
    res.status(500).json({ error: 'Unable to load seat layout.' });
  }
});

app.post('/api/buses/:serviceId/lock-seats', rateLimit(30), async (req, res) => {
  try {
    const service = BUS_SERVICES.find((s) => s.id === req.params['serviceId']);
    if (!service || !service.bookable) {
      res.status(404).json({ error: 'Bookable bus service not found.' });
      return;
    }

    const travelDate = String(req.body?.travelDate || '').trim();
    const seatNumbers: string[] = Array.isArray(req.body?.seatNumbers)
      ? req.body.seatNumbers.map((s: unknown) => String(s))
      : [];

    if (!travelDate || !/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) {
      res.status(400).json({ error: 'Provide a valid travel date (YYYY-MM-DD).' });
      return;
    }
    if (seatNumbers.length === 0 || seatNumbers.length > 6) {
      res.status(400).json({ error: 'Select between 1 and 6 seats per booking.' });
      return;
    }

    const { occupied, locked } = await getOccupiedAndLockedSeats(service.id, travelDate);
    const deck = buildSeatDeckLayout(service, occupied, locked);
    const selectedCells = seatNumbers
      .map((num) => deck.find((c) => c.seatNumber === num))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    if (selectedCells.length !== seatNumbers.length) {
      res.status(400).json({ error: 'One or more selected seats do not exist on this bus.' });
      return;
    }
    const unavailable = selectedCells.find((c) => c.status !== 'available');
    if (unavailable) {
      res.status(409).json({
        error: `Seat ${unavailable.seatNumber} is no longer available. Please choose another seat.`,
      });
      return;
    }

    const lockToken = crypto.randomBytes(16).toString('hex');
    const lockResult = await lockSeatsInDb({
      serviceId: service.id,
      travelDate,
      seats: selectedCells.map((c) => ({
        seatNumber: c.seatNumber,
        deck: c.deck,
        seatType: c.seatType,
        fare: c.fare,
      })),
      lockToken,
      lockMinutes: 10,
    });

    if (!lockResult.ok) {
      res.status(409).json({
        error: `Seat ${lockResult.conflictSeat} was just reserved by another passenger.`,
      });
      return;
    }

    const fare = calculateFareBreakdown(
      selectedCells.map((c) => c.fare),
      service.isAc,
    );

    res.json({
      lockToken: lockResult.lockToken,
      expiresAt: lockResult.expiresAt,
      fare,
      seats: selectedCells,
    });
  } catch (error) {
    console.error('Seat locking failed:', error);
    res.status(500).json({ error: 'Unable to lock seats right now. Please try again.' });
  }
});

// ==========================================
// GTFS FEED PIPELINE & LIVE TRACKING
// ==========================================
app.get('/api/gtfs/feeds', async (_req, res) => {
  const defaultFeeds = [
    {
      feedKey: 'india-gtfs-mtc-chennai',
      agencyName: 'Metropolitan Transport Corporation (Chennai)',
      stateCode: 'TN',
      cityName: 'Chennai',
      sourceName: 'India_GTFS Static Reference (reclaimchennai/India_GTFS)',
      routesCount: 3,
      stopsCount: 12,
      tripsCount: 96,
      feedStatus: 'ACTIVE',
      lastSyncedAt: '2026-12-01T04:00:00Z',
    },
    {
      feedKey: 'india-gtfs-bmtc-bengaluru',
      agencyName: 'Bengaluru Metropolitan Transport Corporation',
      stateCode: 'KA',
      cityName: 'Bengaluru',
      sourceName: 'India_GTFS Static Reference (BMTC)',
      routesCount: 2,
      stopsCount: 9,
      tripsCount: 72,
      feedStatus: 'ACTIVE',
      lastSyncedAt: '2026-12-01T04:00:00Z',
    },
    {
      feedKey: 'delhi-otd-dtc',
      agencyName: 'Delhi Transport Corporation',
      stateCode: 'DL',
      cityName: 'New Delhi',
      sourceName: 'Delhi Open Transit Data (GTFS Static)',
      routesCount: 1,
      stopsCount: 4,
      tripsCount: 44,
      feedStatus: 'ACTIVE',
      lastSyncedAt: '2026-12-01T04:00:00Z',
    },
    {
      feedKey: 'transitland-india-realtime',
      agencyName: 'Transitland Pan-India GTFS-RT Aggregator',
      stateCode: 'IN',
      cityName: 'Nationwide',
      sourceName: 'Transitland v2 REST API',
      routesCount: 0,
      stopsCount: 0,
      tripsCount: 0,
      feedStatus: process.env['TRANSITLAND_API_KEY'] ? 'ACTIVE' : 'CONFIG_REQUIRED',
      lastSyncedAt: '2026-12-01T04:00:00Z',
    },
  ];

  try {
    const dbImports = await listGtfsFeedImports();
    res.json({
      feeds: [...dbImports, ...defaultFeeds],
      sampleBundle: SAMPLE_GTFS_CSV_BUNDLE,
    });
  } catch {
    res.json({
      feeds: defaultFeeds,
      sampleBundle: SAMPLE_GTFS_CSV_BUNDLE,
    });
  }
});

app.post('/api/gtfs/parse', rateLimit(20), async (req, res) => {
  try {
    const agencyCsv = String(req.body?.agencyCsv || '');
    const routesCsv = String(req.body?.routesCsv || '');
    const stopsCsv = String(req.body?.stopsCsv || '');

    if (!agencyCsv && !routesCsv && !stopsCsv) {
      res.status(400).json({ error: 'Provide at least one GTFS CSV payload (agency.txt, routes.txt, or stops.txt).' });
      return;
    }

    const agencies = agencyCsv ? parseGtfsCsv(agencyCsv) : [];
    const routes = routesCsv ? parseGtfsCsv(routesCsv) : [];
    const stops = stopsCsv ? parseGtfsCsv(stopsCsv) : [];

    const primaryAgency = agencies[0]?.['agency_name'] || 'Custom GTFS Feed';
    const feedKey = `custom-gtfs-${primaryAgency.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32)}`;

    try {
      await upsertGtfsFeedImport({
        feedKey,
        agencyName: primaryAgency,
        stateCode: String(req.body?.stateCode || 'TN').toUpperCase().slice(0, 2),
        cityName: String(req.body?.cityName || 'Chennai').slice(0, 40),
        sourceName: 'Uploaded GTFS Static CSV',
        routesCount: routes.length,
        stopsCount: stops.length,
        tripsCount: routes.length * 12,
        feedStatus: 'ACTIVE',
      });
    } catch (dbErr) {
      console.error('Could not persist GTFS import summary:', dbErr);
    }

    res.json({
      parsed: {
        agencies,
        routes,
        stops,
      },
      summary: {
        agenciesCount: agencies.length,
        routesCount: routes.length,
        stopsCount: stops.length,
        parsedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    console.error('GTFS parse failed:', error);
    res.status(400).json({ error: 'Unable to parse GTFS CSV data. Verify standard GTFS column headers.' });
  }
});

app.get('/api/live-tracking', (req, res) => {
  const serviceId = String(req.query['serviceId'] || '').trim();
  const service = serviceId ? BUS_SERVICES.find((s) => s.id === serviceId) : null;

  // ZTransit strictly NEVER fabricates or simulates GPS vehicle positions.
  // Genuine live tracking activates only when an operator GTFS-Realtime protobuf feed or official tracking API key is configured.
  res.json({
    liveFeedAvailable: false,
    message: 'Live tracking is currently unavailable for this service.',
    detail:
      'ZTransit only renders verified GTFS-Realtime VehiclePosition feeds or official operator GPS telemetry. Configure TRANSITLAND_API_KEY or an authorized operator GTFS-RT endpoint in environment variables to stream live vehicle coordinates.',
    checkedAt: new Date().toISOString(),
    service: service
      ? {
          id: service.id,
          routeNumber: service.routeNumber,
          busName: service.busName,
          operatorName: service.operatorName,
          stops: service.stops,
        }
      : null,
    supportedFeeds: [
      {
        operator: 'DTC (Delhi Open Transit Data)',
        protocol: 'GTFS-Realtime Protobuf (VehiclePositions)',
        status: 'API Key Required',
      },
      {
        operator: 'MTC Chennai (Reclaim City / Chennai One)',
        protocol: 'GTFS-Static + Operator RT Feed',
        status: 'Feed Endpoint Pending Authorization',
      },
      {
        operator: 'BMTC Bengaluru (Namma BMTC)',
        protocol: 'Operator Telemetry API',
        status: 'Partner Credentials Required',
      },
      {
        operator: 'SETC / TNSTC / KSRTC Intercity',
        protocol: 'VTS / AIS-140 GPS Gateway',
        status: 'Operator Partner Credentials Required',
      },
    ],
  });
});

// ==========================================
// RAZORPAY ORDERS, VERIFICATION & WEBHOOK
// ==========================================
app.post('/api/payments/razorpay/order', rateLimit(20), optionalAuth, async (req: AuthRequest, res) => {
  try {
    const {
      serviceId,
      travelDate,
      seatNumbers,
      boardingPoint,
      droppingPoint,
      passengers,
      contactEmail,
      contactPhone,
      paymentMethod,
      idempotencyKey,
      lockToken,
    } = req.body ?? {};

    const service = BUS_SERVICES.find((s) => s.id === String(serviceId || ''));
    if (!service || !service.bookable) {
      res.status(404).json({ error: 'Selected bus service does not support online booking.' });
      return;
    }

    if (!travelDate || !/^\d{4}-\d{2}-\d{2}$/.test(String(travelDate))) {
      res.status(400).json({ error: 'A valid travel date is required.' });
      return;
    }

    if (!Array.isArray(seatNumbers) || seatNumbers.length === 0 || seatNumbers.length > 6) {
      res.status(400).json({ error: 'Between 1 and 6 seats must be selected.' });
      return;
    }

    const validation = validatePassengerList(Array.isArray(passengers) ? passengers : []);
    if (!validation.valid) {
      res.status(400).json({ error: 'Please fix invalid passenger fields.', fieldErrors: validation.errors });
      return;
    }

    // Revalidate seats and compute exact fare strictly on the backend (never trust frontend amounts)
    const { occupied, locked } = await getOccupiedAndLockedSeats(service.id, String(travelDate));
    const deck = buildSeatDeckLayout(service, occupied, locked);
    const selectedCells = seatNumbers
      .map((n: unknown) => deck.find((c) => c.seatNumber === String(n)))
      .filter((c): c is NonNullable<typeof c> => Boolean(c));

    if (selectedCells.length !== seatNumbers.length) {
      res.status(400).json({ error: 'One or more seats are invalid.' });
      return;
    }

    const alreadyBooked = selectedCells.find((c) => c.status === 'occupied');
    if (alreadyBooked) {
      res.status(409).json({
        error: `Seat ${alreadyBooked.seatNumber} has already been booked. Please re-select seats.`,
      });
      return;
    }

    const fare = calculateFareBreakdown(
      selectedCells.map((c) => c.fare),
      service.isAc,
    );

    const rzp = getRazorpayRuntimeConfig();
    let razorpayOrderId = `order_ztr_${crypto.randomBytes(8).toString('hex')}`;

    // If real Razorpay credentials are configured, create a genuine Razorpay Order via REST API
    if (rzp.mode === 'razorpay_configured') {
      const authHeader = Buffer.from(`${rzp.keyId}:${rzp.keySecret}`).toString('base64');
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: fare.totalAmount * 100, // paise
          currency: 'INR',
          receipt: String(idempotencyKey || `rcpt_${Date.now()}`).slice(0, 40),
        }),
      });
      if (!rzpRes.ok) {
        const errText = await rzpRes.text();
        console.error('Razorpay order API failed:', errText);
        res.status(502).json({ error: 'Payment gateway order creation failed. Please retry.' });
        return;
      }
      const rzpJson = (await rzpRes.json()) as { id: string };
      razorpayOrderId = rzpJson.id;
    }

    let dbUserId: number | null = null;
    if (req.user) {
      const dbUser = await getOrCreateUser(
        req.user.uid,
        req.user.email ?? String(contactEmail || ''),
        req.user.name ?? '',
      );
      dbUserId = dbUser.id;
    }

    const guestAccessToken = dbUserId ? null : generateGuestAccessToken();
    const pnr = generatePnr(service.operatorCode);
    const safeIdempotency =
      String(idempotencyKey || '').trim() || `idem_${crypto.randomBytes(12).toString('hex')}`;

    const result = await createPendingBookingWithOrder({
      pnr,
      userId: dbUserId,
      guestAccessToken,
      serviceId: service.id,
      providerName: service.bookingProvider,
      operatorName: service.operatorName,
      serviceNumber: service.routeNumber,
      busName: service.busName,
      busCategory: service.busCategory,
      journeyType: service.journeyType,
      originName: service.origin.name,
      originState: service.origin.stateName,
      destinationName: service.destination.name,
      destinationState: service.destination.stateName,
      travelDate: String(travelDate),
      departureTime: service.departureTime,
      arrivalTime: service.arrivalTime,
      durationMinutes: service.durationMinutes,
      boardingPoint: String(boardingPoint || service.boardingPoints[0] || service.origin.name),
      droppingPoint: String(droppingPoint || service.droppingPoints[0] || service.destination.name),
      contactEmail: String(contactEmail || passengers[0]?.email || ''),
      contactPhone: String(contactPhone || passengers[0]?.mobile || ''),
      seats: selectedCells.map((c) => ({
        seatNumber: c.seatNumber,
        deck: c.deck,
        seatType: c.seatType,
        fare: c.fare,
      })),
      passengers: passengers.map(
        (p: {
          seatNumber: string;
          fullName: string;
          age: number | string;
          gender: string;
          mobile: string;
          email: string;
        }) => ({
          seatNumber: String(p.seatNumber),
          fullName: String(p.fullName).trim(),
          age: Number(p.age),
          gender: String(p.gender),
          mobile: String(p.mobile).replace(/\D/g, ''),
          email: String(p.email).trim(),
        }),
      ),
      baseFare: fare.baseFare,
      taxAmount: fare.taxAmount + fare.convenienceFee,
      totalAmount: fare.totalAmount,
      isSandbox: rzp.mode === 'sandbox',
      idempotencyKey: safeIdempotency,
      razorpayOrderId,
      paymentMode: rzp.mode,
      paymentMethod: String(paymentMethod || 'upi'),
      lockToken: lockToken ? String(lockToken) : undefined,
    });

    // For sandbox testing without live Razorpay merchant credentials, issue a server-signed sandbox payment authorization
    // that the verify endpoint still validates cryptographically using HMAC-SHA256.
    const sandboxPayload =
      rzp.mode === 'sandbox'
        ? (() => {
            const sandboxPaymentId = `pay_sandbox_${crypto.randomBytes(6).toString('hex')}`;
            const sandboxSignature = generateRazorpaySignature(
              result.payment?.razorpayOrderId || razorpayOrderId,
              sandboxPaymentId,
              rzp.keySecret,
            );
            return { sandboxPaymentId, sandboxSignature };
          })()
        : null;

    res.status(201).json({
      orderId: result.payment?.razorpayOrderId || razorpayOrderId,
      keyId: rzp.keyId,
      amountPaise: fare.totalAmount * 100,
      amountInr: fare.totalAmount,
      currency: 'INR',
      mode: rzp.mode,
      pnr: result.booking.pnr,
      guestAccessToken: result.booking.guestAccessToken,
      fare,
      sandboxPayload,
    });
  } catch (error) {
    console.error('Order creation error:', error);
    const message = error instanceof Error ? error.message : 'Unable to initiate payment order.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/payments/razorpay/verify', rateLimit(20), async (req, res) => {
  try {
    const orderId = String(req.body?.razorpayOrderId || '').trim();
    const paymentId = String(req.body?.razorpayPaymentId || '').trim();
    const signature = String(req.body?.razorpaySignature || '').trim();
    const method = String(req.body?.method || 'upi').trim();

    if (!orderId || !paymentId || !signature) {
      res.status(400).json({ error: 'Missing required payment verification fields.' });
      return;
    }

    const rzp = getRazorpayRuntimeConfig();
    const isValid = verifyRazorpaySignature(orderId, paymentId, signature, rzp.keySecret);
    if (!isValid) {
      res.status(400).json({
        error: 'Payment signature verification failed. Booking has not been confirmed.',
      });
      return;
    }

    const confirmed = await confirmBookingAfterPayment({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      method,
    });

    if (!confirmed) {
      res.status(404).json({ error: 'Matching payment order not found.' });
      return;
    }

    const fullBooking = await getBookingFullByPnr(confirmed.pnr);
    res.json({
      verified: true,
      booking: fullBooking,
    });
  } catch (error) {
    console.error('Payment verification error:', error);
    const message = error instanceof Error ? error.message : 'Unable to verify payment.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/payments/razorpay/webhook', async (req, res) => {
  const signature = String(req.headers['x-razorpay-signature'] || '');
  const rawBody = (req as express.Request & { rawBody?: string }).rawBody || '';
  const rzp = getRazorpayRuntimeConfig();

  if (!verifyRazorpayWebhookSignature(rawBody, signature, rzp.webhookSecret)) {
    res.status(400).json({ error: 'Invalid Razorpay webhook signature.' });
    return;
  }

  const event = req.body?.event;
  if (event === 'payment.captured') {
    const entity = req.body?.payload?.payment?.entity;
    if (entity?.order_id && entity?.id) {
      await confirmBookingAfterPayment({
        razorpayOrderId: String(entity.order_id),
        razorpayPaymentId: String(entity.id),
        method: String(entity.method || 'upi'),
      });
    }
  }
  res.json({ received: true });
});

// ==========================================
// BOOKINGS, DASHBOARD & CANCELLATIONS
// ==========================================
app.get('/api/bookings', optionalAuth, async (req: AuthRequest, res) => {
  try {
    let userBookings: Awaited<ReturnType<typeof getBookingsForUserUid>> = [];
    if (req.user) {
      await getOrCreateUser(req.user.uid, req.user.email ?? '', req.user.name ?? '');
      userBookings = await getBookingsForUserUid(req.user.uid);
    }

    // Optional guest booking pairs passed via header for non-signed-in preview sessions
    const guestHeader = String(req.headers['x-guest-bookings'] || '').trim();
    let guestBookings: Awaited<ReturnType<typeof getBookingsByGuestTokens>> = [];
    if (guestHeader) {
      try {
        const parsed = JSON.parse(guestHeader) as Array<{ pnr: string; token: string }>;
        if (Array.isArray(parsed)) {
          guestBookings = await getBookingsByGuestTokens(
            parsed
              .filter((p) => p && typeof p.pnr === 'string' && typeof p.token === 'string')
              .slice(0, 20),
          );
        }
      } catch {
        // Ignore malformed guest header
      }
    }

    const seenPnrs = new Set<string>();
    const merged = [...userBookings, ...guestBookings].filter((b) => {
      if (seenPnrs.has(b.pnr)) return false;
      seenPnrs.add(b.pnr);
      return true;
    });

    res.json({ bookings: merged });
  } catch (error) {
    console.error('Failed to list bookings:', error);
    res.status(500).json({ error: 'Unable to fetch bookings.' });
  }
});

app.get('/api/bookings/:pnr', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const pnr = String(req.params['pnr'] || '').trim();
    const booking = await getBookingFullByPnr(pnr);
    if (!booking) {
      res.status(404).json({ error: 'Booking reference not found.' });
      return;
    }

    // Enforce ownership: either signed-in owner or matching guest access token
    const tokenHeader = String(req.headers['x-booking-token'] || req.query['token'] || '').trim();
    let authorized = false;

    if (req.user && booking.userId) {
      const dbUser = await getOrCreateUser(req.user.uid, req.user.email ?? '', req.user.name ?? '');
      if (dbUser.id === booking.userId) {
        authorized = true;
      }
    }
    if (!authorized && booking.guestAccessToken && tokenHeader === booking.guestAccessToken) {
      authorized = true;
    }

    if (!authorized) {
      res.status(403).json({ error: 'You do not have permission to view this booking.' });
      return;
    }

    res.json({ booking });
  } catch (error) {
    console.error('Failed to fetch booking:', error);
    res.status(500).json({ error: 'Unable to load booking details.' });
  }
});

app.post('/api/bookings/:pnr/cancel-quote', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const pnr = String(req.params['pnr'] || '').trim();
    const booking = await getBookingFullByPnr(pnr);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const tokenHeader = String(req.headers['x-booking-token'] || req.body?.token || '').trim();
    let authorized = false;
    if (req.user && booking.userId) {
      const dbUser = await getOrCreateUser(req.user.uid, req.user.email ?? '');
      authorized = dbUser.id === booking.userId;
    }
    if (!authorized && booking.guestAccessToken && tokenHeader === booking.guestAccessToken) {
      authorized = true;
    }
    if (!authorized) {
      res.status(403).json({ error: 'Unauthorized to access cancellation policy for this booking.' });
      return;
    }

    if (booking.bookingStatus !== 'CONFIRMED') {
      res.json({
        quote: {
          eligible: false,
          policyLabel: 'Booking Not Confirmed',
          policyTier: booking.bookingStatus,
          cancellationFee: booking.totalAmount,
          refundAmount: 0,
          refundPercentage: 0,
          explanation: `Booking is currently ${booking.bookingStatus} and cannot be cancelled.`,
        },
        booking,
      });
      return;
    }

    const service = BUS_SERVICES.find((s) => s.id === booking.serviceId);
    const policyType = service?.cancellationPolicyType ?? 'government_standard';
    const depDateTime = new Date(`${booking.travelDate}T${booking.departureTime}:00+05:30`);
    const hoursDiff = Math.max(0, (depDateTime.getTime() - Date.now()) / (1000 * 60 * 60));
    const quote = calculateCancellationRefund(booking.totalAmount, hoursDiff, policyType);

    res.json({ quote, booking });
  } catch (error) {
    console.error('Cancel quote error:', error);
    res.status(500).json({ error: 'Unable to compute refund quote.' });
  }
});

app.post('/api/bookings/:pnr/cancel', rateLimit(15), optionalAuth, async (req: AuthRequest, res) => {
  try {
    const pnr = String(req.params['pnr'] || '').trim();
    const reason = String(req.body?.reason || 'Change of travel plans').trim().slice(0, 200);
    const booking = await getBookingFullByPnr(pnr);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }

    const tokenHeader = String(req.headers['x-booking-token'] || req.body?.token || '').trim();
    let authorized = false;
    let actingUserId: number | null = null;
    if (req.user && booking.userId) {
      const dbUser = await getOrCreateUser(req.user.uid, req.user.email ?? '');
      if (dbUser.id === booking.userId) {
        authorized = true;
        actingUserId = dbUser.id;
      }
    }
    if (!authorized && booking.guestAccessToken && tokenHeader === booking.guestAccessToken) {
      authorized = true;
    }
    if (!authorized) {
      res.status(403).json({ error: 'Unauthorized to cancel this booking.' });
      return;
    }

    if (booking.bookingStatus !== 'CONFIRMED') {
      res.status(400).json({ error: 'Only confirmed bookings can be cancelled.' });
      return;
    }

    const service = BUS_SERVICES.find((s) => s.id === booking.serviceId);
    const policyType = service?.cancellationPolicyType ?? 'government_standard';
    const depDateTime = new Date(`${booking.travelDate}T${booking.departureTime}:00+05:30`);
    const hoursDiff = Math.max(0, (depDateTime.getTime() - Date.now()) / (1000 * 60 * 60));
    const quote = calculateCancellationRefund(booking.totalAmount, hoursDiff, policyType);

    if (!quote.eligible) {
      res.status(400).json({ error: quote.explanation });
      return;
    }

    const refundRef = `RFND-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const result = await cancelBookingInDb({
      bookingId: booking.id,
      userId: actingUserId,
      reason,
      policyTier: quote.policyTier,
      cancellationFee: quote.cancellationFee,
      refundAmount: quote.refundAmount,
      refundReference: refundRef,
    });

    res.json({
      cancelled: true,
      booking: await getBookingFullByPnr(booking.pnr),
      cancellation: result.cancellation,
      quote,
    });
  } catch (error) {
    console.error('Cancellation failed:', error);
    res.status(500).json({ error: 'Unable to cancel booking right now.' });
  }
});

// ==========================================
// AUTHENTICATED USER PROFILE & SAVED JOURNEYS
// ==========================================
app.get('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = await getOrCreateUser(
      req.user!.uid,
      req.user!.email ?? '',
      req.user!.name ?? '',
    );
    const saved = await getSavedJourneysForUid(req.user!.uid);
    res.json({ profile: user, savedJourneys: saved });
  } catch (error) {
    console.error('Profile fetch failed:', error);
    res.status(500).json({ error: 'Unable to load profile.' });
  }
});

app.put('/api/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const updated = await updateUserProfile(req.user!.uid, {
      fullName: typeof req.body?.fullName === 'string' ? req.body.fullName.trim().slice(0, 80) : undefined,
      phone: typeof req.body?.phone === 'string' ? req.body.phone.replace(/\D/g, '').slice(0, 12) : undefined,
      preferredState:
        typeof req.body?.preferredState === 'string'
          ? req.body.preferredState.toUpperCase().slice(0, 2)
          : undefined,
    });
    res.json({ profile: updated });
  } catch (error) {
    console.error('Profile update failed:', error);
    res.status(500).json({ error: 'Unable to save profile changes.' });
  }
});

app.post('/api/saved-journeys', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const originName = String(req.body?.originName || '').trim();
    const destinationName = String(req.body?.destinationName || '').trim();
    if (!originName || !destinationName) {
      res.status(400).json({ error: 'Origin and destination are required.' });
      return;
    }
    const row = await addSavedJourneyForUser(dbUser.id, {
      originName,
      originState: String(req.body?.originState || 'India'),
      destinationName,
      destinationState: String(req.body?.destinationState || 'India'),
      journeyType: String(req.body?.journeyType || 'intercity'),
      label: String(req.body?.label || `${originName} → ${destinationName}`),
    });
    res.status(201).json({ savedJourney: row });
  } catch (error) {
    console.error('Save journey failed:', error);
    res.status(500).json({ error: 'Unable to save journey.' });
  }
});

app.delete('/api/saved-journeys/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const dbUser = await getOrCreateUser(req.user!.uid, req.user!.email ?? '');
    const id = Number(req.params['id']);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Invalid saved journey ID.' });
      return;
    }
    await deleteSavedJourneyForUser(dbUser.id, id);
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete saved journey failed:', error);
    res.status(500).json({ error: 'Unable to delete saved journey.' });
  }
});

// ==========================================
// VITE DEV MIDDLEWARE / STATIC DIST SERVING
// ==========================================
const PORT = Number(process.env['PORT']) || 3000;
const isProd = process.env['NODE_ENV'] === 'production';

async function startServer() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ZTransit server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ZTransit server:', err);
  process.exit(1);
});
