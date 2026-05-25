import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { reserveUnits } from "@/lib/reservations";
import { createReservationSchema } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const payload = createReservationSchema.parse(await request.json());
    const reservation = await reserveUnits(payload);

    return NextResponse.json({ reservation }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
