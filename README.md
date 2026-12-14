# Aurelia Resorts — Multi-Dashboard Resort Booking Platform

A full-stack luxury resort booking and hospitality operations platform built with **React + TypeScript + Tailwind CSS**, **Node.js + Express + Mongoose**, and **MongoDB Atlas**.

See [docs/EXECUTION_PLAN_PHASES.md](./docs/EXECUTION_PLAN_PHASES.md) for the complete execution plan and phase-by-phase breakdown.
See [docs/IMPLEMENTATION_PLAN_4_MEMBERS.md](./docs/IMPLEMENTATION_PLAN_4_MEMBERS.md) for the next dashboard-by-dashboard, four-member feature/PR plan.
For the current **one person per dashboard** copy/paste assignments, see [docs/DASHBOARD_OWNERSHIP_PLAN.md](./docs/DASHBOARD_OWNERSHIP_PLAN.md).

---

## 4 Role-Based Dashboards

1. **Guest Portal (`/guest`)** — Explore resorts, check live availability, book villas/suites with curated add-ons, cancel stays, and submit concierge/housekeeping requests.
2. **Staff Front-Desk Operations (`/staff`)** — Manage arrivals & departures, 1-click check-in/check-out, live room housekeeping matrix (`available`, `occupied`, `dirty`, `cleaning`, `maintenance`), and guest service ticket resolution.
3. **Resort Manager Analytics (`/manager`)** — Live MongoDB Aggregation Pipeline KPIs (**Occupancy %**, **ADR**, **RevPAR**, **Total Revenue**), revenue by room category, base rate controls, physical unit additions, and seasonal pricing rules.
4. **Super-Admin Governance (`/admin`)** — Multi-resort onboarding, property status toggles, user RBAC role & resort assignment, global revenue ledger, audit trail, and MongoDB Atlas collection telemetry.

---

## MongoDB Atlas Setup

1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. In **Database Access**, create a database user (read/write).
3. In **Network Access**, allow your current IP address (or `0.0.0.0/0` for development).
4. Copy your SRV connection string and paste it into `server/.env`:

```env
PORT=5000
CLIENT_URL=http://localhost:5173
JWT_SECRET=your-strong-random-secret
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster-host>.mongodb.net/resortbooking?retryWrites=true&w=majority&appName=ResortBooking
DEMO_IN_MEMORY=false
```

5. Install dependencies, seed sample resorts & users, and start both servers:

```bash
npm run install:all
npm run seed
npm run dev
```

### Instant Local Preview (Optional Without Atlas URI)
If you want to preview all 4 dashboards immediately before configuring your MongoDB Atlas URI, run:

```bash
npm run dev:demo
```

This launches an ephemeral in-memory MongoDB server and auto-seeds all 3 resorts, 12 rooms, pricing rules, bookings, and demo accounts.

---

## Demo Accounts (Password: `Password123!`)

| Role | Email | Dashboard Route |
| :--- | :--- | :--- |
| Guest | `guest@aurelia.com` | `/guest` |
| Front-Desk Staff | `staff@aurelia.com` | `/staff` |
| Resort Manager | `manager@aurelia.com` | `/manager` |
| Super Admin | `admin@aurelia.com` | `/admin` |

---

## Verification Commands

```bash
npm test    # Run Vitest + Supertest API, RBAC & double-booking tests
npm run build   # TypeScript check + production build for server & client
```
