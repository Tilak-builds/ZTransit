import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, logOut, signInWithGoogle } from '../lib/firebase.ts';
import type { BusService, FareBreakdown, PassengerInput, SeatCell } from '../models/transit.ts';

export interface BookingDraft {
  service: BusService;
  travelDate: string;
  selectedSeats: SeatCell[];
  boardingPoint: string;
  droppingPoint: string;
  lockToken?: string;
  lockExpiresAt?: string;
  fare: FareBreakdown;
  passengers: PassengerInput[];
  contactEmail: string;
  contactPhone: string;
}

interface AppContextValue {
  user: User | null;
  authLoading: boolean;
  authError: string | null;
  signIn: () => Promise<void>;
  signOutUser: () => Promise<void>;
  bookingDraft: BookingDraft | null;
  setBookingDraft: React.Dispatch<React.SetStateAction<BookingDraft | null>>;
  clearBookingDraft: () => void;
}

const DRAFT_KEY = 'ztransit_booking_draft_v1';

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [bookingDraft, setBookingDraftState] = useState<BookingDraft | null>(() => {
    try {
      const saved = sessionStorage.getItem(DRAFT_KEY);
      return saved ? (JSON.parse(saved) as BookingDraft) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthLoading(false);
    });
    return () => unsub();
  }, []);

  const setBookingDraft: React.Dispatch<React.SetStateAction<BookingDraft | null>> = (next) => {
    setBookingDraftState((prev) => {
      const resolved = typeof next === 'function' ? next(prev) : next;
      try {
        if (resolved) {
          sessionStorage.setItem(DRAFT_KEY, JSON.stringify(resolved));
        } else {
          sessionStorage.removeItem(DRAFT_KEY);
        }
      } catch {
        // Ignore storage quota issues
      }
      return resolved;
    });
  };

  const clearBookingDraft = () => setBookingDraft(null);

  const signIn = async () => {
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      setAuthError(msg);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    await logOut();
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        authError,
        signIn,
        signOutUser,
        bookingDraft,
        setBookingDraft,
        clearBookingDraft,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used inside AppProvider');
  }
  return ctx;
}
