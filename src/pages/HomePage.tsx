
import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Calendar,
  Compass,
  MapPin,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { LocationAutocomplete } from '../components/LocationAutocomplete.tsx';
import {
  CITIES,
  INDIA_STATES_AND_UTS,
  TRANSPORT_OPERATORS,
} from '../data/indiaData.ts';
import type {
  BusCategory,
  JourneyCategory,
  TransitLocation,
} from '../models/transit.ts';
import {
  ALL_BUS_CATEGORIES,
  classifyJourneyType,
} from '../utils/transitEngine.ts';

const HERO_IMAGE = '/src/assets/images/hero_india_transit_1796980503328.jpg';

const JOURNEY_MODES: Array<{
  id: JourneyCategory;
  title: string;
  subtitle: string;
  placeholderOrigin: string;
  placeholderDest: string;
  examples: Array<{
    label: string;
    origin: string;
    destination: string;
  }>;
}> = [
  {
    id: 'within_city',
    title: 'Within City',
    subtitle: 'Local city bus routes, stops & schedules',
    placeholderOrigin: 'e.g. Chennai Central or Majestic',
    placeholderDest: 'e.g. Tambaram or Whitefield',
    examples: [
      {
        label: 'Chennai Central → Tambaram',
        origin: 'Chennai Central',
        destination: 'Tambaram',
      },
      {
        label: 'Bengaluru Majestic → Whitefield',
        origin: 'Bengaluru Majestic',
        destination: 'Whitefield (ITPL)',
      },
      {
        label: 'Coimbatore Gandhipuram → Singanallur',
        origin: 'Coimbatore Gandhipuram',
        destination: 'Singanallur',
      },
      {
        label: 'Madurai Periyar → Mattuthavani',
        origin: 'Madurai Periyar Bus Stand',
        destination: 'Mattuthavani (MGR Bus Stand)',
      },
    ],
  },
  {
    id: 'intercity',
    title: 'City to City',
    subtitle: 'Same-state intercity express & sleeper buses',
    placeholderOrigin: 'e.g. Chennai, Bengaluru, Mumbai',
    placeholderDest: 'e.g. Coimbatore, Mysuru, Pune',
    examples: [
      {
        label: 'Chennai → Coimbatore',
        origin: 'Chennai',
        destination: 'Coimbatore',
      },
      {
        label: 'Bengaluru → Mysuru',
        origin: 'Bengaluru',
        destination: 'Mysuru',
      },
      {
        label: 'Mumbai → Pune',
        origin: 'Mumbai',
        destination: 'Pune',
      },
      {
        label: 'Kochi → Kozhikode',
        origin: 'Kochi',
        destination: 'Kozhikode',
      },
    ],
  },
  {
    id: 'interstate',
    title: 'State to State',
    subtitle: 'Cross-state overnight coaches & online seat booking',
    placeholderOrigin: 'e.g. Chennai, Hyderabad, New Delhi',
    placeholderDest: 'e.g. Bengaluru, Goa, Jaipur',
    examples: [
      {
        label: 'Chennai, TN → Bengaluru, KA',
        origin: 'Chennai',
        destination: 'Bengaluru',
      },
      {
        label: 'Coimbatore, TN → Kochi, KL',
        origin: 'Coimbatore',
        destination: 'Kochi',
      },
      {
        label: 'Hyderabad, TG → Bengaluru, KA',
        origin: 'Hyderabad',
        destination: 'Bengaluru',
      },
      {
        label: 'Mumbai, MH → Goa, GA',
        origin: 'Mumbai',
        destination: 'Goa (Panaji)',
      },
    ],
  },
];

const FEATURED_CITIES = (CITIES ?? []).filter((city) =>
  [
    'chennai',
    'bengaluru',
    'mumbai',
    'new-delhi',
    'hyderabad',
    'kochi',
  ].includes(city.slug),
);

function getDefaultDate(): string {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  return tomorrow.toISOString().slice(0, 10);
}

export function HomePage() {
  const navigate = useNavigate();

  const [journeyMode, setJourneyMode] =
    useState<JourneyCategory>('interstate');

  const [origin, setOrigin] = useState('Chennai');
  const [destination, setDestination] = useState('Bengaluru');

  const [originLoc, setOriginLoc] =
    useState<TransitLocation | undefined>();

  const [destLoc, setDestLoc] =
    useState<TransitLocation | undefined>();

  const [travelDate, setTravelDate] = useState(getDefaultDate);
  const [passengers, setPassengers] = useState(1);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const activeMode =
    JOURNEY_MODES.find((mode) => mode.id === journeyMode) ??
    JOURNEY_MODES[2];

  const handleModeChange = (mode: JourneyCategory) => {
    setJourneyMode(mode);

    const firstExample = JOURNEY_MODES.find(
      (item) => item.id === mode,
    )?.examples[0];

    if (firstExample) {
      setOrigin(firstExample.origin);
      setDestination(firstExample.destination);
      setOriginLoc(undefined);
      setDestLoc(undefined);
    }
  };

  const handleOriginSelect = (
    value: string,
    location?: TransitLocation,
  ) => {
    setOrigin(value);
    setOriginLoc(location);

    if (location && destLoc) {
      setJourneyMode(classifyJourneyType(location, destLoc));
    }
  };

  const handleDestSelect = (
    value: string,
    location?: TransitLocation,
  ) => {
    setDestination(value);
    setDestLoc(location);

    if (originLoc && location) {
      setJourneyMode(classifyJourneyType(originLoc, location));
    }
  };

  const handleSwap = () => {
    setOrigin(destination);
    setDestination(origin);
    setOriginLoc(destLoc);
    setDestLoc(originLoc);
  };

  const handleSearchSubmit = (event: React.FormEvent) => {
    event.preventDefault();

    const params = new URLSearchParams();

    if (origin.trim()) {
      params.set('origin', origin.trim());
    }

    if (destination.trim()) {
      params.set('destination', destination.trim());
    }

    params.set('journeyType', journeyMode);
    params.set('date', travelDate);
    params.set('passengers', String(passengers));

    navigate(`/search?${params.toString()}`);
  };

  const launchCorridor = (
    mode: JourneyCategory,
    orig: string,
    dest: string,
  ) => {
    const params = new URLSearchParams({
      origin: orig,
      destination: dest,
      journeyType: mode,
      date: travelDate,
      passengers: String(passengers),
    });

    navigate(`/search?${params.toString()}`);
  };

  const launchCategorySearch = (category: BusCategory) => {
    const params = new URLSearchParams({
      categories: category,
      date: travelDate,
    });

    navigate(`/search?${params.toString()}`);
  };

  const operators = TRANSPORT_OPERATORS ?? [];
  const states = INDIA_STATES_AND_UTS ?? [];
  const busCategories = ALL_BUS_CATEGORIES ?? [];

  return (
    <div>
      {/* HERO SECTION */}
      <section className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-[#00897B] mb-3">
                One Nation. Every Journey. One Platform.
              </p>

              <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-[#101827] leading-[1.08] max-w-xl">
                Your Journey Across India Starts Here.
              </h1>

              <p className="mt-4 text-base text-[#64748B] leading-relaxed max-w-lg">
                Discover local city bus routes, compare state transport
                intercity schedules, and book interstate coaches across
                all 28 Indian states and 8 union territories.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[#64748B]">
                <span className="tabular-nums text-[#101827] font-semibold">
                  36 States & UTs Indexed
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  MTC, BMTC, SETC, KSRTC, MSRTC, DTC & more
                </span>
                <span aria-hidden="true">·</span>
                <span>GTFS Schedules & Sandbox Booking</span>
              </div>
            </div>

            {/* HERO IMAGE */}
            <div className="lg:col-span-6">
              <div className="relative w-full h-64 sm:h-72 lg:h-full min-h-[260px] rounded-2xl overflow-hidden border border-[#E2E8F0] bg-[#101827]">
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE}
                    alt="Modern Indian intercity electric coach traveling along an elevated expressway"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-[#101827] via-[#17253d] to-[#00796B] flex items-center justify-center p-8 text-white">
                    <div className="text-center">
                      <Bus className="w-10 h-10 text-[#00BFA5] mx-auto mb-3" />
                      <p className="font-semibold text-base">
                        Pan-India Bus & Urban Transit Network
                      </p>
                    </div>
                  </div>
                )}

                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#101827]/80 via-[#101827]/30 to-transparent p-5">
                  <p className="text-xs text-slate-200 font-medium">
                    India → State → City → Local Routes & Interstate Booking
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* SEARCH CONSOLE */}
          <div className="mt-8 bg-[#F4F7FA] rounded-2xl border border-[#E2E8F0] p-4 sm:p-6">
            <div
              role="tablist"
              aria-label="Journey categories"
              className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-5"
            >
              {JOURNEY_MODES.map((mode) => {
                const selected = journeyMode === mode.id;

                return (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => handleModeChange(mode.id)}
                    className={`text-left px-4 py-3 rounded-xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BFA5] ${
                      selected
                        ? 'bg-white border-[#00BFA5] shadow-sm text-[#101827]'
                        : 'bg-white/60 border-[#E2E8F0] text-[#64748B] hover:bg-white hover:text-[#101827]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold whitespace-nowrap">
                        {mode.title}
                      </span>

                      {selected && (
                        <span className="text-[11px] font-semibold text-[#00897B] whitespace-nowrap">
                          Selected
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-[#64748B] mt-0.5 truncate">
                      {mode.subtitle}
                    </p>
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
            >
              <div className="md:col-span-4">
                <LocationAutocomplete
                  label="Origin (City, Town, or Bus Stop)"
                  placeholder={activeMode.placeholderOrigin}
                  value={origin}
                  onChange={handleOriginSelect}
                  required
                />
              </div>

              <div className="md:col-span-1 flex justify-center">
                <button
                  type="button"
                  onClick={handleSwap}
                  aria-label="Swap origin and destination"
                  className="w-11 h-11 rounded-lg border border-[#E2E8F0] bg-white text-[#101827] hover:border-[#00BFA5] hover:text-[#00897B] flex items-center justify-center transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-3">
                <LocationAutocomplete
                  label="Destination (City, Town, or Bus Stop)"
                  placeholder={activeMode.placeholderDest}
                  value={destination}
                  onChange={handleDestSelect}
                  required
                />
              </div>

              <div className="md:col-span-2">
                <label
                  htmlFor="home-travel-date"
                  className="block text-xs font-medium text-[#64748B] mb-1.5"
                >
                  Travel Date
                </label>

                <div className="relative">
                  <Calendar className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />

                  <input
                    id="home-travel-date"
                    type="date"
                    value={travelDate}
                    min={new Date().toISOString().slice(0, 10)}
                    onChange={(event) => setTravelDate(event.target.value)}
                    className="w-full h-11 pl-9 pr-3 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827] tabular-nums focus:outline-none focus:border-[#00BFA5] focus:ring-2 focus:ring-[#00BFA5]/20"
                  />
                </div>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full h-11 px-5 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#101827]"
                >
                  <Search className="w-4 h-4" />
                  <span>Search Buses</span>
                </button>
              </div>
            </form>

            {/* QUICK CORRIDORS */}
            <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-[#64748B] font-medium">
                  Try corridor:
                </span>

                {activeMode.examples.map((example) => (
                  <button
                    key={example.label}
                    type="button"
                    onClick={() =>
                      launchCorridor(
                        journeyMode,
                        example.origin,
                        example.destination,
                      )
                    }
                    className="px-2.5 py-1 rounded-md bg-white border border-[#E2E8F0] text-[#101827] hover:border-[#00BFA5] hover:text-[#00897B] font-medium transition-colors whitespace-nowrap"
                  >
                    {example.label}
                  </button>
                ))}
              </div>

              {journeyMode !== 'within_city' && (
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <Users className="w-3.5 h-3.5" aria-hidden="true" />

                  <label htmlFor="home-passengers">
                    Passengers:
                  </label>

                  <select
                    id="home-passengers"
                    value={passengers}
                    onChange={(event) =>
                      setPassengers(Number(event.target.value))
                    }
                    className="h-8 px-2 rounded-md border border-[#E2E8F0] bg-white text-[#101827] font-medium tabular-nums"
                  >
                    {[1, 2, 3, 4, 5, 6].map((number) => (
                      <option key={number} value={number}>
                        {number} {number === 1 ? 'Seat' : 'Seats'}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* BUS CATEGORIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#101827]">
              Filter by Bus Category
            </h2>

            <p className="text-sm text-[#64748B] mt-1">
              Browse genuine operator service classes across state transport
              corporations and authorized fleets.
            </p>
          </div>

          <Link
            to="/search"
            className="text-sm font-semibold text-[#00897B] hover:text-[#101827] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            View all services <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {busCategories.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => launchCategorySearch(category)}
              className="group text-left p-4 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#00BFA5] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BFA5]"
            >
              <div className="text-sm font-bold text-[#101827] group-hover:text-[#00897B] transition-colors">
                {category}
              </div>

              <div className="text-xs text-[#64748B] mt-1">
                Compare schedules & fares
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* FEATURED CITIES */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-[#101827]">
              Featured Urban & Intercity Hubs
            </h2>

            <p className="text-sm text-[#64748B] mt-1">
              Combining Chennai One–style local bus discovery with state
              transport intercity terminals.
            </p>
          </div>

          <Link
            to="/explore"
            className="text-sm font-semibold text-[#00897B] hover:text-[#101827] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            Explore all 36 States & UTs <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {FEATURED_CITIES.slice(0, 3).map((city) => (
            <Link
              key={city.slug}
              to={`/cities/${city.slug}`}
              className="group bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden hover:border-[#00BFA5] transition-colors flex flex-col"
            >
              <div className="h-48 w-full bg-[#101827] overflow-hidden">
                {city.image ? (
                  <img
                    src={city.image}
                    alt={`${city.name} public transit network`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#101827] to-[#1e293b] text-white">
                    <MapPin className="w-8 h-8 text-[#00BFA5]" />
                  </div>
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col">
                <div className="text-xs text-[#64748B] flex items-center gap-1.5">
                  <span>{city.stateName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {city.operatorIds?.length ?? 0} operators
                  </span>
                </div>

                <h3 className="text-lg font-bold text-[#101827] mt-1 group-hover:text-[#00897B] transition-colors">
                  {city.name}
                </h3>

                <p className="text-sm text-[#64748B] mt-2 line-clamp-2 flex-1">
                  {city.description}
                </p>

                <div className="mt-4 pt-3 border-t border-[#E2E8F0] text-xs font-semibold text-[#101827] flex items-center justify-between">
                  <span>Open City Routes & Map</span>
                  <ArrowRight className="w-4 h-4 text-[#00897B]" />
                </div>
              </div>
            </Link>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
          {FEATURED_CITIES.slice(3).map((city) => (
            <Link
              key={city.slug}
              to={`/cities/${city.slug}`}
              className="p-4 rounded-xl bg-white border border-[#E2E8F0] hover:border-[#00BFA5] transition-colors flex items-center justify-between gap-3"
            >
              <div>
                <div className="text-sm font-bold text-[#101827]">
                  {city.name}
                </div>

                <div className="text-xs text-[#64748B] mt-0.5">
                  {city.stateName} · {city.majorTerminals?.[0] ?? 'Bus Terminal'}
                </div>
              </div>

              <ArrowRight className="w-4 h-4 text-[#00897B] shrink-0" />
            </Link>
          ))}
        </div>
      </section>

      {/* EXPLORE INDIA */}
      <section className="bg-white border-y border-[#E2E8F0] py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-[#101827]">
                Explore India — State & UT Network
              </h2>

              <p className="text-sm text-[#64748B] mt-1 max-w-2xl">
                Built on an India → State → City → Route hierarchy covering
                all 28 states and 8 union territories with transparent data
                availability indicators.
              </p>
            </div>

            <Link
              to="/explore"
              className="px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold hover:bg-[#1e293b] transition-colors inline-flex items-center gap-2 whitespace-nowrap self-start sm:self-auto"
            >
              <Compass className="w-4 h-4 text-[#00BFA5]" />
              Browse All 36 States & UTs
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
            {states
              .filter((state) => state.coverage !== 'directory_only')
              .slice(0, 12)
              .map((state) => {
                const operatorCount = state.operatorIds?.length ?? 0;

                return (
                  <Link
                    key={state.code}
                    to={`/states/${state.code}`}
                    className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] hover:bg-white hover:border-[#00BFA5] transition-colors"
                  >
                    <div className="flex items-center justify-between text-xs text-[#64748B]">
                      <span className="font-mono font-semibold text-[#101827]">
                        {state.code}
                      </span>
                      <span>{state.region}</span>
                    </div>

                    <div className="text-sm font-bold text-[#101827] mt-1.5 truncate">
                      {state.name}
                    </div>

                    <div className="text-[11px] text-[#00897B] font-medium mt-1 truncate">
                      {operatorCount > 0
                        ? `${operatorCount} active operators`
                        : 'Corridors indexed'}
                    </div>
                  </Link>
                );
              })}
          </div>
        </div>
      </section>

      {/* HOW ZTRANSIT WORKS & OPERATORS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <h2 className="text-2xl font-bold tracking-tight text-[#101827]">
              How ZTransit Works
            </h2>

            <p className="text-sm text-[#64748B] mt-1">
              From daily city commutes to overnight cross-state journeys in
              four clear steps.
            </p>

            <div className="mt-6 space-y-5">
              {[
                {
                  num: '01.',
                  title: 'Search Any Stop, City, or State Across India',
                  desc: 'Autocomplete automatically detects whether your trip is Within City, City to City, or State to State—no manual state filter required.',
                },
                {
                  num: '02.',
                  title: 'Inspect Genuine Routes, Stops & Interactive Maps',
                  desc: 'View intermediate stops, GTFS static timetables, Google Maps route paths, and transparent live tracking availability.',
                },
                {
                  num: '03.',
                  title: 'Select Actual Seats & Lock Inventory',
                  desc: 'For bookable intercity and interstate coaches, pick lower or upper berths and seater positions with server-side seat locking.',
                },
                {
                  num: '04.',
                  title: 'Verified Razorpay Payment & Instant PDF E-Ticket',
                  desc: 'Payments are cryptographically verified on the server before issuing your QR-coded PDF ticket, with transparent operator cancellation rules.',
                },
              ].map((step) => (
                <div
                  key={step.num}
                  className="flex items-start gap-4 pb-5 border-b border-[#E2E8F0] last:border-b-0"
                >
                  <span className="font-mono text-sm font-bold text-[#00897B] pt-0.5 tabular-nums">
                    {step.num}
                  </span>

                  <div>
                    <h3 className="text-base font-bold text-[#101827]">
                      {step.title}
                    </h3>

                    <p className="text-sm text-[#64748B] mt-1 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* OPERATOR ARCHITECTURE */}
          <div className="lg:col-span-5 bg-[#101827] text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 text-xs font-semibold text-[#00BFA5]">
                <ShieldCheck className="w-4 h-4" />
                <span>Multi-Operator Transit Architecture</span>
              </div>

              <h3 className="text-xl font-bold mt-2">
                Integrated State & City Operators
              </h3>

              <p className="text-sm text-slate-300 mt-2 leading-relaxed">
                Each state and city supports multiple operators with
                independent GTFS static/realtime feeds and authorized
                booking provider adapters.
              </p>

              <div className="mt-6 divide-y divide-slate-800 text-sm">
                {operators.slice(0, 7).map((operator) => (
                  <div
                    key={operator.id}
                    className="py-2.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <span className="font-semibold text-white">
                        {operator.code}
                      </span>

                      <span className="text-slate-400 text-xs ml-2 truncate">
                        {operator.stateCode}
                      </span>
                    </div>

                    <span className="text-xs text-slate-300 whitespace-nowrap">
                      {operator.bookingSupported
                        ? 'Booking Adapter'
                        : 'GTFS Local'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-slate-800 flex items-center justify-between">
              <span className="text-xs text-slate-400">
                {operators.length} operators mapped nationwide
              </span>

              <Link
                to="/live-tracking"
                className="text-xs font-semibold text-[#FF9B42] hover:underline whitespace-nowrap"
              >
                Inspect GTFS & Live Feeds →
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
