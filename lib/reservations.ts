import { Prisma, ReservationStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { HttpError } from "@/lib/http";
import type { CreateReservationInput } from "@/lib/validation";

const DEFAULT_TTL_SECONDS = 10 * 60;

type Tx = Prisma.TransactionClient;

type StockRow = {
  id: string;
  productId: string;
  warehouseId: string;
  totalUnits: number;
  reservedUnits: number;
};

type ReservationRow = {
  id: string;
  stockLevelId: string;
  quantity: number;
  status: ReservationStatus;
  expiresAt: Date;
};

function ttlMs() {
  const configured = Number(process.env.RESERVATION_TTL_SECONDS);
  const seconds = Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_TTL_SECONDS;
  return seconds * 1000;
}

export function availableUnits(stock: Pick<StockRow, "totalUnits" | "reservedUnits">) {
  return stock.totalUnits - stock.reservedUnits;
}

export async function cleanupExpiredReservations(tx: Tx = prisma) {
  const expired = await tx.$queryRaw<ReservationRow[]>`
    UPDATE "Reservation"
    SET status = 'released'::"ReservationStatus",
        "releasedAt" = NOW(),
        "updatedAt" = NOW()
    WHERE status = 'pending'::"ReservationStatus"
      AND "expiresAt" <= NOW()
    RETURNING id, "stockLevelId", quantity, status, "expiresAt"
  `;

  for (const reservation of expired) {
    await tx.stockLevel.update({
      where: { id: reservation.stockLevelId },
      data: { reservedUnits: { decrement: reservation.quantity } }
    });
  }

  return expired.length;
}

export async function reserveUnits(input: CreateReservationInput) {
  return prisma.$transaction(
    async (tx) => {
      await cleanupExpiredReservations(tx);

      const [stock] = await tx.$queryRaw<StockRow[]>`
        SELECT id, "productId", "warehouseId", "totalUnits", "reservedUnits"
        FROM "StockLevel"
        WHERE "productId" = ${input.productId}
          AND "warehouseId" = ${input.warehouseId}
        FOR UPDATE
      `;

      if (!stock) {
        throw new HttpError(404, "Stock level was not found.", "stock_not_found");
      }

      if (availableUnits(stock) < input.quantity) {
        throw new HttpError(409, "There is not enough available stock to reserve.", "insufficient_stock");
      }

      await tx.stockLevel.update({
        where: { id: stock.id },
        data: { reservedUnits: { increment: input.quantity } }
      });

      return tx.reservation.create({
        data: {
          stockLevelId: stock.id,
          quantity: input.quantity,
          expiresAt: new Date(Date.now() + ttlMs())
        },
        include: {
          stockLevel: {
            include: { product: true, warehouse: true }
          }
        }
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function confirmReservation(id: string) {
  return prisma.$transaction(
    async (tx) => {
      const [reservation] = await tx.$queryRaw<ReservationRow[]>`
        SELECT id, "stockLevelId", quantity, status, "expiresAt"
        FROM "Reservation"
        WHERE id = ${id}
        FOR UPDATE
      `;

      if (!reservation) {
        throw new HttpError(404, "Reservation was not found.", "reservation_not_found");
      }

      if (reservation.status === "confirmed") {
        return tx.reservation.findUniqueOrThrow({
          where: { id },
          include: { stockLevel: { include: { product: true, warehouse: true } } }
        });
      }

      if (reservation.status === "released") {
        throw new HttpError(409, "Reservation has already been released.", "reservation_released");
      }

      if (reservation.expiresAt <= new Date()) {
        await releasePendingReservation(tx, reservation);
        throw new HttpError(410, "Reservation expired before payment was confirmed.", "reservation_expired");
      }

      await tx.$queryRaw<StockRow[]>`
        SELECT id, "productId", "warehouseId", "totalUnits", "reservedUnits"
        FROM "StockLevel"
        WHERE id = ${reservation.stockLevelId}
        FOR UPDATE
      `;

      await tx.stockLevel.update({
        where: { id: reservation.stockLevelId },
        data: {
          totalUnits: { decrement: reservation.quantity },
          reservedUnits: { decrement: reservation.quantity }
        }
      });

      return tx.reservation.update({
        where: { id },
        data: { status: "confirmed", confirmedAt: new Date() },
        include: { stockLevel: { include: { product: true, warehouse: true } } }
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

export async function releaseReservation(id: string) {
  return prisma.$transaction(
    async (tx) => {
      const [reservation] = await tx.$queryRaw<ReservationRow[]>`
        SELECT id, "stockLevelId", quantity, status, "expiresAt"
        FROM "Reservation"
        WHERE id = ${id}
        FOR UPDATE
      `;

      if (!reservation) {
        throw new HttpError(404, "Reservation was not found.", "reservation_not_found");
      }

      if (reservation.status === "confirmed") {
        throw new HttpError(409, "Confirmed reservations cannot be released.", "reservation_confirmed");
      }

      if (reservation.status === "released") {
        return tx.reservation.findUniqueOrThrow({
          where: { id },
          include: { stockLevel: { include: { product: true, warehouse: true } } }
        });
      }

      await releasePendingReservation(tx, reservation);

      return tx.reservation.findUniqueOrThrow({
        where: { id },
        include: { stockLevel: { include: { product: true, warehouse: true } } }
      });
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
  );
}

async function releasePendingReservation(tx: Tx, reservation: ReservationRow) {
  await tx.$queryRaw<StockRow[]>`
    SELECT id, "productId", "warehouseId", "totalUnits", "reservedUnits"
    FROM "StockLevel"
    WHERE id = ${reservation.stockLevelId}
    FOR UPDATE
  `;

  await tx.stockLevel.update({
    where: { id: reservation.stockLevelId },
    data: { reservedUnits: { decrement: reservation.quantity } }
  });

  await tx.reservation.update({
    where: { id: reservation.id },
    data: { status: "released", releasedAt: new Date() }
  });
}
