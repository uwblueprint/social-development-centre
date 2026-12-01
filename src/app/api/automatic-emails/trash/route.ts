import { revalidatePath } from "next/cache";
import type { NextRequest } from "next/server";
import { getSignedInPerson } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";

/**
 * Moves one automatic email to trash once its Undo has run out (the screen holds it until then, see
 * AutomaticEmails.tsx). A route rather than a server action because a trash still held when the tab closes is
 * sent with `fetch(..., { keepalive: true })`, which survives the close; a server action's request can be
 * cancelled with the page, and a trashed live email would keep sending. Admins only, checked here and again
 * by trash_automatic_email.
 */
export async function POST(request: NextRequest) {
  let id: string;
  try {
    const body = (await request.json()) as { id?: unknown };
    if (typeof body.id !== "string" || !body.id) throw new Error("no id");
    id = body.id;
  } catch {
    return Response.json({ error: "Expected an email id" }, { status: 400 });
  }

  try {
    const person = await getSignedInPerson();
    if (!person?.isAdmin) return Response.json({ error: "Only admins can move automatic emails to trash" }, { status: 403 });
  } catch (error) {
    console.error("[automatic-emails] trash: admin check failed:", (error as { message?: string }).message);
    return Response.json({ error: "Couldn't move to trash" }, { status: 500 });
  }

  const supabase = await createClient();
  const { error } = await supabase.rpc("trash_automatic_email", { p_id: id });
  if (error) {
    console.error("[automatic-emails] trash_automatic_email failed:", error.code, error.message);
    const status = error.code === "42501" ? 403 : 500;
    return Response.json({ error: "Couldn't move to trash" }, { status });
  }
  revalidatePath("/admin/automatic-emails");
  return Response.json({ ok: true });
}
