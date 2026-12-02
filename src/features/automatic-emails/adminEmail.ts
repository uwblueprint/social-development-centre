/*
 * The layout of emails to admins, from Potluck: the sign-in email's card (supabase/templates/sign-in.html), no SDC
 * logo, two text styles and buttons drawn as a link in a one-cell table. docs/backend/system-emails.md, "Layout".
 */

export const ADMIN_EMAIL_COLORS = {
  heading: "#064d45",
  text: "#1d1816",
  muted: "#5b4f4b",
  rule: "#e8e4e3",
  page: "#f3f1f1",
  card: "#ffffff",
  onHeading: "#ffffff",
  secondary: "#f3f1f1",
};

const C = ADMIN_EMAIL_COLORS;
const FONT = "Geist, Helvetica, Arial, sans-serif";

export function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/** `inner` is already HTML. */
export function adminEmailHtml(inner: string) {
  return (
    `<!doctype html><html lang="en"><body style="margin:0;background:${C.page};font-family:${FONT};color:${C.text}">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.page};padding:32px 16px"><tr><td align="center">` +
    `<table role="presentation" width="576" cellpadding="0" cellspacing="0" style="width:100%;max-width:576px;background:${C.card};border:1px solid ${C.rule};border-radius:8px">` +
    `<tr><td style="padding:48px 32px;font-family:${FONT};font-size:16px;line-height:1.5;color:${C.text}">${inner}</td></tr>` +
    `</table></td></tr></table></body></html>`
  );
}

export function headingHtml(text: string, style = "margin:0 0 16px") {
  return `<h1 style="${style};font-size:19px;line-height:1.5;font-weight:500;color:${C.heading}">${escapeHtml(text)}</h1>`;
}

export function paragraphHtml(text: string, margin = "0 0 16px") {
  return `<p style="margin:${margin}">${escapeHtml(text)}</p>`;
}

/** `primary` is the filled brand button; otherwise the light grey one used beside a list row. */
export function buttonHtml(href: string, label: string, { primary = true, margin = "0", align = "" } = {}) {
  const background = primary ? C.heading : C.secondary;
  const color = primary ? C.onHeading : C.text;
  const padding = primary ? "12px 20px" : "8px 14px";
  return (
    `<table role="presentation" cellpadding="0" cellspacing="0"${align ? ` align="${align}"` : ""} style="margin:${margin}"><tr>` +
    `<td style="border-radius:6px;background:${background}">` +
    `<a href="${escapeHtml(href)}" style="display:inline-block;padding:${padding};border-radius:6px;color:${color};font-family:${FONT};font-size:16px;line-height:1;text-decoration:none;white-space:nowrap">${escapeHtml(label)}</a>` +
    `</td></tr></table>`
  );
}
