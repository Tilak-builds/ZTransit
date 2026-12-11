import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowRight, Building2, Bus, MapPin, Search } from 'lucide-react';
import type { BusService, CityInfo, StateUTInfo, TransportOperator } from '../models/transit.ts';
import { fetchStateDetail } from '../services/api.ts';
import { formatDuration } from '../utils/transitEngine.ts';

export function StateDetailPage() {
  const { stateCode } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<{
    state: StateUTInfo;
    cities: CityInfo[];
    operators: TransportOperator[];
    localServices: BusService[];
    intercityServices: BusService[];
    interstateServices: BusService[];
  } | null>(null);

  useEffect(() => {
    if (!stateCode) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchStateDetail(stateCode)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load state details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [stateCode]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-56 bg-slate-200 rounded animate-pulse" />
        <div className="mt-4 h-4 w-96 bg-slate-200 rounded animate-pulse" />
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-36 bg-white border border-[#E2E8F0] rounded-xl animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">State or Union Territory Not Found</h1>
        <p className="text-sm text-[#64748B] mt-2">{error || 'Please select a valid Indian state or UT.'}</p>
        <Link
          to="/explore"
          className="inline-flex items-center gap-2 mt-6 px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
        >
          Back to Explore India
        </Link>
      </div>
    );
  }

  const { state, cities, operators, localServices, intercityServices, interstateServices } = data;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[#64748B] flex items-center gap-2 mb-6">
        <Link to="/" className="hover:text-[#101827]">India</Link>
        <span aria-hidden="true">/</span>
        <Link to="/explore" className="hover:text-[#101827]">Explore States</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#101827] font-semibold">{state.name}</span>
      </nav>

      {/* State Header */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="text-xs text-[#64748B] flex items-center gap-2">
            <span className="font-mono font-bold text-[#00897B]">{state.code}</span>
            <span aria-hidden="true">·</span>
            <span>{state.type}</span>
            <span aria-hidden="true">·</span>
            <span>{state.region} India</span>
            <span aria-hidden="true">·</span>
            <span>Capital: {state.capital}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101827] mt-2">
            {state.name}
          </h1>
          <p className="text-sm text-[#64748B] mt-2 max-w-2xl leading-relaxed">
            {state.coverageSummary}
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate(`/search?origin=${encodeURIComponent(state.capital)}`)}
          className="px-5 py-3 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap self-start lg:self-center transition-colors"
        >
          <Search className="w-4 h-4" />
          Search Buses from {state.capital}
        </button>
      </div>

      {/* Supported Cities */}
      <section className="mt-10">
        <h2 className="text-xl font-bold text-[#101827]">Cities & Transit Hubs in {state.name}</h2>
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {cities.map((city) => (
            <Link
              key={city.slug}
              to={`/cities/${city.slug}`}
              className="group bg-white rounded-xl border border-[#E2E8F0] hover:border-[#00BFA5] p-5 transition-colors flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-[#64748B]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#00897B]" />
                    {city.majorTerminals[0]}
                  </span>
                  <span className="tabular-nums">{city.localRouteCount} local routes</span>
                </div>
                <h3 className="text-lg font-bold text-[#101827] mt-2 group-hover:text-[#00897B] transition-colors">
                  {city.name}
                </h3>
                <p className="text-xs text-[#64748B] mt-1.5 leading-relaxed">{city.description}</p>
              </div>
              <div className="mt-4 pt-3 border-t border-[#E2E8F0] text-xs font-semibold text-[#101827] flex items-center justify-between">
                <span>View Local Routes & Map</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#00897B]" />
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Operators */}
      <section className="mt-12">
        <h2 className="text-xl font-bold text-[#101827]">Transport Operators</h2>
        {operators.length === 0 ? (
          <div className="mt-4 bg-white rounded-xl border border-[#E2E8F0] p-6 text-sm text-[#64748B]">
            No official GTFS or authorized booking API feed is currently connected for {state.name}. Regional transport corporations can be onboarded through ZTransit’s operator adapter registry.
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            {operators.map((op) => (
              <div key={op.id} className="bg-white rounded-xl border border-[#E2E8F0] p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-mono font-bold text-[#00897B]">{op.code}</div>
                    <h3 className="text-base font-bold text-[#101827] mt-0.5">{op.name}</h3>
                  </div>
                  <Building2 className="w-5 h-5 text-[#64748B] shrink-0" />
                </div>
                <div className="mt-3 text-xs text-[#64748B] flex flex-wrap items-center gap-2">
                  <span className="capitalize">Scope: {op.scope.replace('_', ' ')}</span>
                  <span aria-hidden="true">·</span>
                  <span>GTFS Static: {op.hasGtfsStatic ? 'Indexed' : 'Pending'}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Booking: {op.bookingSupported ? op.bookingProvider : 'City Bus (Pay on board)'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Three Coverage Sections: Local, Intercity, Interstate */}
      <div className="mt-12 grid grid-cols-1 lg:grid-cols-3 gap-6">
        {[
          {
            title: 'Within City Local Coverage',
            empty: `No local GTFS bus routes indexed yet for ${state.name}.`,
            items: localServices,
          },
          {
            title: 'City-to-City Intercity',
            empty: `No same-state intercity corridors active yet for ${state.name}.`,
            items: intercityServices,
          },
          {
            title: 'State-to-State Interstate',
            empty: `No interstate services connected yet for ${state.name}.`,
            items: interstateServices,
          },
        ].map((bucket) => (
          <div key={bucket.title} className="bg-white rounded-xl border border-[#E2E8F0] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-bold text-[#101827]">{bucket.title}</h3>
              <span className="text-xs font-mono text-[#64748B] tabular-nums">{bucket.items.length}</span>
            </div>
            {bucket.items.length === 0 ? (
              <p className="text-xs text-[#64748B] mt-4 leading-relaxed">{bucket.empty}</p>
            ) : (
              <div className="mt-3 divide-y divide-[#E2E8F0]">
                {bucket.items.map((srv) => (
                  <Link
                    key={srv.id}
                    to={`/journey/${srv.id}`}
                    className="py-3 block hover:bg-[#F4F7FA] -mx-2 px-2 rounded-lg transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-mono font-semibold text-[#00897B]">{srv.routeNumber}</span>
                      <span className="text-xs font-mono font-bold text-[#101827] tabular-nums">₹{srv.fareInr}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#101827] mt-0.5">
                      {srv.origin.name} → {srv.destination.name}
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5 flex items-center gap-1.5">
                      <Bus className="w-3 h-3" />
                      <span>{srv.operatorCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{srv.busCategory}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDuration(srv.durationMinutes)}</span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
