import type {
  BusCategory,
  BusService,
  CancellationQuote,
  FareBreakdown,
  JourneyCategory,
  SeatCell,
  StateUTInfo,
  TransitLocation,
} from '../models/transit.ts';

export const ALL_BUS_CATEGORIES: BusCategory[] = [
  'AC Bus',
  'Non-AC Bus',
  'Premium Bus',
  'Sleeper Bus',
  'Seater Bus',
  'AC Sleeper',
  'Non-AC Sleeper',
  'Semi-Sleeper',
];

export function classifyJourneyType(
  origin: Pick<TransitLocation, 'citySlug' | 'stateCode'>,
  destination: Pick<TransitLocation, 'citySlug' | 'stateCode'>,
): JourneyCategory {
  if (origin.stateCode !== destination.stateCode) {
    return 'interstate';
  }
  if (origin.citySlug === destination.citySlug) {
    return 'within_city';
  }
  return 'intercity';
}

export function searchLocations(
  query: string,
  locations: TransitLocation[],
  states: StateUTInfo[],
  limit = 12,
): TransitLocation[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    return locations.slice(0, limit);
  }

  const matchingStateCodes = new Set(
    states
      .filter((s) => s.name.toLowerCase().includes(q) || s.code.toLowerCase() === q)
      .map((s) => s.code),
  );

  const scored = locations
    .map((loc) => {
      const name = loc.name.toLowerCase();
      const city = loc.cityName.toLowerCase();
      const state = loc.stateName.toLowerCase();
      let score = 0;

      if (name === q) score += 100;
      else if (name.startsWith(q)) score += 70;
      else if (name.includes(q)) score += 45;

      if (city === q) score += 60;
      else if (city.startsWith(q)) score += 35;
      else if (city.includes(q)) score += 20;

      if (state.includes(q) || matchingStateCodes.has(loc.stateCode)) score += 15;
      if (loc.type === 'city') score += 5;

      return { loc, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || a.loc.name.localeCompare(b.loc.name));

  return scored.slice(0, limit).map((e) => e.loc);
}

export interface SearchFilterOptions {
  journeyType?: JourneyCategory | 'all';
  categories?: BusCategory[];
  operatorCode?: string;
  bookableOnly?: boolean;
  maxFare?: number | null;
}

export type SortOption = 'departure' | 'fare_asc' | 'fare_desc' | 'duration';

export function matchBusServices(
  services: BusService[],
  originQuery: string,
  destinationQuery: string,
  journeyType?: JourneyCategory | 'all',
): BusService[] {
  const oq = originQuery.trim().toLowerCase();
  const dq = destinationQuery.trim().toLowerCase();

  return services.filter((srv) => {
    if (journeyType && journeyType !== 'all' && srv.journeyType !== journeyType) {
      return false;
    }

    const originMatches =
      !oq ||
      srv.origin.name.toLowerCase().includes(oq) ||
      srv.origin.cityName.toLowerCase().includes(oq) ||
      srv.origin.stateName.toLowerCase().includes(oq) ||
      srv.stops.some((s) => s.stopName.toLowerCase().includes(oq));

    const destMatches =
      !dq ||
      srv.destination.name.toLowerCase().includes(dq) ||
      srv.destination.cityName.toLowerCase().includes(dq) ||
      srv.destination.stateName.toLowerCase().includes(dq) ||
      srv.stops.some((s) => s.stopName.toLowerCase().includes(dq));

    if (!originMatches || !destMatches) return false;

    // Ensure stop order is respected when matching intermediate stops on within-city routes
    if (oq && dq && srv.journeyType === 'within_city') {
      const originIdx = srv.stops.findIndex((s) => s.stopName.toLowerCase().includes(oq));
      const destIdx = srv.stops.findIndex((s) => s.stopName.toLowerCase().includes(dq));
      if (originIdx !== -1 && destIdx !== -1 && originIdx >= destIdx) {
        return false;
      }
    }

    return true;
  });
}

export function filterAndSortServices(
  services: BusService[],
  filters: SearchFilterOptions,
  sortBy: SortOption = 'departure',
): BusService[] {
  const filtered = services.filter((srv) => {
    if (filters.journeyType && filters.journeyType !== 'all' && srv.journeyType !== filters.journeyType) {
      return false;
    }
    if (filters.categories && filters.categories.length > 0) {
      const hasAllOrAny = filters.categories.some(
        (cat) => srv.busCategory === cat || srv.categories.includes(cat),
      );
      if (!hasAllOrAny) return false;
    }
    if (filters.operatorCode && filters.operatorCode !== 'ALL' && srv.operatorCode !== filters.operatorCode) {
      return false;
    }
    if (filters.bookableOnly && !srv.bookable) {
      return false;
    }
    if (typeof filters.maxFare === 'number' && srv.fareInr > filters.maxFare) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (sortBy) {
      case 'fare_asc':
        return a.fareInr - b.fareInr;
      case 'fare_desc':
        return b.fareInr - a.fareInr;
      case 'duration':
        return a.durationMinutes - b.durationMinutes;
      case 'departure':
      default:
        return a.departureTime.localeCompare(b.departureTime);
    }
  });
  return sorted;
}

export function parseGtfsCsv(csvText: string): Record<string, string>[] {
  const lines = csvText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) return [];

  const splitRow = (row: string): string[] => {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '"') {
        if (inQuotes && row[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        fields.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    fields.push(current.trim());
    return fields;
  };

  const headers = splitRow(lines[0]);
  return lines.slice(1).map((line) => {
    const values = splitRow(line);
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = values[idx] ?? '';
    });
    return obj;
  });
}

export function buildSeatDeckLayout(
  service: BusService,
  occupiedSeatNumbers: string[] = [],
  lockedSeatNumbers: string[] = [],
): SeatCell[] {
  const occupied = new Set(occupiedSeatNumbers);
  const locked = new Set(lockedSeatNumbers);
  const cells: SeatCell[] = [];

  // Deterministic baseline occupied seats to reflect realistic partial fill in sandbox
  const baselineSeed = service.id
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  if (service.layoutType === 'sleeper_2x1') {
    const decks: Array<'lower' | 'upper'> = ['lower', 'upper'];
    for (const deck of decks) {
      const prefix = deck === 'lower' ? 'L' : 'U';
      let index = 1;
      for (let row = 0; row < 5; row++) {
        for (const col of [0, 2, 3]) {
          const seatNumber = `${prefix}${index}`;
          const isBaselineBooked = (baselineSeed + index * 7 + (deck === 'upper' ? 3 : 0)) % 9 === 0;
          const status = occupied.has(seatNumber) || isBaselineBooked
            ? 'occupied'
            : locked.has(seatNumber)
              ? 'locked'
              : 'available';
          const fare = deck === 'lower' ? service.fareInr : Math.max(200, service.fareInr - 50);
          cells.push({
            seatNumber,
            deck,
            row,
            col,
            seatType: 'sleeper',
            fare,
            status,
            ladiesOnly: index === 2 && deck === 'lower',
          });
          index++;
        }
      }
    }
    return cells;
  }

  // Seater / Semi-sleeper 2+2 layout (10 rows x 4 seats = 40)
  const seatType = service.layoutType === 'semi_sleeper_2x2' ? 'semi_sleeper' : 'seater';
  let idx = 1;
  for (let row = 0; row < 10; row++) {
    for (const col of [0, 1, 3, 4]) {
      const seatNumber = `S${idx}`;
      const isBaselineBooked = (baselineSeed + idx * 5) % 8 === 0;
      const status = occupied.has(seatNumber) || isBaselineBooked
        ? 'occupied'
        : locked.has(seatNumber)
          ? 'locked'
          : 'available';
      cells.push({
        seatNumber,
        deck: 'lower',
        row,
        col,
        seatType,
        fare: service.fareInr,
        status,
        ladiesOnly: idx === 3 || idx === 4,
      });
      idx++;
    }
  }
  return cells;
}

export function calculateFareBreakdown(
  seatFares: number[],
  isAc: boolean,
): FareBreakdown {
  const baseFare = seatFares.reduce((sum, f) => sum + Math.max(0, Math.round(f)), 0);
  // Indian GST on AC stage/contract carriage bus tickets is 5%; Non-AC public bus tickets are GST-exempt (0%)
  const gstRate = isAc ? 0.05 : 0;
  const taxAmount = Math.round(baseFare * gstRate);
  const convenienceFee = seatFares.length > 0 ? 25 * seatFares.length : 0;
  const totalAmount = baseFare + taxAmount + convenienceFee;

  return {
    baseFare,
    gstRate,
    taxAmount,
    convenienceFee,
    totalAmount,
  };
}

export function calculateCancellationRefund(
  totalAmount: number,
  hoursBeforeDeparture: number,
  policyType: 'government_standard' | 'premium_flexible' | 'non_refundable_local',
): CancellationQuote {
  if (policyType === 'non_refundable_local') {
    return {
      eligible: false,
      policyLabel: 'Local City Transit (Non-Refundable)',
      policyTier: 'Not Eligible',
      cancellationFee: totalAmount,
      refundAmount: 0,
      refundPercentage: 0,
      explanation: 'Local city bus tickets are pay-on-board or smart-card passes and are not eligible for online cancellation.',
    };
  }

  if (hoursBeforeDeparture < 2) {
    return {
      eligible: false,
      policyLabel: policyType === 'premium_flexible' ? 'Premium Flexible Policy' : 'State Transport Standard Policy',
      policyTier: 'Under 2 hours before departure',
      cancellationFee: totalAmount,
      refundAmount: 0,
      refundPercentage: 0,
      explanation: 'Cancellation window closes 2 hours before scheduled departure per operator policy.',
    };
  }

  let refundPercentage = 0;
  let policyTier = '';

  if (policyType === 'premium_flexible') {
    if (hoursBeforeDeparture >= 24) {
      refundPercentage = 90;
      policyTier = 'More than 24 hours before departure (10% fee)';
    } else if (hoursBeforeDeparture >= 12) {
      refundPercentage = 75;
      policyTier = '12 to 24 hours before departure (25% fee)';
    } else {
      refundPercentage = 50;
      policyTier = '2 to 12 hours before departure (50% fee)';
    }
  } else {
    if (hoursBeforeDeparture >= 24) {
      refundPercentage = 85;
      policyTier = 'More than 24 hours before departure (15% fee)';
    } else if (hoursBeforeDeparture >= 12) {
      refundPercentage = 65;
      policyTier = '12 to 24 hours before departure (35% fee)';
    } else {
      refundPercentage = 40;
      policyTier = '2 to 12 hours before departure (60% fee)';
    }
  }

  const refundAmount = Math.round((totalAmount * refundPercentage) / 100);
  const cancellationFee = Math.max(0, totalAmount - refundAmount);

  return {
    eligible: true,
    policyLabel: policyType === 'premium_flexible' ? 'Premium Flexible Policy' : 'State Transport Standard Policy',
    policyTier,
    cancellationFee,
    refundAmount,
    refundPercentage,
    explanation: `Eligible for ${refundPercentage}% refund (₹${refundAmount}) to original payment method within 3–5 business days.`,
  };
}

export function formatDuration(minutes: number): string {
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  if (mins === 0) return `${hrs}h`;
  return `${hrs}h ${mins}m`;
}

export interface PlannedItinerary {
  id: string;
  legs: BusService[];
  transferCity?: string;
  totalDurationMinutes: number;
  totalFareInr: number;
  plannerSource: string;
}

export function planJourneysWithTransfers(
  services: BusService[],
  originQuery: string,
  destinationQuery: string,
): PlannedItinerary[] {
  const direct = matchBusServices(services, originQuery, destinationQuery, 'all').map((srv) => ({
    id: `itn-direct-${srv.id}`,
    legs: [srv],
    totalDurationMinutes: srv.durationMinutes,
    totalFareInr: srv.fareInr,
    plannerSource: 'GTFS Schedule Graph (Direct)',
  }));

  if (direct.length > 0 || !originQuery.trim() || !destinationQuery.trim()) {
    return direct;
  }

  // Attempt 1-transfer hub connection (e.g. Madurai -> Chennai -> Bengaluru)
  const oq = originQuery.trim().toLowerCase();
  const dq = destinationQuery.trim().toLowerCase();

  const firstLegs = services.filter(
    (s) =>
      s.origin.name.toLowerCase().includes(oq) ||
      s.origin.cityName.toLowerCase().includes(oq),
  );
  const secondLegs = services.filter(
    (s) =>
      s.destination.name.toLowerCase().includes(dq) ||
      s.destination.cityName.toLowerCase().includes(dq),
  );

  const transfers: PlannedItinerary[] = [];
  for (const leg1 of firstLegs) {
    for (const leg2 of secondLegs) {
      if (leg1.destination.citySlug === leg2.origin.citySlug && leg1.id !== leg2.id) {
        transfers.push({
          id: `itn-xfer-${leg1.id}-${leg2.id}`,
          legs: [leg1, leg2],
          transferCity: leg1.destination.cityName,
          totalDurationMinutes: leg1.durationMinutes + leg2.durationMinutes + 45,
          totalFareInr: leg1.fareInr + leg2.fareInr,
          plannerSource: 'GTFS Multi-Leg Transfer Graph (OTP Compatible)',
        });
      }
    }
  }
  return transfers.slice(0, 5);
}

export function validatePassengerList(
  passengers: Array<{
    seatNumber: string;
    fullName: string;
    age: number | string;
    gender: string;
    mobile: string;
    email: string;
  }>,
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const phoneRegex = /^[6-9]\d{9}$/;

  if (passengers.length === 0) {
    errors['general'] = 'At least one passenger is required.';
    return { valid: false, errors };
  }

  passengers.forEach((p, idx) => {
    const prefix = `p${idx}`;
    if (!p.fullName || p.fullName.trim().length < 2) {
      errors[`${prefix}.fullName`] = 'Enter full name (at least 2 characters).';
    }
    const ageNum = Number(p.age);
    if (!Number.isFinite(ageNum) || ageNum < 1 || ageNum > 110) {
      errors[`${prefix}.age`] = 'Enter a valid age between 1 and 110.';
    }
    if (!['Male', 'Female', 'Other'].includes(p.gender)) {
      errors[`${prefix}.gender`] = 'Select a gender.';
    }
    const cleanPhone = (p.mobile || '').replace(/\D/g, '');
    if (!phoneRegex.test(cleanPhone)) {
      errors[`${prefix}.mobile`] = 'Enter a valid 10-digit Indian mobile number.';
    }
    if (!emailRegex.test((p.email || '').trim())) {
      errors[`${prefix}.email`] = 'Enter a valid email address.';
    }
  });

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
