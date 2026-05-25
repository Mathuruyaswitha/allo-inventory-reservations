import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { cleanupExpiredReservations } from "@/lib/reservations";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await cleanupExpiredReservations();

    const products = await prisma.product.findMany({
      orderBy: { name: "asc" },
      include: {
        stockLevels: {
          orderBy: { warehouse: { code: "asc" } },
          include: { warehouse: true }
        }
      }
    });

    return NextResponse.json({
      products: products.map((product) => ({
        id: product.id,
        sku: product.sku,
        name: product.name,
        description: product.description,
        imageUrl: product.imageUrl,
        warehouses: product.stockLevels.map((stock) => ({
          stockLevelId: stock.id,
          warehouseId: stock.warehouseId,
          code: stock.warehouse.code,
          name: stock.warehouse.name,
          city: stock.warehouse.city,
          totalUnits: stock.totalUnits,
          reservedUnits: stock.reservedUnits,
          availableUnits: stock.totalUnits - stock.reservedUnits
        }))
      }))
    });
  } catch (error) {
    return jsonError(error);
  }
}
