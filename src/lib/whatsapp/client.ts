import "server-only";
import { templateText } from "@/lib/whatsapp/format";

export { toWhatsAppNumber, templateText } from "@/lib/whatsapp/format";

// ============================================================
// WhatsApp Cloud API: sends an approved message template. Business-
// initiated messages can only be templates; each one used here must be
// created and approved in Meta WhatsApp Manager (see templates.ts).
// Needs WHATSAPP_PHONE_NUMBER_ID and WHATSAPP_ACCESS_TOKEN.
// ============================================================

const API_VERSION = process.env.WHATSAPP_API_VERSION || "v21.0";

export function isWhatsAppConfigured(): boolean {
  return Boolean(
    process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_ACCESS_TOKEN,
  );
}

export type TemplateMessage = {
  /** Recipient, as toWhatsAppNumber returns it */
  to: string;
  /** The approved template's name */
  name: string;
  /** Values for {{1}}, {{2}}, … in the template body, in order */
  body?: string[];
  /** Dynamic suffix for a URL button at this index */
  urlButton?: { index: number; text: string };
  /** Template language code; defaults to WHATSAPP_TEMPLATE_LANG or "en" */
  language?: string;
};

/** Sends a template message; returns WhatsApp's message id. Throws if WhatsApp refuses. */
export async function sendWhatsAppTemplate(msg: TemplateMessage): Promise<string | null> {
  if (!isWhatsAppConfigured()) {
    throw new Error("WhatsApp delivery is not configured.");
  }

  const components: object[] = [];
  if (msg.body?.length) {
    components.push({
      type: "body",
      parameters: msg.body.map((text) => ({ type: "text", text: templateText(text) })),
    });
  }
  if (msg.urlButton) {
    components.push({
      type: "button",
      sub_type: "url",
      index: String(msg.urlButton.index),
      parameters: [{ type: "text", text: msg.urlButton.text }],
    });
  }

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
        to: msg.to,
        type: "template",
        template: {
          name: msg.name,
          language: {
            code: msg.language || process.env.WHATSAPP_TEMPLATE_LANG || "en",
          },
          ...(components.length ? { components } : {}),
        },
      }),
    },
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`WhatsApp API ${res.status}: ${detail.slice(0, 300)}`);
  }
  const json = await res.json().catch(() => null);
  return json?.messages?.[0]?.id ?? null;
}
