import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { confirmReservation } from "@/lib/reservations";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: { id: string };
};

export async function POST(_request: Request, { params }: RouteContext) {
  try {
    const reservation = await confirmReservation(params.id);
    return NextResponse.json({ reservation });
  } catch (error) {
    return jsonError(error);
  }
}
