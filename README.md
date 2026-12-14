# SkillSwap — Peer-to-Peer Skill-Sharing Marketplace

**Student Roll Number:** `2601040059`

SkillSwap is a full-stack peer-to-peer skill-sharing marketplace powered by an internal credit-based economy, transactional PostgreSQL storage, server-side booking validations, and a verified transaction ledger.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, React Router, TanStack Query, React Hook Form, Zod, Lucide Icons
- **Backend:** Node.js, Express.js, TypeScript (`tsx`), Zod validation, CORS, Express Rate Limit, Centralized Error Handling
- **Database & ORM:** PostgreSQL (Cloud SQL), Drizzle ORM (`drizzle-orm`, `drizzle-kit`, `pg`) with full relational constraints, check constraints, and partial unique indexes
- **Authentication:** Demo member switcher (`DEMO_MODE=true`) for college demonstration + production-ready Firebase Authentication (`firebase` / `firebase-admin`)
- **Testing:** Vitest + Supertest integration suite (30 end-to-end backend scenarios)

---

## Project Structure

```text
├── server.ts                              # Express + Vite full-stack server entrypoint (port 3000)
├── index.html                             # HTML entry point with Google Fonts & SEO meta
├── vitest.config.ts                       # Vitest integration test configuration
├── .env.example                           # Environment variable template (no secrets)
├── src/
│   ├── App.tsx                            # Root router & TanStack Query provider
│   ├── index.css                          # Tailwind v4 & dark-mode theme tokens
│   ├── shared/constants.ts                # Categories, levels, durations, Roll Number
│   ├── db/
│   │   ├── schema.ts                      # Normalized PostgreSQL schema & constraints
│   │   ├── drizzle.config.ts              # Drizzle Kit migration config
│   │   ├── index.ts                       # Lazy pg.Pool Object Method connection pool
│   │   ├── seed.ts                        # Deterministic seed & atomic resetDemoData()
│   │   └── seed-cli.ts                    # Standalone CLI seed script
│   ├── lib/
│   │   ├── api.ts                         # Typed frontend REST API client
│   │   ├── format.ts                      # Local timezone formatting & CSV export
│   │   ├── firebase.ts                    # Client Firebase Auth SDK
│   │   └── firebase-admin.ts              # Backend Firebase ID token verifier
│   ├── middleware/
│   │   └── auth.ts                        # Production Firebase Auth & Demo Mode actor resolver
│   ├── server/
│   │   ├── app.ts                         # Express REST API router, CORS & rate limiting
│   │   ├── errors.ts                      # Typed AppError classes & sanitized error handler
│   │   ├── validation.ts                  # Server-side Zod validation schemas
│   │   └── services/
│   │       ├── wallet.service.ts          # Ledger-derived balance & leaderboard queries
│   │       ├── offers.service.ts          # Marketplace search/filter/sort & mentor offer creation
│   │       └── bookings.service.ts        # 5-check booking engine, refunds, completion & reviews
│   ├── context/MemberContext.tsx          # Active member switching, toasts, dark mode
│   ├── components/
│   │   ├── layout/Navbar.tsx              # Header with 4 nav links, switcher, Reset & Roll Number 2601040059
│   │   ├── marketplace/OfferDetailModal.tsx
│   │   └── ui/{Avatar,Modal,StarRating,ToastContainer}.tsx
│   └── pages/
│       ├── MarketplacePage.tsx            # Module 1: Skill Marketplace & Mentor Leaderboard
│       ├── WalletPage.tsx                 # Module 2: Credit Wallet, Ledger & CSV Export
│       ├── SessionsPage.tsx               # Module 3: My Sessions, Cancellations & Ratings
│       └── MentorDeskPage.tsx             # Module 4: Publish Offers & Incoming Bookings
└── tests/
    └── skillswap.test.ts                  # 30 automated backend tests
```

---

## REST API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Verifies backend health and PostgreSQL connectivity |
| `GET` | `/api/members` | Lists all 5 demo members with ledger-derived balances |
| `GET` | `/api/members/:id` | Returns member profile and wallet summary |
| `GET` | `/api/offers` | Marketplace listing with `search`, `category`, `level`, `sort`, `page`, `limit` |
| `GET` | `/api/offers/:id` | Full offer details, next-7-day slots, and reviews |
| `POST` | `/api/offers` | Creates a new skill offer and validated future slots |
| `GET` | `/api/members/:id/offers` | Lists offers authored by a specific mentor |
| `GET` | `/api/offers/:id/reviews` | Lists saved reviews for an offer |
| `POST` | `/api/bookings` | Atomic 5-check booking engine (row locks + credit deduction) |
| `GET` | `/api/members/:id/bookings` | Lists learner sessions with refund window preview |
| `GET` | `/api/mentor/bookings` | Lists incoming mentor bookings sorted ascending by start time |
| `POST` | `/api/bookings/:id/cancel` | Server-time refund calculation (100% >=2h, 50% floor <2h) + slot reopen |
| `POST` | `/api/bookings/:id/complete` | Marks started session completed + transfers credits to mentor |
| `POST` | `/api/bookings/:id/review` | Submits 1–5 star rating (once per completed booking) + recalculates average |
| `GET` | `/api/wallet/:memberId` | Wallet balance summary and chronological ledger |
| `GET` | `/api/wallet/:memberId/transactions` | Chronological transaction ledger |
| `GET` | `/api/leaderboard` | Mentor leaderboard ranked by completed sessions & ratings |
| `POST` | `/api/demo/reset` | Transactionally restores all 5 demo members, 15 offers, and fresh slots |

---

## Environment Variables

Copy `.env.example` to `.env` and supply your PostgreSQL values:

- `SQL_HOST` — PostgreSQL host or Cloud SQL Unix socket path
- `SQL_USER` — Application read/write database user
- `SQL_PASSWORD` — Application database password
- `SQL_DB_NAME` — PostgreSQL database name
- `SQL_ADMIN_USER` — Admin user for schema migrations (`db:push` / `db:generate`)
- `SQL_ADMIN_PASSWORD` — Admin password for schema migrations
- `PORT` — HTTP port (default `3000`)
- `APP_URL` — Public application origin
- `CORS_ORIGIN` — Optional explicit CORS origin
- `DEMO_MODE` — `true` for college demo member switching; set to `false` in production to enforce Firebase Auth only

---

## Local Development & Scripts

```bash
# Install dependencies
npm install

# Push Drizzle PostgreSQL schema
npm run db:push

# Seed initial demo data (also runs automatically on first API request)
npm run db:seed

# Start full-stack dev server (Express + Vite on http://localhost:3000)
npm run dev

# Run all 30 automated backend integration tests
npm run test

# Type-check & production build
npm run lint
npm run build
npm run start
```

---

## Production Deployment

1. Provision a PostgreSQL instance (Google Cloud SQL, Supabase, or Neon) and set `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, `SQL_DB_NAME`, and `APP_URL`.
2. Run `npm run db:push` against the production database.
3. Build the client bundle with `npm run build`.
4. Start the unified Express server with `npm run start` (`NODE_ENV=production tsx server.ts`), which serves both `/api/*` and the compiled static SPA from `dist/`.
5. For locked-down production deployments outside of the college demonstration, set `DEMO_MODE=false` so unrestricted demo member switching is disabled and all mutations require verified Firebase Authentication ID tokens.
