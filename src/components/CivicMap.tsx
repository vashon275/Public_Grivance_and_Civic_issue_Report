import { useState, useCallback } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
} from '@vis.gl/react-google-maps';
import { Crosshair, MapPin, Loader2 } from 'lucide-react';
import { CATEGORY_LABELS, Complaint, ComplaintStatus, STATUS_LABELS } from '../types/civic';
import { IssuePin, reverseGeocodeServer } from '../lib/civicService';

export interface MapItem {
  id: string;
  complaintNumber: string;
  title: string;
  category: Complaint['category'];
  priority: Complaint['priority'];
  status: ComplaintStatus;
  locationLat: number;
  locationLng: number;
}

const DEFAULT_CENTER = { lat: 37.7755, lng: -122.4194 };

function pinColorForStatus(status: ComplaintStatus): { bg: string; border: string; glyph: string } {
  switch (status) {
    case 'resolved':
      return { bg: '#059669', border: '#047857', glyph: '#ffffff' };
    case 'in_progress':
      return { bg: '#1D4ED8', border: '#1E40AF', glyph: '#ffffff' };
    case 'assigned':
      return { bg: '#0F2342', border: '#09172D', glyph: '#ffffff' };
    case 'verified':
      return { bg: '#D97706', border: '#B45309', glyph: '#ffffff' };
    case 'rejected':
      return { bg: '#64748B', border: '#475569', glyph: '#ffffff' };
    default:
      return { bg: '#DC2626', border: '#B91C1C', glyph: '#ffffff' };
  }
}

export function complaintToMapItem(c: Complaint | IssuePin): MapItem {
  return {
    id: c.id,
    complaintNumber: c.complaintNumber,
    title: c.title,
    category: c.category,
    priority: c.priority,
    status: c.status,
    locationLat: c.locationLat,
    locationLng: c.locationLng,
  };
}

interface CivicMapProps {
  mode: 'view' | 'picker';
  items?: MapItem[];
  selectedLat?: number | null;
  selectedLng?: number | null;
  heightClass?: string;
  mapsConfigured: boolean;
  onPickLocation?: (coords: { lat: number; lng: number; address?: string }) => void;
  onSelectItem?: (itemId: string) => void;
}

export function CivicMap({
  mode,
  items = [],
  selectedLat,
  selectedLng,
  heightClass = 'h-[420px]',
  mapsConfigured,
  onPickLocation,
  onSelectItem,
}: CivicMapProps) {
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState('');

  const center =
    selectedLat != null && selectedLng != null
      ? { lat: selectedLat, lng: selectedLng }
      : items.length > 0
      ? { lat: items[0].locationLat, lng: items[0].locationLng }
      : DEFAULT_CENTER;

  const activeItem = activeMarkerId ? items.find((item) => item.id === activeMarkerId) ?? null : null;

  const handleMapClick = useCallback(
    async (ev: MapMouseEvent) => {
      if (mode !== 'picker' || !onPickLocation) return;
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      onPickLocation({ lat: latLng.lat, lng: latLng.lng });
      const addr = await reverseGeocodeServer(latLng.lat, latLng.lng);
      if (addr) {
        onPickLocation({ lat: latLng.lat, lng: latLng.lng, address: addr });
      }
    },
    [mode, onPickLocation]
  );

  const handleUseGps = () => {
    setGpsError('');
    if (!navigator.geolocation) {
      setGpsError('Browser geolocation is unavailable on this device.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        onPickLocation?.({ lat, lng });
        const addr = await reverseGeocodeServer(lat, lng);
        if (addr) {
          onPickLocation?.({ lat, lng, address: addr });
        }
        setGpsLoading(false);
      },
      () => {
        setGpsError('Location permission denied. Click directly on the map or enter coordinates.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  return (
    <div className="space-y-2.5">
      {mode === 'picker' && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-slate-400">
            Click anywhere on the map to place the exact issue pin, or capture your GPS position.
          </p>
          <button
            type="button"
            onClick={handleUseGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sky-200 bg-sky-500/12 border border-sky-400/35 rounded-lg hover:bg-sky-500/20 transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {gpsLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" />
            )}
            Use Current GPS
          </button>
        </div>
      )}

      {gpsError && (
        <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-400/30 rounded-lg px-3 py-2">
          {gpsError}
        </p>
      )}

      <div
        className={`relative w-full ${heightClass} rounded-xl overflow-hidden border border-slate-700/70 bg-[#071122]`}
        data-testid={mode === 'picker' ? 'civic-map-picker' : 'civic-map-viewer'}
      >
        {mapsConfigured ? (
          <GoogleMap
            defaultCenter={center}
            defaultZoom={14}
            mapId="DEMO_MAP_ID"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            gestureHandling="greedy"
            disableDefaultUI={false}
            streetViewControl={false}
            mapTypeControl={false}
            onClick={handleMapClick}
            className="w-full h-full"
          >
            {mode === 'picker' && selectedLat != null && selectedLng != null && (
              <AdvancedMarker position={{ lat: selectedLat, lng: selectedLng }} title="Selected Issue Location">
                <Pin background="#1D4ED8" borderColor="#0F2342" glyphColor="#FFFFFF" />
              </AdvancedMarker>
            )}

            {mode === 'view' &&
              items.map((item) => {
                const colors = pinColorForStatus(item.status);
                return (
                  <AdvancedMarker
                    key={item.id}
                    position={{ lat: item.locationLat, lng: item.locationLng }}
                    title={`${item.complaintNumber} — ${item.title}`}
                    onClick={() => setActiveMarkerId(item.id)}
                  >
                    <Pin background={colors.bg} borderColor={colors.border} glyphColor={colors.glyph} />
                  </AdvancedMarker>
                );
              })}

            {mode === 'view' && activeItem && (
              <InfoWindow
                position={{ lat: activeItem.locationLat, lng: activeItem.locationLng }}
                onCloseClick={() => setActiveMarkerId(null)}
              >
                <div className="p-1 max-w-[240px]">
                  <p className="font-mono text-[11px] font-medium text-slate-500">
                    {activeItem.complaintNumber}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5 leading-snug">
                    {activeItem.title}
                  </p>
                  <p className="text-xs text-slate-600 mt-1">
                    {CATEGORY_LABELS[activeItem.category]} · {STATUS_LABELS[activeItem.status]}
                  </p>
                  {onSelectItem && (
                    <button
                      type="button"
                      onClick={() => onSelectItem(activeItem.id)}
                      className="mt-2 text-xs font-semibold text-blue-700 hover:underline"
                    >
                      Inspect Report
                    </button>
                  )}
                </div>
              </InfoWindow>
            )}
          </GoogleMap>
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-[#071122]">
            <MapPin className="w-6 h-6 text-sky-400/70 mb-2" />
            <p className="text-sm font-medium text-slate-200">Google Maps API key unavailable</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm">
              Enter latitude and longitude manually below or enable Google Maps Platform in settings.
            </p>
          </div>
        )}
      </div>

      {mode === 'view' && items.length > 1 && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-300 pt-1">
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#F43F5E] mr-1.5 align-middle" />
            Submitted
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#F59E0B] mr-1.5 align-middle" />
            Verified
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#818CF8] mr-1.5 align-middle" />
            Assigned
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#38BDF8] mr-1.5 align-middle" />
            In Progress
          </span>
          <span>
            <span className="inline-block w-2.5 h-2.5 rounded-sm bg-[#10B981] mr-1.5 align-middle" />
            Resolved
          </span>
        </div>
      )}
    </div>
  );
}
