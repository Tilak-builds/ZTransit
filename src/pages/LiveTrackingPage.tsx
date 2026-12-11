import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Database, FileSpreadsheet, Radio, RefreshCw } from 'lucide-react';
import { TransitRouteMap, type MapMarkerPoint } from '../components/TransitRouteMap.tsx';
import { BUS_SERVICES } from '../data/indiaData.ts';
import type { GtfsFeedSummary } from '../models/transit.ts';
import { fetchGtfsFeeds, fetchLiveTracking, parseGtfsUpload } from '../services/api.ts';

export function LiveTrackingPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedServiceId, setSelectedServiceId] = useState(
    searchParams.get('serviceId') || BUS_SERVICES[0].id,
  );

  const [tracking, setTracking] = useState<{
    liveFeedAvailable: boolean;
    message: string;
    detail: string;
    checkedAt: string;
    supportedFeeds: Array<{ operator: string; protocol: string; status: string }>;
  } | null>(null);
  const [checking, setChecking] = useState(true);

  const [feeds, setFeeds] = useState<GtfsFeedSummary[]>([]);
  const [agencyCsv, setAgencyCsv] = useState('');
  const [routesCsv, setRoutesCsv] = useState('');
  const [stopsCsv, setStopsCsv] = useState('');
  const [parseStateCode, setParseStateCode] = useState('TN');
  const [parseCityName, setParseCityName] = useState('Chennai');
  const [parseResult, setParseResult] = useState<{
    summary: { agenciesCount: number; routesCount: number; stopsCount: number; parsedAt: string };
    routes: Record<string, string>[];
  } | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [parsing, setParsing] = useState(false);

  const selectedService = useMemo(
    () => BUS_SERVICES.find((s) => s.id === selectedServiceId) ?? BUS_SERVICES[0],
    [selectedServiceId],
  );

  const loadTracking = async (id: string) => {
    setChecking(true);
    try {
      const res = await fetchLiveTracking(id);
      setTracking(res);
    } catch {
      setTracking({
        liveFeedAvailable: false,
        message: 'Live tracking is currently unavailable for this service.',
        detail: 'Unable to reach live feed gateway.',
        checkedAt: new Date().toISOString(),
        supportedFeeds: [],
      });
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    void loadTracking(selectedServiceId);
  }, [selectedServiceId]);

  useEffect(() => {
    fetchGtfsFeeds()
      .then((res) => {
        setFeeds(res.feeds);
        setAgencyCsv(res.sampleBundle.agency);
        setRoutesCsv(res.sampleBundle.routes);
        setStopsCsv(res.sampleBundle.stops);
      })
      .catch(() => {
        // Non-blocking
      });
  }, []);

  const markers: MapMarkerPoint[] = useMemo(
    () =>
      selectedService.stops.map((st, idx) => ({
        id: st.stopId,
        label: st.stopName,
        subtitle: `Scheduled ${st.departureTime}`,
        position: st.coordinates,
        kind:
          idx === 0
            ? 'origin'
            : idx === selectedService.stops.length - 1
              ? 'destination'
              : 'stop',
      })),
    [selectedService],
  );

  const handleParseGtfs = async (e: React.FormEvent) => {
    e.preventDefault();
    setParsing(true);
    setParseError(null);
    try {
      const res = await parseGtfsUpload({
        agencyCsv,
        routesCsv,
        stopsCsv,
        stateCode: parseStateCode,
        cityName: parseCityName,
      });
      setParseResult({
        summary: res.summary,
        routes: res.parsed.routes,
      });
      const updated = await fetchGtfsFeeds();
      setFeeds(updated.feeds);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Unable to parse GTFS CSV.');
    } finally {
      setParsing(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E2E8F0]">
        <div>
          <p className="text-xs font-semibold text-[#00897B]">
            GTFS Static & GTFS-Realtime Architecture
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-[#101827] mt-1">
            Live Bus Tracking & GTFS Feeds
          </h1>
          <p className="text-sm text-[#64748B] mt-2 max-w-2xl">
            Inspect route paths on Google Maps and check genuine GTFS-Realtime availability. ZTransit never simulates vehicle movement as real tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="tracking-service-select" className="text-xs font-medium text-[#64748B]">
            Inspect Route:
          </label>
          <select
            id="tracking-service-select"
            value={selectedServiceId}
            onChange={(e) => {
              setSelectedServiceId(e.target.value);
              setSearchParams({ serviceId: e.target.value });
            }}
            className="h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#101827] max-w-[260px]"
          >
            {BUS_SERVICES.map((srv) => (
              <option key={srv.id} value={srv.id}>
                {srv.routeNumber} · {srv.origin.name} → {srv.destination.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => void loadTracking(selectedServiceId)}
            aria-label="Refresh tracking status"
            className="h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#00BFA5] text-[#101827]"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Honest Live Tracking Status Banner */}
      <div
        role="status"
        className="mt-6 bg-white rounded-xl border border-[#E2E8F0] p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-[#C25E00] shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-[#101827]">
              {tracking?.message || 'Live tracking is currently unavailable for this service.'}
            </p>
            <p className="text-xs text-[#64748B] mt-1 leading-relaxed max-w-3xl">
              {tracking?.detail}
            </p>
          </div>
        </div>
        {tracking?.checkedAt && (
          <div className="text-xs font-mono text-[#64748B] whitespace-nowrap tabular-nums">
            Checked: {new Date(tracking.checkedAt).toLocaleTimeString()}
          </div>
        )}
      </div>

      {/* Interactive Map + Feed Readiness */}
      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8">
          <TransitRouteMap
            center={selectedService.origin.coordinates}
            zoom={selectedService.journeyType === 'within_city' ? 12 : 7}
            markers={markers}
            drawPolyline={true}
            heightClassName="h-[420px]"
          />
          <div className="mt-2 text-xs text-[#64748B] flex flex-wrap items-center justify-between gap-2">
            <span>
              Showing verified GTFS stop coordinates for {selectedService.routeNumber} ({selectedService.operatorCode}).
            </span>
            <span>No simulated GPS pins displayed.</span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white rounded-xl border border-[#E2E8F0] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            <Radio className="w-4 h-4 text-[#00897B]" />
            <span>Operator Realtime Feed Registry</span>
          </div>
          <div className="mt-3 divide-y divide-[#E2E8F0]">
            {(tracking?.supportedFeeds ?? []).map((item) => (
              <div key={item.operator} className="py-3">
                <div className="text-xs font-bold text-[#101827]">{item.operator}</div>
                <div className="text-[11px] text-[#64748B] mt-0.5">{item.protocol}</div>
                <div className="text-[11px] font-semibold text-[#C25E00] mt-1">{item.status}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* GTFS Static Feed Index & Live CSV Parser */}
      <section className="mt-12 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white rounded-xl border border-[#E2E8F0] p-6">
          <div className="flex items-center gap-2 text-base font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            <Database className="w-4 h-4 text-[#00897B]" />
            <span>Indexed GTFS Static Feeds</span>
          </div>
          <div className="mt-3 divide-y divide-[#E2E8F0]">
            {feeds.map((feed) => (
              <div key={feed.feedKey} className="py-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#101827]">{feed.agencyName}</span>
                  <span
                    className={`text-[11px] font-semibold ${
                      feed.feedStatus === 'ACTIVE' ? 'text-[#00897B]' : 'text-[#C25E00]'
                    }`}
                  >
                    {feed.feedStatus}
                  </span>
                </div>
                <div className="text-xs text-[#64748B] mt-1">
                  {feed.cityName}, {feed.stateCode} · {feed.sourceName}
                </div>
                <div className="text-[11px] font-mono text-[#64748B] mt-1 tabular-nums">
                  {feed.routesCount} routes · {feed.stopsCount} stops · {feed.tripsCount} trips
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-xl border border-[#E2E8F0] p-6">
          <div className="flex items-center gap-2 text-base font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            <FileSpreadsheet className="w-4 h-4 text-[#00897B]" />
            <span>GTFS Feed Ingestion & Parser (India_GTFS Compatible)</span>
          </div>
          <p className="text-xs text-[#64748B] mt-2">
            Validate and import standard GTFS <code className="font-mono">agency.txt</code>,{' '}
            <code className="font-mono">routes.txt</code>, and <code className="font-mono">stops.txt</code>{' '}
            files. Parsed feed metadata is recorded in PostgreSQL.
          </p>

          <form onSubmit={handleParseGtfs} className="mt-4 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="gtfs-state" className="block text-xs font-medium text-[#64748B] mb-1">
                  State Code
                </label>
                <input
                  id="gtfs-state"
                  type="text"
                  value={parseStateCode}
                  onChange={(e) => setParseStateCode(e.target.value)}
                  maxLength={2}
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs font-mono uppercase"
                />
              </div>
              <div>
                <label htmlFor="gtfs-city" className="block text-xs font-medium text-[#64748B] mb-1">
                  City Name
                </label>
                <input
                  id="gtfs-city"
                  type="text"
                  value={parseCityName}
                  onChange={(e) => setParseCityName(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="gtfs-routes-csv" className="block text-xs font-medium text-[#64748B] mb-1">
                routes.txt CSV
              </label>
              <textarea
                id="gtfs-routes-csv"
                rows={4}
                value={routesCsv}
                onChange={(e) => setRoutesCsv(e.target.value)}
                className="w-full p-2.5 rounded-lg border border-[#E2E8F0] font-mono text-xs text-[#101827]"
              />
            </div>

            {parseError && (
              <p className="text-xs text-red-700 font-medium">{parseError}</p>
            )}

            <button
              type="submit"
              disabled={parsing}
              className="px-4 py-2.5 rounded-lg bg-[#101827] hover:bg-[#1e293b] text-white text-xs font-semibold disabled:opacity-50"
            >
              {parsing ? 'Parsing GTFS Feed…' : 'Parse & Record GTFS Feed'}
            </button>
          </form>

          {parseResult && (
            <div className="mt-4 p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] text-xs">
              <div className="font-bold text-[#00897B]">
                Parsed {parseResult.summary.agenciesCount} agencies, {parseResult.summary.routesCount} routes, and{' '}
                {parseResult.summary.stopsCount} stops.
              </div>
              <div className="mt-2 space-y-1 font-mono text-[11px] text-[#101827]">
                {parseResult.routes.slice(0, 5).map((r, i) => (
                  <div key={i}>
                    {r['route_short_name'] || r['route_id']} — {r['route_long_name']}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
