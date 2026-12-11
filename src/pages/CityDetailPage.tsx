import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, Bus, Clock, MapPin } from 'lucide-react';
import { TransitRouteMap, type MapMarkerPoint } from '../components/TransitRouteMap.tsx';
import type { BusService, CityInfo, StateUTInfo, TransitLocation, TransportOperator } from '../models/transit.ts';
import { fetchCityDetail } from '../services/api.ts';
import { formatDuration } from '../utils/transitEngine.ts';

export function CityDetailPage() {
  const { citySlug } = useParams();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [routeFilter, setRouteFilter] = useState('');
  const [data, setData] = useState<{
    city: CityInfo;
    state: StateUTInfo;
    operators: TransportOperator[];
    stops: TransitLocation[];
    localRoutes: BusService[];
    intercityRoutes: BusService[];
  } | null>(null);

  useEffect(() => {
    if (!citySlug) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchCityDetail(citySlug)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load city details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [citySlug]);

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    if (!data) return [];
    if (data.stops.length === 0) {
      return [
        {
          id: data.city.slug,
          label: data.city.name,
          subtitle: data.city.majorTerminals[0],
          position: data.city.coordinates,
          kind: 'hub',
        },
      ];
    }
    return data.stops.map((st, idx) => ({
      id: st.id,
      label: st.name,
      subtitle: st.gtfsStopId ? `Stop ID: ${st.gtfsStopId}` : st.type,
      position: st.coordinates,
      kind: idx === 0 ? 'origin' : st.type === 'terminal' ? 'destination' : 'stop',
    }));
  }, [data]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="mt-6 h-80 bg-white border border-[#E2E8F0] rounded-2xl animate-pulse" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">City Not Found</h1>
        <p className="text-sm text-[#64748B] mt-2">{error || 'Select a city from Explore India.'}</p>
        <Link
          to="/explore"
          className="inline-flex items-center gap-2 mt-6 px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
        >
          Browse All States & Cities
        </Link>
      </div>
    );
  }

  const { city, state, operators, stops, localRoutes, intercityRoutes } = data;
  const filteredLocal = localRoutes.filter((r) => {
    const q = routeFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      r.routeNumber.toLowerCase().includes(q) ||
      r.busName.toLowerCase().includes(q) ||
      r.stops.some((s) => s.stopName.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#64748B] flex items-center gap-2 mb-6">
        <Link to="/" className="hover:text-[#101827]">India</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/states/${state.code}`} className="hover:text-[#101827]">{state.name}</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#101827] font-semibold">{city.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-[#00897B]">{state.name} · {state.code}</p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101827] mt-1">
            {city.name} Public Transit
          </h1>
          <p className="text-sm text-[#64748B] mt-3 leading-relaxed">{city.description}</p>

          <div className="mt-6 bg-white rounded-xl border border-[#E2E8F0] p-5">
            <h2 className="text-sm font-bold text-[#101827]">Major Bus Terminals</h2>
            <ul className="mt-3 space-y-2 text-sm text-[#64748B]">
              {city.majorTerminals.map((term) => (
                <li key={term} className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[#00897B] shrink-0" />
                  <span className="text-[#101827] font-medium">{term}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 bg-white rounded-xl border border-[#E2E8F0] p-5">
            <h2 className="text-sm font-bold text-[#101827]">Active Operators</h2>
            {operators.length === 0 ? (
              <p className="text-xs text-[#64748B] mt-2">
                No live GTFS or booking feed connected for {city.name} yet.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-[#E2E8F0]">
                {operators.map((op) => (
                  <div key={op.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-bold text-[#101827]">{op.code}</div>
                      <div className="text-[#64748B]">{op.name}</div>
                    </div>
                    <span className="font-medium text-[#00897B] whitespace-nowrap">
                      {op.bookingSupported ? 'Bookable' : 'Local GTFS'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Interactive Google Map */}
        <div className="lg:col-span-7">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-bold text-[#101827]">
              {city.name} Transit Stops & Terminals Map
            </h2>
            <span className="text-xs text-[#64748B] tabular-nums">
              {stops.length || 1} mapped locations
            </span>
          </div>
          <TransitRouteMap
            center={city.coordinates}
            zoom={12}
            markers={mapMarkers}
            drawPolyline={false}
            heightClassName="h-[380px]"
          />
        </div>
      </div>

      {/* Local Bus Routes */}
      <section className="mt-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-2xl font-bold text-[#101827]">
              Within City Local Bus Routes
            </h2>
            <p className="text-sm text-[#64748B] mt-0.5">
              Route numbers, intermediate stops, frequencies, and schedules from indexed GTFS feeds.
            </p>
          </div>
          {localRoutes.length > 0 && (
            <input
              type="text"
              value={routeFilter}
              onChange={(e) => setRouteFilter(e.target.value)}
              placeholder="Filter route no. or stop..."
              aria-label="Filter local bus routes"
              className="h-10 px-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827] focus:outline-none focus:border-[#00BFA5]"
            />
          )}
        </div>

        {filteredLocal.length === 0 ? (
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-8 text-center">
            <p className="text-sm font-semibold text-[#101827]">
              No local bus GTFS schedules available for {city.name} yet.
            </p>
            <p className="text-xs text-[#64748B] mt-1 max-w-md mx-auto">
              ZTransit does not fabricate city bus timetables. You can upload a standard GTFS bundle on the Live Tracking & GTFS page to inspect routes.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredLocal.map((route) => (
              <div
                key={route.id}
                className="bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-[#101827] bg-[#00BFA5]/15 px-2.5 py-0.5 rounded">
                        {route.routeNumber}
                      </span>
                      <span className="text-xs text-[#64748B]">
                        {route.operatorCode} · {route.busCategory}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#101827] tabular-nums">
                      ₹{route.fareInr}
                    </span>
                  </div>

                  <h3 className="text-base font-bold text-[#101827] mt-3">
                    {route.origin.name} → {route.destination.name}
                  </h3>

                  <div className="mt-2 text-xs text-[#64748B] flex flex-wrap items-center gap-2 tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#00897B]" />
                      First bus {route.departureTime}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Every {route.frequencyMinutes ?? 15} mins</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDuration(route.durationMinutes)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{route.stops.length} stops</span>
                  </div>

                  <p className="mt-3 text-xs text-[#64748B] line-clamp-2">
                    Via: {route.stops.map((s) => s.stopName).join(' → ')}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between">
                  <span className="text-[11px] text-[#64748B]">{route.dataSource}</span>
                  <Link
                    to={`/journey/${route.id}`}
                    className="text-xs font-semibold text-[#00897B] hover:text-[#101827] inline-flex items-center gap-1"
                  >
                    Route Map & Stops <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Intercity & Interstate Connections */}
      <section className="mt-12">
        <h2 className="text-2xl font-bold text-[#101827]">
          Intercity & Interstate Buses from {city.name}
        </h2>
        {intercityRoutes.length === 0 ? (
          <div className="mt-4 bg-white rounded-xl border border-[#E2E8F0] p-6 text-sm text-[#64748B]">
            No intercity or interstate coach services are currently indexed for {city.name}.
          </div>
        ) : (
          <div className="mt-4 divide-y divide-[#E2E8F0] bg-white rounded-xl border border-[#E2E8F0] overflow-hidden">
            {intercityRoutes.map((srv) => (
              <div
                key={srv.id}
                className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#F4F7FA]/60 transition-colors"
              >
                <div>
                  <div className="text-xs text-[#64748B] flex items-center gap-2">
                    <span className="font-mono font-semibold text-[#00897B]">{srv.routeNumber}</span>
                    <span aria-hidden="true">·</span>
                    <span>{srv.operatorCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{srv.busCategory}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{srv.journeyType.replace('_', ' ')}</span>
                  </div>
                  <div className="text-base font-bold text-[#101827] mt-1">
                    {srv.origin.name}, {srv.origin.stateCode} → {srv.destination.name}, {srv.destination.stateCode}
                  </div>
                  <div className="text-xs text-[#64748B] mt-1 tabular-nums">
                    Departs {srv.departureTime} · Arrives {srv.arrivalTime} · {formatDuration(srv.durationMinutes)}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-lg font-extrabold text-[#101827] tabular-nums">
                      ₹{srv.fareInr}
                    </div>
                    <div className="text-[11px] text-[#64748B]">per seat</div>
                  </div>
                  <Link
                    to={`/journey/${srv.id}`}
                    className="px-4 py-2 rounded-lg bg-[#101827] hover:bg-[#1e293b] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Bus className="w-3.5 h-3.5 text-[#00BFA5]" />
                    View Service
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
