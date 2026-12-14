# Four-Member Dashboard Implementation Plan

> **Updated ownership model:** The current assignment model is one person per dashboard. Use [DASHBOARD_OWNERSHIP_PLAN.md](./DASHBOARD_OWNERSHIP_PLAN.md) for the copy/paste briefs. The per-feature rotation later in this document is the previous model and is superseded.

This plan is for the next implementation cycle. The existing core platform is already in place; see [EXECUTION_PLAN_PHASES.md](./EXECUTION_PLAN_PHASES.md) for completed foundation work.

## Current baseline

The repository already includes:

- **Guest:** resort discovery and availability, booking creation, reservation list/cancellation, and service requests.
- **Staff:** arrivals/in-house/departures list, check-in/out, room housekeeping status changes, and service-ticket status changes.
- **Manager:** occupancy/revenue KPIs, room-category revenue, base-rate changes, room-unit creation, and seasonal pricing rules.
- **Admin:** resort onboarding/status changes, user role/resort assignment, recent bookings ledger, audit logs, and database telemetry.

These are not new assignments below. The proposed PRs fill gaps around editing, filtering, operational control, and reporting. In particular, cancellation currently marks a booking payment as refunded; it is not a payment-provider integration or proof of a processed monetary refund.

## Team and PR rules

Use the same four owners for each dashboard wave:

| Owner | Responsibility |
| :--- | :--- |
| Member 1 | Own the first feature/PR listed under each dashboard |
| Member 2 | Own the second feature/PR listed under each dashboard |
| Member 3 | Own the third feature/PR listed under each dashboard |
| Member 4 | Own the fourth feature/PR listed under each dashboard |

- Each assignment below is **one feature and one pull request**. Do not combine adjacent assignments into a dashboard-wide PR.
- Work one dashboard wave at a time in the order below. Within a wave, the four PRs can be developed in parallel after agreeing on any shared API/type changes.
- Branch each feature from the current integration branch; keep the PR focused and rebase/update before merge.
- PR description must include: user story, scope, API/schema changes (if any), screenshots for UI changes, test evidence, and known limitations.
- For API changes, add or extend focused Vitest/Supertest tests, including role/ownership validation where relevant. Run `npm test` and `npm run build` before merge.
- For UI-only work, validate loading, empty, error, and success states; run `npm run build`. Avoid editing the same dashboard component in parallel without coordinating or splitting shared components first.
- Merge one PR at a time if multiple PRs modify the same route, dashboard page, or shared type.

---

## Wave 1 — Guest dashboard (`/guest`)

**Existing foundation:** booking history, cancellation, reservation details, and service request submission/tracking.

| Owner | Feature and PR title | Scope | Acceptance criteria |
| :--- | :--- | :--- | :--- |
| Member 1 | **Guest profile settings** — `feat(guest): add profile settings` | Add an authenticated profile update endpoint for full name and phone, then a guest settings form. Reuse the existing `/auth/me` identity flow and never accept role, password hash, or resort assignment from this form. | Saved fields persist and appear after refresh; invalid input is rejected; a guest cannot update another user's profile; add API tests and UI validation/error states. |
| Member 2 | **Reservation request editing** — `feat(guest): edit reservation requests` | Expose the existing special-request update capability in the reservation card. Permit edits only while the booking is confirmed or checked in, matching server-side lifecycle rules. | Guest can save and see updated notes; completed/cancelled reservations cannot be edited; server ownership checks are tested; show save and failure feedback. |
| Member 3 | **Service-request history and status detail** — `feat(guest): improve service request tracking` | Improve the guest's ticket list with created date, category, priority, and a clear open → in-progress → resolved presentation. Keep request creation behavior unchanged. | Requests are clearly associated with the selected booking; status/date are visible; empty and loading states are handled; guests cannot see another guest's tickets. |
| Member 4 | **Printable stay itinerary** — `feat(guest): add printable stay itinerary` | Add an accessible print-friendly itinerary for an individual reservation using data already returned to the guest. Do not introduce a PDF dependency or claim payment/refund processing. | Itinerary includes booking code, resort, dates, guests, room, add-ons, and total; print layout omits dashboard controls; works for the signed-in guest's own reservation only. |

**Wave exit check:** Test the booking ownership/lifecycle boundaries and confirm existing booking and service-request flows still work.

---

## Wave 2 — Staff dashboard (`/staff`)

**Existing foundation:** basic booking queue, check-in/out actions, room-status matrix, and ticket-status transitions.

| Owner | Feature and PR title | Scope | Acceptance criteria |
| :--- | :--- | :--- | :--- |
| Member 1 | **Searchable, date-aware front-desk queue** — `feat(staff): filter front desk bookings` | Add search by booking code/guest and arrival/departure/status filters. If server-side filtering or pagination is needed, keep resort scoping on the server and return stable results. | Filters combine correctly, can be cleared, and preserve the selected resort; empty results are clear; add API tests for filters and resort scope if the API changes. |
| Member 2 | **Ticket assignment and queue triage** — `feat(staff): assign and prioritize service tickets` | Add assignee and priority filtering/editing. Keep assignment separate from status transitions so changing status does not silently replace an intentional assignee. | Staff can assign/reassign tickets and filter by status, priority, and assignee; only authorized operations users can mutate; assignment is visible after refresh; audit changes. |
| Member 3 | **Housekeeping notes and room filters** — `feat(staff): add housekeeping notes and filters` | Surface the room notes field already accepted by the API and add status/floor filters to the matrix. | Notes can be saved and reopened; status/floor filters combine and reset; occupied rooms cannot be incorrectly marked available by an invalid workflow; API validation is tested if changed. |
| Member 4 | **Check-in/out operational safeguards** — `feat(staff): validate check-in and checkout actions` | Add clear action confirmation/details and enforce valid booking/resort scope and lifecycle constraints in the API. Confirm check-out still marks the room dirty. | Invalid or cross-resort actions are rejected; successful transitions update timestamps and room status; duplicate transitions return a useful error; tests cover allowed and rejected cases. |

**Wave exit check:** Confirm the room and booking state remain consistent after check-in/out and housekeeping changes.

---

## Wave 3 — Manager dashboard (`/manager`)

**Existing foundation:** analytics, base-rate adjustment, room-unit creation, and creation/toggling of seasonal pricing rules. The API can create room types, but the dashboard does not expose that workflow.

| Owner | Feature and PR title | Scope | Acceptance criteria |
| :--- | :--- | :--- | :--- |
| Member 1 | **Room-category management** — `feat(manager): manage room categories` | Add room-type creation and editing UI, backed by validated manager endpoints. Include name, category, description, capacity, and base rate; avoid destructive deletion of categories referenced by bookings. | A manager can create and edit a category within their authorized resort; invalid values are rejected; inventory and public availability reflect changes; add RBAC and validation tests. |
| Member 2 | **Room-unit lifecycle management** — `feat(manager): manage room inventory lifecycle` | Add controls for editing room number/floor and activating/deactivating a unit, using the existing `isActive` field. Prevent deactivation or reassignment that conflicts with an in-house or future confirmed booking. | Duplicate room numbers are rejected; active status affects availability and analytics; booked units cannot be made unavailable in a way that breaks a stay; test edge cases. |
| Member 3 | **Targeted pricing-rule management** — `feat(manager): target pricing rules by room type` | Let managers select all categories or one room type when creating a rule; improve rule validation and provide safe edit/pause behavior. Add server checks that referenced resort/category relationships are valid. | Rule dates and adjustments validate; targeted rules affect only the selected category; a rule from another resort cannot be attached; add pricing behavior and authorization tests. |
| Member 4 | **Date-range analytics and export** — `feat(manager): add date-filtered analytics export` | Add date range controls for relevant analytics and export the same scoped report as CSV. Define metric semantics for the selected range and enforce manager resort scope server-side. | KPIs and category breakdown respond to date range; CSV matches visible data and handles empty results; malformed ranges are rejected; tests verify date boundaries and resort scoping. |

**Wave exit check:** Verify pricing changes are reflected in availability/booking quotes and analytics obey manager resort assignment.

---

## Wave 4 — Admin dashboard (`/admin`)

**Existing foundation:** resort creation/status updates, user role/resort assignment, a recent-bookings list, audit history, and database telemetry. The API already accepts `isActive` in user role updates, but the UI does not expose account activation.

| Owner | Feature and PR title | Scope | Acceptance criteria |
| :--- | :--- | :--- | :--- |
| Member 1 | **Resort profile editing** — `feat(admin): edit resort profiles` | Add a validated resort update endpoint and UI for core profile fields, images, amenities, and check-in/out times. Keep status control and slug stability explicit. | Admin can edit and refresh resort details; malformed image URLs/times are rejected; public resort pages show the update; changes are audited and covered by API tests. |
| Member 2 | **User lifecycle and account search** — `feat(admin): manage user activation` | Add user search/filtering and an activation control using the existing `isActive` model/API capability. Preserve role and resort assignment behavior. | Admin can find and activate/deactivate accounts; inactive users cannot log in; admins cannot accidentally remove their own access without a safe guard; audit and RBAC tests cover changes. |
| Member 3 | **Global ledger filters and pagination** — `feat(admin): filter and paginate booking ledger` | Add search and filters for booking code, resort, booking/payment status, and date range. Replace the fixed recent-50 list with bounded server-side pagination. | Filters combine, pagination is stable, and the total/result count is clear; invalid page/filter values are handled; tests confirm cross-resort admin results and pagination boundaries. |
| Member 4 | **Audit-log search and pagination** — `feat(admin): search and paginate audit logs` | Add actor/action/entity/date filters and bounded server-side pagination to the existing audit viewer. Keep audit records append-only. | Filters return correct logs, pagination avoids unbounded reads, and empty results are handled; tests verify filter combinations and that normal admin flows still record audit entries. |

**Wave exit check:** Confirm admin-only access, audit coverage for governance mutations, and useful error/empty states across all admin tabs.

---

## Suggested merge order and integration

1. Complete and integrate all four Guest PRs.
2. Complete and integrate all four Staff PRs.
3. Complete and integrate all four Manager PRs.
4. Complete and integrate all four Admin PRs.
5. Run the full API suite and production build from the repository root; smoke-test each dashboard with its matching demo account.

The four PRs in a wave are separate deliverables and may be worked on in parallel. The wave order is an integration recommendation, not a requirement that every PR in a dashboard depend on the others. If a PR needs a shared API/type change, document the contract in its description and coordinate it before parallel implementation.

## Definition of done for every feature PR

- Implements only the named feature and its directly required API/UI/test/documentation changes.
- Enforces authentication, role, ownership, and resort scope on the server; hiding a UI control is not authorization.
- Handles loading, validation, empty, success, and error states appropriate to the feature.
- Adds focused regression tests for new behavior and critical boundaries.
- Passes `npm test` and `npm run build`, or clearly identifies a pre-existing/environment-specific blocker.
- Includes screenshots for visual changes and a concise manual test checklist in the PR.

---

## Copy/paste assignments by member

Each prompt below is a separate assignment. Give each prompt to its assigned member individually. Complete the dashboards in order; do not bundle multiple prompts into one PR.

### Member 1

#### 1. Guest dashboard — Guest profile settings

```text
In D:\resortbooking, implement only the Guest profile settings feature for /guest.

Add an authenticated API endpoint to update the signed-in user's fullName and phone, plus a guest-facing settings form. Inspect the existing auth flow and follow its patterns. Never allow this form/API to change role, passwordHash, or assignedResortId. Enforce ownership on the server.

Acceptance: valid profile changes persist and appear after refresh; invalid values are rejected; one user cannot update another user's profile; UI shows loading/success/error feedback. Add focused API tests.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(guest): add profile settings. Include a summary, test results, and UI screenshots in the PR. Do not combine other features.
```

#### 2. Staff dashboard — Searchable front-desk queue

```text
In D:\resortbooking, implement only search and filters for the /staff front-desk booking queue.

Add search by booking code or guest and filters for arrival/departure date and booking status. Keep selected resort filtering secure and enforced server-side if API changes are needed. Follow existing API and UI patterns.

Acceptance: filters combine, can be cleared, and preserve the selected resort; empty results are clear; server-side resort scoping is tested if the API changes.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(staff): filter front desk bookings. Include a summary, test results, and UI screenshots. Do not bundle ticket, room, or check-in changes.
```

#### 3. Manager dashboard — Room-category management

```text
In D:\resortbooking, implement only room-category management in /manager.

Expose room-type creation and editing in the manager UI, using validated API endpoints. Include name, category, description, capacity, and base rate. Enforce manager resort scope server-side. Do not add destructive deletion of categories that may be referenced by bookings.

Acceptance: an authorized manager can create/edit a category only in their scope; invalid values are rejected; updated inventory appears in manager and public availability views; focused validation and authorization tests are added.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(manager): manage room categories. Include summary, tests, and UI screenshots. Do not combine inventory lifecycle or pricing-rule work.
```

#### 4. Admin dashboard — Resort profile editing

```text
In D:\resortbooking, implement only resort profile editing in /admin.

Add a validated admin API update and UI for core resort profile fields, images, amenities, and check-in/check-out times. Keep resort status controls separate, preserve slug stability, and audit profile changes.

Acceptance: admin edits persist and appear on public resort pages; invalid image URLs/times are rejected; non-admin access is denied; audit entry and focused API tests are present.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(admin): edit resort profiles. Include summary, test results, and screenshots. Do not combine user, ledger, or audit-log features.
```

### Member 2

#### 1. Guest dashboard — Reservation request editing

```text
In D:\resortbooking, implement only editing of a guest's special requests from their reservation card in /guest.

Inspect the existing PATCH /bookings/:id behavior and expose it in the UI. Allow changes only for the signed-in guest's confirmed or checked-in booking; completed and cancelled bookings must remain non-editable. Keep server-side ownership and lifecycle checks authoritative.

Acceptance: edits save and display after refresh; unauthorized and invalid lifecycle updates are rejected; UI provides save/error feedback; focused API tests cover ownership and statuses.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(guest): edit reservation requests. Include summary, test results, and UI screenshots. Do not combine profile or itinerary work.
```

#### 2. Staff dashboard — Ticket assignment and triage

```text
In D:\resortbooking, implement only service-ticket assignment and queue triage in /staff.

Add assignee and priority filtering/editing. Inspect the existing ServiceRequest model and APIs; preserve existing ticket status behavior. Changing status must not silently overwrite an intentional assignee. Enforce staff/manager/admin permissions and resort scope server-side, and audit assignment changes.

Acceptance: authorized operations users can assign/reassign and filter tickets; assignment remains visible after refresh; unauthorized or cross-resort changes are rejected; focused tests cover the API behavior.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(staff): assign and prioritize service tickets. Include summary, tests, and screenshots. Do not combine room or booking queue changes.
```

#### 3. Manager dashboard — Room-unit lifecycle

```text
In D:\resortbooking, implement only room-unit lifecycle management in /manager.

Add controls and validated API support for editing a room number/floor and activating/deactivating units using the existing isActive field. Enforce manager resort scope. Prevent duplicate room numbers and prevent changes that conflict with an in-house or future confirmed booking.

Acceptance: active status affects availability and analytics; conflicts and duplicate numbers are rejected; current stays remain valid; focused API tests cover authorization and edge cases.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(manager): manage room inventory lifecycle. Include summary, test results, and screenshots. Do not combine room-category or pricing work.
```

#### 4. Admin dashboard — User lifecycle and account search

```text
In D:\resortbooking, implement only user search and account activation controls in /admin.

The user role update API already accepts isActive but the UI does not expose it. Add user search/filtering and an activation control while preserving existing role and resort assignment behavior. Ensure inactive users cannot log in. Add a safe guard against an admin accidentally removing their own access, and audit account status changes.

Acceptance: admin can find and activate/deactivate accounts; inactive login is denied; self-lockout guard works; non-admin access is denied; focused tests cover auth and audit behavior.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(admin): manage user activation. Include summary, test results, and screenshots. Do not combine resort, ledger, or audit-log work.
```

### Member 3

#### 1. Guest dashboard — Service-request history

```text
In D:\resortbooking, implement only improved service-request tracking in /guest.

Improve the guest ticket list to show created date, category, priority, booking association, and a clear open → in-progress → resolved status. Keep request creation behavior unchanged and preserve the existing server-side guest ownership filter.

Acceptance: ticket details and status are readable; loading and empty states are handled; guests cannot view another guest's tickets; add focused tests if API behavior changes.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(guest): improve service request tracking. Include summary, tests, and UI screenshots. Do not combine profile, reservation edit, or itinerary work.
```

#### 2. Staff dashboard — Housekeeping notes and filters

```text
In D:\resortbooking, implement only housekeeping notes and room filters in /staff.

Surface the notes field already accepted by the room-status API, and add filters by housekeeping status and floor. Keep the existing room-status matrix and selected resort behavior. Enforce valid status transitions server-side; occupied rooms must not be incorrectly marked available.

Acceptance: notes save and persist after refresh; status and floor filters combine and reset; invalid room-state changes are rejected; add focused API tests if transition rules change.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(staff): add housekeeping notes and filters. Include summary, tests, and screenshots. Do not combine ticket assignment or check-in/out changes.
```

#### 3. Manager dashboard — Targeted pricing rules

```text
In D:\resortbooking, implement only targeting seasonal pricing rules to a room type in /manager.

Allow a manager to choose all room types or one room type when creating a pricing rule. Add server validation that the selected room type belongs to the selected resort, validate date/adjustment inputs, and ensure the pricing service applies targeted rules only to that room type. Keep pause/toggle behavior safe.

Acceptance: targeted rules affect only the intended category; cross-resort references and invalid dates are rejected; add focused pricing and authorization tests.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(manager): target pricing rules by room type. Include summary, tests, and screenshots. Do not combine inventory or analytics work.
```

#### 4. Admin dashboard — Global ledger filters and pagination

```text
In D:\resortbooking, implement only filters and bounded pagination for the /admin global booking ledger.

Add search by booking code and filters for resort, booking/payment status, and date range. Replace the fixed recent-50 query with validated server-side pagination and stable sorting. Enforce admin-only access.

Acceptance: filters combine; page size is bounded; counts and navigation are clear; invalid filter/page values are handled; tests cover pagination boundaries and cross-resort admin results.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(admin): filter and paginate booking ledger. Include summary, tests, and screenshots. Do not combine user or audit-log features.
```

### Member 4

#### 1. Guest dashboard — Printable stay itinerary

```text
In D:\resortbooking, implement only a print-friendly itinerary for a guest reservation in /guest.

Use the existing booking details and add an accessible print action/layout. Include booking code, resort, dates, guests, room, add-ons, and total. Hide dashboard controls in print output. Do not add a PDF dependency and do not claim a payment provider processed a refund.

Acceptance: itinerary prints legibly with all required booking details; it works only with reservations visible to the signed-in guest; screen-reader labels and focused manual/UI checks are included.

Run npm run build and any relevant tests. Make one focused branch and open a separate PR titled: feat(guest): add printable stay itinerary. Include summary, validation notes, and screenshots. Do not combine other guest features.
```

#### 2. Staff dashboard — Check-in/out safeguards

```text
In D:\resortbooking, implement only operational safeguards for check-in and check-out in /staff.

Add clear confirmation/details before actions and strengthen server checks for valid booking scope, resort assignment, and lifecycle. Preserve successful check-out behavior that marks the room dirty. Do not rely on UI-only restrictions for authorization.

Acceptance: invalid, duplicate, or cross-resort actions are rejected with useful errors; successful actions update timestamps and room state; focused tests cover allowed and rejected transitions.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(staff): validate check-in and checkout actions. Include summary, tests, and screenshots. Do not bundle queue filtering or housekeeping work.
```

#### 3. Manager dashboard — Date-range analytics and export

```text
In D:\resortbooking, implement only date-filtered analytics and CSV export in /manager.

Add date-range controls and a CSV export of the same scoped data shown in the report. Define and document how each metric uses the selected range. Enforce manager resort scope on the server and validate date inputs.

Acceptance: KPIs and category breakdown respond to date range; CSV matches visible data and handles empty results; malformed ranges are rejected; tests verify date boundaries and resort scoping.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(manager): add date-filtered analytics export. Include summary, tests, and screenshots/sample export. Do not combine pricing or inventory work.
```

#### 4. Admin dashboard — Audit-log search and pagination

```text
In D:\resortbooking, implement only search and bounded pagination for the /admin audit log viewer.

Add filters for actor, action, entity, and date range, with server-side pagination and stable sorting. Keep audit records append-only and enforce admin-only access.

Acceptance: filters combine correctly; reads are bounded; empty results and pagination are clear; tests cover filter combinations and confirm normal admin mutations still create audit entries.

Run npm test and npm run build. Make one focused branch and open a separate PR titled: feat(admin): search and paginate audit logs. Include summary, tests, and screenshots. Do not combine user or booking-ledger features.
```
