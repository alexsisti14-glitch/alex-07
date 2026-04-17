import { Resend } from "resend";

let client: Resend | null = null;
function getClient() {
  if (!client) {
    const key = process.env.RESEND_API_KEY;
    if (!key) return null;
    client = new Resend(key);
  }
  return client;
}

export async function sendAlertEmail(params: {
  to: string;
  subject: string;
  html: string;
}) {
  const resend = getClient();
  if (!resend) return { skipped: true as const };
  const from = process.env.ALERT_FROM_EMAIL ?? "alerts@example.com";
  const { data, error } = await resend.emails.send({
    from,
    to: params.to,
    subject: params.subject,
    html: params.html,
  });
  if (error) throw new Error(`Resend error: ${error.message}`);
  return { skipped: false as const, id: data?.id };
}
