import { unsubscribe } from "@/features/unsubscribe/actions";

/**
 * One-click unsubscribe (RFC 8058), for mail apps' own Unsubscribe button. The sender should add
 * `List-Unsubscribe: <…/unsubscribe/<token>/one-click>` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click`
 * (docs/backend/unsubscribe.md). POST only: a GET from a link scanner must never unsubscribe anyone.
 * Safe to repeat. Answers 200 for a token that isn't anyone's too, so the endpoint doesn't say which are real.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const result = await unsubscribe((await params).token);
  if (result.status === "error" && !result.data?.brokenLink) {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}
