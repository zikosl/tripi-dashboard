# Booking states & Agency Credit Rules

Customer reservations start in `PENDING_APPROVAL` with an organizer decision window (default `48h`, extendable per booking by the agency or admin via `PATCH /dashboard/bookings/:id/extend`).

- **Validation (`ACCEPT`)**: Moves the booking to `CONFIRMED` and atomically deducts `creditPerValidatedSeat × seatCount` from the agency's `creditBalance` (unless `creditExempt = true`). If the agency is in prepaid mode (`allowNegativeCredit = false`) and lacks credit, new client reservations are blocked and the agency dashboard displays an **Add Credit** alert.
- **Rejection / Expiration**: Moves the booking to `REJECTED` or `EXPIRED` and atomically releases seats back to `Trip.reservedSeats`.
- **Manual Participants**: Agencies can add walk-in/phone participants (`source = MANUAL`) directly per trip without requiring a registered customer email, decrementing seat inventory atomically.
- **Completion**: Only `CONFIRMED` bookings transition to `COMPLETED` once `trip.endAt <= now`.
- Every status transition and deadline extension is recorded in `BookingStatusHistory`.
