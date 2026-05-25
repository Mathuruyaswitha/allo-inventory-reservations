"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import clsx from "clsx";

type WarehouseStock = {
  stockLevelId: string;
  warehouseId: string;
  code: string;
  name: string;
  city: string;
  totalUnits: number;
  reservedUnits: number;
  availableUnits: number;
};

type Product = {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  warehouses: WarehouseStock[];
};

type Reservation = {
  id: string;
  quantity: number;
  status: "pending" | "confirmed" | "released";
  expiresAt: string;
  stockLevel: {
    product: { name: string; sku: string };
    warehouse: { name: string; code: string; city: string };
  };
};

type ApiError = {
  error?: { code: string; message: string };
};

const formatter = new Intl.NumberFormat("en-IN");

export function ReservationApp() {
  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState<Record<string, number>>({});
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());

  async function loadProducts() {
    setLoading(true);
    const response = await fetch("/api/products", { cache: "no-store" });
    const payload = await response.json();
    setProducts(payload.products ?? []);
    setSelected((current) => {
      const next = { ...current };
      for (const product of payload.products ?? []) {
        next[product.id] ??= product.warehouses[0]?.warehouseId ?? "";
      }
      return next;
    });
    setLoading(false);
  }

  useEffect(() => {
    loadProducts().catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const remainingSeconds = useMemo(() => {
    if (!reservation) return 0;
    return Math.max(0, Math.ceil((new Date(reservation.expiresAt).getTime() - now) / 1000));
  }, [now, reservation]);

  async function reserve(product: Product) {
    const warehouseId = selected[product.id];
    const units = quantity[product.id] ?? 1;
    const key = `${product.id}:${warehouseId}`;

    setBusyKey(key);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId: product.id, warehouseId, quantity: units })
      });
      const payload = (await response.json()) as { reservation?: Reservation } & ApiError;

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "Could not create reservation.");
      }

      setReservation(payload.reservation ?? null);
      setNotice("Stock is held while payment is pending.");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusyKey(null);
    }
  }

  async function completeReservation(action: "confirm" | "release") {
    if (!reservation) return;

    setBusyKey(action);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/reservations/${reservation.id}/${action}`, {
        method: "POST"
      });
      const payload = (await response.json()) as { reservation?: Reservation } & ApiError;

      if (!response.ok) {
        throw new Error(payload.error?.message ?? "Could not update reservation.");
      }

      setReservation(payload.reservation ?? null);
      setNotice(action === "confirm" ? "Purchase confirmed and inventory decremented." : "Reservation released.");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      await loadProducts();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-7xl flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8">
      <header className="flex flex-col justify-between gap-4 border-b border-black/10 pb-5 md:flex-row md:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.18em] text-moss">Allo fulfillment</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">Inventory reservation console</h1>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-ink/70">
            Hold stock for checkout, confirm successful payments, and release abandoned carts without overselling.
          </p>
        </div>
        <button
          className="h-10 rounded-md border border-ink/20 bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:border-ink/40"
          onClick={() => loadProducts().catch((err) => setError(err.message))}
        >
          Refresh
        </button>
      </header>

      {(error || notice) && (
        <section
          className={clsx(
            "rounded-md border px-4 py-3 text-sm font-medium shadow-sm",
            error ? "border-clay/40 bg-red-50 text-clay" : "border-moss/30 bg-green-50 text-moss"
          )}
        >
          {error ?? notice}
        </section>
      )}

      <section className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-4">
          {loading ? (
            <div className="rounded-md border border-black/10 bg-white/88 p-8 text-center text-sm text-ink/60">
              Loading inventory...
            </div>
          ) : (
            products.map((product) => (
              <article key={product.id} className="overflow-hidden rounded-md border border-black/10 bg-white/92 shadow-sm">
                <div className="grid gap-0 md:grid-cols-[220px_1fr]">
                  <div className="relative h-52 w-full md:h-full">
                    <Image className="object-cover" src={product.imageUrl} alt="" fill sizes="(min-width: 768px) 220px, 100vw" />
                  </div>
                  <div className="p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div>
                        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink/50">{product.sku}</p>
                        <h2 className="mt-1 text-xl font-semibold text-ink">{product.name}</h2>
                        <p className="mt-2 text-sm leading-6 text-ink/65">{product.description}</p>
                      </div>
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-ink/50">Network available</p>
                        <p className="text-2xl font-semibold text-moss">
                          {formatter.format(product.warehouses.reduce((sum, item) => sum + item.availableUnits, 0))}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid gap-3">
                      {product.warehouses.map((warehouse) => (
                        <div
                          key={warehouse.warehouseId}
                          className="grid gap-3 rounded-md border border-black/10 bg-linen/70 p-3 sm:grid-cols-[1fr_auto]"
                        >
                          <label className="flex items-center gap-3">
                            <input
                              type="radio"
                              name={`warehouse-${product.id}`}
                              checked={selected[product.id] === warehouse.warehouseId}
                              onChange={() => setSelected((current) => ({ ...current, [product.id]: warehouse.warehouseId }))}
                            />
                            <span>
                              <span className="block text-sm font-semibold text-ink">{warehouse.name}</span>
                              <span className="block text-xs text-ink/55">
                                {warehouse.code} · {warehouse.city}
                              </span>
                            </span>
                          </label>
                          <div className="grid grid-cols-3 gap-3 text-right text-xs text-ink/60">
                            <span>
                              <strong className="block text-sm text-ink">{warehouse.totalUnits}</strong>Total
                            </span>
                            <span>
                              <strong className="block text-sm text-ink">{warehouse.reservedUnits}</strong>Held
                            </span>
                            <span>
                              <strong className="block text-sm text-moss">{warehouse.availableUnits}</strong>Available
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
                      <input
                        className="h-10 w-full rounded-md border border-black/15 bg-white px-3 text-sm sm:w-24"
                        type="number"
                        min={1}
                        max={20}
                        value={quantity[product.id] ?? 1}
                        onChange={(event) =>
                          setQuantity((current) => ({ ...current, [product.id]: Number(event.target.value) }))
                        }
                      />
                      <button
                        className="h-10 rounded-md bg-ink px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-ink/90"
                        disabled={!selected[product.id] || busyKey === `${product.id}:${selected[product.id]}`}
                        onClick={() => reserve(product)}
                      >
                        {busyKey === `${product.id}:${selected[product.id]}` ? "Reserving..." : "Reserve"}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>

        <aside className="h-fit rounded-md border border-black/10 bg-white/95 p-5 shadow-sm lg:sticky lg:top-6">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-moss">Checkout</p>
          {reservation ? (
            <div className="mt-4 grid gap-4">
              <div>
                <h2 className="text-xl font-semibold text-ink">{reservation.stockLevel.product.name}</h2>
                <p className="mt-1 text-sm text-ink/60">
                  {reservation.quantity} unit(s) from {reservation.stockLevel.warehouse.name}
                </p>
              </div>
              <div className="rounded-md bg-linen p-4">
                <p className="text-xs text-ink/50">Reservation status</p>
                <p className="mt-1 text-lg font-semibold capitalize text-ink">{reservation.status}</p>
                <p className="mt-3 text-xs text-ink/50">Time remaining</p>
                <p className={clsx("mt-1 text-3xl font-semibold", remainingSeconds <= 30 ? "text-clay" : "text-moss")}>
                  {Math.floor(remainingSeconds / 60)}:{String(remainingSeconds % 60).padStart(2, "0")}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  className="h-10 rounded-md bg-moss px-4 text-sm font-semibold text-white shadow-sm transition hover:bg-moss/90"
                  disabled={reservation.status !== "pending" || busyKey === "confirm"}
                  onClick={() => completeReservation("confirm")}
                >
                  Confirm purchase
                </button>
                <button
                  className="h-10 rounded-md border border-ink/20 bg-white px-4 text-sm font-semibold text-ink shadow-sm transition hover:border-ink/40"
                  disabled={reservation.status !== "pending" || busyKey === "release"}
                  onClick={() => completeReservation("release")}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-sm leading-6 text-ink/65">
              Create a reservation from the product list to simulate checkout and payment confirmation.
            </p>
          )}
        </aside>
      </section>
    </main>
  );
}
