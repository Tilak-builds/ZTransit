import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowRight, UserCheck } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';
import type { PassengerInput } from '../models/transit.ts';
import { validatePassengerList } from '../utils/transitEngine.ts';

export function PassengerDetailsPage() {
  const navigate = useNavigate();
  const { bookingDraft, setBookingDraft, user } = useAppContext();

  const [passengers, setPassengers] = useState<PassengerInput[]>(() => {
    if (!bookingDraft) return [];
    return bookingDraft.passengers.map((p, idx) => ({
      ...p,
      fullName: p.fullName || (idx === 0 && user?.displayName ? user.displayName : ''),
      email: p.email || (idx === 0 && user?.email ? user.email : ''),
    }));
  });

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  if (!bookingDraft) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">No Seats Selected Yet</h1>
        <p className="text-sm text-[#64748B] mt-2">
          Search for a bookable intercity or interstate bus and choose your seats first.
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

  const updatePassenger = (idx: number, patch: Partial<PassengerInput>) => {
    setPassengers((prev) => prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validatePassengerList(passengers);
    if (!validation.valid) {
      setFieldErrors(validation.errors);
      setFormError('Please correct the highlighted passenger details before proceeding to payment.');
      return;
    }
    setFieldErrors({});
    setFormError(null);

    setBookingDraft({
      ...bookingDraft,
      passengers,
      contactEmail: passengers[0].email.trim(),
      contactPhone: passengers[0].mobile.replace(/\D/g, ''),
    });
    navigate('/booking/payment');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-6">
        <Link to={`/booking/seats/${bookingDraft.service.id}?date=${bookingDraft.travelDate}`} className="hover:text-[#101827]">
          1. Select Seats
        </Link>
        <span aria-hidden="true">→</span>
        <span className="font-bold text-[#101827]">2. Passenger Details</span>
        <span aria-hidden="true">→</span>
        <span>3. Payment</span>
        <span aria-hidden="true">→</span>
        <span>4. E-Ticket</span>
      </div>

      <h1 className="text-2xl sm:text-3xl font-extrabold text-[#101827]">
        Passenger Information
      </h1>
      <p className="text-sm text-[#64748B] mt-1">
        Enter accurate details matching government-issued ID for bus boarding verification.
      </p>

      {formError && (
        <div
          role="alert"
          className="mt-5 bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form onSubmit={handleSubmit} noValidate className="lg:col-span-8 space-y-5">
          {passengers.map((p, idx) => {
            const prefix = `p${idx}`;
            return (
              <div
                key={p.seatNumber}
                className="bg-white rounded-xl border border-[#E2E8F0] p-6"
              >
                <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#E2E8F0]">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#00897B]" />
                    <h2 className="text-sm font-bold text-[#101827]">
                      Passenger {idx + 1}
                    </h2>
                  </div>
                  <span className="font-mono text-xs font-bold text-[#101827] bg-[#00BFA5]/15 px-2.5 py-0.5 rounded">
                    Seat {p.seatNumber}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                  <div className="sm:col-span-6">
                    <label
                      htmlFor={`${prefix}-name`}
                      className="block text-xs font-medium text-[#64748B] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id={`${prefix}-name`}
                      type="text"
                      value={p.fullName}
                      onChange={(e) => updatePassenger(idx, { fullName: e.target.value })}
                      placeholder="e.g. Karthik Subramanian"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                    />
                    {fieldErrors[`${prefix}.fullName`] && (
                      <p className="text-xs text-red-700 mt-1">{fieldErrors[`${prefix}.fullName`]}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`${prefix}-age`}
                      className="block text-xs font-medium text-[#64748B] mb-1"
                    >
                      Age
                    </label>
                    <input
                      id={`${prefix}-age`}
                      type="number"
                      min={1}
                      max={110}
                      value={p.age || ''}
                      onChange={(e) => updatePassenger(idx, { age: Number(e.target.value) })}
                      placeholder="28"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] tabular-nums focus:outline-none focus:border-[#00BFA5]"
                    />
                    {fieldErrors[`${prefix}.age`] && (
                      <p className="text-xs text-red-700 mt-1">{fieldErrors[`${prefix}.age`]}</p>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor={`${prefix}-gender`}
                      className="block text-xs font-medium text-[#64748B] mb-1"
                    >
                      Gender
                    </label>
                    <select
                      id={`${prefix}-gender`}
                      value={p.gender}
                      onChange={(e) =>
                        updatePassenger(idx, {
                          gender: e.target.value as PassengerInput['gender'],
                        })
                      }
                      className="w-full h-11 px-3 rounded-lg border border-[#E2E8F0] bg-white text-sm text-[#101827]"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor={`${prefix}-mobile`}
                      className="block text-xs font-medium text-[#64748B] mb-1"
                    >
                      Mobile Number (10 digits)
                    </label>
                    <input
                      id={`${prefix}-mobile`}
                      type="tel"
                      value={p.mobile}
                      onChange={(e) => updatePassenger(idx, { mobile: e.target.value })}
                      placeholder="9840123456"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] font-mono tabular-nums focus:outline-none focus:border-[#00BFA5]"
                    />
                    {fieldErrors[`${prefix}.mobile`] && (
                      <p className="text-xs text-red-700 mt-1">{fieldErrors[`${prefix}.mobile`]}</p>
                    )}
                  </div>

                  <div className="sm:col-span-6">
                    <label
                      htmlFor={`${prefix}-email`}
                      className="block text-xs font-medium text-[#64748B] mb-1"
                    >
                      Email Address (for e-ticket)
                    </label>
                    <input
                      id={`${prefix}-email`}
                      type="email"
                      value={p.email}
                      onChange={(e) => updatePassenger(idx, { email: e.target.value })}
                      placeholder="passenger@example.in"
                      className="w-full h-11 px-3.5 rounded-lg border border-[#E2E8F0] text-sm text-[#101827] focus:outline-none focus:border-[#00BFA5]"
                    />
                    {fieldErrors[`${prefix}.email`] && (
                      <p className="text-xs text-red-700 mt-1">{fieldErrors[`${prefix}.email`]}</p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}

          <div className="flex items-center justify-end gap-3">
            <Link
              to={`/booking/seats/${bookingDraft.service.id}?date=${bookingDraft.travelDate}`}
              className="px-4 py-2.5 rounded-lg border border-[#E2E8F0] bg-white text-xs font-semibold text-[#101827]"
            >
              Change Seats
            </Link>
            <button
              type="submit"
              className="h-11 px-6 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] text-[#101827] text-sm font-bold inline-flex items-center gap-2 transition-colors"
            >
              <span>Review & Proceed to Payment</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>

        {/* Trip Summary Sidebar */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-4">
          <h2 className="text-base font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            Journey Summary
          </h2>
          <div className="text-xs space-y-2 text-[#64748B]">
            <div className="text-sm font-bold text-[#101827]">
              {bookingDraft.service.origin.name} → {bookingDraft.service.destination.name}
            </div>
            <div>{bookingDraft.service.operatorName} · {bookingDraft.service.routeNumber}</div>
            <div className="tabular-nums">
              {bookingDraft.travelDate} · {bookingDraft.service.departureTime} – {bookingDraft.service.arrivalTime}
            </div>
            <div>Boarding: {bookingDraft.boardingPoint}</div>
            <div>Dropping: {bookingDraft.droppingPoint}</div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] flex items-center justify-between text-base font-extrabold text-[#101827] tabular-nums">
            <span>Total Fare</span>
            <span className="font-mono">₹{bookingDraft.fare.totalAmount}</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
