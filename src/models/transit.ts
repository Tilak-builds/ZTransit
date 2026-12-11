export type JourneyCategory = 'within_city' | 'intercity' | 'interstate';

export type BusCategory =
  | 'AC Bus'
  | 'Non-AC Bus'
  | 'Premium Bus'
  | 'Sleeper Bus'
  | 'Seater Bus'
  | 'AC Sleeper'
  | 'Non-AC Sleeper'
  | 'Semi-Sleeper';

export type CoverageLevel =
  | 'gtfs_and_sandbox_booking'
  | 'gtfs_schedule_only'
  | 'directory_only';

export interface Coordinates {
  lat: number;
  lng: number;
}

export interface TransportOperator {
  id: string;
  code: string;
  name: string;
  stateCode: string;
  scope: 'city' | 'state' | 'interstate' | 'private_authorized';
  website: string;
  feedSource: 'India_GTFS' | 'Transitland' | 'ReclaimCity' | 'BookingAdapter' | 'Directory';
  hasGtfsStatic: boolean;
  hasGtfsRealtime: boolean;
  bookingSupported: boolean;
  bookingProvider?: 'eTravelSmart (Sandbox)' | 'TicketSimply (Sandbox)' | 'State Portal Redirect';
  cancellationPolicyType: 'government_standard' | 'premium_flexible' | 'non_refundable_local';
}

export interface CityInfo {
  slug: string;
  name: string;
  stateCode: string;
  stateName: string;
  coordinates: Coordinates;
  coverage: CoverageLevel;
  operatorIds: string[];
  majorTerminals: string[];
  localRouteCount: number;
  intercityConnections: string[];
  description: string;
  image?: string;
}

export interface StateUTInfo {
  code: string;
  name: string;
  type: 'State' | 'Union Territory';
  capital: string;
  region: 'North' | 'South' | 'East' | 'West' | 'Central' | 'Northeast' | 'Islands';
  coordinates: Coordinates;
  coverage: CoverageLevel;
  coverageSummary: string;
  operatorIds: string[];
  citySlugs: string[];
}

export interface TransitLocation {
  id: string;
  name: string;
  type: 'stop' | 'terminal' | 'city' | 'town';
  citySlug: string;
  cityName: string;
  stateCode: string;
  stateName: string;
  coordinates: Coordinates;
  gtfsStopId?: string;
  coverage: CoverageLevel;
}

export interface RouteStop {
  stopId: string;
  stopName: string;
  citySlug: string;
  coordinates: Coordinates;
  arrivalTime: string;
  departureTime: string;
  stopSequence: number;
  distanceKm: number;
}

export interface BusService {
  id: string;
  routeNumber: string;
  busName: string;
  operatorId: string;
  operatorName: string;
  operatorCode: string;
  journeyType: JourneyCategory;
  busCategory: BusCategory;
  categories: BusCategory[];
  isAc: boolean;
  layoutType: 'seater_2x2' | 'sleeper_2x1' | 'semi_sleeper_2x2' | 'city_low_floor';
  origin: {
    locationId: string;
    name: string;
    citySlug: string;
    cityName: string;
    stateCode: string;
    stateName: string;
    coordinates: Coordinates;
  };
  destination: {
    locationId: string;
    name: string;
    citySlug: string;
    cityName: string;
    stateCode: string;
    stateName: string;
    coordinates: Coordinates;
  };
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  frequencyMinutes?: number;
  fareInr: number;
  totalSeats: number;
  availableSeats: number;
  bookable: boolean;
  bookingProvider: string;
  dataSource: string;
  feedUpdatedAt: string;
  liveTrackingStatus: 'unavailable' | 'gtfs_rt_ready';
  liveTrackingNote: string;
  boardingPoints: string[];
  droppingPoints: string[];
  stops: RouteStop[];
  amenities: string[];
  cancellationPolicyType: 'government_standard' | 'premium_flexible' | 'non_refundable_local';
}

export interface SeatCell {
  seatNumber: string;
  deck: 'lower' | 'upper';
  row: number;
  col: number;
  seatType: 'seater' | 'sleeper' | 'semi_sleeper';
  fare: number;
  status: 'available' | 'occupied' | 'locked' | 'selected';
  ladiesOnly?: boolean;
}

export interface PassengerInput {
  seatNumber: string;
  fullName: string;
  age: number;
  gender: 'Male' | 'Female' | 'Other';
  mobile: string;
  email: string;
}

export interface FareBreakdown {
  baseFare: number;
  gstRate: number;
  taxAmount: number;
  convenienceFee: number;
  totalAmount: number;
}

export interface BookingRecord {
  id: number;
  pnr: string;
  serviceId: string;
  providerName: string;
  operatorName: string;
  serviceNumber: string;
  busName: string;
  busCategory: string;
  journeyType: JourneyCategory;
  originName: string;
  originState: string;
  destinationName: string;
  destinationState: string;
  travelDate: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  boardingPoint: string;
  droppingPoint: string;
  contactEmail: string;
  contactPhone: string;
  seatCount: number;
  baseFare: number;
  taxAmount: number;
  totalAmount: number;
  bookingStatus: string;
  paymentStatus: string;
  isSandbox: boolean;
  guestAccessToken?: string | null;
  createdAt: string;
  passengers?: Array<{
    seatNumber: string;
    fullName: string;
    age: number;
    gender: string;
    mobile: string;
    email: string;
  }>;
  payments?: Array<{
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    amount: number;
    method: string;
    status: string;
    signatureVerified: boolean;
    mode: string;
    createdAt: string;
  }>;
  cancellations?: Array<{
    reason: string;
    policyTier: string;
    cancellationFee: number;
    refundAmount: number;
    status: string;
    refundReference: string;
    createdAt: string;
  }>;
}

export interface CancellationQuote {
  eligible: boolean;
  policyLabel: string;
  policyTier: string;
  cancellationFee: number;
  refundAmount: number;
  refundPercentage: number;
  explanation: string;
}

export interface GtfsFeedSummary {
  feedKey: string;
  agencyName: string;
  stateCode: string;
  cityName: string;
  sourceName: string;
  routesCount: number;
  stopsCount: number;
  tripsCount: number;
  feedStatus: 'ACTIVE' | 'CONFIG_REQUIRED' | 'EXPIRED';
  lastSyncedAt: string;
}
