import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Calendar,
  Clock,
  Filter,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { LocationAutocomplete } from '../components/LocationAutocomplete.tsx';
import { TRANSPORT_OPERATORS } from '../data/indiaData.ts';
import type { BusCategory, BusService, JourneyCategory, TransitLocation } from '../models/transit.ts';
import { searchBusServices } from '../services/api.ts';
import {
  ALL_BUS_CATEGORIES,
  classifyJourneyType,
  formatDuration,
  type PlannedItinerary,
} from '../utils/transitEngine.ts';

function defaultDate(): string {
  return new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function SearchResultsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const [origin, setOrigin] = useState(searchParams.get('origin') || '');
  const [destination, setDestination] = useState(searchParams.get('destination') || '');
  const [journeyType, setJourneyType] = useState<JourneyCategory | 'all'>(
    (searchParams.get('journeyType') as JourneyCategory | 'all') || 'all',
  );
  const [travelDate, setTravelDate] = useState(searchParams.get('date') || defaultDate());
  const [selectedCategories, setSelectedCategories] = useState<BusCategory[]>(() => {
    const raw = searchParams.get('categories');
    return raw ? (raw.split(',').filter(Boolean) as BusCategory[]) : [];
  });
  const [operatorCode, setOperatorCode] = useState('ALL');
  const [bookableOnly, setBookableOnly] = useState(false);
  const [maxFare, setMaxFare] = useState<number>(2000);
  const [sortBy, setSortBy] = useState<'departure' | 'fare_asc' | 'fare_desc' | 'duration'>('departure');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const [originLoc, setOriginLoc] = useState<TransitLocation | undefined>();
  const [destLoc, setDestLoc] = useState<TransitLocation | undefined>();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<BusService[]>([]);
  const [transferItineraries, setTransferItineraries] = useState<PlannedItinerary[]>([]);
  const [detectedType, setDetectedType] = useState<string>('all');
  const [detectedOrigin, setDetectedOrigin] = useState<TransitLocation | null>(null);
  const [detectedDest, setDetectedDest] = useState<TransitLocation | null>(null);
  const [plannerEngine, setPlannerEngine] = useState('');

  // Sync URL query params if navigated from footer/header links
  useEffect(() => {
    setOrigin(searchParams.get('origin') || '');
    setDestination(searchParams.get('destination') || '');
    setJourneyType((searchParams.get('journeyType') as JourneyCategory | 'all') || 'all');
    if (searchParams.get('date')) setTravelDate(searchParams.get('date')!);
    const rawCats = searchParams.get('categories');
    if (rawCats) setSelectedCategories(rawCats.split(',').filter(Boolean) as BusCategory[]);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    searchBusServices({
      origin,
      destination,
      journeyType,
      categories: selectedCategories,
      operator: operatorCode,
      bookableOnly,
      maxFare: maxFare < 2000 ? maxFare : null,
      sort: sortBy,
    })
      .then((res) => {
        if (!active) return;
        setResults(res.services);
        setTransferItineraries(res.transferItineraries);
        setDetectedType(res.detectedJourneyType);
        setDetectedOrigin(res.originLocation);
        setDetectedDest(res.destinationLocation);
        setPlannerEngine(res.plannerEngine);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to search buses.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [origin, destination, journeyType, selectedCategories, operatorCode, bookableOnly, maxFare, sortBy]);

  const toggleCategory = (cat: BusCategory) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    );
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qs = new URLSearchParams();
    if (origin.trim()) qs.set('origin', origin.trim());
    if (destination.trim()) qs.set('destination', destination.trim());
    if (journeyType !== 'all') qs.set('journeyType', journeyType);
    qs.set('date', travelDate);
    if (selectedCategories.length > 0) qs.set('categories', selectedCategories.join(','));
    setSearchParams(qs);
  };

  const resetAllFilters = () => {
    setSelectedCategories([]);
    setOperatorCode('ALL');
    setBookableOnly(false);
    setMaxFare(2000);
    setJourneyType('all');
  };

  const detectedLabel =
    detectedType === 'interstate'
      ? 'Interstate Journey (State to State)'
      : detectedType === 'intercity'
        ? 'Intercity Journey (City to City)'
        : detectedType === 'within_city'
          ? 'Within City (Local Bus Transport)'
          : 'All India Transport Services';

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Top Search Bar */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-1.5 mb-4">
          {(
            [
              { id: 'all', label: 'All Journeys' },
              { id: 'within_city', label: 'Within City' },
              { id: 'intercity', label: 'City to City' },
              { id: 'interstate', label: 'State to State' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setJourneyType(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                journeyType === tab.id
                  ? 'bg-[#101827] text-white'
                  : 'bg-[#F4F7FA] text-[#64748B] hover:text-[#101827]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <LocationAutocomplete
              label="From"
              placeholder="City, state, or bus stop"
              value={origin}
              onChange={(val, loc) => {
                setOrigin(val);
                setOriginLoc(loc);
                if (loc && destLoc) setJourneyType(classifyJourneyType(loc, destLoc));
              }}
            />
          </div>

          <div className="md:col-span-1 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setOrigin(destination);
                setDestination(origin);
                setOriginLoc(destLoc);
                setDestLoc(originLoc);
              }}
              aria-label="Swap origin and destination"
              className="w-11 h-11 rounded-lg border border-[#E2E8F0] bg-[#F4F7FA] hover:border-[#00BFA5] flex items-center justify-center"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#101827]" />
            </button>
          </div>

          <div className="md:col-span-3">
            <LocationAutocomplete
              label="To"
              placeholder="City, state, or bus stop"
              value={destination}
              onChange={(val, loc) => {
                setDestination(val);
                setDestLoc(loc);
                if (originLoc && loc) setJourneyType(classifyJourneyType(originLoc, loc));
              }}
            />
          </div>

          <div className="md:col-span-2">
            <label htmlFor="search-date" className="block text-xs font-medium text-[#64748B] mb-1.5">
              Date
            </label>
            <div className="relative">
              <Calendar className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="search-date"
                type="date"
                value={travelDate}
                min={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setTravelDate(e.target.value)}
                className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827] tabular-nums"
              />
            </div>
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full h-11 px-4 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <Search className="w-4 h-4" />
              Search
            </button>
          </div>
        </form>
      </div>

      {/* Auto-Detected Corridor Summary Bar */}
      <div className="mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-[#101827]">
            {origin || destination
              ? `${origin || 'Anywhere in India'} → ${destination || 'Anywhere in India'}`
              : 'All Indexed India Bus Services'}
          </h1>
          <div className="text-xs text-[#64748B] mt-1 flex flex-wrap items-center gap-2">
            <span className="font-semibold text-[#00897B]">{detectedLabel}</span>
            {detectedOrigin && detectedDest && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {detectedOrigin.stateName} → {detectedDest.stateName}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{results.length} services found</span>
            {plannerEngine && (
              <>
                <span aria-hidden="true">·</span>
                <span>{plannerEngine}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className="lg:hidden h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#101827] inline-flex items-center gap-1.5"
          >
            <Filter className="w-3.5 h-3.5" />
            Filters {selectedCategories.length > 0 ? `(${selectedCategories.length})` : ''}
          </button>

          <label htmlFor="sort-services" className="text-xs text-[#64748B] whitespace-nowrap">
            Sort by:
          </label>
          <select
            id="sort-services"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-9 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#101827]"
          >
            <option value="departure">Earliest Departure</option>
            <option value="fare_asc">Lowest Fare</option>
            <option value="fare_desc">Highest Fare</option>
            <option value="duration">Shortest Duration</option>
          </select>
        </div>
      </div>

      {/* Main Content: Sidebar + Results */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Filters Sidebar */}
        <aside
          aria-label="Bus filters"
          className={`lg:col-span-3 bg-white rounded-xl border border-[#E2E8F0] p-5 ${
            mobileFiltersOpen ? 'block' : 'hidden lg:block'
          }`}
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
            <div className="flex items-center gap-2 text-sm font-bold text-[#101827]">
              <SlidersHorizontal className="w-4 h-4 text-[#00897B]" />
              <span>Filter Services</span>
            </div>
            <button
              type="button"
              onClick={resetAllFilters}
              className="text-xs font-semibold text-[#00897B] hover:underline"
            >
              Reset
            </button>
          </div>

          <div className="mt-4">
            <h2 className="text-xs font-semibold text-[#64748B] mb-2.5">Bus Categories</h2>
            <div className="flex flex-wrap gap-1.5">
              {ALL_BUS_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-pressed={active}
                    className={`px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#101827] border-[#101827] text-white'
                        : 'bg-[#F4F7FA] border-[#E2E8F0] text-[#101827] hover:border-[#00BFA5]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
            <label htmlFor="filter-operator" className="block text-xs font-semibold text-[#64748B] mb-2">
              Transport Operator
            </label>
            <select
              id="filter-operator"
              value={operatorCode}
              onChange={(e) => setOperatorCode(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#101827]"
            >
              <option value="ALL">All Operators</option>
              {TRANSPORT_OPERATORS.map((op) => (
                <option key={op.id} value={op.code}>
                  {op.code} — {op.stateCode}
                </option>
              ))}
            </select>
          </div>

          <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
            <div className="flex items-center justify-between text-xs mb-2">
              <label htmlFor="filter-max-fare" className="font-semibold text-[#64748B]">
                Max Fare
              </label>
              <span className="font-mono font-bold text-[#101827] tabular-nums">
                {maxFare >= 2000 ? 'Any' : `₹${maxFare}`}
              </span>
            </div>
            <input
              id="filter-max-fare"
              type="range"
              min={50}
              max={2000}
              step={50}
              value={maxFare}
              onChange={(e) => setMaxFare(Number(e.target.value))}
              className="w-full accent-[#00BFA5]"
            />
          </div>

          <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
            <label className="flex items-center gap-2.5 text-xs font-medium text-[#101827] cursor-pointer">
              <input
                type="checkbox"
                checked={bookableOnly}
                onChange={(e) => setBookableOnly(e.target.checked)}
                className="w-4 h-4 rounded accent-[#00BFA5]"
              />
              <span>Online seat booking only</span>
            </label>
          </div>
        </aside>

        {/* Results Column */}
        <div className="lg:col-span-9 space-y-4">
          {error && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((n) => (
                <div key={n} className="h-36 bg-white rounded-xl border border-[#E2E8F0] animate-pulse" />
              ))}
            </div>
          ) : results.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#E2E8F0] p-8">
              <h2 className="text-base font-bold text-[#101827]">
                No direct bus services matched this search
              </h2>
              <p className="text-sm text-[#64748B] mt-1">
                Try broadening your origin/destination, clearing category filters, or checking transfer itineraries below.
              </p>

              {transferItineraries.length > 0 && (
                <div className="mt-6 pt-5 border-t border-[#E2E8F0]">
                  <h3 className="text-sm font-bold text-[#00897B] mb-3">
                    GTFS Multi-Leg Transfer Journeys ({transferItineraries.length})
                  </h3>
                  <div className="space-y-3">
                    {transferItineraries.map((itn) => (
                      <div
                        key={itn.id}
                        className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs text-[#64748B]">{itn.plannerSource}</div>
                          <div className="text-sm font-bold text-[#101827] mt-1">
                            {itn.legs[0].origin.name} → {itn.transferCity} → {itn.legs[1].destination.name}
                          </div>
                          <div className="text-xs text-[#64748B] mt-1 tabular-nums">
                            Leg 1: {itn.legs[0].routeNumber} ({itn.legs[0].operatorCode}) · Leg 2:{' '}
                            {itn.legs[1].routeNumber} ({itn.legs[1].operatorCode}) · Est. total{' '}
                            {formatDuration(itn.totalDurationMinutes)}
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono font-bold text-[#101827] tabular-nums">
                            ₹{itn.totalFareInr}
                          </span>
                          <Link
                            to={`/journey/${itn.legs[0].id}?date=${encodeURIComponent(travelDate)}`}
                            className="px-3.5 py-2 rounded-lg bg-[#101827] text-white text-xs font-semibold whitespace-nowrap"
                          >
                            View Leg 1
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="px-4 py-2 rounded-lg bg-[#101827] text-white text-xs font-semibold"
                >
                  Clear All Filters
                </button>
              </div>
            </div>
          ) : (
            results.map((srv) => (
              <article
                key={srv.id}
                className="bg-white rounded-xl border border-[#E2E8F0] hover:border-[#00BFA5] transition-colors p-5"
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Left: Operator & Route Info */}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
                      <span className="font-mono font-bold text-[#00897B]">{srv.routeNumber}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#101827]">{srv.operatorName}</span>
                      <span aria-hidden="true">·</span>
                      <span>{srv.busCategory}</span>
                    </div>

                    <h2 className="text-base font-bold text-[#101827] mt-1.5">{srv.busName}</h2>

                    {/* Timings Row */}
                    <div className="mt-3 flex flex-wrap items-center gap-4 text-sm tabular-nums">
                      <div>
                        <span className="font-mono text-lg font-extrabold text-[#101827]">
                          {srv.departureTime}
                        </span>
                        <span className="block text-xs text-[#64748B]">
                          {srv.origin.name}, {srv.origin.stateCode}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-xs text-[#64748B]">
                        <span className="w-10 h-px bg-[#E2E8F0]" aria-hidden="true" />
                        <Clock className="w-3.5 h-3.5 text-[#00897B]" />
                        <span>{formatDuration(srv.durationMinutes)}</span>
                        <span className="w-10 h-px bg-[#E2E8F0]" aria-hidden="true" />
                      </div>

                      <div>
                        <span className="font-mono text-lg font-extrabold text-[#101827]">
                          {srv.arrivalTime}
                        </span>
                        <span className="block text-xs text-[#64748B]">
                          {srv.destination.name}, {srv.destination.stateCode}
                        </span>
                      </div>
                    </div>

                    {/* Clean Unboxed Metadata */}
                    <div className="mt-3 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#64748B]">
                      <span>{srv.stops.length} stops</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {srv.bookable
                          ? `${srv.availableSeats} seats available (${srv.bookingProvider})`
                          : `City Transit · ${srv.bookingProvider}`}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Source: {srv.dataSource}</span>
                    </div>
                  </div>

                  {/* Right: Fare & Actions */}
                  <div className="md:w-52 md:border-l md:border-[#E2E8F0] md:pl-5 flex flex-row md:flex-col items-center md:items-end justify-between gap-3 shrink-0">
                    <div className="md:text-right">
                      <div className="font-mono text-2xl font-extrabold text-[#101827] tabular-nums">
                        ₹{srv.fareInr}
                      </div>
                      <div className="text-[11px] text-[#64748B]">
                        {srv.isAc ? 'AC Coach · +5% GST' : 'Non-AC · Zero GST'}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 w-auto md:w-full">
                      {srv.bookable ? (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/booking/seats/${srv.id}?date=${encodeURIComponent(travelDate)}`)
                          }
                          className="px-4 py-2.5 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <Bus className="w-3.5 h-3.5" />
                          Select Seats
                        </button>
                      ) : (
                        <Link
                          to={`/journey/${srv.id}?date=${encodeURIComponent(travelDate)}`}
                          className="px-4 py-2.5 rounded-lg bg-[#101827] hover:bg-[#1e293b] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          View Timetable
                        </Link>
                      )}

                      <Link
                        to={`/journey/${srv.id}?date=${encodeURIComponent(travelDate)}`}
                        className="px-3 py-2 rounded-lg border border-[#E2E8F0] hover:border-[#101827] text-xs font-semibold text-[#101827] inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap"
                      >
                        Route & Stops <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
