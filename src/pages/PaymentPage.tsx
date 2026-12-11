import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, CreditCard, Landmark, Lock, ShieldCheck, Smartphone } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';
import {
  createPaymentOrder,
  saveGuestBookingToken,
  verifyRazorpayPayment,
} from '../services/api.ts';

type PaymentMethod = 'upi' | 'card' | 'netbanking';

export function PaymentPage() {
  const navigate = useNavigate();
  const { bookingDraft, clearBookingDraft } = useAppContext();

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [upiId, setUpiId] = useState('traveler@okaxis');
  const [processing, setProcessing] = useState(false);
  const [stepLabel, setStepLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const idempotencyKey = useMemo(
    () => `ztr_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    [],
  );

  if (!bookingDraft) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">No Active Booking Session</h1>
        <p className="text-sm text-[#64748B] mt-2">
          Start by searching for a bus and selecting seats.
        </p>
        <Link
          to="/search"
          className="inline-flex mt-6 px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
        >
          Search Buses
        </Link>
      </div>
    );
  }

  const handlePayNow = async () => {
    if (paymentMethod === 'upi' && !upiId.includes('@')) {
      setError('Enter a valid UPI ID (e.g. name@upi).');
      return;
    }

    setProcessing(true);
    setError(null);
    setStepLabel('Creating server-verified Razorpay order…');

    try {
      const orderRes = await createPaymentOrder({
        serviceId: bookingDraft.service.id,
        travelDate: bookingDraft.travelDate,
        seatNumbers: bookingDraft.selectedSeats.map((s) => s.seatNumber),
        boardingPoint: bookingDraft.boardingPoint,
        droppingPoint: bookingDraft.droppingPoint,
        passengers: bookingDraft.passengers,
        contactEmail: bookingDraft.contactEmail,
        contactPhone: bookingDraft.contactPhone,
        paymentMethod,
        idempotencyKey,
        lockToken: bookingDraft.lockToken,
      });

      if (orderRes.guestAccessToken) {
        saveGuestBookingToken(orderRes.pnr, orderRes.guestAccessToken);
      }

      if (orderRes.mode === 'sandbox' && orderRes.sandboxPayload) {
        setStepLabel('Verifying HMAC-SHA256 payment signature on server…');
        const verifyRes = await verifyRazorpayPayment({
          razorpayOrderId: orderRes.orderId,
          razorpayPaymentId: orderRes.sandboxPayload.sandboxPaymentId,
          razorpaySignature: orderRes.sandboxPayload.sandboxSignature,
          method: paymentMethod,
        });

        clearBookingDraft();
        navigate(`/booking/confirmation/${encodeURIComponent(verifyRes.booking.pnr)}`, {
          state: {
            booking: verifyRes.booking,
            guestAccessToken: orderRes.guestAccessToken,
          },
        });
        return;
      }

      // Live Razorpay Checkout SDK path when merchant credentials are configured
      setError(
        'Live Razorpay credentials detected. Load https://checkout.razorpay.com/v1/checkout.js in production to complete merchant checkout.',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment processing failed. Please try again.');
    } finally {
      setProcessing(false);
      setStepLabel('');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-6">
        <span>1. Select Seats</span>
        <span aria-hidden="true">→</span>
        <Link to="/booking/passengers" className="hover:text-[#101827]">
          2. Passenger Details
        </Link>
        <span aria-hidden="true">→</span>
        <span className="font-bold text-[#101827]">3. Payment</span>
        <span aria-hidden="true">→</span>
        <span>4. E-Ticket</span>
      </div>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-[#101827]">
        Secure Payment Checkout
      </h1>
      <p className="text-sm text-[#64748B] mt-1">
        Razorpay order amounts are calculated on the server and confirmed only after cryptographic signature verification.
      </p>

      {error && (
        <div
          role="alert"
          className="mt-5 bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Payment Methods */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white rounded-2xl border border-[#E2E8F0] p-6">
            <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
              <h2 className="text-base font-bold text-[#101827]">Select Payment Method</h2>
              <span className="text-xs font-semibold text-[#C25E00]">
                Razorpay Sandbox Mode
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  { id: 'upi', label: 'UPI / QR', icon: Smartphone },
                  { id: 'card', label: 'Credit / Debit Card', icon: CreditCard },
                  { id: 'netbanking', label: 'Net Banking', icon: Landmark },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = paymentMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id)}
                    className={`p-3.5 rounded-xl border text-left transition-colors ${
                      active
                        ? 'bg-[#00BFA5]/10 border-[#00BFA5] text-[#101827]'
                        : 'bg-[#F4F7FA] border-[#E2E8F0] text-[#64748B] hover:text-[#101827]'
                    }`}
                  >
                    <Icon className="w-4 h-4 text-[#00897B] mb-2" />
                    <div className="text-xs font-bold">{m.label}</div>
                  </button>
                );
              })}
            </div>

            {paymentMethod === 'upi' && (
              <div className="mt-5">
                <label htmlFor="upi-input" className="block text-xs font-medium text-[#64748B] mb-1.5">
                  UPI ID (GPay, PhonePe, Paytm, BHIM)
                </label>
                <input
                  id="upi-input"
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="name@okaxis"
                  className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm font-mono text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                />
              </div>
            )}

            {paymentMethod === 'card' && (
              <div className="mt-5 p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] text-xs text-[#64748B]">
                Card details are tokenized directly inside Razorpay Checkout (PCI-DSS compliant). In Sandbox mode, clicking Pay executes a server-verified Razorpay test transaction without storing card numbers.
              </div>
            )}

            {paymentMethod === 'netbanking' && (
              <div className="mt-5 p-4 rounded-xl bg-[#F4F7FA] border border-[#E2E8F0] text-xs text-[#64748B]">
                Supports SBI, HDFC, ICICI, Axis, and 50+ Indian banks via Razorpay Net Banking gateway.
              </div>
            )}

            <div className="mt-6 pt-5 border-t border-[#E2E8F0] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-[#64748B]">
                <ShieldCheck className="w-4 h-4 text-[#00897B] shrink-0" />
                <span>Backend HMAC-SHA256 verification · Idempotent order protection</span>
              </div>

              <button
                type="button"
                disabled={processing}
                onClick={handlePayNow}
                className="h-12 px-6 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] disabled:opacity-50 text-[#101827] text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
              >
                <Lock className="w-4 h-4" />
                <span>
                  {processing ? stepLabel || 'Processing…' : `Pay ₹${bookingDraft.fare.totalAmount}`}
                </span>
              </button>
            </div>
          </div>

          {/* Passenger Recap */}
          <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
            <h3 className="text-sm font-bold text-[#101827] mb-3">Passengers ({bookingDraft.passengers.length})</h3>
            <div className="divide-y divide-[#E2E8F0] text-xs">
              {bookingDraft.passengers.map((p) => (
                <div key={p.seatNumber} className="py-2.5 flex items-center justify-between">
                  <div>
                    <span className="font-bold text-[#101827]">{p.fullName}</span>
                    <span className="text-[#64748B] ml-2">
                      {p.age} yrs · {p.gender}
                    </span>
                  </div>
                  <span className="font-mono font-bold text-[#00897B]">Seat {p.seatNumber}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Fare Breakdown */}
        <aside className="lg:col-span-5 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
          <h2 className="text-base font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            Final Fare Breakdown
          </h2>

          <div className="text-xs text-[#64748B] space-y-1">
            <div className="text-sm font-bold text-[#101827]">
              {bookingDraft.service.origin.name} → {bookingDraft.service.destination.name}
            </div>
            <div>{bookingDraft.service.operatorName} ({bookingDraft.service.routeNumber})</div>
            <div className="tabular-nums">
              {bookingDraft.travelDate} · {bookingDraft.service.departureTime}
            </div>
            <div>Boarding: {bookingDraft.boardingPoint}</div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] space-y-2 text-xs tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#64748B]">Base Seat Fare</span>
              <span className="font-mono text-[#101827]">₹{bookingDraft.fare.baseFare}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">
                GST ({bookingDraft.service.isAc ? '5%' : '0%'})
              </span>
              <span className="font-mono text-[#101827]">₹{bookingDraft.fare.taxAmount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#64748B]">Convenience Fee</span>
              <span className="font-mono text-[#101827]">₹{bookingDraft.fare.convenienceFee}</span>
            </div>
            <div className="pt-3 border-t border-[#E2E8F0] flex justify-between text-lg font-extrabold text-[#101827]">
              <span>Total Amount</span>
              <span className="font-mono">₹{bookingDraft.fare.totalAmount}</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
