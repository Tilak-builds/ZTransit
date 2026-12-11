import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import type { Coordinates } from '../models/transit.ts';

export interface MapMarkerPoint {
  id: string;
  label: string;
  subtitle?: string;
  position: Coordinates;
  kind?: 'origin' | 'destination' | 'stop' | 'hub';
}

interface TransitRouteMapProps {
  center: Coordinates;
  zoom?: number;
  markers: MapMarkerPoint[];
  drawPolyline?: boolean;
  heightClassName?: string;
}

interface GooglePolylineInstance {
  setMap: (map: unknown) => void;
}

interface GoogleMapsRuntime {
  Polyline: new (opts: {
    path: Coordinates[];
    geodesic: boolean;
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
    map: unknown;
  }) => GooglePolylineInstance;
  LatLngBounds: new () => {
    extend: (pt: Coordinates) => void;
  };
}

function getGoogleMapsRuntime(): GoogleMapsRuntime | null {
  const win = window as unknown as { google?: { maps?: GoogleMapsRuntime } };
  return win.google?.maps ?? null;
}

function RoutePolylineLayer({
  points,
  enabled,
}: {
  points: Coordinates[];
  enabled: boolean;
}) {
  const map = useMap();
  const polylineRef = useRef<GooglePolylineInstance | null>(null);

  const pathKey = useMemo(
    () => points.map((p) => `${p.lat.toFixed(4)},${p.lng.toFixed(4)}`).join('|'),
    [points],
  );

  useEffect(() => {
    const gMaps = getGoogleMapsRuntime();
    if (!map || !gMaps || !enabled || points.length < 2) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const line = new gMaps.Polyline({
      path: points,
      geodesic: true,
      strokeColor: '#00BFA5',
      strokeOpacity: 0.92,
      strokeWeight: 4,
      map,
    });
    polylineRef.current = line;

    const bounds = new gMaps.LatLngBounds();
    points.forEach((pt) => bounds.extend(pt));
    (map as unknown as { fitBounds: (b: unknown, padding: number) => void }).fitBounds(bounds, 48);

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, enabled, pathKey]);

  return null;
}

function InteractiveStopMarker({ point }: { point: MapMarkerPoint }) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const [open, setOpen] = useState(false);

  const pinColors =
    point.kind === 'origin'
      ? { background: '#00BFA5', borderColor: '#00796B', glyphColor: '#FFFFFF' }
      : point.kind === 'destination'
        ? { background: '#FF9B42', borderColor: '#C25E00', glyphColor: '#101827' }
        : { background: '#101827', borderColor: '#00BFA5', glyphColor: '#FFFFFF' };

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={point.position}
        title={point.label}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Pin
          background={pinColors.background}
          borderColor={pinColors.borderColor}
          glyphColor={pinColors.glyphColor}
          scale={point.kind === 'stop' ? 0.9 : 1.1}
        />
      </AdvancedMarker>
      {open && marker && (
        <InfoWindow anchor={marker} onCloseClick={() => setOpen(false)}>
          <div className="p-1 text-[#101827]">
            <div className="text-xs font-semibold">{point.label}</div>
            {point.subtitle && <div className="text-[11px] text-[#64748B] mt-0.5">{point.subtitle}</div>}
          </div>
        </InfoWindow>
      )}
    </>
  );
}

export function TransitRouteMap({
  center,
  zoom = 11,
  markers,
  drawPolyline = true,
  heightClassName = 'h-[360px]',
}: TransitRouteMapProps) {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  const polylinePoints = useMemo(() => markers.map((m) => m.position), [markers]);

  if (!apiKey) {
    return (
      <div
        className={`${heightClassName} w-full rounded-xl border border-[#E2E8F0] bg-[#FFFFFF] flex flex-col items-center justify-center p-6 text-center`}
      >
        <p className="text-sm font-semibold text-[#101827]">Google Maps Platform Configuration Required</p>
        <p className="text-xs text-[#64748B] mt-1 max-w-md">
          Set VITE_GOOGLE_MAPS_API_KEY in your environment to render interactive route maps and stop pins.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${heightClassName} w-full rounded-xl overflow-hidden border border-[#E2E8F0] bg-[#FFFFFF]`}
      data-testid="transit-route-map"
    >
      <APIProvider
        apiKey={apiKey}
        libraries={['marker']}
        language="en"
        region="IN"
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          defaultCenter={center}
          defaultZoom={zoom}
          gestureHandling="cooperative"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          style={{ width: '100%', height: '100%' }}
        >
          {markers.map((pt) => (
            <InteractiveStopMarker key={pt.id} point={pt} />
          ))}
          <RoutePolylineLayer points={polylinePoints} enabled={drawPolyline} />
        </GoogleMap>
      </APIProvider>
    </div>
  );
}
