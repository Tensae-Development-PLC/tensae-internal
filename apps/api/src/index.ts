import { createApp } from "./app";
import { config } from "./config";
import { prisma } from "./lib/prisma";
import { dispatchDeadlineReminders } from "./services/notifications";
import { storage } from "./services/storage";

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`Tensae API listening on http://localhost:${config.port}`);
});

void storage.ensureReady().catch((error: unknown) => {
  console.error("[storage] not ready. Uploads will fail until object storage is available.");
  console.error(error);
});

if (config.reminderPollMs > 0) {
  const timer = setInterval(() => {
    void dispatchDeadlineReminders().catch((error: unknown) => {
      console.error("[reminders]", error);
    });
  }, config.reminderPollMs);
  timer.unref();
}

async function shutdown(): Promise<void> {
  server.close();
  await prisma.$disconnect();
  process.exit(0);
}

process.on("SIGINT", () => {
  void shutdown();
});
process.on("SIGTERM", () => {
  void shutdown();
});
