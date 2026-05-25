# Allo Inventory Reservations

Next.js App Router implementation of the Allo take-home exercise: multi-warehouse stock, checkout reservations, confirmation, cancellation, expiry, and concurrency-safe stock holds.

## Stack

- Next.js 14 App Router and TypeScript
- Prisma with PostgreSQL
- Zod for request validation
- Tailwind CSS for the UI

## Local setup

1. Install dependencies:

```bash
npm install
```

2. Start Postgres:

```bash
docker compose up -d
```

3. Copy env vars:

```bash
cp .env.example .env
```

4. Apply migrations and seed sample inventory:

```bash
npm run prisma:deploy
npm run prisma:seed
```

5. Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

For production, set `DATABASE_URL` to a hosted Postgres database such as Supabase, Neon, or Railway, run `npm run prisma:deploy`, then seed with `npm run prisma:seed`.

## API

| Method | Path | Behaviour |
| --- | --- | --- |
| `GET` | `/api/products` | Lists products with total, reserved, and available stock per warehouse. |
| `GET` | `/api/warehouses` | Lists warehouses. |
| `POST` | `/api/reservations` | Reserves units for a product and warehouse. Returns `409` when stock is unavailable. |
| `POST` | `/api/reservations/:id/confirm` | Confirms a pending reservation. Returns `410` when the reservation expired. |
| `POST` | `/api/reservations/:id/release` | Releases a pending reservation early. |

Create reservation payload:

```json
{
  "productId": "product_cuid",
  "warehouseId": "warehouse_cuid",
  "quantity": 1
}
```

## Concurrency approach

The core reservation path runs inside a Prisma transaction using PostgreSQL `SERIALIZABLE` isolation and an explicit row lock:

```sql
SELECT ...
FROM "StockLevel"
WHERE "productId" = $1 AND "warehouseId" = $2
FOR UPDATE
```

That lock serializes competing requests for the same SKU and warehouse. The code reads `totalUnits - reservedUnits`, increments `reservedUnits` only when enough stock remains, and commits the reservation in the same transaction. If two checkout requests compete for the last unit, one transaction updates the locked row first and the other sees no available stock, returning `409`.

Confirming and releasing also lock the reservation row before changing stock, which prevents a payment success and cancellation from applying twice. Confirming decrements both `reservedUnits` and `totalUnits`; releasing decrements only `reservedUnits`.

## Expiry mechanism

Reservations have an `expiresAt` timestamp. This implementation uses lazy cleanup: reads and reservation attempts call `cleanupExpiredReservations`, which atomically marks expired pending reservations as `released` and returns their quantity to available stock. Confirming an expired reservation locks it, releases it, and returns `410`.

In production I would also add a scheduled job, for example Vercel Cron hitting a protected `/api/cron/release-expired` endpoint every minute, so expired inventory is returned even during low traffic. The lazy cleanup remains useful as a correctness backstop.

## Trade-offs

- Idempotency-key support is not implemented. With more time I would add an `IdempotencyRecord` table keyed by endpoint and header value, store the original response, and lock that row while a request is in flight.
- This uses Prisma plus raw SQL only where row-level locking is required. Keeping the lock-bearing statements explicit makes the race-condition behavior easier to inspect.
- The frontend is intentionally focused on the required flow: reserve, countdown, confirm, cancel, and visible API errors.
