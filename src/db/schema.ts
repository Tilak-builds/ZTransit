import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  phone: text('phone').notNull().default(''),
  preferredState: text('preferred_state').notNull().default('TN'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const bookings = pgTable(
  'bookings',
  {
    id: serial('id').primaryKey(),
    pnr: text('pnr').notNull().unique(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    guestAccessToken: text('guest_access_token'),
    serviceId: text('service_id').notNull(),
    providerName: text('provider_name').notNull(),
    operatorName: text('operator_name').notNull(),
    serviceNumber: text('service_number').notNull(),
    busName: text('bus_name').notNull(),
    busCategory: text('bus_category').notNull(),
    journeyType: text('journey_type').notNull(), // within_city | intercity | interstate
    originName: text('origin_name').notNull(),
    originState: text('origin_state').notNull(),
    destinationName: text('destination_name').notNull(),
    destinationState: text('destination_state').notNull(),
    travelDate: text('travel_date').notNull(),
    departureTime: text('departure_time').notNull(),
    arrivalTime: text('arrival_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    boardingPoint: text('boarding_point').notNull(),
    droppingPoint: text('dropping_point').notNull(),
    contactEmail: text('contact_email').notNull(),
    contactPhone: text('contact_phone').notNull(),
    seatCount: integer('seat_count').notNull(),
    baseFare: integer('base_fare').notNull(),
    taxAmount: integer('tax_amount').notNull(),
    totalAmount: integer('total_amount').notNull(),
    bookingStatus: text('booking_status').notNull().default('PENDING_PAYMENT'), // PENDING_PAYMENT | CONFIRMED | CANCELLED | FAILED
    paymentStatus: text('payment_status').notNull().default('PENDING'), // PENDING | VERIFIED | FAILED | REFUNDED
    isSandbox: boolean('is_sandbox').notNull().default(true),
    idempotencyKey: text('idempotency_key').notNull().unique(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_bookings_user_id').on(table.userId),
    index('idx_bookings_service_date').on(table.serviceId, table.travelDate),
  ],
);

export const bookingPassengers = pgTable(
  'booking_passengers',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    seatNumber: text('seat_number').notNull(),
    fullName: text('full_name').notNull(),
    age: integer('age').notNull(),
    gender: text('gender').notNull(),
    mobile: text('mobile').notNull(),
    email: text('email').notNull(),
  },
  (table) => [index('idx_passengers_booking_id').on(table.bookingId)],
);

export const bookingSeats = pgTable(
  'booking_seats',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id').references(() => bookings.id, { onDelete: 'cascade' }),
    serviceId: text('service_id').notNull(),
    travelDate: text('travel_date').notNull(),
    seatNumber: text('seat_number').notNull(),
    deck: text('deck').notNull().default('lower'),
    seatType: text('seat_type').notNull().default('seater'),
    fare: integer('fare').notNull(),
    lockToken: text('lock_token'),
    lockExpiresAt: timestamp('lock_expires_at'),
    status: text('status').notNull().default('LOCKED'), // LOCKED | BOOKED | RELEASED
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_booking_seats_service_date').on(table.serviceId, table.travelDate),
    index('idx_booking_seats_booking_id').on(table.bookingId),
  ],
);

export const payments = pgTable(
  'payments',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    provider: text('provider').notNull().default('razorpay'),
    razorpayOrderId: text('razorpay_order_id').notNull(),
    razorpayPaymentId: text('razorpay_payment_id'),
    amount: integer('amount').notNull(),
    currency: text('currency').notNull().default('INR'),
    method: text('method').notNull().default('upi'),
    status: text('status').notNull().default('CREATED'), // CREATED | VERIFIED | FAILED | REFUNDED
    signatureVerified: boolean('signature_verified').notNull().default(false),
    mode: text('mode').notNull().default('sandbox'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('idx_payments_booking_id').on(table.bookingId),
    uniqueIndex('idx_payments_order_id').on(table.razorpayOrderId),
  ],
);

export const cancellationRequests = pgTable(
  'cancellation_requests',
  {
    id: serial('id').primaryKey(),
    bookingId: integer('booking_id')
      .references(() => bookings.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason').notNull(),
    policyTier: text('policy_tier').notNull(),
    cancellationFee: integer('cancellation_fee').notNull(),
    refundAmount: integer('refund_amount').notNull(),
    status: text('status').notNull().default('REFUND_INITIATED'), // REQUESTED | REFUND_INITIATED | REFUNDED | REJECTED
    refundReference: text('refund_reference').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_cancellations_booking_id').on(table.bookingId)],
);

export const savedJourneys = pgTable(
  'saved_journeys',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    originName: text('origin_name').notNull(),
    originState: text('origin_state').notNull(),
    destinationName: text('destination_name').notNull(),
    destinationState: text('destination_state').notNull(),
    journeyType: text('journey_type').notNull(),
    label: text('label').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [index('idx_saved_journeys_user_id').on(table.userId)],
);

export const gtfsFeedImports = pgTable('gtfs_feed_imports', {
  id: serial('id').primaryKey(),
  feedKey: text('feed_key').notNull().unique(),
  agencyName: text('agency_name').notNull(),
  stateCode: text('state_code').notNull(),
  cityName: text('city_name').notNull(),
  sourceName: text('source_name').notNull(),
  routesCount: integer('routes_count').notNull().default(0),
  stopsCount: integer('stops_count').notNull().default(0),
  tripsCount: integer('trips_count').notNull().default(0),
  feedStatus: text('feed_status').notNull().default('ACTIVE'),
  lastSyncedAt: timestamp('last_synced_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  bookings: many(bookings),
  savedJourneys: many(savedJourneys),
}));

export const bookingsRelations = relations(bookings, ({ one, many }) => ({
  user: one(users, {
    fields: [bookings.userId],
    references: [users.id],
  }),
  passengers: many(bookingPassengers),
  seats: many(bookingSeats),
  payments: many(payments),
  cancellations: many(cancellationRequests),
}));

export const bookingPassengersRelations = relations(bookingPassengers, ({ one }) => ({
  booking: one(bookings, {
    fields: [bookingPassengers.bookingId],
    references: [bookings.id],
  }),
}));

export const bookingSeatsRelations = relations(bookingSeats, ({ one }) => ({
  booking: one(bookings, {
    fields: [bookingSeats.bookingId],
    references: [bookings.id],
  }),
}));

export const paymentsRelations = relations(payments, ({ one }) => ({
  booking: one(bookings, {
    fields: [payments.bookingId],
    references: [bookings.id],
  }),
}));

export const cancellationRequestsRelations = relations(cancellationRequests, ({ one }) => ({
  booking: one(bookings, {
    fields: [cancellationRequests.bookingId],
    references: [bookings.id],
  }),
}));
