import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing environment variable ${name}`);
  }
  return value;
}

const storageDriver = process.env.STORAGE_DRIVER ?? "local";
if (storageDriver !== "local" && storageDriver !== "s3") {
  throw new Error("STORAGE_DRIVER must be 'local' or 's3'");
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  nodeEnv: process.env.NODE_ENV ?? "development",
  jwtSecret: required("JWT_SECRET"),
  webhookSecret: required("WEBHOOK_SECRET"),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:3000",
  storageDriver,
  s3: {
    endpoint: process.env.S3_ENDPOINT ?? "http://localhost:9000",
    region: process.env.S3_REGION ?? "us-east-1",
    bucket: process.env.S3_BUCKET ?? "tensae-documents",
    accessKey: process.env.S3_ACCESS_KEY ?? "",
    secretKey: process.env.S3_SECRET_KEY ?? "",
  },
  localStorageDir: process.env.LOCAL_STORAGE_DIR ?? "data/objects",
  smtp: {
    host: process.env.SMTP_HOST ?? "",
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.MAIL_FROM ?? "Tensae <ops@tensae.internal>",
  },
  cronSecret: process.env.CRON_SECRET ?? "",
  reminderPollMs: Number(process.env.REMINDER_POLL_MS ?? 0),
};

if (!Number.isFinite(config.port) || config.port <= 0) {
  throw new Error("PORT must be a positive number");
}
