# Four-Person Dashboard Ownership Plan

Assign one person to own one complete dashboard:

| Person | Dashboard | Route |
| :--- | :--- | :--- |
| Person 1 | Guest | `/guest` |
| Person 2 | Staff / Front Desk | `/staff` |
| Person 3 | Resort Manager | `/manager` |
| Person 4 | Platform Admin | `/admin` |

Each owner is responsible for understanding, testing, and completing their whole dashboard. The repository already has the core capabilities listed as **existing** below. Do not rebuild existing features; verify them and fix only issues found while completing related work. The **next features** are the proposed additions.

## PR and integration rules

- One feature = one branch and one PR. Do not submit a single dashboard-wide PR.
- Each owner opens separate PRs for the proposed features listed under their dashboard.
- Add focused tests for new API behavior, especially role, ownership, resort scope, and invalid state transitions.
- Run `npm test` and `npm run build` before requesting review. A UI-only PR must still run `npm run build`.
- Each PR description must include purpose, scope, screenshots for UI changes, tests/manual checks, and known limitations.
- Do not claim payment-provider functionality: cancellation currently marks payment status as refunded but does not process a real refund.
- Coordinate shared API/type changes before parallel work. Review PRs against the existing dashboard and avoid unrelated changes.

---

## Person 1 — Guest dashboard (`/guest`)

### Existing features to own and verify

- Browse resorts, search availability by dates and guest count, view resort details and room types.
- Create a booking with pricing/add-ons and prevent double-booking.
- View reservations and itinerary details; cancel eligible reservations.
- Submit and track concierge, dining, spa, housekeeping, and maintenance requests.
- See guest-specific dashboard KPIs and reservation/service information.

### Next features — one PR each

1. `feat(guest): add profile settings` — Allow the signed-in guest to update full name and phone. Never allow this form/API to change role, password, or resort assignment. Include authentication, validation, persistence, and focused ownership tests.
2. `feat(guest): edit reservation requests` — Expose editing of special requests on the guest's own confirmed or checked-in reservation. Keep server-side ownership and lifecycle checks authoritative; reject cancelled/completed bookings.
3. `feat(guest): improve service request tracking` — Show each service request's created date, category, priority, booking association, and clear open/in-progress/resolved status. Preserve guest-only data access.
4. `feat(guest): add printable stay itinerary` — Add an accessible print layout containing booking code, resort, dates, guests, room, add-ons, and total. Hide dashboard controls in print output; do not add a PDF dependency.

### Copy/paste assignment

```text
You are Person 1 and own the Guest dashboard (/guest) in D:\resortbooking.

First inspect the current guest pages, APIs, types, and tests. The dashboard already supports resort discovery/availability, booking creation, reservation list/details/cancellation, and guest service requests. Verify these existing flows; do not reimplement them.

Complete the following additional features, each as its own branch and separate PR:
1. feat(guest): add profile settings — update signed-in guest full name and phone only; never allow role, password, or resort assignment changes.
2. feat(guest): edit reservation requests — allow special-request edits only on the guest's own confirmed or checked-in booking.
3. feat(guest): improve service request tracking — show date, category, priority, booking association, and request status.
4. feat(guest): add printable stay itinerary — print booking code, resort, dates, guests, room, add-ons, and total; hide dashboard controls in print.

For each feature, make one focused PR, add relevant tests, enforce server-side authentication/ownership/lifecycle rules, and include screenshots plus test evidence in the PR. Run npm test and npm run build before requesting review. Do not combine features. Cancellation currently changes the payment status to refunded; do not represent it as a real payment-provider refund.
```

---

## Person 2 — Staff / Front-Desk dashboard (`/staff`)

### Existing features to own and verify

- Resort-scoped operations overview and arrivals/in-house/departures booking list.
- Check-in and check-out with booking lifecycle updates and room housekeeping state changes.
- Room housekeeping status matrix.
- Service request/ticket queue and status transitions.
- Staff dashboard operational counts.

### Next features — one PR each

1. `feat(staff): filter front desk bookings` — Add search by booking code/guest and arrival/departure/status filters. Keep resort scope enforced server-side if API changes are needed.
2. `feat(staff): assign and prioritize service tickets` — Add ticket assignee and priority filtering/editing. Keep assignment separate from status transitions and audit assignment changes.
3. `feat(staff): add housekeeping notes and filters` — Surface room notes and add status/floor filters. Prevent invalid room-state changes, including marking occupied rooms available.
4. `feat(staff): validate check-in and checkout actions` — Add clear action confirmation/details and enforce valid resort scope and lifecycle on the server. Check-out must continue to mark the room dirty.

### Copy/paste assignment

```text
You are Person 2 and own the Staff / Front-Desk dashboard (/staff) in D:\resortbooking.

First inspect the current staff page, APIs, models, and tests. The dashboard already supports the operations booking list, check-in/out, room status changes, service tickets, and operational counts. Verify these existing flows; do not reimplement them.

Complete the following additional features, each as its own branch and separate PR:
1. feat(staff): filter front desk bookings — search booking code/guest and filter arrivals, departures, and booking status; preserve server-side resort scope.
2. feat(staff): assign and prioritize service tickets — assign/reassign tickets and filter by assignee, priority, and status; do not silently overwrite assignee when status changes; audit assignments.
3. feat(staff): add housekeeping notes and filters — expose room notes and filter rooms by status/floor; reject invalid room-state transitions.
4. feat(staff): validate check-in and checkout actions — show action details/confirmation and enforce authorization, resort scope, and valid booking lifecycle server-side; checkout marks the room dirty.

For each feature, make one focused PR, add relevant tests, and include screenshots plus test evidence. Run npm test and npm run build before requesting review. Do not combine features or rely on UI-only authorization.
```

---

## Person 3 — Resort Manager dashboard (`/manager`)

### Existing features to own and verify

- Resort-scoped analytics for occupancy, ADR, RevPAR, revenue, room nights, and bookings.
- Revenue breakdown by room category and booking status.
- Room-category base-rate changes and physical room-unit creation.
- Seasonal pricing-rule creation and pause/activate control.

### Next features — one PR each

1. `feat(manager): manage room categories` — Expose room-type creation and editing with validated fields; enforce manager resort scope and avoid destructive deletion of categories used by bookings.
2. `feat(manager): manage room inventory lifecycle` — Edit room number/floor and activate/deactivate units; prevent duplicate numbers and changes that conflict with in-house/future confirmed bookings.
3. `feat(manager): target pricing rules by room type` — Allow rules to apply to all room types or one selected type; validate resort/type relationships and verify pricing behavior.
4. `feat(manager): add date-filtered analytics export` — Add date-range analytics and CSV export matching the visible, resort-scoped report. Define metric date semantics and test boundaries.

### Copy/paste assignment

```text
You are Person 3 and own the Resort Manager dashboard (/manager) in D:\resortbooking.

First inspect the current manager page, analytics/pricing services, APIs, models, and tests. The dashboard already supports analytics, base-rate changes, room-unit creation, and seasonal pricing-rule creation/toggling. Verify these existing flows; do not reimplement them.

Complete the following additional features, each as its own branch and separate PR:
1. feat(manager): manage room categories — create/edit room types with validated name, category, description, capacity, and base rate; enforce manager resort scope; no destructive deletion of referenced categories.
2. feat(manager): manage room inventory lifecycle — edit room number/floor and activate/deactivate units; prevent duplicates and changes that conflict with in-house or future confirmed bookings.
3. feat(manager): target pricing rules by room type — select all types or a specific type; validate the type belongs to the resort and verify only that category receives the targeted rule.
4. feat(manager): add date-filtered analytics export — filter analytics by date and export matching CSV; document metric date semantics and enforce resort scope.

For each feature, make one focused PR and add tests for validation, authorization, resort scope, and relevant business logic. Include screenshots and test evidence. Run npm test and npm run build before requesting review. Do not combine features.
```

---

## Person 4 — Platform Admin dashboard (`/admin`)

### Existing features to own and verify

- Resort onboarding and resort status changes.
- User role and resort assignment.
- Recent global booking ledger.
- Audit log viewer.
- Database connection mode/status and collection telemetry.

### Next features — one PR each

1. `feat(admin): edit resort profiles` — Edit resort profile fields, images, amenities, and check-in/out times with validation, stable slug behavior, and audit entries.
2. `feat(admin): manage user activation` — Add user search and account activation controls using the existing `isActive` capability; inactive accounts must not log in; guard against accidental self-lockout and audit changes.
3. `feat(admin): filter and paginate booking ledger` — Add search and resort/status/date filters with bounded server-side pagination and stable sorting.
4. `feat(admin): search and paginate audit logs` — Add actor/action/entity/date filters and bounded server-side pagination; keep audit records append-only.

### Copy/paste assignment

```text
You are Person 4 and own the Platform Admin dashboard (/admin) in D:\resortbooking.

First inspect the current admin page, APIs, models, and tests. The dashboard already supports resort onboarding/status changes, user role/resort assignment, a recent global booking ledger, audit logs, and database telemetry. Verify these existing flows; do not reimplement them.

Complete the following additional features, each as its own branch and separate PR:
1. feat(admin): edit resort profiles — edit core profile fields, images, amenities, and check-in/out times with validation; preserve slug stability and audit changes.
2. feat(admin): manage user activation — add user search and activation controls; inactive users cannot log in; guard against self-lockout and audit status changes.
3. feat(admin): filter and paginate booking ledger — search booking code and filter by resort, booking/payment status, and date; use bounded server-side pagination and stable sorting.
4. feat(admin): search and paginate audit logs — filter by actor, action, entity, and date; use bounded pagination and keep logs append-only.

For each feature, make one focused PR, enforce admin authorization server-side, add relevant API tests, and include screenshots plus test evidence. Run npm test and npm run build before requesting review. Do not combine features.
```

## Recommended delivery order

The four owners can begin in parallel after agreeing on shared API contracts. Within each dashboard, submit and merge the feature PRs separately. Suggested integration order is Guest → Staff → Manager → Admin, followed by full tests/build and smoke testing with each dashboard's demo account.
