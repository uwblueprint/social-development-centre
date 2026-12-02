import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { createSecretClient } from "@/lib/supabase/secret";
import { ATTACHMENT_BUCKET } from "./files";
import type { OutgoingEmail } from "./sender";

type Client = NonNullable<ReturnType<typeof createSecretClient>>;
type Attachment = NonNullable<OutgoingEmail["attachments"]>[number];

/** Ids per `.in(...)` request, so a long run never builds an oversized URL. */
const CHUNK = 200;

/**
 * The daily run's attachments: which files each send carries (its automatic email's), downloaded once per
 * run however many sends share them. `filesFor` throws when a file can't be read, so the send fails and is
 * tried again in the next run rather than going out without its attachment.
 */
export async function deliveryFiles(supabase: Client, sendIds: string[], downloads = new Map<string, Promise<Buffer>>()) {
  const emailOf = new Map<string, string>();
  for (let i = 0; i < sendIds.length; i += CHUNK) {
    const { data, error } = await supabase.from("email_sends").select("id, automatic_email_id").in("id", sendIds.slice(i, i + CHUNK));
    if (error) throw error;
    for (const s of data) emailOf.set(s.id, s.automatic_email_id);
  }

  const emailIds = [...new Set(emailOf.values())];
  const listed = new Map<string, { path: string; name: string; content_type: string }[]>();
  for (let i = 0; i < emailIds.length; i += CHUNK) {
    const { data, error } = await supabase
      .from("automatic_email_attachments")
      .select("automatic_email_id, path, name, content_type")
      .in("automatic_email_id", emailIds.slice(i, i + CHUNK))
      .order("created_at");
    if (error) throw error;
    for (const a of data) listed.set(a.automatic_email_id, [...(listed.get(a.automatic_email_id) ?? []), a]);
  }

  const download = downloader(supabase, downloads);

  return {
    async filesFor(sendId: string): Promise<Attachment[]> {
      const email = emailOf.get(sendId);
      const files = (email && listed.get(email)) || [];
      return Promise.all(files.map(async (f) => ({ filename: f.name, content: await download(f.path), contentType: f.content_type })));
    },
  };
}

/**
 * One automatic email's attachments, for "Send test to my inbox": read with the admin's own access, which the
 * bucket allows. Throws when a file can't be read, so the test never goes out without it.
 */
export async function emailAttachments(supabase: SupabaseClient<Database>, emailId: string): Promise<Attachment[]> {
  const { data, error } = await supabase
    .from("automatic_email_attachments")
    .select("path, name, content_type")
    .eq("automatic_email_id", emailId)
    .order("created_at");
  if (error) throw error;
  const download = downloader(supabase, new Map());
  return Promise.all(data.map(async (f) => ({ filename: f.name, content: await download(f.path), contentType: f.content_type })));
}

function downloader(supabase: SupabaseClient<Database>, downloads: Map<string, Promise<Buffer>>) {
  return (path: string) => {
    let file = downloads.get(path);
    if (!file) {
      file = supabase.storage
        .from(ATTACHMENT_BUCKET)
        .download(path)
        .then(async ({ data, error }) => {
          if (error || !data) throw new Error(`Couldn't read attachment ${path}: ${error?.message ?? "no data"}`);
          return Buffer.from(await data.arrayBuffer());
        });
      downloads.set(path, file);
    }
    return file;
  };
}
