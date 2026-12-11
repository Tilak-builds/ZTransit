import { authFetch, getOptionalAuthHeaders } from '../lib/firebase.ts';
import type {
  BookingRecord,
  BusService,
  CancellationQuote,
  CityInfo,
  FareBreakdown,
  GtfsFeedSummary,
  PassengerInput,
  SeatCell,
  StateUTInfo,
  TransitLocation,
  TransportOperator,
} from '../models/transit.ts';
import type { PlannedItinerary } from '../utils/transitEngine.ts';

const GUEST_STORAGE_KEY = 'ztransit_guest_bookings_v1';

export interface GuestBookingToken {
  pnr: string;
  token: string;
}

export function getSavedGuestTokens(): GuestBookingToken[] {
  try {
    const raw = localStorage.getItem(GUEST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveGuestBookingToken(pnr: string, token: string) {
  const existing = getSavedGuestTokens().filter((g) => g.pnr !== pnr);
  existing.unshift({ pnr, token });
  localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(existing.slice(0, 20)));
}

export function getTokenForPnr(pnr: string): string | null {
  return getSavedGuestTokens().find((g) => g.pnr === pnr)?.token ?? null;
}

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchStates(q = '', region = 'All') {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (region && region !== 'All') params.set('region', region);
  const res = await fetch(`/api/states?${params.toString()}`);
  return parseJson<{ totalStates: number; totalUts: number; states: StateUTInfo[] }>(res);
}

export async function fetchStateDetail(code: string) {
  const res = await fetch(`/api/states/${encodeURIComponent(code)}`);
  return parseJson<{
    state: StateUTInfo;
    cities: CityInfo[];
    operators: TransportOperator[];
    localServices: BusService[];
    intercityServices: BusService[];
    interstateServices: BusService[];
  }>(res);
}

export async function fetchCityDetail(slug: string) {
  const res = await fetch(`/api/cities/${encodeURIComponent(slug)}`);
  return parseJson<{
    city: CityInfo;
    state: StateUTInfo;
    operators: TransportOperator[];
    stops: TransitLocation[];
    localRoutes: BusService[];
    intercityRoutes: BusService[];
  }>(res);
}

export async function fetchLocationSuggestions(q: string) {
  const res = await fetch(`/api/locations/search?q=${encodeURIComponent(q)}&limit=10`);
  return parseJson<{ locations: TransitLocation[] }>(res);
}

export async function searchBusServices(params: {
  origin?: string;
  destination?: string;
  journeyType?: string;
  categories?: string[];
  operator?: string;
  bookableOnly?: boolean;
  maxFare?: number | null;
  sort?: string;
}) {
  const qs = new URLSearchParams();
  if (params.origin) qs.set('origin', params.origin);
  if (params.destination) qs.set('destination', params.destination);
  if (params.journeyType && params.journeyType !== 'all') qs.set('journeyType', params.journeyType);
  if (params.categories && params.categories.length > 0) qs.set('categories', params.categories.join(','));
  if (params.operator && params.operator !== 'ALL') qs.set('operator', params.operator);
  if (params.bookableOnly) qs.set('bookableOnly', 'true');
  if (typeof params.maxFare === 'number') qs.set('maxFare', String(params.maxFare));
  if (params.sort) qs.set('sort', params.sort);

  const res = await fetch(`/api/buses/search?${qs.toString()}`);
  return parseJson<{
    originQuery: string;
    destinationQuery: string;
    originLocation: TransitLocation | null;
    destinationLocation: TransitLocation | null;
    detectedJourneyType: string;
    services: BusService[];
    transferItineraries: PlannedItinerary[];
    plannerEngine: string;
  }>(res);
}

export async function fetchBusServiceDetail(serviceId: string) {
  const res = await fetch(`/api/buses/${encodeURIComponent(serviceId)}`);
  return parseJson<{ service: BusService; operator: TransportOperator | null }>(res);
}

export async function fetchSeatLayout(serviceId: string, date: string) {
  const res = await fetch(
    `/api/buses/${encodeURIComponent(serviceId)}/seats?date=${encodeURIComponent(date)}`,
  );
  return parseJson<{
    serviceId: string;
    travelDate: string;
    provider: string;
    isSandboxInventory: boolean;
    layoutType: string;
    isAc: boolean;
    seats: SeatCell[];
  }>(res);
}

export async function lockSeats(serviceId: string, travelDate: string, seatNumbers: string[]) {
  const res = await fetch(`/api/buses/${encodeURIComponent(serviceId)}/lock-seats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ travelDate, seatNumbers }),
  });
  return parseJson<{
    lockToken: string;
    expiresAt: string;
    fare: FareBreakdown;
    seats: SeatCell[];
  }>(res);
}

export async function createPaymentOrder(payload: {
  serviceId: string;
  travelDate: string;
  seatNumbers: string[];
  boardingPoint: string;
  droppingPoint: string;
  passengers: PassengerInput[];
  contactEmail: string;
  contactPhone: string;
  paymentMethod: string;
  idempotencyKey: string;
  lockToken?: string;
}) {
  const headers = await getOptionalAuthHeaders({ 'Content-Type': 'application/json' });
  const res = await fetch('/api/payments/razorpay/order', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJson<{
    orderId: string;
    keyId: string;
    amountPaise: number;
    amountInr: number;
    currency: string;
    mode: 'sandbox' | 'razorpay_configured';
    pnr: string;
    guestAccessToken: string | null;
    fare: FareBreakdown;
    sandboxPayload: { sandboxPaymentId: string; sandboxSignature: string } | null;
  }>(res);
}

export async function verifyRazorpayPayment(payload: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  method: string;
}) {
  const res = await fetch('/api/payments/razorpay/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{ verified: boolean; booking: BookingRecord }>(res);
}

export async function fetchUserBookings() {
  const guestTokens = getSavedGuestTokens();
  const headers = await getOptionalAuthHeaders(
    guestTokens.length > 0 ? { 'X-Guest-Bookings': JSON.stringify(guestTokens) } : {},
  );
  const res = await fetch('/api/bookings', { headers });
  return parseJson<{ bookings: BookingRecord[] }>(res);
}

export async function fetchBookingByPnr(pnr: string, explicitToken?: string | null) {
  const token = explicitToken || getTokenForPnr(pnr);
  const headers = await getOptionalAuthHeaders(token ? { 'X-Booking-Token': token } : {});
  const res = await fetch(`/api/bookings/${encodeURIComponent(pnr)}`, { headers });
  return parseJson<{ booking: BookingRecord }>(res);
}

export async function fetchCancelQuote(pnr: string, explicitToken?: string | null) {
  const token = explicitToken || getTokenForPnr(pnr);
  const headers = await getOptionalAuthHeaders({
    'Content-Type': 'application/json',
    ...(token ? { 'X-Booking-Token': token } : {}),
  });
  const res = await fetch(`/api/bookings/${encodeURIComponent(pnr)}/cancel-quote`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ token }),
  });
  return parseJson<{ quote: CancellationQuote; booking: BookingRecord }>(res);
}

export async function submitCancellation(
  pnr: string,
  reason: string,
  explicitToken?: string | null,
) {
  const token = explicitToken || getTokenForPnr(pnr);
  const headers = await getOptionalAuthHeaders({
    'Content-Type': 'application/json',
    ...(token ? { 'X-Booking-Token': token } : {}),
  });
  const res = await fetch(`/api/bookings/${encodeURIComponent(pnr)}/cancel`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ reason, token }),
  });
  return parseJson<{ cancelled: boolean; booking: BookingRecord; quote: CancellationQuote }>(res);
}

export async function fetchLiveTracking(serviceId?: string) {
  const qs = serviceId ? `?serviceId=${encodeURIComponent(serviceId)}` : '';
  const res = await fetch(`/api/live-tracking${qs}`);
  return parseJson<{
    liveFeedAvailable: boolean;
    message: string;
    detail: string;
    checkedAt: string;
    service: {
      id: string;
      routeNumber: string;
      busName: string;
      operatorName: string;
      stops: BusService['stops'];
    } | null;
    supportedFeeds: Array<{ operator: string; protocol: string; status: string }>;
  }>(res);
}

export async function fetchGtfsFeeds() {
  const res = await fetch('/api/gtfs/feeds');
  return parseJson<{
    feeds: GtfsFeedSummary[];
    sampleBundle: { agency: string; routes: string; stops: string };
  }>(res);
}

export async function parseGtfsUpload(payload: {
  agencyCsv: string;
  routesCsv: string;
  stopsCsv: string;
  stateCode: string;
  cityName: string;
}) {
  const res = await fetch('/api/gtfs/parse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJson<{
    parsed: {
      agencies: Record<string, string>[];
      routes: Record<string, string>[];
      stops: Record<string, string>[];
    };
    summary: { agenciesCount: number; routesCount: number; stopsCount: number; parsedAt: string };
  }>(res);
}

export async function fetchUserProfile() {
  const res = await authFetch('/api/profile');
  return parseJson<{
    profile: { id: number; uid: string; email: string; fullName: string; phone: string; preferredState: string };
    savedJourneys: Array<{
      id: number;
      originName: string;
      originState: string;
      destinationName: string;
      destinationState: string;
      journeyType: string;
      label: string;
    }>;
  }>(res);
}

export async function updateProfile(patch: {
  fullName?: string;
  phone?: string;
  preferredState?: string;
}) {
  const res = await authFetch('/api/profile', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
  return parseJson<{ profile: { fullName: string; phone: string; preferredState: string } }>(res);
}

export async function saveUserJourney(payload: {
  originName: string;
  originState: string;
  destinationName: string;
  destinationState: string;
  journeyType: string;
  label: string;
}) {
  const res = await authFetch('/api/saved-journeys', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return parseJson<{ savedJourney: { id: number } }>(res);
}

export async function removeSavedJourney(id: number) {
  const res = await authFetch(`/api/saved-journeys/${id}`, { method: 'DELETE' });
  return parseJson<{ deleted: boolean }>(res);
}
