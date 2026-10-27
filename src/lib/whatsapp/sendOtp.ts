import "server-only";

// ============================================================
// Sends a one-time code through the WhatsApp Cloud API using an approved
// "Authentication" message template (one body variable for the code and
// a copy-code button). Needs WHATSAPP_PHONE_NUMBER_ID,
// WHATSAPP_ACCESS_TOKEN and WHATSAPP_OTP_TEMPLATE_NAME.
// ============================================================

const API_VERSION = process.env.WHATSAPP_API_VERSION || "v21.0";

export function isWhatsAppOtpConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID &&
    process.env.WHATSAPP_ACCESS_TOKEN &&
    process.env.WHATSAPP_OTP_TEMPLATE_NAME,
  );
}

/** Sends `code` to the Indian mobile `mobile10`; throws if WhatsApp refuses. */
export async function sendWhatsAppOtp(mobile10: string, code: string) {
  const res = await fetch(
    `https://graph.facebook.com/${API_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.WHATSAPP_ACCESS_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to: `91${mobile10}`,
        type: "template",
        template: {
          name: process.env.WHATSAPP_OTP_TEMPLATE_NAME,
          language: { code: process.env.WHATSAPP_OTP_TEMPLATE_LANG || "en" },
          components: [
            { type: "body", parameters: [{ type: "text", text: code }] },
            {
              type: "button",
              sub_type: "url",
              index: "0",
              parameters: [{ type: "text", text: code }],
            },
          ],
        },
      }),
    },
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`WhatsApp API ${res.status}: ${detail.slice(0, 300)}`);
  }
}
