import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, ArrowRight, Check, Info, Lock } from 'lucide-react';
import { useAppContext } from '../contexts/AppContext.tsx';
import type { BusService, SeatCell } from '../models/transit.ts';
import { fetchBusServiceDetail, fetchSeatLayout, lockSeats } from '../services/api.ts';
import { calculateFareBreakdown } from '../utils/transitEngine.ts';

export function SeatSelectionPage() {
  const { serviceId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { setBookingDraft } = useAppContext();

  const travelDate =
    searchParams.get('date') ||
    new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const [service, setService] = useState<BusService | null>(null);
  const [seats, setSeats] = useState<SeatCell[]>([]);
  const [selectedNumbers, setSelectedNumbers] = useState<string[]>([]);
  const [boardingPoint, setBoardingPoint] = useState('');
  const [droppingPoint, setDroppingPoint] = useState('');
  const [providerLabel, setProviderLabel] = useState('');
  const [loading, setLoading] = useState(true);
  const [locking, setLocking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!serviceId) return;
    let active = true;
    setLoading(true);
    setError(null);

    Promise.all([fetchBusServiceDetail(serviceId), fetchSeatLayout(serviceId, travelDate)])
      .then(([detailRes, seatRes]) => {
        if (!active) return;
        setService(detailRes.service);
        setSeats(seatRes.seats);
        setProviderLabel(seatRes.provider);
        setBoardingPoint(detailRes.service.boardingPoints[0] || detailRes.service.origin.name);
        setDroppingPoint(detailRes.service.droppingPoints[0] || detailRes.service.destination.name);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load seat deck.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [serviceId, travelDate]);

  const toggleSeat = (cell: SeatCell) => {
    if (cell.status !== 'available') return;
    setError(null);
    setSelectedNumbers((prev) => {
      if (prev.includes(cell.seatNumber)) {
        return prev.filter((n) => n !== cell.seatNumber);
      }
      if (prev.length >= 6) {
        setError('You can select up to 6 seats per booking.');
        return prev;
      }
      return [...prev, cell.seatNumber];
    });
  };

  const selectedCells = useMemo(
    () => seats.filter((s) => selectedNumbers.includes(s.seatNumber)),
    [seats, selectedNumbers],
  );

  const fare = useMemo(
    () =>
      calculateFareBreakdown(
        selectedCells.map((s) => s.fare),
        service?.isAc ?? false,
      ),
    [selectedCells, service],
  );

  const handleContinue = async () => {
    if (!service || selectedCells.length === 0) {
      setError('Select at least one available seat to continue.');
      return;
    }
    setLocking(true);
    setError(null);
    try {
      const lockRes = await lockSeats(service.id, travelDate, selectedNumbers);
      setBookingDraft({
        service,
        travelDate,
        selectedSeats: selectedCells,
        boardingPoint,
        droppingPoint,
        lockToken: lockRes.lockToken,
        lockExpiresAt: lockRes.expiresAt,
        fare: lockRes.fare,
        passengers: selectedCells.map((c) => ({
          seatNumber: c.seatNumber,
          fullName: '',
          age: 0,
          gender: 'Male',
          mobile: '',
          email: '',
        })),
        contactEmail: '',
        contactPhone: '',
      });
      navigate('/booking/passengers');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not lock seats. Please retry.');
    } finally {
      setLocking(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12">
        <div className="h-8 w-64 bg-slate-200 rounded animate-pulse" />
        <div className="mt-6 h-96 bg-white rounded-2xl border border-[#E2E8F0] animate-pulse" />
      </div>
    );
  }

  if (!service) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16 text-center">
        <h1 className="text-2xl font-bold text-[#101827]">Seat Inventory Unavailable</h1>
        <p className="text-sm text-[#64748B] mt-2">{error}</p>
        <Link
          to="/search"
          className="inline-flex mt-6 px-4 py-2.5 rounded-lg bg-[#101827] text-white text-xs font-semibold"
        >
          Back to Bus Search
        </Link>
      </div>
    );
  }

  const lowerSeats = seats.filter((s) => s.deck === 'lower');
  const upperSeats = seats.filter((s) => s.deck === 'upper');
  const isSleeper = service.layoutType === 'sleeper_2x1';

  const renderDeck = (title: string, deckSeats: SeatCell[]) => {
    const rows = Array.from(new Set(deckSeats.map((s) => s.row))).sort((a, b) => a - b);
    const cols = isSleeper ? [0, 1, 2, 3] : [0, 1, 2, 3, 4];

    return (
      <div className="bg-white rounded-xl border border-[#E2E8F0] p-5">
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#E2E8F0]">
          <h2 className="text-sm font-bold text-[#101827]">{title}</h2>
          <span className="text-[11px] font-mono text-[#64748B]">Front / Driver Side ↑</span>
        </div>

        <div className="space-y-2.5">
          {rows.map((r) => (
            <div
              key={r}
              className={`grid gap-2 ${isSleeper ? 'grid-cols-4' : 'grid-cols-5'}`}
            >
              {cols.map((c) => {
                const cell = deckSeats.find((s) => s.row === r && s.col === c);
                if (!cell) {
                  return <div key={c} aria-hidden="true" className="h-11" />;
                }
                const isSelected = selectedNumbers.includes(cell.seatNumber);
                const disabled = cell.status !== 'available';

                const buttonStyle = isSelected
                  ? 'bg-[#00BFA5] border-[#00796B] text-[#101827] font-bold shadow-sm'
                  : cell.status === 'occupied'
                    ? 'bg-slate-200 border-slate-300 text-slate-500 cursor-not-allowed'
                    : cell.status === 'locked'
                      ? 'bg-amber-100 border-amber-300 text-amber-900 cursor-not-allowed'
                      : 'bg-[#F4F7FA] border-[#CBD5E1] text-[#101827] hover:border-[#00BFA5] hover:bg-white';

                return (
                  <button
                    key={cell.seatNumber}
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleSeat(cell)}
                    aria-pressed={isSelected}
                    aria-label={`Seat ${cell.seatNumber}, ${cell.deck} deck, ₹${cell.fare}, ${
                      isSelected ? 'selected' : cell.status
                    }`}
                    className={`rounded-lg border text-xs font-mono transition-colors flex flex-col items-center justify-center ${
                      isSleeper ? 'h-16' : 'h-12'
                    } ${buttonStyle}`}
                  >
                    <span className="flex items-center gap-0.5">
                      {isSelected && <Check className="w-3 h-3" />}
                      {cell.status === 'locked' && <Lock className="w-2.5 h-2.5" />}
                      <span>{cell.seatNumber}</span>
                    </span>
                    <span className="text-[10px] opacity-80 tabular-nums">
                      {cell.status === 'occupied' ? 'Sold' : `₹${cell.fare}`}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    );
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      {/* Booking Step Indicator */}
      <div className="flex flex-wrap items-center gap-2 text-xs text-[#64748B] mb-6">
        <span className="font-bold text-[#101827]">1. Select Seats</span>
        <span aria-hidden="true">→</span>
        <span>2. Passenger Details</span>
        <span aria-hidden="true">→</span>
        <span>3. Payment</span>
        <span aria-hidden="true">→</span>
        <span>4. E-Ticket</span>
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E2E8F0]">
        <div>
          <p className="text-xs font-semibold text-[#00897B]">
            {service.operatorName} · {service.routeNumber} · {service.busCategory}
          </p>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#101827] mt-1">
            {service.origin.name} → {service.destination.name}
          </h1>
          <p className="text-xs text-[#64748B] mt-1 tabular-nums">
            Travel Date: {travelDate} · Departure {service.departureTime} · Arrival {service.arrivalTime}
          </p>
        </div>

        <div className="text-xs text-[#64748B] flex items-center gap-1.5">
          <Info className="w-4 h-4 text-[#00897B]" />
          <span>Provider: {providerLabel} (Sandbox Inventory)</span>
        </div>
      </div>

      {/* Legend (Color + Text Labels) */}
      <div className="mt-5 flex flex-wrap items-center gap-5 text-xs text-[#64748B]">
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-4 rounded border border-[#CBD5E1] bg-[#F4F7FA]" />
          Available
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-4 rounded border border-[#00796B] bg-[#00BFA5]" />
          Selected
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-4 rounded border border-slate-300 bg-slate-200" />
          Occupied (Sold)
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="w-4 h-4 rounded border border-amber-300 bg-amber-100" />
          Temporarily Locked
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 bg-red-50 border border-red-200 rounded-xl p-4 text-xs text-red-800 flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Interactive Deck(s) */}
        <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-2 gap-6">
          {renderDeck(isSleeper ? 'Lower Deck (Sleeper)' : 'Main Cabin (Seater)', lowerSeats)}
          {upperSeats.length > 0 && renderDeck('Upper Deck (Sleeper)', upperSeats)}
        </div>

        {/* Right: Boarding/Dropping + Dynamic Fare Summary */}
        <aside className="lg:col-span-4 bg-white rounded-2xl border border-[#E2E8F0] p-6 space-y-5 sticky top-20">
          <h2 className="text-base font-bold text-[#101827] pb-3 border-b border-[#E2E8F0]">
            Booking Summary
          </h2>

          <div className="space-y-3">
            <div>
              <label htmlFor="boarding-select" className="block text-xs font-medium text-[#64748B] mb-1">
                Boarding Point
              </label>
              <select
                id="boarding-select"
                value={boardingPoint}
                onChange={(e) => setBoardingPoint(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#101827]"
              >
                {service.boardingPoints.map((bp) => (
                  <option key={bp} value={bp}>
                    {bp}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dropping-select" className="block text-xs font-medium text-[#64748B] mb-1">
                Dropping Point
              </label>
              <select
                id="dropping-select"
                value={droppingPoint}
                onChange={(e) => setDroppingPoint(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-[#E2E8F0] bg-white text-xs font-medium text-[#101827]"
              >
                {service.droppingPoints.map((dp) => (
                  <option key={dp} value={dp}>
                    {dp}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-[#E2E8F0] space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[#64748B]">Selected Seats</span>
              <span className="font-mono font-bold text-[#101827]">
                {selectedNumbers.length > 0 ? selectedNumbers.join(', ') : 'None'}
              </span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-[#64748B]">Base Fare ({selectedNumbers.length})</span>
              <span className="font-mono text-[#101827]">₹{fare.baseFare}</span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-[#64748B]">
                GST ({service.isAc ? '5% AC' : '0% Non-AC'})
              </span>
              <span className="font-mono text-[#101827]">₹{fare.taxAmount}</span>
            </div>
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-[#64748B]">Platform Convenience Fee</span>
              <span className="font-mono text-[#101827]">₹{fare.convenienceFee}</span>
            </div>
            <div className="pt-3 border-t border-[#E2E8F0] flex items-center justify-between text-base font-extrabold text-[#101827] tabular-nums">
              <span>Total Payable</span>
              <span className="font-mono">₹{fare.totalAmount}</span>
            </div>
          </div>

          <button
            type="button"
            disabled={selectedNumbers.length === 0 || locking}
            onClick={handleContinue}
            className="w-full h-11 px-5 rounded-lg bg-[#00BFA5] hover:bg-[#00a891] disabled:bg-slate-200 disabled:text-slate-500 text-[#101827] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>{locking ? 'Locking Seats…' : 'Continue to Passengers'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>

          <p className="text-[11px] text-[#64748B] leading-relaxed">
            Selected seats are locked in PostgreSQL for 10 minutes while you enter passenger details and complete payment.
          </p>
        </aside>
      </div>
    </div>
  );
}
