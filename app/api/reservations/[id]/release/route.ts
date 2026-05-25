import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { releaseReservation } from "@/lib/reservations";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: { id: string };
};

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const reservation = await releaseReservation(params.id);
    return NextResponse.json({ reservation });
  } catch (error) {
    return jsonError(error);
  }
}
