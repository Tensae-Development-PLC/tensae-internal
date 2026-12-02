import "dotenv/config";
import { Prisma, PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

function daysAgo(days: number, hour: number): Date {
  const date = new Date();
  date.setHours(hour, 15, 0, 0);
  date.setDate(date.getDate() - days);
  return date;
}

const rows: Array<{
  externalId: string;
  amount: string;
  type: "IN" | "OUT";
  channel: "BANK" | "MOBILE_MONEY";
  occurredAt: Date;
  counterparty: string;
  counterpartyAccount?: string;
  reference?: string;
  category?: string;
  notes?: string;
  enriched: boolean;
}> = [
  {
    externalId: "dummy-retainer-bole",
    amount: "45000.00",
    type: "IN",
    channel: "BANK",
    occurredAt: daysAgo(26, 10),
    counterparty: "Bole Studio",
    counterpartyAccount: "1000123456789",
    reference: "INV-2201",
    category: "Client revenue",
    notes: "November retainer",
    enriched: true,
  },
  {
    externalId: "dummy-payroll",
    amount: "62000.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(24, 9),
    counterparty: "Payroll desk",
    reference: "PAY-NOV",
    category: "Payroll",
    notes: "November salaries",
    enriched: true,
  },
  {
    externalId: "dummy-helios",
    amount: "2400.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(21, 14),
    counterparty: "Helios Software",
    reference: "SUB-118",
    category: "Software",
    enriched: true,
  },
  {
    externalId: "dummy-abay",
    amount: "28000.00",
    type: "IN",
    channel: "BANK",
    occurredAt: daysAgo(18, 11),
    counterparty: "Abay Client",
    counterpartyAccount: "1000987654321",
    reference: "INV-2208",
    category: "Client revenue",
    enriched: true,
  },
  {
    externalId: "dummy-tax",
    amount: "8500.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(16, 15),
    counterparty: "Revenue office",
    reference: "VAT-NOV",
    category: "Tax",
    enriched: true,
  },
  {
    externalId: "dummy-travel",
    amount: "3200.00",
    type: "OUT",
    channel: "MOBILE_MONEY",
    occurredAt: daysAgo(12, 8),
    counterparty: "Ride desk",
    counterpartyAccount: "0911223344",
    reference: "TRV-44",
    category: "Travel",
    enriched: true,
  },
  {
    externalId: "dummy-counsel",
    amount: "15000.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(9, 16),
    counterparty: "Counsel desk",
    reference: "LEG-19",
    category: "Professional services",
    notes: "Contract review",
    enriched: true,
  },
  {
    externalId: "dummy-paper",
    amount: "760.00",
    type: "OUT",
    channel: "MOBILE_MONEY",
    occurredAt: daysAgo(7, 13),
    counterparty: "Paper and Ink",
    counterpartyAccount: "0911556677",
    category: "Operations",
    enriched: true,
  },
  {
    externalId: "dummy-workshop",
    amount: "12500.00",
    type: "IN",
    channel: "MOBILE_MONEY",
    occurredAt: daysAgo(5, 17),
    counterparty: "Workshop client",
    counterpartyAccount: "0911889900",
    reference: "INV-2214",
    category: "Client revenue",
    enriched: true,
  },
  {
    externalId: "dummy-transfer",
    amount: "5000.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(3, 12),
    counterparty: "Operating account",
    reference: "XFR-7",
    category: "Transfer",
    enriched: true,
  },
  {
    externalId: "dummy-cafe",
    amount: "450.00",
    type: "OUT",
    channel: "MOBILE_MONEY",
    occurredAt: daysAgo(1, 19),
    counterparty: "Workspace cafe",
    counterpartyAccount: "0911001122",
  },
  {
    externalId: "dummy-bank-fee",
    amount: "35.00",
    type: "OUT",
    channel: "BANK",
    occurredAt: daysAgo(0, 8),
    counterparty: "Bank fee",
    reference: "FEE-18",
  },
];

async function main(): Promise<void> {
  let created = 0;
  for (const row of rows) {
    const existing = await prisma.transaction.findUnique({ where: { externalId: row.externalId }, select: { id: true } });
    if (existing) continue;
    const payload = {
      externalId: row.externalId,
      amount: row.amount,
      currency: "ETB",
      type: row.type,
      channel: row.channel,
      occurredAt: row.occurredAt.toISOString(),
      counterparty: row.counterparty,
      counterpartyAccount: row.counterpartyAccount ?? null,
      reference: row.reference ?? null,
      category: row.category ?? null,
    };
    await prisma.transaction.create({
      data: {
        externalId: row.externalId,
        amount: row.amount,
        currency: "ETB",
        type: row.type,
        channel: row.channel,
        occurredAt: row.occurredAt,
        counterparty: row.counterparty,
        counterpartyAccount: row.counterpartyAccount,
        reference: row.reference,
        category: row.category,
        notes: row.notes,
        syncStatus: row.enriched ? "ENRICHED" : "RECEIVED",
        enrichedAt: row.enriched ? row.occurredAt : null,
        rawPayload: payload as Prisma.InputJsonValue,
      },
    });
    created += 1;
  }
  const total = await prisma.transaction.count();
  console.log(`Inserted ${created} dummy transactions. Ledger now has ${total}.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
