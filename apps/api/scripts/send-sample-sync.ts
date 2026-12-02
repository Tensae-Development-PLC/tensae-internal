import "dotenv/config";
import { createHmac, randomUUID } from "node:crypto";

const secret = process.env.WEBHOOK_SECRET;
const base = process.env.API_URL ?? "http://localhost:4000";
if (!secret) {
  throw new Error("WEBHOOK_SECRET is required");
}

const payload = {
  externalId: `sample-${randomUUID()}`,
  amount: "1850.50",
  currency: "ETB",
  type: "OUT",
  channel: "MOBILE_MONEY",
  occurredAt: new Date().toISOString(),
  counterparty: "City Print House",
  counterpartyAccount: "0911000000",
  reference: "VAT-1044",
};

const body = JSON.stringify(payload);
const signature = createHmac("sha256", secret).update(body).digest("hex");
const response = await fetch(`${base}/api/v1/transactions/sync`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Tensae-Signature": `sha256=${signature}`,
  },
  body,
});

const text = await response.text();
console.log(response.status, text);
if (!response.ok) process.exitCode = 1;
