import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Search } from 'lucide-react';
import { INDIA_STATES_AND_UTS } from '../data/indiaData.ts';

const REGIONS = ['All', 'South', 'North', 'West', 'East', 'Central', 'Northeast', 'Islands'] as const;

export function ExploreIndiaPage() {
  const [query, setQuery] = useState('');
  const [region, setRegion] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<'all' | 'State' | 'Union Territory'>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return INDIA_STATES_AND_UTS.filter((item) => {
      if (region !== 'All' && item.region !== region) return false;
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        item.capital.toLowerCase().includes(q) ||
        item.coverageSummary.toLowerCase().includes(q)
      );
    });
  }, [query, region, typeFilter]);

  const activeCoverageCount = INDIA_STATES_AND_UTS.filter((s) => s.coverage !== 'directory_only').length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[#E2E8F0]">
        <div>
          <p className="text-xs font-semibold text-[#00897B] mb-2">
            India → State → City → Bus Routes
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#101827]">
            Explore India
          </h1>
          <p className="text-sm sm:text-base text-[#64748B] mt-2 max-w-2xl">
            Browse all 28 Indian States and 8 Union Territories. Coverage indicators transparently distinguish active GTFS schedules and sandbox booking corridors from directory-only regions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[#64748B] tabular-nums">
          <div>
            <div className="text-2xl font-extrabold text-[#101827]">28</div>
            <div>States</div>
          </div>
          <div className="h-8 w-px bg-[#E2E8F0]" aria-hidden="true" />
          <div>
            <div className="text-2xl font-extrabold text-[#101827]">8</div>
            <div>Union Territories</div>
          </div>
          <div className="h-8 w-px bg-[#E2E8F0]" aria-hidden="true" />
          <div>
            <div className="text-2xl font-extrabold text-[#00897B]">{activeCoverageCount}</div>
            <div>Active Corridors</div>
          </div>
        </div>
      </div>

      {/* Search & Region Filter Controls */}
      <div className="mt-6 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="explore-state-search" className="sr-only">
            Search Indian states and union territories
          </label>
          <input
            id="explore-state-search"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by state, UT, code (TN, KA, DL), or capital..."
            className="w-full h-11 pl-10 pr-4 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827] placeholder:text-[#94A3B8] focus:outline-none focus:border-[#00BFA5] focus:ring-2 focus:ring-[#00BFA5]/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-[#E2E8F0] rounded-lg self-start">
          {(['all', 'State', 'Union Territory'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                typeFilter === t
                  ? 'bg-[#101827] text-white'
                  : 'text-[#64748B] hover:text-[#101827]'
              }`}
            >
              {t === 'all' ? 'All (36)' : t === 'State' ? 'States (28)' : 'UTs (8)'}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {REGIONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => setRegion(r)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
              region === r
                ? 'bg-[#00BFA5]/15 border-[#00BFA5] text-[#101827] font-semibold'
                : 'bg-white border-[#E2E8F0] text-[#64748B] hover:text-[#101827]'
            }`}
          >
            {r}
          </button>
        ))}
      </div>

      {/* State & UT Cards Grid */}
      {filtered.length === 0 ? (
        <div className="mt-10 bg-white rounded-xl border border-[#E2E8F0] p-10 text-center">
          <p className="text-base font-semibold text-[#101827]">No matching states or union territories</p>
          <p className="text-sm text-[#64748B] mt-1">Try clearing your search or selecting All regions.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setRegion('All');
              setTypeFilter('all');
            }}
            className="mt-4 px-4 py-2 rounded-lg bg-[#101827] text-white text-xs font-semibold"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((state) => {
            const coverageLabel =
              state.coverage === 'gtfs_and_sandbox_booking'
                ? 'GTFS + Sandbox Booking'
                : state.coverage === 'gtfs_schedule_only'
                  ? 'GTFS Local Schedules'
                  : 'Directory Indexed Only';

            const coverageTone =
              state.coverage === 'gtfs_and_sandbox_booking'
                ? 'text-[#00897B]'
                : state.coverage === 'gtfs_schedule_only'
                  ? 'text-[#C25E00]'
                  : 'text-[#64748B]';

            return (
              <Link
                key={state.code}
                to={`/states/${state.code}`}
                className="group bg-white rounded-xl border border-[#E2E8F0] hover:border-[#00BFA5] p-5 transition-colors flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span className="font-mono font-semibold text-[#101827]">{state.code}</span>
                    <span>
                      {state.type} · {state.region}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-[#101827] mt-1.5 group-hover:text-[#00897B] transition-colors">
                    {state.name}
                  </h2>

                  <p className="text-xs text-[#64748B] mt-1">Capital: {state.capital}</p>
                  <p className="text-xs text-[#64748B] mt-3 leading-relaxed">
                    {state.coverageSummary}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2 text-xs">
                  <span className={`font-semibold ${coverageTone}`}>{coverageLabel}</span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#101827] group-hover:text-[#00897B]">
                    Explore <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
