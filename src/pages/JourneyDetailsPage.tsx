import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bookmark, Bus, Check, Clock, Info, MapPin, Radio } from 'lucide-react';
import { TransitRouteMap, type MapMarkerPoint } from '../components/TransitRouteMap.tsx';
import { useAppContext } from '../contexts/AppContext.tsx';
import type { BusService, TransportOperator } from '../models/transit.ts';
import { fetchBusServiceDetail, saveUserJourney } from '../services/api.ts';
import { formatDuration } from '../utils/transitEngine.ts';

export function JourneyDetailsPage() {
  const { serviceId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, signIn } = useAppContext();

  const travelDate =
    searchParams.get('date') ||
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [service, setService] = useState<BusService | null>(null);
  const [operator, setOperator] = useState<TransportOperator | null>(null);
  const [savedState, setSavedState] = useState<'idle' | 'saving' | 'saved'>('idle');

  useEffect(() => {
    if (!serviceId) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchBusServiceDetail(serviceId)
      .then((res) => {
        if (!active) return;
        setService(res.service);
        setOperator(res.operator);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load journey.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [serviceId]);

  const mapMarkers: MapMarkerPoint[] = useMemo(() => {
    if (!service) return [];
    return service.stops.map((st, idx) => ({
      id: st.stopId,
      label: `${st.stopSequence}. ${st.stopName}`,
      subtitle: `Departs ${st.departureTime} · ${st.distanceKm} km`,
      position: st.coordinates,
      kind:
        idx === 0
          ? 'origin'
          : idx === service.stops.length - 1
            ? 'destination'
            : 'stop',
    }));
  }, [service]);

  const handleSaveJourney = async () => {
    if (!service) return;
    if (!user) {
      await signIn();
      return;
    }
    setSavedState('saving');
    try {
      await saveUserJourney({
        originName: service.origin.name,
        originState: service.origin.stateName,
        destinationName: service.destination.name,
        destinationState: service.destination.stateName,
        journeyType: service.journeyType,
        label: `${service.origin.name} → ${service.destination.name} (${service.routeNumber})`,
      });
      setSavedState('saved');
    } catch {
      setSavedState('idle');
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-72 bg-slate-200 rounded animate-pulse" />
        <div className="mt-6 h-96 bg-white rounded-2xl border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">Bus Service Not Found</h1>
        <p className="text-sm text-[#64748B] mt-2">{error}</p>
        <Link
          to="/search"
          className="inline-flex mt-6 px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
        >
          Return to Search
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#64748B] flex items-center gap-2 mb-6">
        <Link to="/search" className="hover:text-[#101827]">Search Results</Link>
        <span aria-hidden="true">/</span>
        <span className="text-[#101827] font-semibold">{service.routeNumber}</span>
      </nav>

      {/* Top Journey Summary Card */}
      <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B]">
            <span className="font-mono font-bold text-[#00897B]">{service.routeNumber}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-[#101827]">{service.operatorName}</span>
            <span aria-hidden="true">·</span>
            <span>{service.busCategory}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{service.journeyType.replace('_', ' ')}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#101827] mt-2">
            {service.origin.name}, {service.origin.stateCode} → {service.destination.name}, {service.destination.stateCode}
          </h1>

          <div className="mt-3 flex flex-wrap items-center gap-4 text-sm text-[#64748B] tabular-nums">
            <span className="font-mono font-bold text-[#101827]">
              {service.departureTime} – {service.arrivalTime}
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <Clock className="w-4 h-4 text-[#00897B]" />
              {formatDuration(service.durationMinutes)}
            </span>
            <span aria-hidden="true">·</span>
            <span>Travel Date: {travelDate}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="mr-2">
            <div className="font-mono text-2xl font-extrabold text-[#101827] tabular-nums">
              ₹{service.fareInr}
            </div>
            <div className="text-[11px] text-[#64748B]">
              {service.isAc ? 'AC · +5% GST' : 'Non-AC · Zero GST'}
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveJourney}
            disabled={savedState === 'saving' || savedState === 'saved'}
            className="h-11 px-4 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#101827] text-xs font-semibold text-[#101827] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            {savedState === 'saved' ? (
              <>
                <Check className="w-4 h-4 text-[#00897B]" />
                Saved
              </>
            ) : (
              <>
                <Bookmark className="w-4 h-4" />
                Save Route
              </>
            )}
          </button>

          {service.bookable ? (
            <button
              type="button"
              onClick={() =>
                navigate(`/booking/seats/${service.id}?date=${encodeURIComponent(travelDate)}`)
              }
              className="h-11 px-5 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <Bus className="w-4 h-4" />
              Select Seats
            </button>
          ) : (
            <span className="px-4 py-2.5 rounded-lg bg-[#F4F7FA] border border-[#E2E8F0] text-xs font-semibold text-[#64748B]">
              Local City Bus · Pay on Board
            </span>
          )}
        </div>
      </div>

      {/* Map + Stops Split */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Intermediate Stops Timeline */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
            <h2 className="text-base font-bold text-[#101827]">
              Route Stops & Schedule
            </h2>
            <span className="text-xs font-mono text-[#64748B] tabular-nums">
              {service.stops.length} stops
            </span>
          </div>

          <ol className="mt-5 space-y-5">
            {service.stops.map((stop, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === service.stops.length - 1;
              return (
                <li key={stop.stopId} className="relative flex items-start gap-4">
                  <div className="flex flex-col items-center">
                    <span
                      className={`w-3 h-3 rounded-full mt-1 border-2 ${
                        isFirst
                          ? 'bg-[#00BFA5] border-[#00796B]'
                          : isLast
                            ? 'bg-[#FF9B42] border-[#C25E00]'
                            : 'bg-white border-[#101827]'
                      }`}
                    />
                    {!isLast && <span className="w-px h-10 bg-[#E2E8F0] mt-1" aria-hidden="true" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#101827]">{stop.stopName}</span>
                      <span className="font-mono text-xs font-semibold text-[#101827] tabular-nums">
                        {stop.departureTime}
                      </span>
                    </div>
                    <div className="text-xs text-[#64748B] mt-0.5 tabular-nums">
                      Stop #{stop.stopSequence} · {stop.distanceKm} km · ID: {stop.stopId}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>

          <div className="mt-6 pt-5 border-t border-[#E2E8F0] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <h3 className="font-bold text-[#101827] mb-1.5">Boarding Points</h3>
              <ul className="space-y-1 text-[#64748B]">
                {service.boardingPoints.map((bp) => (
                  <li key={bp} className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 text-[#00897B] shrink-0" />
                    <span>{bp}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="font-bold text-[#101827] mb-1.5">Dropping Points</h3>
              <ul className="space-y-1 text-[#64748B]">
                {service.droppingPoints.map((dp) => (
                  <li key={dp} className="flex items-center gap-1.5">
                    <MapPin className="w-3 h-3 text-[#C25E00] shrink-0" />
                    <span>{dp}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* Right: Interactive Route Map & Honest Data / Live Tracking Status */}
        <div className="lg:col-span-7 space-y-6">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-base font-bold text-[#101827]">Interactive Route Map</h2>
              <Link
                to={`/live-tracking?serviceId=${encodeURIComponent(service.id)}`}
                className="text-xs font-semibold text-[#00897B] hover:underline inline-flex items-center gap-1"
              >
                <Radio className="w-3.5 h-3.5" />
                Check Live Tracking Status
              </Link>
            </div>
            <TransitRouteMap
              center={service.origin.coordinates}
              zoom={service.journeyType === 'within_city' ? 12 : 7}
              markers={mapMarkers}
              drawPolyline={true}
              heightClassName="h-[400px]"
            />
          </div>

          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Info className="w-4 h-4 text-[#00897B] mt-0.5 shrink-0" />
              <div className="text-xs text-[#64748B] space-y-1.5">
                <p className="font-semibold text-[#101827]">Data Source & Booking Transparency</p>
                <p>Schedule Source: {service.dataSource}</p>
                <p>Booking Channel: {service.bookingProvider}</p>
                <p>Live Tracking: {service.liveTrackingNote}</p>
                {operator && (
                  <p>
                    Operator Official Portal:{' '}
                    <a
                      href={operator.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#00897B] underline"
                    >
                      {operator.website}
                    </a>
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
