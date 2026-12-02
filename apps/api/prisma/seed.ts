import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const founders = [
  {
    email: "finance@tensae.internal",
    name: "Finance",
    title: "Co-founder, Finance",
  },
  {
    email: "operations@tensae.internal",
    name: "Operations",
    title: "Co-founder, Operations",
  },
  {
    email: "product@tensae.internal",
    name: "Product",
    title: "Co-founder, Product",
  },
];

async function main(): Promise<void> {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Set SEED_PASSWORD to at least 8 characters before seeding");
  }
  const passwordHash = await bcrypt.hash(password, 12);

  for (const founder of founders) {
    await prisma.user.upsert({
      where: { email: founder.email },
      update: { name: founder.name, title: founder.title, passwordHash },
      create: { ...founder, passwordHash },
    });
  }

  console.log("Seeded co-founder accounts:");
  for (const founder of founders) {
    console.log(`  ${founder.email}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
