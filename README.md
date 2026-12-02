# Tensae

Internal operations desk for a three-founder company. Bank and mobile-money transfers are pushed in by a companion app. People only enrich them: category, notes, and evidence. Tasks, document review, the calendar, and weekly minutes sit on the same ledger.

## Layout

- `apps/api` — Express, TypeScript, Prisma, PostgreSQL, MinIO-compatible object storage, Nodemailer
- `apps/web` — Next.js, TypeScript, Tailwind
- `packages/shared` — Zod contracts shared by both apps

## Run

1. Start Postgres and MinIO:

```bash
docker compose up -d
```

2. Install and prepare the database. Copy `.env.example` into `apps/api/.env`. For a machine without MinIO, set `STORAGE_DRIVER=local`.

```bash
npm install
npm run db:push -w @tensae/api
npm run db:seed -w @tensae/api
```

3. Copy the web line into `apps/web/.env.local`:

```
NEXT_PUBLIC_API_URL=http://localhost:4000
```

4. Start both apps:

```bash
npm run dev
```

The desk is at http://localhost:3000. The API is at http://localhost:4000.

Seeded sign-in (password is `SEED_PASSWORD`):

- finance@tensae.internal
- operations@tensae.internal
- product@tensae.internal

## Transaction webhook

`POST /api/v1/transactions/sync` is the only way to create a ledger row. Sign the raw JSON body with HMAC-SHA256 and send `X-Tensae-Signature: sha256=<hex>`. Replays of the same `externalId` return the original row and do not change the amount.

```json
{
  "externalId": "mm-1044",
  "amount": "1850.50",
  "currency": "ETB",
  "type": "OUT",
  "channel": "MOBILE_MONEY",
  "occurredAt": "2026-11-17T12:00:00.000Z",
  "counterparty": "City Print House",
  "counterpartyAccount": "0911000000",
  "reference": "VAT-1044"
}
```

`npm run webhook:sample` posts one signed transfer to the local API.

Enrichment is `PATCH /api/v1/transactions/:id` with `category` and `notes`. Receipts, invoices, and bank slips are documents linked by `transactionId`.

## Other routes

Authenticated with `Authorization: Bearer <jwt>` from `POST /api/v1/auth/login`.

- Tasks: `GET/POST /api/v1/tasks`, `GET/PATCH/DELETE /api/v1/tasks/:id`
- Documents: `GET/POST /api/v1/documents`, `GET/PATCH/DELETE /api/v1/documents/:id`, `GET /api/v1/documents/:id/content`, `POST /api/v1/documents/:id/comments`
- Meetings: `GET/POST /api/v1/meetings`, `GET/PATCH/DELETE /api/v1/meetings/:id`, `POST /api/v1/meetings/:meetingId/points/:pointId/tasks`
- Calendar and milestones: `GET /api/v1/calendar?from&to`, `GET/POST /api/v1/milestones`, `DELETE /api/v1/milestones/:id`
- Notifications: `GET /api/v1/notifications`, `GET /api/v1/notifications/unread-count`
- Deadline mail sweep: `POST /api/v1/notifications/dispatch-reminders` with `X-Cron-Secret`

A task location is either latitude and longitude together, or an https Google Maps link, never both. Comments are document-level threads. They do not store a text range or highlight.

Leave `SMTP_HOST` empty to log assignment and deadline email instead of sending it. Set `REMINDER_POLL_MS` if the API process should sweep upcoming deadlines itself.
