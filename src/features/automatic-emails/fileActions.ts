"use server";

import { requireAdmin } from "@/features/auth/session";
import { createClient } from "@/lib/supabase/server";
import { ATTACHMENT_BUCKET, IMAGE_BUCKET, contentTypeFor, storageName } from "./files";

/*
 * The automatic emails editor's file writes. Uploads go straight from the browser to Storage through a
 * signed URL made here (with the admin's own session, so the bucket policies apply); the file is then
 * recorded on the email. Like actions.ts, these return a small result instead of throwing.
 */

type Upload = { ok: true; signedUrl: string; path: string; contentType: string } | { ok: false };

function failed(what: string, error: { message: string }): { ok: false } {
  console.error(`${what} failed:`, error.message);
  return { ok: false };
}

async function signedUpload(bucket: string, path: string, contentType: string): Promise<Upload> {
  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(bucket).createSignedUploadUrl(path);
  if (error) return failed(`createSignedUploadUrl (${bucket})`, error);
  return { ok: true, signedUrl: data.signedUrl, path, contentType };
}

/** Where to upload an image for a message, and the public URL it will have. */
export async function startImageUpload(fileName: string): Promise<(Upload & { ok: true; publicUrl: string }) | { ok: false }> {
  await requireAdmin();
  const contentType = contentTypeFor(fileName);
  if (!contentType?.startsWith("image/")) return { ok: false };
  const upload = await signedUpload(IMAGE_BUCKET, `${crypto.randomUUID()}/${storageName(fileName)}`, contentType);
  if (!upload.ok) return upload;
  const supabase = await createClient();
  return { ...upload, publicUrl: supabase.storage.from(IMAGE_BUCKET).getPublicUrl(upload.path).data.publicUrl };
}

/** Where to upload an attachment. Record it with addAttachment once it's there. */
export async function startAttachmentUpload(fileName: string): Promise<Upload> {
  await requireAdmin();
  const contentType = contentTypeFor(fileName);
  if (!contentType) return { ok: false };
  return signedUpload(ATTACHMENT_BUCKET, `${crypto.randomUUID()}/${storageName(fileName)}`, contentType);
}

/** Puts an uploaded file on a draft. The database checks the file is there and the email's limits. */
export async function addAttachment(emailId: string, path: string, name: string): Promise<{ ok: true; id: string } | { ok: false }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("add_automatic_email_attachment", { p_email_id: emailId, p_path: path, p_name: name });
  if (error) return failed("add_automatic_email_attachment", error);
  return { ok: true, id: data };
}

/** Takes an attachment off a draft, and deletes the file once no email uses it. */
export async function removeAttachment(id: string): Promise<{ ok: boolean }> {
  await requireAdmin();
  const supabase = await createClient();
  const { data: path, error } = await supabase.rpc("remove_automatic_email_attachment", { p_id: id });
  if (error) return failed("remove_automatic_email_attachment", error);
  if (path) {
    // The attachment is already off the email; a file left behind costs storage, not correctness.
    const removed = await supabase.storage.from(ATTACHMENT_BUCKET).remove([path]);
    if (removed.error) console.error("Deleting an unused attachment failed:", path, removed.error.message);
  }
  return { ok: true };
}
