import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  await prisma.reservation.deleteMany();
  await prisma.stockLevel.deleteMany();
  await prisma.product.deleteMany();
  await prisma.warehouse.deleteMany();

  const [mumbai, bengaluru, delhi] = await Promise.all([
    prisma.warehouse.create({
      data: { code: "MUM-01", name: "Mumbai Central FC", city: "Mumbai" }
    }),
    prisma.warehouse.create({
      data: { code: "BLR-02", name: "Bengaluru South FC", city: "Bengaluru" }
    }),
    prisma.warehouse.create({
      data: { code: "DEL-03", name: "Delhi NCR FC", city: "Gurugram" }
    })
  ]);

  const products = await Promise.all([
    prisma.product.create({
      data: {
        sku: "ALLO-TEE-001",
        name: "Everyday Cotton Tee",
        description: "A fast-moving SKU with intentionally low stock in one warehouse.",
        imageUrl:
          "https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=900&q=80"
      }
    }),
    prisma.product.create({
      data: {
        sku: "ALLO-BAG-014",
        name: "Canvas Weekender Bag",
        description: "A premium accessory stocked across fulfillment centers.",
        imageUrl:
          "https://images.unsplash.com/photo-1590874103328-eac38a683ce7?auto=format&fit=crop&w=900&q=80"
      }
    }),
    prisma.product.create({
      data: {
        sku: "ALLO-BOTTLE-108",
        name: "Insulated Steel Bottle",
        description: "A durable bottle with balanced stock across the network.",
        imageUrl:
          "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=900&q=80"
      }
    })
  ]);

  await prisma.stockLevel.createMany({
    data: [
      { productId: products[0].id, warehouseId: mumbai.id, totalUnits: 1 },
      { productId: products[0].id, warehouseId: bengaluru.id, totalUnits: 4 },
      { productId: products[0].id, warehouseId: delhi.id, totalUnits: 8 },
      { productId: products[1].id, warehouseId: mumbai.id, totalUnits: 6 },
      { productId: products[1].id, warehouseId: bengaluru.id, totalUnits: 2 },
      { productId: products[1].id, warehouseId: delhi.id, totalUnits: 5 },
      { productId: products[2].id, warehouseId: mumbai.id, totalUnits: 12 },
      { productId: products[2].id, warehouseId: bengaluru.id, totalUnits: 7 },
      { productId: products[2].id, warehouseId: delhi.id, totalUnits: 3 }
    ]
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (error) => {
    console.error(error);
    await prisma.$disconnect();
    process.exit(1);
  });
