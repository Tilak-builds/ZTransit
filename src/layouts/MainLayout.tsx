import React, { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { LogOut, Menu, User, X } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';

const NAV_ITEMS = [
  { to: '/explore', label: 'Explore India' },
  { to: '/search', label: 'Search Buses' },
  { to: '/live-tracking', label: 'Live Tracking' },
  { to: '/dashboard', label: 'My Bookings' },
  { to: '/cancellations', label: 'Cancellations' },
];

export function MainLayout() {
  const { user, signIn, signOutUser, authError } = useAppContext();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F7FA] text-[#101827]">
      {/* Clean 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#E2E8F0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean wordmark */}
          <Link
            to="/"
            className="text-xl font-extrabold tracking-tight text-[#101827] whitespace-nowrap shrink-0 flex items-center gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BFA5] rounded"
          >
            <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#101827] text-[#00BFA5] text-sm font-extrabold">
              Z
            </span>
            <span>ZTransit</span>
          </Link>

          {/* Zone 2: 5 concise single-line text links */}
          <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b-2 ${
                    isActive
                      ? 'text-[#101827] border-[#00BFA5] font-semibold'
                      : 'text-[#64748B] border-transparent hover:text-[#101827] hover:border-[#E2E8F0]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Zone 3: Single primary account action + mobile drawer trigger */}
          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <div className="flex items-center gap-2">
                <Link
                  to="/dashboard"
                  className="hidden sm:inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold text-[#101827] bg-[#F4F7FA] hover:bg-[#E2E8F0]/70 transition-colors whitespace-nowrap shrink-0"
                >
                  <User className="w-3.5 h-3.5 text-[#00897B]" aria-hidden="true" />
                  <span className="max-w-[120px] truncate">{user.displayName || user.email}</span>
                </Link>
                <button
                  type="button"
                  onClick={signOutUser}
                  aria-label="Sign out"
                  className="inline-flex items-center justify-center h-9 px-3 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#64748B] hover:text-[#101827] hover:bg-[#F4F7FA] transition-colors whitespace-nowrap shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={signIn}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#101827] hover:bg-[#1e293b] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00BFA5]"
              >
                Sign In
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? 'Close menu' : 'Open navigation menu'}
              aria-expanded={mobileOpen}
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-[#E2E8F0] text-[#101827] hover:bg-[#F4F7FA]"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {authError && (
          <div className="bg-amber-50 border-t border-amber-200 px-4 py-2 text-xs text-amber-900 text-center">
            {authError}
          </div>
        )}

        {mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-[#E2E8F0] bg-white px-4 py-3 flex flex-col gap-1"
          >
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `px-3 py-2.5 rounded-lg text-sm font-medium ${
                    isActive
                      ? 'bg-[#F4F7FA] text-[#101827] font-semibold'
                      : 'text-[#64748B] hover:bg-[#F4F7FA] hover:text-[#101827]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="bg-[#101827] text-slate-300 mt-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 pb-10 border-b border-slate-800">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2 text-white font-extrabold text-lg">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[#00BFA5] text-[#101827] text-sm font-extrabold">
                  Z
                </span>
                <span>ZTransit</span>
              </div>
              <p className="mt-3 text-sm text-slate-400 max-w-md leading-relaxed">
                One Nation. Every Journey. One Platform. Unified public transit discovery across all
                28 Indian states and 8 union territories—combining city bus schedules (GTFS) with
                intercity and interstate coach booking.
              </p>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">Platform</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-400">
                <li><Link to="/explore" className="hover:text-white transition-colors">Explore 36 States & UTs</Link></li>
                <li><Link to="/search?journeyType=within_city" className="hover:text-white transition-colors">Within City Local Buses</Link></li>
                <li><Link to="/search?journeyType=intercity" className="hover:text-white transition-colors">City-to-City Intercity</Link></li>
                <li><Link to="/search?journeyType=interstate" className="hover:text-white transition-colors">State-to-State Interstate</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-white">Passenger Tools</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-400">
                <li><Link to="/live-tracking" className="hover:text-white transition-colors">Live Tracking & GTFS Feeds</Link></li>
                <li><Link to="/dashboard" className="hover:text-white transition-colors">My Bookings & E-Tickets</Link></li>
                <li><Link to="/cancellations" className="hover:text-white transition-colors">Cancellations & Refunds</Link></li>
                <li><Link to="/states/TN" className="hover:text-white transition-colors">Tamil Nadu (MTC / SETC)</Link></li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
            <p>© 2026 ZTransit India Mobility Platform. Maps powered by Google Maps Platform.</p>
            <p>
              GTFS Static reference schedules & clearly labelled sandbox booking adapters until live operator credentials are connected.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
