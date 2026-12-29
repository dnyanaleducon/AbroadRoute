import "server-only";
import { isWhatsAppConfigured, sendWhatsAppTemplate } from "@/lib/whatsapp/client";

// ============================================================
// Sends a one-time code through the WhatsApp Cloud API using an approved
// "Authentication" message template (one body variable for the code and
// a copy-code button). Needs WHATSAPP_PHONE_NUMBER_ID,
// WHATSAPP_ACCESS_TOKEN and WHATSAPP_OTP_TEMPLATE_NAME.
// ============================================================

export function isWhatsAppOtpConfigured(): boolean {
  return Boolean(isWhatsAppConfigured() && process.env.WHATSAPP_OTP_TEMPLATE_NAME);
}

/** Sends `code` to the Indian mobile `mobile10`; throws if WhatsApp refuses. */
export async function sendWhatsAppOtp(mobile10: string, code: string) {
  await sendWhatsAppTemplate({
    to: `91${mobile10}`,
    name: process.env.WHATSAPP_OTP_TEMPLATE_NAME!,
    language: process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en",
    body: [code],
    urlButton: { index: 0, text: code },
  });
}
