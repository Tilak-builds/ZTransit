import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  CheckCircle2,
  CreditCard,
  Download,
  FileX2,
  LogIn,
  Save,
  Ticket,
  Trash2,
  User as UserIcon,
} from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';
import type { BookingRecord } from '../models/transit.ts';
import {
  fetchUserBookings,
  fetchUserProfile,
  removeSavedJourney,
  updateProfile,
} from '../services/api.ts';
import { INDIA_STATES_AND_UTS } from '../data/indiaData.ts';
import { downloadTicketPdf } from '../utils/pdfTicket.ts';

type BookingTab = 'all' | 'upcoming' | 'completed' | 'cancelled';

export function UserDashboardPage() {
  const { user, signIn, authLoading } = useAppContext();

  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [loadingBookings, setLoadingBookings] = useState(true);
  const [tab, setTab] = useState<BookingTab>('all');
  const [downloadingPnr, setDownloadingPnr] = useState<string | null>(null);

  const [profileForm, setProfileForm] = useState({
    fullName: '',
    phone: '',
    preferredState: 'TN',
  });
  const [savedJourneys, setSavedJourneys] = useState<
    Array<{
      id: number;
      originName: string;
      originState: string;
      destinationName: string;
      destinationState: string;
      journeyType: string;
      label: string;
    }>
  >([]);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    let active = true;
    setLoadingBookings(true);
    fetchUserBookings()
      .then((res) => {
        if (active) setBookings(res.bookings);
      })
      .catch(() => {
        if (active) setBookings([]);
      })
      .finally(() => {
        if (active) setLoadingBookings(false);
      });
    return () => {
      active = false;
    };
  }, [user?.uid]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    fetchUserProfile()
      .then((res) => {
        if (!active) return;
        setProfileForm({
          fullName: res.profile.fullName || user.displayName || '',
          phone: res.profile.phone || '',
          preferredState: res.profile.preferredState || 'TN',
        });
        setSavedJourneys(res.savedJourneys);
      })
      .catch(() => {
        // Ignore if not signed in
      });
    return () => {
      active = false;
    };
  }, [user]);

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (tab === 'all') return true;
      if (tab === 'cancelled') return b.bookingStatus === 'CANCELLED';
      if (tab === 'upcoming') return b.bookingStatus === 'CONFIRMED' && b.travelDate >= todayIso;
      if (tab === 'completed') return b.bookingStatus === 'CONFIRMED' && b.travelDate < todayIso;
      return true;
    });
  }, [bookings, tab, todayIso]);

  const paymentHistory = useMemo(() => {
    return bookings.flatMap((b) =>
      (b.payments ?? []).map((p) => ({
        pnr: b.pnr,
        route: `${b.originName} → ${b.destinationName}`,
        ...p,
      })),
    );
  }, [bookings]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileSavedMsg(null);
    try {
      await updateProfile(profileForm);
      setProfileSavedMsg('Profile preferences saved to Cloud SQL.');
    } catch {
      setProfileSavedMsg('Unable to update profile right now.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleDeleteSavedJourney = async (id: number) => {
    try {
      await removeSavedJourney(id);
      setSavedJourneys((prev) => prev.filter((j) => j.id !== id));
    } catch {
      // Ignore error
    }
  };

  const handleDownloadPdf = async (booking: BookingRecord) => {
    setDownloadingPnr(booking.pnr);
    try {
      await downloadTicketPdf(booking);
    } finally {
      setDownloadingPnr(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#00897B]">
            Traveler Command Center
          </span>
          <h1 className="text-3xl font-extrabold text-[#101827] mt-1">My ZTransit Dashboard</h1>
          <p className="text-sm text-[#64748B] mt-1">
            Manage your confirmed bus bookings, download PDF e-tickets, inspect payment records, and save Pan-India corridors.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Link
            to="/search"
            className="h-10 px-4 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-xs font-bold inline-flex items-center transition-colors"
          >
            Book New Journey
          </Link>
          <Link
            to="/cancellations"
            className="h-10 px-4 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#101827] text-[#101827] text-xs font-semibold inline-flex items-center transition-colors"
          >
            Cancellations & Refunds
          </Link>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-[#64748B]">Total Bookings</div>
          <div className="text-2xl font-mono font-extrabold text-[#101827] mt-1 tabular-nums">
            {bookings.length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-[#64748B]">Confirmed Tickets</div>
          <div className="text-2xl font-mono font-extrabold text-[#00897B] mt-1 tabular-nums">
            {bookings.filter((b) => b.bookingStatus === 'CONFIRMED').length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-[#64748B]">Cancelled / Refunded</div>
          <div className="text-2xl font-mono font-extrabold text-[#C25E00] mt-1 tabular-nums">
            {bookings.filter((b) => b.bookingStatus === 'CANCELLED').length}
          </div>
        </div>
        <div className="bg-white rounded-xl border border-[#E2E8F0] p-4">
          <div className="text-xs text-[#64748B]">Verified Spend</div>
          <div className="text-2xl font-mono font-extrabold text-[#101827] mt-1 tabular-nums">
            ₹
            {bookings
              .filter((b) => ['VERIFIED', 'PAID', 'REFUNDED'].includes(b.paymentStatus))
              .reduce((sum, b) => sum + b.totalAmount, 0)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Column: Bookings & Payment History */}
        <div className="lg:col-span-8 space-y-8">
          {/* Bookings Section */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#101827] flex items-center gap-2">
                <Ticket className="w-4 h-4 text-[#00897B]" />
                <span>Bus Bookings</span>
              </h2>
              <div className="flex items-center gap-1 bg-[#F4F7FA] p-1 rounded-lg border border-[#E2E8F0]">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'upcoming', label: 'Upcoming' },
                    { id: 'completed', label: 'Completed' },
                    { id: 'cancelled', label: 'Cancelled' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                      tab === item.id
                        ? 'bg-[#101827] text-white'
                        : 'text-[#64748B] hover:text-[#101827]'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {loadingBookings ? (
              <div className="py-10 space-y-3">
                <div className="h-24 rounded-xl bg-[#F4F7FA] animate-pulse" />
                <div className="h-24 rounded-xl bg-[#F4F7FA] animate-pulse" />
              </div>
            ) : filteredBookings.length === 0 ? (
              <div className="py-12 text-center">
                <p className="text-sm font-semibold text-[#101827]">No bookings in this view yet</p>
                <p className="text-xs text-[#64748B] mt-1">
                  Search intercity or interstate buses to book a seat and generate a downloadable e-ticket.
                </p>
                <Link
                  to="/search"
                  className="inline-flex mt-4 px-4 py-2 rounded-lg bg-[#101827] text-white text-xs font-semibold"
                >
                  Explore Bookable Corridors
                </Link>
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {filteredBookings.map((b) => (
                  <article
                    key={b.pnr}
                    className="p-4 sm:p-5 rounded-xl border border-[#E2E8F0] hover:border-[#00BFA5]/60 transition-colors"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                          <span className="font-mono text-[#101827] bg-[#F4F7FA] px-2 py-0.5 rounded border border-[#E2E8F0]">
                            PNR {b.pnr}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded ${
                              b.bookingStatus === 'CONFIRMED'
                                ? 'bg-[#00BFA5]/15 text-[#00897B]'
                                : 'bg-amber-100 text-[#C25E00]'
                            }`}
                          >
                            {b.bookingStatus}
                          </span>
                          <span className="text-[#64748B]">{b.busCategory}</span>
                        </div>
                        <h3 className="text-base font-extrabold text-[#101827] mt-2">
                          {b.originName} → {b.destinationName}
                        </h3>
                        <p className="text-xs text-[#64748B] mt-0.5">
                          {b.operatorName} ({b.serviceNumber}) · Travel Date{' '}
                          <span className="font-mono text-[#101827]">{b.travelDate}</span> ·{' '}
                          <span className="font-mono text-[#101827]">{b.departureTime}</span>
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <div className="text-lg font-mono font-extrabold text-[#101827] tabular-nums">
                          ₹{b.totalAmount}
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {b.seatCount} seat{b.seatCount > 1 ? 's' : ''} · {b.paymentStatus}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs text-[#64748B]">
                        Boarding: <span className="text-[#101827] font-medium">{b.boardingPoint}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/booking/confirmation/${encodeURIComponent(b.pnr)}`}
                          className="h-8 px-3 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#101827] hover:border-[#101827] inline-flex items-center"
                        >
                          View E-Ticket
                        </Link>
                        {b.bookingStatus === 'CONFIRMED' && (
                          <>
                            <button
                              type="button"
                              disabled={downloadingPnr === b.pnr}
                              onClick={() => handleDownloadPdf(b)}
                              className="h-8 px-3 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-xs font-bold inline-flex items-center gap-1.5"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>{downloadingPnr === b.pnr ? 'Saving…' : 'PDF'}</span>
                            </button>
                            <Link
                              to={`/cancellations?pnr=${encodeURIComponent(b.pnr)}`}
                              className="h-8 px-3 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold inline-flex items-center gap-1"
                            >
                              <FileX2 className="w-3.5 h-3.5" />
                              <span>Cancel</span>
                            </Link>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Payment History */}
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <h2 className="text-base font-bold text-[#101827] flex items-center gap-2 pb-4 border-b border-[#E2E8F0]">
              <CreditCard className="w-4 h-4 text-[#00897B]" />
              <span>Payment History</span>
            </h2>
            {paymentHistory.length === 0 ? (
              <p className="text-xs text-[#64748B] py-6">
                Completed Razorpay transactions will appear here with verification status.
              </p>
            ) : (
              <div className="overflow-x-auto mt-3">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] text-[#64748B] uppercase text-[11px]">
                      <th className="py-2.5 pr-4">PNR / Route</th>
                      <th className="py-2.5 pr-4">Order ID</th>
                      <th className="py-2.5 pr-4">Method</th>
                      <th className="py-2.5 pr-4">Status</th>
                      <th className="py-2.5 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0] tabular-nums">
                    {paymentHistory.map((p) => (
                      <tr key={p.razorpayOrderId}>
                        <td className="py-3 pr-4">
                          <div className="font-mono font-bold text-[#101827]">{p.pnr}</div>
                          <div className="text-[#64748B]">{p.route}</div>
                        </td>
                        <td className="py-3 pr-4 font-mono text-[#64748B]">{p.razorpayOrderId}</td>
                        <td className="py-3 pr-4 uppercase text-[#101827]">{p.method}</td>
                        <td className="py-3 pr-4">
                          <span className="font-semibold text-[#00897B]">{p.status}</span>
                        </td>
                        <td className="py-3 text-right font-mono font-bold text-[#101827]">
                          ₹{p.amount}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>

        {/* Side Column: Profile & Saved Journeys */}
        <aside className="lg:col-span-4 space-y-6">
          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <h2 className="text-base font-bold text-[#101827] flex items-center gap-2 pb-4 border-b border-[#E2E8F0]">
              <UserIcon className="w-4 h-4 text-[#00897B]" />
              <span>Traveler Profile</span>
            </h2>

            {!user ? (
              <div className="mt-4 space-y-3">
                <p className="text-xs text-[#64748B] leading-relaxed">
                  You are currently viewing bookings stored for this browser session. Sign in with Google to sync bookings, profile details, and saved journeys across devices.
                </p>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={signIn}
                  className="w-full h-11 rounded-lg bg-[#101827] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                >
                  <LogIn className="w-4 h-4 text-[#00BFA5]" />
                  <span>Sign In with Google</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSaveProfile} className="mt-4 space-y-4">
                <div className="text-xs text-[#64748B]">
                  Signed in as <span className="font-semibold text-[#101827]">{user.email}</span>
                </div>
                <div>
                  <label htmlFor="prof-name" className="block text-xs font-medium text-[#64748B] mb-1">
                    Full Name
                  </label>
                  <input
                    id="prof-name"
                    type="text"
                    value={profileForm.fullName}
                    onChange={(e) => setProfileForm((f) => ({ ...f, fullName: e.target.value }))}
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-phone" className="block text-xs font-medium text-[#64748B] mb-1">
                    Mobile Number
                  </label>
                  <input
                    id="prof-phone"
                    type="tel"
                    value={profileForm.phone}
                    onChange={(e) => setProfileForm((f) => ({ ...f, phone: e.target.value }))}
                    placeholder="10-digit Indian mobile"
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm font-mono text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                  />
                </div>
                <div>
                  <label htmlFor="prof-state" className="block text-xs font-medium text-[#64748B] mb-1">
                    Home State / UT
                  </label>
                  <select
                    id="prof-state"
                    value={profileForm.preferredState}
                    onChange={(e) =>
                      setProfileForm((f) => ({ ...f, preferredState: e.target.value }))
                    }
                    className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] bg-white focus:outline-none focus:border-[#00BFA5]"
                  >
                    {INDIA_STATES_AND_UTS.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name} ({st.code})
                      </option>
                    ))}
                  </select>
                </div>

                {profileSavedMsg && (
                  <div className="text-xs text-[#00897B] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{profileSavedMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="w-full h-10 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-xs font-bold inline-flex items-center justify-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingProfile ? 'Saving…' : 'Save Preferences'}</span>
                </button>
              </form>
            )}
          </section>

          <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <h2 className="text-base font-bold text-[#101827] flex items-center gap-2 pb-4 border-b border-[#E2E8F0]">
              <Bookmark className="w-4 h-4 text-[#00897B]" />
              <span>Saved Journeys</span>
            </h2>
            {savedJourneys.length === 0 ? (
              <p className="text-xs text-[#64748B] mt-4 leading-relaxed">
                {user
                  ? 'No saved corridors yet. Open any journey detail page to save frequent routes.'
                  : 'Sign in with Google to save frequent local, intercity, or interstate corridors.'}
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-[#E2E8F0]">
                {savedJourneys.map((j) => (
                  <li key={j.id} className="py-3 flex items-center justify-between gap-2">
                    <Link
                      to={`/search?origin=${encodeURIComponent(j.originName)}&destination=${encodeURIComponent(j.destinationName)}`}
                      className="text-xs group"
                    >
                      <div className="font-bold text-[#101827] group-hover:text-[#00897B]">
                        {j.originName} → {j.destinationName}
                      </div>
                      <div className="text-[#64748B]">
                        {j.originState} to {j.destinationState} · {j.journeyType.replace('_', ' ')}
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedJourney(j.id)}
                      aria-label={`Remove saved journey ${j.originName} to ${j.destinationName}`}
                      className="p-1.5 rounded-md text-[#64748B] hover:text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
