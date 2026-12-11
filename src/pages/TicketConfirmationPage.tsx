import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileX2,
  LayoutDashboard,
  MapPin,
  ShieldCheck,
  Ticket,
} from 'lucide-react';
import type { BookingRecord } from '../models/transit.ts';
import { fetchBookingByPnr } from '../services/api.ts';
import { downloadTicketPdf, generateTicketQrDataUrl } from '../utils/pdfTicket.ts';
import { formatDuration } from '../utils/transitEngine.ts';

interface LocationState {
  booking?: BookingRecord;
  guestAccessToken?: string | null;
}

export function TicketConfirmationPage() {
  const { pnr = '' } = useParams();
  const location = useLocation();
  const navState = (location.state as LocationState | null) ?? null;

  const [booking, setBooking] = useState<BookingRecord | null>(navState?.booking ?? null);
  const [loading, setLoading] = useState(!navState?.booking);
  const [error, setError] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string>('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      if (navState?.booking && navState.booking.pnr === pnr) {
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const res = await fetchBookingByPnr(pnr, navState?.guestAccessToken);
        if (active) setBooking(res.booking);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load booking details.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [pnr, navState?.booking, navState?.guestAccessToken]);

  useEffect(() => {
    let active = true;
    if (!booking) return;
    generateTicketQrDataUrl(booking)
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        // Non-fatal
      });
    return () => {
      active = false;
    };
  }, [booking]);

  const handleDownloadPdf = async () => {
    if (!booking) return;
    setDownloading(true);
    try {
      await downloadTicketPdf(booking);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate PDF e-ticket.');
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-5">
        <div className="h-24 bg-white rounded-2xl border border-[#E2E8F0] animate-pulse" />
        <div className="h-96 bg-white rounded-2xl border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (error || !booking) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
        <h1 className="text-2xl font-bold text-[#101827] mt-4">Ticket Not Found</h1>
        <p className="text-sm text-[#64748B] mt-2">
          {error || 'Sign in or use the browser where this sandbox booking was created to inspect this PNR.'}
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Link
            to="/dashboard"
            className="px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
          >
            Go to Dashboard
          </Link>
          <Link
            to="/search"
            className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-[#101827] text-xs font-semibold"
          >
            Search Buses
          </Link>
        </div>
      </div>
    );
  }

  const latestPayment = booking.payments?.[0];
  const isConfirmed = booking.bookingStatus === 'CONFIRMED';

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
      {/* Status Banner */}
      <div
        className={`rounded-2xl p-6 border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
          isConfirmed
            ? 'bg-[#101827] text-white border-[#1E293B]'
            : 'bg-amber-50 text-[#101827] border-amber-200'
        }`}
      >
        <div className="flex items-start gap-3.5">
          <CheckCircle2
            className={`w-7 h-7 shrink-0 mt-0.5 ${
              isConfirmed ? 'text-[#00BFA5]' : 'text-[#C25E00]'
            }`}
          />
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#00BFA5]">
              {booking.isSandbox ? 'Sandbox Booking Confirmed' : 'Booking Confirmed'}
            </div>
            <h1 className="text-2xl font-extrabold mt-0.5">
              {isConfirmed
                ? 'Your ZTransit E-Ticket is Ready'
                : `Booking Status: ${booking.bookingStatus}`}
            </h1>
            <p className={`text-xs mt-1 ${isConfirmed ? 'text-slate-300' : 'text-[#64748B]'}`}>
              PNR{' '}
              <span className="font-mono font-bold tracking-wide">{booking.pnr}</span> ·{' '}
              {booking.operatorName} ({booking.serviceNumber})
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isConfirmed && (
            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="h-11 px-5 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] disabled:opacity-50 text-[#101827] text-xs font-bold inline-flex items-center gap-2 transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Generating PDF…' : 'Download PDF E-Ticket'}</span>
            </button>
          )}
          <Link
            to="/dashboard"
            className={`h-11 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-2 border ${
              isConfirmed
                ? 'border-white/20 text-white hover:bg-white/10'
                : 'border-[#E2E8F0] bg-white text-[#101827]'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>My Dashboard</span>
          </Link>
        </div>
      </div>

      {/* Main Ticket Card */}
      <div className="mt-6 bg-white rounded-2xl border border-[#E2E8F0] overflow-hidden">
        <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 border-b border-[#E2E8F0]">
          {/* Journey Details */}
          <div className="lg:col-span-8 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#E2E8F0]">
              <div>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#00897B]">
                  {booking.journeyType.replace('_', ' ')} · {booking.busCategory}
                </span>
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#101827] mt-1">
                  {booking.originName} → {booking.destinationName}
                </h2>
                <div className="text-xs text-[#64748B] mt-0.5">
                  {booking.originState} to {booking.destinationState}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] uppercase tracking-wider text-[#64748B]">PNR Number</div>
                <div className="text-lg font-mono font-extrabold text-[#101827]">{booking.pnr}</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs tabular-nums">
              <div>
                <div className="text-[#64748B]">Travel Date</div>
                <div className="font-mono font-bold text-[#101827] mt-1">{booking.travelDate}</div>
              </div>
              <div>
                <div className="text-[#64748B]">Departure</div>
                <div className="font-mono font-bold text-[#101827] mt-1">{booking.departureTime}</div>
              </div>
              <div>
                <div className="text-[#64748B]">Arrival</div>
                <div className="font-mono font-bold text-[#101827] mt-1">{booking.arrivalTime}</div>
              </div>
              <div>
                <div className="text-[#64748B]">Duration</div>
                <div className="font-mono font-bold text-[#101827] mt-1">
                  {formatDuration(booking.durationMinutes)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#E2E8F0] text-xs">
              <div className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
                <div className="flex items-center gap-1.5 text-[#64748B] font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#00897B]" />
                  <span>Boarding Point</span>
                </div>
                <div className="font-bold text-[#101827] mt-1">{booking.boardingPoint}</div>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0]">
                <div className="flex items-center gap-1.5 text-[#64748B] font-medium">
                  <MapPin className="w-3.5 h-3.5 text-[#FF9B42]" />
                  <span>Dropping Point</span>
                </div>
                <div className="font-bold text-[#101827] mt-1">{booking.droppingPoint}</div>
              </div>
            </div>
          </div>

          {/* QR Code & Verification */}
          <div className="lg:col-span-4 flex flex-col items-center justify-center p-5 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] text-center">
            {qrUrl ? (
              <img
                src={qrUrl}
                alt={`QR verification code for PNR ${booking.pnr}`}
                className="w-40 h-40 rounded-lg bg-white p-2 border border-[#E2E8F0]"
              />
            ) : (
              <div className="w-40 h-40 rounded-lg bg-white border border-[#E2E8F0] flex items-center justify-center text-xs text-[#64748B]">
                Generating QR…
              </div>
            )}
            <div className="mt-3 text-xs font-bold text-[#101827] inline-flex items-center gap-1.5">
              <Ticket className="w-3.5 h-3.5 text-[#00897B]" />
              <span>Boarding Verification QR</span>
            </div>
            <p className="text-[11px] text-[#64748B] mt-1">
              Show this QR code and a government photo ID to the conductor before boarding.
            </p>
          </div>
        </div>

        {/* Passengers Table */}
        <div className="p-6 sm:p-8 border-b border-[#E2E8F0]">
          <h3 className="text-sm font-bold text-[#101827] mb-4">
            Passenger Manifest ({booking.passengers?.length ?? booking.seatCount})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B] uppercase tracking-wider text-[11px]">
                  <th className="py-2.5 pr-4">Seat</th>
                  <th className="py-2.5 pr-4">Passenger Name</th>
                  <th className="py-2.5 pr-4">Age / Gender</th>
                  <th className="py-2.5 pr-4">Mobile</th>
                  <th className="py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0]">
                {(booking.passengers ?? []).map((p) => (
                  <tr key={p.seatNumber}>
                    <td className="py-3 pr-4 font-mono font-bold text-[#00897B]">{p.seatNumber}</td>
                    <td className="py-3 pr-4 font-semibold text-[#101827]">{p.fullName}</td>
                    <td className="py-3 pr-4 text-[#64748B] tabular-nums">
                      {p.age} yrs · {p.gender}
                    </td>
                    <td className="py-3 pr-4 font-mono text-[#64748B]">{p.mobile}</td>
                    <td className="py-3 font-semibold text-[#101827]">{booking.bookingStatus}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment Verification & Actions */}
        <div className="p-6 sm:p-8 bg-[#F4F7FA] flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-1.5 text-xs">
            <div className="flex items-center gap-2 text-[#101827] font-bold">
              <ShieldCheck className="w-4 h-4 text-[#00897B]" />
              <span>
                Payment Verified ({latestPayment?.method?.toUpperCase() || 'UPI'} ·{' '}
                {latestPayment?.signatureVerified ? 'HMAC-SHA256 Verified' : booking.paymentStatus})
              </span>
            </div>
            <div className="text-[#64748B] font-mono tabular-nums">
              Total Paid: ₹{booking.totalAmount} (Base ₹{booking.baseFare} + GST & Fees ₹{booking.taxAmount})
              {latestPayment?.razorpayPaymentId ? ` · Ref: ${latestPayment.razorpayPaymentId}` : ''}
            </div>
            {booking.isSandbox && (
              <div className="text-[11px] text-[#C25E00]">
                Issued via {booking.providerName}. Sandbox bookings are persisted in PostgreSQL for end-to-end verification and do not reserve live seats on state portals.
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isConfirmed && (
              <Link
                to={`/cancellations?pnr=${encodeURIComponent(booking.pnr)}`}
                className="h-10 px-4 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
              >
                <FileX2 className="w-3.5 h-3.5" />
                <span>Cancel / Refund</span>
              </Link>
            )}
            <Link
              to={`/live-tracking?serviceId=${encodeURIComponent(booking.serviceId)}`}
              className="h-10 px-4 rounded-lg border border-[#E2E8F0] bg-white hover:border-[#00BFA5] text-[#101827] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Check Live Tracking Status</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
