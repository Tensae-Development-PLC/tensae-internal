import nodemailer from "nodemailer";
import { config } from "../config";

let warned = false;

export async function sendMail(to: string, subject: string, text: string): Promise<{ delivered: boolean }> {
  if (!config.smtp.host) {
    if (!warned) {
      console.info("[mail] SMTP_HOST is unset. Assignment and deadline emails will be logged only.");
      warned = true;
    }
    console.info(`[mail] to=${to} subject=${subject}\n${text}`);
    return { delivered: false };
  }

  const transport = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });

  await transport.sendMail({
    from: config.smtp.from,
    to,
    subject,
    text,
  });
  return { delivered: true };
}
