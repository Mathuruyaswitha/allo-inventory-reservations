import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { jsonError } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const warehouses = await prisma.warehouse.findMany({
      orderBy: { code: "asc" }
    });

    return NextResponse.json({ warehouses });
  } catch (error) {
    return jsonError(error);
  }
}
