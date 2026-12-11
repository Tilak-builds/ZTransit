import React, { useEffect, useId, useRef, useState } from 'react';
import { MapPin } from 'lucide-react';
import type { TransitLocation } from '../models/transit.ts';
import { fetchLocationSuggestions } from '../services/api.ts';

interface LocationAutocompleteProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string, selectedLocation?: TransitLocation) => void;
  required?: boolean;
}

export function LocationAutocomplete({
  label,
  placeholder,
  value,
  onChange,
  required,
}: LocationAutocompleteProps) {
  const inputId = useId();
  const [open, setOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<TransitLocation[]>([]);
  const [loading, setLoading] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!open) return;
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetchLocationSuggestions(value);
        setSuggestions(res.locations);
      } catch {
        setSuggestions([]);
      } finally {
        setLoading(false);
      }
    }, 160);
    return () => window.clearTimeout(timer);
  }, [value, open]);

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={inputId}
        className="block text-xs font-medium text-[#64748B] mb-1.5"
      >
        {label}
      </label>
      <div className="relative">
        <MapPin
          className="w-4 h-4 text-[#00897B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          aria-hidden="true"
        />
        <input
          id={inputId}
          type="text"
          value={value}
          required={required}
          autoComplete="off"
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value, undefined);
            setOpen(true);
          }}
          className="w-full h-11 pl-10 pr-3.5 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00BFA5] focus:ring-2 focus:ring-[#00BFA5]/20 transition-colors"
        />
      </div>

      {open && (
        <div
          role="listbox"
          aria-label={`${label} suggestions`}
          className="absolute z-40 mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white shadow-lg max-h-64 overflow-y-auto"
        >
          {loading && suggestions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-[#64748B]">Searching stops & cities…</div>
          ) : suggestions.length === 0 ? (
            <div className="px-3.5 py-2.5 text-xs text-[#64748B]">
              No indexed stops matched. You can still search by city or state name.
            </div>
          ) : (
            suggestions.map((loc) => (
              <button
                key={loc.id}
                type="button"
                role="option"
                onClick={() => {
                  onChange(loc.name, loc);
                  setOpen(false);
                }}
                className="w-full text-left px-3.5 py-2.5 hover:bg-[#F4F7FA] focus:bg-[#F4F7FA] focus:outline-none border-b border-[#E2E8F0]/60 last:border-b-0 transition-colors"
              >
                <div className="text-sm font-medium text-[#101827] truncate">{loc.name}</div>
                <div className="text-xs text-[#64748B] flex items-center gap-1.5 mt-0.5">
                  <span>{loc.cityName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{loc.stateName}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{loc.type}</span>
                </div>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
