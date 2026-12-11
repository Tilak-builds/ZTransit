import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { db } from './index.ts';
import {
  bookingPassengers,
  bookings,
  bookingSeats,
  cancellationRequests,
  gtfsFeedImports,
  payments,
  savedJourneys,
  users,
} from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, fullName = '') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, fullName })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Unable to synchronize user profile. Please try again.', { cause: error });
  }
}

export async function updateUserProfile(
  uid: string,
  patch: { fullName?: string; phone?: string; preferredState?: string },
) {
  try {
    const result = await db
      .update(users)
      .set({
        ...(patch.fullName !== undefined ? { fullName: patch.fullName } : {}),
        ...(patch.phone !== undefined ? { phone: patch.phone } : {}),
        ...(patch.preferredState !== undefined ? { preferredState: patch.preferredState } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.uid, uid))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Database profile update failed:', error);
    throw new Error('Unable to update profile.', { cause: error });
  }
}

export async function getOccupiedAndLockedSeats(serviceId: string, travelDate: string) {
  try {
    const now = new Date();
    const rows = await db
      .select()
      .from(bookingSeats)
      .where(
        and(
          eq(bookingSeats.serviceId, serviceId),
          eq(bookingSeats.travelDate, travelDate),
        ),
      );

    const occupied: string[] = [];
    const locked: string[] = [];

    for (const row of rows) {
      if (row.status === 'BOOKED') {
        occupied.push(row.seatNumber);
      } else if (row.status === 'LOCKED' && row.lockExpiresAt && row.lockExpiresAt > now) {
        locked.push(row.seatNumber);
      }
    }

    return { occupied, locked };
  } catch (error) {
    console.error('Database seat lookup failed:', error);
    throw new Error('Unable to load seat inventory.', { cause: error });
  }
}

export async function lockSeatsInDb(params: {
  serviceId: string;
  travelDate: string;
  seats: Array<{ seatNumber: string; deck: string; seatType: string; fare: number }>;
  lockToken: string;
  lockMinutes?: number;
}) {
  try {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (params.lockMinutes ?? 10) * 60 * 1000);
    const requestedNumbers = params.seats.map((s) => s.seatNumber);

    const existing = await db
      .select()
      .from(bookingSeats)
      .where(
        and(
          eq(bookingSeats.serviceId, params.serviceId),
          eq(bookingSeats.travelDate, params.travelDate),
          inArray(bookingSeats.seatNumber, requestedNumbers),
        ),
      );

    for (const row of existing) {
      if (row.status === 'BOOKED') {
        return { ok: false as const, conflictSeat: row.seatNumber };
      }
      if (
        row.status === 'LOCKED' &&
        row.lockExpiresAt &&
        row.lockExpiresAt > now &&
        row.lockToken !== params.lockToken
      ) {
        return { ok: false as const, conflictSeat: row.seatNumber };
      }
    }

    await db.insert(bookingSeats).values(
      params.seats.map((s) => ({
        serviceId: params.serviceId,
        travelDate: params.travelDate,
        seatNumber: s.seatNumber,
        deck: s.deck,
        seatType: s.seatType,
        fare: s.fare,
        lockToken: params.lockToken,
        lockExpiresAt: expiresAt,
        status: 'LOCKED',
      })),
    );

    return { ok: true as const, lockToken: params.lockToken, expiresAt: expiresAt.toISOString() };
  } catch (error) {
    console.error('Database seat lock failed:', error);
    throw new Error('Unable to lock seats. Please retry.', { cause: error });
  }
}

export async function createPendingBookingWithOrder(params: {
  pnr: string;
  userId: number | null;
  guestAccessToken: string | null;
  serviceId: string;
  providerName: string;
  operatorName: string;
  serviceNumber: string;
  busName: string;
  busCategory: string;
  journeyType: string;
  originName: string;
  originState: string;
  destinationName: string;
  destinationState: string;
  travelDate: string;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  boardingPoint: string;
  droppingPoint: string;
  contactEmail: string;
  contactPhone: string;
  seats: Array<{ seatNumber: string; deck: string; seatType: string; fare: number }>;
  passengers: Array<{
    seatNumber: string;
    fullName: string;
    age: number;
    gender: string;
    mobile: string;
    email: string;
  }>;
  baseFare: number;
  taxAmount: number;
  totalAmount: number;
  isSandbox: boolean;
  idempotencyKey: string;
  razorpayOrderId: string;
  paymentMode: string;
  paymentMethod: string;
  lockToken?: string;
}) {
  try {
    // Idempotency check
    const existing = await db
      .select()
      .from(bookings)
      .where(eq(bookings.idempotencyKey, params.idempotencyKey))
      .limit(1);

    if (existing.length > 0) {
      const existingPay = await db
        .select()
        .from(payments)
        .where(eq(payments.bookingId, existing[0].id))
        .limit(1);
      return { booking: existing[0], payment: existingPay[0] ?? null, reused: true };
    }

    const [created] = await db
      .insert(bookings)
      .values({
        pnr: params.pnr,
        userId: params.userId,
        guestAccessToken: params.guestAccessToken,
        serviceId: params.serviceId,
        providerName: params.providerName,
        operatorName: params.operatorName,
        serviceNumber: params.serviceNumber,
        busName: params.busName,
        busCategory: params.busCategory,
        journeyType: params.journeyType,
        originName: params.originName,
        originState: params.originState,
        destinationName: params.destinationName,
        destinationState: params.destinationState,
        travelDate: params.travelDate,
        departureTime: params.departureTime,
        arrivalTime: params.arrivalTime,
        durationMinutes: params.durationMinutes,
        boardingPoint: params.boardingPoint,
        droppingPoint: params.droppingPoint,
        contactEmail: params.contactEmail,
        contactPhone: params.contactPhone,
        seatCount: params.seats.length,
        baseFare: params.baseFare,
        taxAmount: params.taxAmount,
        totalAmount: params.totalAmount,
        bookingStatus: 'PENDING_PAYMENT',
        paymentStatus: 'PENDING',
        isSandbox: params.isSandbox,
        idempotencyKey: params.idempotencyKey,
      })
      .returning();

    if (params.passengers.length > 0) {
      await db.insert(bookingPassengers).values(
        params.passengers.map((p) => ({
          bookingId: created.id,
          seatNumber: p.seatNumber,
          fullName: p.fullName,
          age: p.age,
          gender: p.gender,
          mobile: p.mobile,
          email: p.email,
        })),
      );
    }

    const lockExpiry = new Date(Date.now() + 10 * 60 * 1000);
    await db.insert(bookingSeats).values(
      params.seats.map((s) => ({
        bookingId: created.id,
        serviceId: params.serviceId,
        travelDate: params.travelDate,
        seatNumber: s.seatNumber,
        deck: s.deck,
        seatType: s.seatType,
        fare: s.fare,
        lockToken: params.lockToken ?? params.idempotencyKey,
        lockExpiresAt: lockExpiry,
        status: 'LOCKED',
      })),
    );

    const [createdPayment] = await db
      .insert(payments)
      .values({
        bookingId: created.id,
        provider: 'razorpay',
        razorpayOrderId: params.razorpayOrderId,
        amount: params.totalAmount,
        currency: 'INR',
        method: params.paymentMethod,
        status: 'CREATED',
        signatureVerified: false,
        mode: params.paymentMode,
      })
      .returning();

    return { booking: created, payment: createdPayment, reused: false };
  } catch (error) {
    console.error('Database booking creation failed:', error);
    throw new Error('Unable to create booking order. Please try again.', { cause: error });
  }
}

export async function confirmBookingAfterPayment(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  method: string;
}) {
  try {
    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.razorpayOrderId, params.razorpayOrderId))
      .limit(1);

    if (paymentRows.length === 0) {
      return null;
    }

    const paymentRow = paymentRows[0];

    await db
      .update(payments)
      .set({
        razorpayPaymentId: params.razorpayPaymentId,
        method: params.method,
        status: 'VERIFIED',
        signatureVerified: true,
      })
      .where(eq(payments.id, paymentRow.id));

    await db
      .update(bookingSeats)
      .set({ status: 'BOOKED' })
      .where(eq(bookingSeats.bookingId, paymentRow.bookingId));

    const [updatedBooking] = await db
      .update(bookings)
      .set({
        bookingStatus: 'CONFIRMED',
        paymentStatus: 'VERIFIED',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, paymentRow.bookingId))
      .returning();

    return updatedBooking;
  } catch (error) {
    console.error('Database booking confirmation failed:', error);
    throw new Error('Payment received, but booking confirmation failed. Please contact support for reconciliation.', {
      cause: error,
    });
  }
}

export async function getBookingFullByPnr(pnr: string) {
  try {
    const rows = await db.select().from(bookings).where(eq(bookings.pnr, pnr)).limit(1);
    if (rows.length === 0) return null;
    const booking = rows[0];

    const [passengers, bookingPayments, cancellations] = await Promise.all([
      db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, booking.id)),
      db.select().from(payments).where(eq(payments.bookingId, booking.id)),
      db.select().from(cancellationRequests).where(eq(cancellationRequests.bookingId, booking.id)),
    ]);

    return {
      ...booking,
      passengers,
      payments: bookingPayments,
      cancellations,
    };
  } catch (error) {
    console.error('Database booking fetch failed:', error);
    throw new Error('Unable to load booking details.', { cause: error });
  }
}

export async function getBookingsForUserUid(uid: string) {
  try {
    const userRows = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (userRows.length === 0) return [];
    const userBookings = await db
      .select()
      .from(bookings)
      .where(eq(bookings.userId, userRows[0].id))
      .orderBy(desc(bookings.createdAt));

    return Promise.all(
      userBookings.map(async (b) => {
        const [passengers, bookingPayments, cancellations] = await Promise.all([
          db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, b.id)),
          db.select().from(payments).where(eq(payments.bookingId, b.id)),
          db.select().from(cancellationRequests).where(eq(cancellationRequests.bookingId, b.id)),
        ]);
        return { ...b, passengers, payments: bookingPayments, cancellations };
      }),
    );
  } catch (error) {
    console.error('Database user bookings lookup failed:', error);
    throw new Error('Unable to load your bookings.', { cause: error });
  }
}

export async function getBookingsByGuestTokens(pairs: Array<{ pnr: string; token: string }>) {
  try {
    if (pairs.length === 0) return [];
    const pnrs = pairs.map((p) => p.pnr);
    const tokenByPnr = new Map(pairs.map((p) => [p.pnr, p.token]));
    const rows = await db
      .select()
      .from(bookings)
      .where(inArray(bookings.pnr, pnrs))
      .orderBy(desc(bookings.createdAt));

    const authorized = rows.filter(
      (b) => b.guestAccessToken && tokenByPnr.get(b.pnr) === b.guestAccessToken,
    );

    return Promise.all(
      authorized.map(async (b) => {
        const [passengers, bookingPayments, cancellations] = await Promise.all([
          db.select().from(bookingPassengers).where(eq(bookingPassengers.bookingId, b.id)),
          db.select().from(payments).where(eq(payments.bookingId, b.id)),
          db.select().from(cancellationRequests).where(eq(cancellationRequests.bookingId, b.id)),
        ]);
        return { ...b, passengers, payments: bookingPayments, cancellations };
      }),
    );
  } catch (error) {
    console.error('Database guest booking lookup failed:', error);
    throw new Error('Unable to load guest bookings.', { cause: error });
  }
}

export async function cancelBookingInDb(params: {
  bookingId: number;
  userId: number | null;
  reason: string;
  policyTier: string;
  cancellationFee: number;
  refundAmount: number;
  refundReference: string;
}) {
  try {
    const [cancellation] = await db
      .insert(cancellationRequests)
      .values({
        bookingId: params.bookingId,
        userId: params.userId,
        reason: params.reason,
        policyTier: params.policyTier,
        cancellationFee: params.cancellationFee,
        refundAmount: params.refundAmount,
        status: 'REFUND_INITIATED',
        refundReference: params.refundReference,
      })
      .returning();

    await db
      .update(bookingSeats)
      .set({ status: 'RELEASED' })
      .where(eq(bookingSeats.bookingId, params.bookingId));

    await db
      .update(payments)
      .set({ status: 'REFUNDED' })
      .where(eq(payments.bookingId, params.bookingId));

    const [updated] = await db
      .update(bookings)
      .set({
        bookingStatus: 'CANCELLED',
        paymentStatus: 'REFUNDED',
        updatedAt: new Date(),
      })
      .where(eq(bookings.id, params.bookingId))
      .returning();

    return { booking: updated, cancellation };
  } catch (error) {
    console.error('Database cancellation failed:', error);
    throw new Error('Unable to process cancellation request.', { cause: error });
  }
}

export async function getSavedJourneysForUid(uid: string) {
  try {
    return await db
      .select({
        id: savedJourneys.id,
        originName: savedJourneys.originName,
        originState: savedJourneys.originState,
        destinationName: savedJourneys.destinationName,
        destinationState: savedJourneys.destinationState,
        journeyType: savedJourneys.journeyType,
        label: savedJourneys.label,
        createdAt: savedJourneys.createdAt,
      })
      .from(savedJourneys)
      .innerJoin(users, eq(savedJourneys.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(savedJourneys.createdAt));
  } catch (error) {
    console.error('Database saved journeys query failed:', error);
    throw new Error('Unable to load saved journeys.', { cause: error });
  }
}

export async function addSavedJourneyForUser(
  userId: number,
  journey: {
    originName: string;
    originState: string;
    destinationName: string;
    destinationState: string;
    journeyType: string;
    label: string;
  },
) {
  try {
    const [row] = await db
      .insert(savedJourneys)
      .values({ userId, ...journey })
      .returning();
    return row;
  } catch (error) {
    console.error('Database save journey failed:', error);
    throw new Error('Unable to save journey.', { cause: error });
  }
}

export async function deleteSavedJourneyForUser(userId: number, id: number) {
  try {
    await db
      .delete(savedJourneys)
      .where(and(eq(savedJourneys.id, id), eq(savedJourneys.userId, userId)));
  } catch (error) {
    console.error('Database delete saved journey failed:', error);
    throw new Error('Unable to remove saved journey.', { cause: error });
  }
}

export async function upsertGtfsFeedImport(params: {
  feedKey: string;
  agencyName: string;
  stateCode: string;
  cityName: string;
  sourceName: string;
  routesCount: number;
  stopsCount: number;
  tripsCount: number;
  feedStatus: string;
}) {
  try {
    const [row] = await db
      .insert(gtfsFeedImports)
      .values({
        ...params,
        lastSyncedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: gtfsFeedImports.feedKey,
        set: {
          agencyName: params.agencyName,
          routesCount: params.routesCount,
          stopsCount: params.stopsCount,
          tripsCount: params.tripsCount,
          feedStatus: params.feedStatus,
          lastSyncedAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database GTFS feed import log failed:', error);
    throw new Error('Unable to save GTFS feed metadata.', { cause: error });
  }
}

export async function listGtfsFeedImports() {
  try {
    return await db
      .select()
      .from(gtfsFeedImports)
      .where(gt(gtfsFeedImports.id, 0))
      .orderBy(desc(gtfsFeedImports.lastSyncedAt));
  } catch (error) {
    console.error('Database GTFS feed listing failed:', error);
    throw new Error('Unable to list GTFS feeds.', { cause: error });
  }
}
