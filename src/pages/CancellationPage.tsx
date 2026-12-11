import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, FileX2, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import type { BookingRecord, CancellationQuote } from '../models/transit.ts';
import { fetchCancelQuote, fetchUserBookings, submitCancellation } from '../services/api.ts';

const CANCELLATION_REASONS = [
  'Change in travel plans',
  'Booked wrong date or boarding point',
  'Found an alternative train or bus timing',
  'Personal or family emergency',
];

export function CancellationPage() {
  const [searchParams] = useSearchParams();
  const initialPnr = searchParams.get('pnr') || '';

  const [pnrInput, setPnrInput] = useState(initialPnr);
  const [recentBookings, setRecentBookings] = useState<BookingRecord[]>([]);
  const [quote, setQuote] = useState<CancellationQuote | null>(null);
  const [booking, setBooking] = useState<BookingRecord | null>(null);
  const [reason, setReason] = useState(CANCELLATION_REASONS[0]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cancelledResult, setCancelledResult] = useState<BookingRecord | null>(null);

  useEffect(() => {
    fetchUserBookings()
      .then((res) => setRecentBookings(res.bookings))
      .catch(() => setRecentBookings([]));
  }, []);

  const lookupQuote = async (targetPnr: string) => {
    const cleanPnr = targetPnr.trim().toUpperCase();
    if (!cleanPnr) {
      setError('Enter a valid ZTransit PNR number.');
      return;
    }
    setLoading(true);
    setError(null);
    setCancelledResult(null);
    try {
      const res = await fetchCancelQuote(cleanPnr);
      setQuote(res.quote);
      setBooking(res.booking);
    } catch (err) {
      setQuote(null);
      setBooking(null);
      setError(err instanceof Error ? err.message : 'Unable to fetch cancellation policy for this PNR.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialPnr) {
      lookupQuote(initialPnr);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPnr]);

  const handleConfirmCancellation = async () => {
    if (!booking) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await submitCancellation(booking.pnr, reason);
      setCancelledResult(res.booking);
      setBooking(res.booking);
      setQuote(res.quote);
      setRecentBookings((prev) =>
        prev.map((item) => (item.pnr === res.booking.pnr ? res.booking : item)),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cancellation request failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div>
        <span className="text-xs font-semibold uppercase tracking-wider text-[#00897B]">
          Transparent Refund Engine
        </span>
        <h1 className="text-3xl font-extrabold text-[#101827] mt-1">
          Ticket Cancellation & Refund Policy
        </h1>
        <p className="text-sm text-[#64748B] mt-1">
          Check operator cancellation slabs before cancelling. Refunds are calculated dynamically based on hours remaining before scheduled departure.
        </p>
      </div>

      {/* PNR Lookup Form */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            lookupQuote(pnrInput);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <div className="flex-1">
            <label htmlFor="cancel-pnr" className="block text-xs font-medium text-[#64748B] mb-1.5">
              Enter ZTransit PNR
            </label>
            <input
              id="cancel-pnr"
              type="text"
              value={pnrInput}
              onChange={(e) => setPnrInput(e.target.value)}
              placeholder="e.g. ZT-SET-FBE28F"
              className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm font-mono uppercase text-[#101827] focus:outline-none focus:border-[#00BFA5]"
            />
          </div>
          <div className="sm:self-end">
            <button
              type="submit"
              disabled={loading}
              className="w-full sm:w-auto h-11 px-6 rounded-lg bg-[#101827] hover:bg-[#1E293B] text-white text-xs font-bold inline-flex items-center justify-center gap-2"
            >
              <Search className="w-4 h-4 text-[#00BFA5]" />
              <span>{loading ? 'Checking…' : 'Check Refund Quote'}</span>
            </button>
          </div>
        </form>

        {/* Quick pick from user's confirmed bookings */}
        {recentBookings.length > 0 && (
          <div className="mt-5 pt-4 border-t border-[#E2E8F0]">
            <div className="text-xs font-semibold text-[#64748B] mb-2">
              Your Recent Bookings
            </div>
            <div className="flex flex-wrap gap-2">
              {recentBookings.map((b) => (
                <button
                  key={b.pnr}
                  type="button"
                  onClick={() => {
                    setPnrInput(b.pnr);
                    lookupQuote(b.pnr);
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E8F0] hover:border-[#00BFA5] bg-[#F4F7FA] text-xs text-left transition-colors"
                >
                  <span className="font-mono font-bold text-[#101827]">{b.pnr}</span>
                  <span className="text-[#64748B] ml-2">
                    {b.originName} → {b.destinationName} ({b.bookingStatus})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {error && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Cancellation Quote / Confirmation Card */}
      {booking && quote && (
        <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E2E8F0]">
            <div>
              <div className="text-xs font-mono font-bold text-[#00897B]">PNR {booking.pnr}</div>
              <h2 className="text-xl font-extrabold text-[#101827] mt-1">
                {booking.originName} → {booking.destinationName}
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                {booking.operatorName} ({booking.serviceNumber}) · {booking.travelDate} at{' '}
                {booking.departureTime} · Status: <strong>{booking.bookingStatus}</strong>
              </p>
            </div>
            <div className="text-left sm:text-right tabular-nums">
              <div className="text-xs text-[#64748B]">Original Paid Amount</div>
              <div className="text-xl font-mono font-extrabold text-[#101827]">
                ₹{booking.totalAmount}
              </div>
            </div>
          </div>

          {/* Refund Calculation Breakdown */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
            <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
              <div className="text-xs text-[#64748B]">Applicable Policy Tier</div>
              <div className="text-sm font-bold text-[#101827] mt-1">{quote.policyTier}</div>
              <div className="text-[11px] text-[#64748B] mt-0.5">{quote.policyLabel}</div>
            </div>
            <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
              <div className="text-xs text-[#64748B]">Cancellation Fee</div>
              <div className="text-xl font-mono font-extrabold text-[#C25E00] mt-1">
                ₹{quote.cancellationFee}
              </div>
              <div className="text-[11px] text-[#64748B] mt-0.5">
                {100 - quote.refundPercentage}% retention per policy
              </div>
            </div>
            <div className="p-4 rounded-xl bg-[#00BFA5]/10 border border-[#00BFA5]/30">
              <div className="text-xs text-[#00897B] font-semibold">Estimated Refund</div>
              <div className="text-xl font-mono font-extrabold text-[#101827] mt-1">
                ₹{quote.refundAmount}
              </div>
              <div className="text-[11px] text-[#00897B] mt-0.5">
                {quote.refundPercentage}% returned to source method
              </div>
            </div>
          </div>

          <p className="text-xs text-[#64748B]">{quote.explanation}</p>

          {cancelledResult || booking.bookingStatus === 'CANCELLED' ? (
            <div className="p-5 rounded-xl bg-[#101827] text-white space-y-2">
              <div className="flex items-center gap-2 text-[#00BFA5] text-sm font-bold">
                <CheckCircle2 className="w-5 h-5" />
                <span>Ticket Cancelled & Refund Initiated</span>
              </div>
              <p className="text-xs text-slate-300">
                Seats have been released back to inventory. Refund of{' '}
                <strong className="font-mono text-white">
                  ₹{booking.cancellations?.[0]?.refundAmount ?? quote.refundAmount}
                </strong>{' '}
                is marked{' '}
                <strong className="text-[#00BFA5]">
                  {booking.cancellations?.[0]?.status ?? 'REFUND_INITIATED'}
                </strong>
                {booking.cancellations?.[0]?.refundReference
                  ? ` (Ref: ${booking.cancellations[0].refundReference})`
                  : ''}
                .
              </p>
              <div className="pt-2">
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#00BFA5] hover:underline"
                >
                  Return to My Dashboard →
                </Link>
              </div>
            </div>
          ) : quote.eligible ? (
            <div className="pt-4 border-t border-[#E2E8F0] space-y-4">
              <div>
                <label
                  htmlFor="cancel-reason"
                  className="block text-xs font-semibold text-[#101827] mb-1.5"
                >
                  Reason for Cancellation
                </label>
                <select
                  id="cancel-reason"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="w-full sm:max-w-md h-10 px-3 rounded-lg border border-[#E2E8F0] text-sm bg-white text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                >
                  {CANCELLATION_REASONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-xs text-[#64748B]">
                  <ShieldAlert className="w-4 h-4 text-[#FF9B42]" />
                  <span>Cancellation immediately releases your locked seats and cannot be undone.</span>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleConfirmCancellation}
                  className="h-11 px-5 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                >
                  <FileX2 className="w-4 h-4" />
                  <span>{submitting ? 'Processing Cancellation…' : 'Confirm Cancellation & Refund'}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              This booking is not eligible for online cancellation under the operator policy.
            </div>
          )}
        </section>
      )}

      {/* Standard Operator Policy Reference */}
      <section className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
        <h2 className="text-base font-bold text-[#101827] flex items-center gap-2 mb-4">
          <RefreshCw className="w-4 h-4 text-[#00897B]" />
          <span>Standard Operator Refund Slabs</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
            <div className="font-bold text-[#101827]">State RTC Standard (TNSTC, SETC, KSRTC, MSRTC)</div>
            <ul className="mt-2 space-y-1 text-[#64748B]">
              <li>• &gt;24 hrs before departure: 90% refund</li>
              <li>• 12–24 hrs before departure: 75% refund</li>
              <li>• 4–12 hrs before departure: 50% refund</li>
              <li>• &lt;4 hrs before departure: Non-refundable</li>
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
            <div className="font-bold text-[#101827]">Premium Flexible Operators</div>
            <ul className="mt-2 space-y-1 text-[#64748B]">
              <li>• &gt;24 hrs before departure: 95% refund</li>
              <li>• 12–24 hrs before departure: 80% refund</li>
              <li>• 2–12 hrs before departure: 50% refund</li>
              <li>• &lt;2 hrs before departure: Non-refundable</li>
            </ul>
          </div>
          <div className="p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
            <div className="font-bold text-[#101827]">Local City Buses (MTC, BMTC, BEST)</div>
            <p className="mt-2 text-[#64748B] leading-relaxed">
              Local city bus services are walk-in boarding with onboard conductor/smart-card ticketing and do not use advance seat reservations.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
