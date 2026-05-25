import { z } from "zod";

export const createReservationSchema = z.object({
  productId: z.string().cuid(),
  warehouseId: z.string().cuid(),
  quantity: z.number().int().min(1).max(20)
});

export type CreateReservationInput = z.infer<typeof createReservationSchema>;
