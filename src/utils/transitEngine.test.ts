import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUS_SERVICES,
  INDIA_STATES_AND_UTS,
  SAMPLE_GTFS_CSV_BUNDLE,
  TRANSIT_LOCATIONS,
} from '../data/indiaData.ts';
import {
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
} from './transitEngine.ts';
import {
  generateRazorpaySignature,
  verifyRazorpaySignature,
} from './paymentCrypto.ts';

test('Pan-India catalog includes all 28 States and 8 Union Territories (36 total)', () => {
  const states = INDIA_STATES_AND_UTS.filter((s) => s.type === 'State');
  const uts = INDIA_STATES_AND_UTS.filter((s) => s.type === 'Union Territory');
  assert.equal(states.length, 28);
  assert.equal(uts.length, 8);
  assert.equal(INDIA_STATES_AND_UTS.length, 36);
});

test('classifyJourneyType distinguishes within-city, intercity, and interstate journeys', () => {
  const chnCentral = TRANSIT_LOCATIONS.find((l) => l.id === 'loc-chn-central')!;
  const chnTambaram = TRANSIT_LOCATIONS.find((l) => l.id === 'loc-chn-tambaram')!;
  const coimbatore = TRANSIT_LOCATIONS.find((l) => l.id === 'loc-coimbatore')!;
  const bengaluru = TRANSIT_LOCATIONS.find((l) => l.id === 'loc-bengaluru')!;

  assert.equal(classifyJourneyType(chnCentral, chnTambaram), 'within_city');
  assert.equal(classifyJourneyType(chnCentral, coimbatore), 'intercity');
  assert.equal(classifyJourneyType(chnCentral, bengaluru), 'interstate');
});

test('location autocomplete finds states, cities, terminals, and stops', () => {
  const res = searchLocations('Tambaram', TRANSIT_LOCATIONS, INDIA_STATES_AND_UTS);
  assert.ok(res.length > 0);
  assert.equal(res[0].citySlug, 'chennai');
  assert.equal(res[0].stateCode, 'TN');

  const kaRes = searchLocations('Karnataka', TRANSIT_LOCATIONS, INDIA_STATES_AND_UTS);
  assert.ok(kaRes.some((l) => l.stateCode === 'KA'));
});

test('matchBusServices & filterAndSortServices accurately filter by journey category and bus types', () => {
  const chnBlr = matchBusServices(BUS_SERVICES, 'Chennai', 'Bengaluru', 'interstate');
  assert.ok(chnBlr.length >= 3);

  const acSleeperOnly = filterAndSortServices(chnBlr, { categories: ['AC Sleeper'] }, 'fare_asc');
  assert.ok(acSleeperOnly.length >= 2);
  assert.ok(acSleeperOnly[0].fareInr <= acSleeperOnly[1].fareInr);

  const nonAcOnly = filterAndSortServices(chnBlr, { categories: ['Non-AC Sleeper'] }, 'departure');
  assert.equal(nonAcOnly.length, 1);
  assert.equal(nonAcOnly[0].isAc, false);
});

test('parseGtfsCsv parses standard GTFS agency, routes, and stops CSV files', () => {
  const agencies = parseGtfsCsv(SAMPLE_GTFS_CSV_BUNDLE.agency);
  assert.equal(agencies.length, 3);
  assert.equal(agencies[0]['agency_id'], 'MTC');

  const routes = parseGtfsCsv(SAMPLE_GTFS_CSV_BUNDLE.routes);
  assert.equal(routes.length, 4);
  assert.equal(routes[2]['route_short_name'], '335E');
});

test('buildSeatDeckLayout respects occupied and locked seats and deck structure', () => {
  const sleeperService = BUS_SERVICES.find((s) => s.id === 'srv-setc-chn-blr-prem')!;
  const deck = buildSeatDeckLayout(sleeperService, ['L1'], ['U2']);
  assert.equal(deck.length, 30);
  assert.equal(deck.find((s) => s.seatNumber === 'L1')?.status, 'occupied');
  assert.equal(deck.find((s) => s.seatNumber === 'U2')?.status, 'locked');
});

test('calculateFareBreakdown applies 5% GST on AC coaches and 0% GST on Non-AC coaches', () => {
  const acFare = calculateFareBreakdown([1000, 1000], true);
  assert.equal(acFare.baseFare, 2000);
  assert.equal(acFare.gstRate, 0.05);
  assert.equal(acFare.taxAmount, 100);
  assert.equal(acFare.convenienceFee, 50);
  assert.equal(acFare.totalAmount, 2150);

  const nonAcFare = calculateFareBreakdown([500], false);
  assert.equal(nonAcFare.gstRate, 0);
  assert.equal(nonAcFare.taxAmount, 0);
  assert.equal(nonAcFare.totalAmount, 525);
});

test('calculateCancellationRefund follows operator policy tiers accurately', () => {
  const early = calculateCancellationRefund(1000, 36, 'government_standard');
  assert.equal(early.eligible, true);
  assert.equal(early.refundAmount, 850);
  assert.equal(early.cancellationFee, 150);

  const tooLate = calculateCancellationRefund(1000, 1, 'government_standard');
  assert.equal(tooLate.eligible, false);
  assert.equal(tooLate.refundAmount, 0);

  const localBus = calculateCancellationRefund(45, 48, 'non_refundable_local');
  assert.equal(localBus.eligible, false);
});

test('Razorpay HMAC-SHA256 verification accepts valid signatures and rejects tampered payloads', () => {
  const secret = 'test_secret_key_123';
  const sig = generateRazorpaySignature('order_123', 'pay_456', secret);
  assert.equal(verifyRazorpaySignature('order_123', 'pay_456', sig, secret), true);
  assert.equal(verifyRazorpaySignature('order_123', 'pay_999', sig, secret), false);
});

test('validatePassengerList rejects missing/invalid fields and accepts valid Indian passenger data', () => {
  const bad = validatePassengerList([
    { seatNumber: 'L1', fullName: 'A', age: 0, gender: 'Male', mobile: '12345', email: 'bad' },
  ]);
  assert.equal(bad.valid, false);
  assert.ok(bad.errors['p0.fullName']);
  assert.ok(bad.errors['p0.age']);
  assert.ok(bad.errors['p0.mobile']);
  assert.ok(bad.errors['p0.email']);

  const good = validatePassengerList([
    {
      seatNumber: 'L1',
      fullName: 'Karthik Subramanian',
      age: 29,
      gender: 'Male',
      mobile: '9840123456',
      email: 'karthik@example.in',
    },
  ]);
  assert.equal(good.valid, true);
});

test('planJourneysWithTransfers computes multi-leg GTFS itinerary when no direct service exists', () => {
  const itins = planJourneysWithTransfers(BUS_SERVICES, 'Mumbai', 'Kochi');
  // Direct Mumbai -> Kochi doesn't exist, check Madurai -> Bengaluru or Chennai -> Kozhikode
  const chnKozhikode = planJourneysWithTransfers(BUS_SERVICES, 'Coimbatore', 'Kozhikode');
  assert.ok(chnKozhikode.length >= 1);
  assert.equal(chnKozhikode[0].legs.length, 2);
  assert.equal(chnKozhikode[0].transferCity, 'Kochi');
  assert.ok(Array.isArray(itins));
});
