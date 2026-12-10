"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertDialog,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/AlertDialog";
import { Button } from "@/components/ui/Button";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { useLabLoad, useStateLab } from "@/app/design/_state-lab/useStateLab";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import {
  createAutomaticEmail,
  duplicateAutomaticEmail,
  loadEmailOutbox,
  publishAutomaticEmail,
  saveAutomaticEmail,
  sendAutomaticEmailTest,
  setEmailFallback,
  unpublishAutomaticEmail,
} from "@/features/automatic-emails/actions";
import type { Recipient } from "@/features/automatic-emails/model";
import { FooterContent } from "@/features/email-footer/FooterContent";
import { addAttachment, removeAttachment, startAttachmentUpload, startImageUpload } from "@/features/automatic-emails/fileActions";
import { putFile } from "@/features/automatic-emails/files";
import { type AutomaticEmail, SEED, audienceSentence, defaultFor, delayRefused, displayName, effectiveAudience, isDiscardable, upcomingRecipients, missingAttachment, newEmail, timingPhrase } from "../_data";
import { type RealInitial, type TagCatalog, tagCatalog, toDesign, toEligible, toPatch } from "../_real";
import { EmailEditor, type RealEditor } from "./EmailEditor";
import { Notice, Page, PageTitle } from "./parts";
import { EmailList } from "./EmailList";
import { MemberRows } from "./parts";
import { TagsProvider } from "./tags";
import { ArrowLeft } from "lucide-react";
import { Icon } from "@/components/ui/Icon";

/** "idle": a new email nobody has touched yet, so there is nothing saved to report. */
export type SaveStatus = "idle" | "saved" | "saving" | "error";
type ModalKind = "publish" | "unpublish" | "leave";

/** How long "Undo" works after moving an email to trash. The server call is held back this long. */
const UNDO_MS = 5000;

/** A failed write whose design has no wording of its own (docs/launch/gaps/automatic-emails.md: Copy to confirm). */
const SOMETHING_WRONG = "Something went wrong. Try again.";

/** A dialog's action failed: true shows the design's "Couldn't …" line; a string shows that instead. */
type ConfirmResult = string | true | null;

function clone<T>(x: T): T {
  return JSON.parse(JSON.stringify(x)) as T;
}
/** Comparable form of a field: empty docs, empty lists, "", 0 and missing all count as blank. */
function norm(v: unknown) {
  const json = JSON.stringify(v ?? null);
  // Only rich-text docs can be blank; other objects (like the audience) always count.
  const blankDoc = typeof v === "object" && v !== null && json.includes('"type":"doc"') && !/"type":"(text|personalizedText|emailImage|image)"/.test(json);
  return v == null || v === "" || v === 0 || blankDoc || (Array.isArray(v) && v.length === 0) ? "" : json;
}

/** A new email on real data has a local id until its first save creates it in the database. */
const isNew = (id: string) => id.startsWith("new-");
/** An email by its id, or by the id it had before its first save (still in the URL for a moment). */
const byKey = (list: AutomaticEmail[], key: string | null) => (key ? list.find((e) => e.id === key || e.clientKey === key) : undefined);
const stableKey = (e: AutomaticEmail) => e.clientKey ?? e.id;
let localCount = 0;
const nextLocalId = () => `new-${++localCount}`;

/**
 * Prototype scenarios come from the URL: `?empty` starts with no emails, `?failSaves` makes every save fail.
 * With `initial` (real data, from the server page) the screen reads and writes the database instead of the demo.
 */
export function AutomaticEmails({ empty, failSaves, initial }: { empty: boolean; failSaves: boolean; initial?: RealInitial }) {
  return (
    <AppToastProvider>
      <Screen empty={empty} failSaves={failSaves} initial={initial} />
    </AppToastProvider>
  );
}

/** The demo keeps its emails for this browser tab, so a reload (or a code change while reviewing) doesn't lose a new draft. */
const DEMO_KEY = "sdc-design-automatic-emails";

/** Long names and descriptions, for the Long text state. */
function longText(e: AutomaticEmail): AutomaticEmail {
  return {
    ...e,
    name: `${e.name}: a much longer name someone typed to tell this email apart from every other one the team has ever written`.slice(0, 200),
    description: `${e.description ?? ""} It also says a lot more than usual, so it runs far past the end of the row and right up to the limit`.slice(0, 80),
  };
}

/** The real emails in the design's terms, or null when the emails, or the tags or tiers (needed to name them), didn't load. */
function loadReal(initial: RealInitial): { catalog: TagCatalog; emails: AutomaticEmail[] } | null {
  if (!initial.emails || !initial.tags || !initial.tiers) return null;
  const catalog = tagCatalog(initial.tags, initial.tiers, initial.emails);
  return { catalog, emails: initial.emails.map((e) => toDesign(e, catalog)) };
}

function Screen({ empty: emptyProp, failSaves: failSavesProp, initial }: { empty: boolean; failSaves: boolean; initial?: RealInitial }) {
  const { toast } = useToast();
  const real = !!initial;
  const lab = useStateLab({
    data: [
      { id: "tags-failed", label: "Couldn't load tags", description: "The emails load but the tag list doesn't: the chips say so and offer Try again; pills still show tag names." },
      { id: "published-empty", label: "No published emails", description: "Nothing is published: Published is empty and offers Go to drafts." },
      { id: "drafts-empty", label: "No drafts", description: "Every email is published or in trash: Drafts is empty and offers New automatic email." },
      { id: "trash-empty", label: "Trash is empty", description: "Nothing has been moved to trash: Trash is empty, with no action." },
    ],
    actions: [
      { id: "duplicate-failed", label: "Couldn't duplicate", description: "The copy isn't made: a banner over the list says so, with Try again." },
      { id: "publish-failed", label: "Couldn't publish", description: "Publish fails: the dialog stays open with the error; the email stays a draft." },
      { id: "trash-failed", label: "Couldn't move to trash", description: "Move to trash fails: a banner over the list says so, with Try again; the email stays where it was." },
    ],
    notApplicable: ["noPermission", "sessionExpired", "offline", "reconnecting", "readOnly", "sectionFailed", "sectionEmpty", "partialData", "staleData", "singleItem", "conflict", "rateLimited", "actionDenied", "undoExpired", "validationError", "saving"],
  });
  const [banner, setBanner] = useState<ReactNode>(null);
  const load = useLabLoad(lab);
  const empty = emptyProp || lab.empty;
  const failSaves = failSavesProp || lab.saveFailed;

  // Real data: the tag list the page loaded with is kept, so a name on screen always maps back to the same id.
  const [realLoad, setRealLoad] = useState(() => (initial ? loadReal(initial) : null));
  const catalog = realLoad?.catalog ?? null;
  const [emails, setEmails] = useState<AutomaticEmail[]>(() => (initial ? (realLoad?.emails ?? []) : emptyProp ? [] : clone(SEED)));
  // After Try again, the first load that works replaces the empty list. Later re-renders keep the admin's edits.
  if (initial && !realLoad) {
    const next = loadReal(initial);
    if (next) {
      setRealLoad(next);
      setEmails(next.emails);
    }
  }
  const realLoadFailed = real && !realLoad;
  const [fallbacks, setFallbacks] = useState<Record<string, string>>(() => initial?.fallbacks ?? {});

  const restored = useRef(false);
  useEffect(() => {
    // Read storage once: in development React runs effects twice, and a second read would see the
    // starting data the save below has just written, losing the restored drafts.
    if (real || emptyProp || restored.current) return;
    try {
      const saved = sessionStorage.getItem(DEMO_KEY);
      // Restoring after the first render keeps the server and browser markup the same.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setEmails(JSON.parse(saved) as AutomaticEmail[]);
    } catch {
      // No storage (private window): the demo starts fresh each load.
    }
    restored.current = true;
  }, [emptyProp, real]);
  const firstSave = useRef(true);
  useEffect(() => {
    if (real || !restored.current) return;
    // Skip the save in the same pass as the restore: state still holds the starting data then.
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    try {
      sessionStorage.setItem(DEMO_KEY, JSON.stringify(emails));
    } catch {
      // Ignore: storage is a convenience for reviewing.
    }
  }, [emails, real]);
  /* The last version of each email the database has (or the demo "saved"), by stable key. Real data: leaving
     after a save failed puts the email back to this, so the list never shows a change that didn't save. */
  const lastSaved = useRef<Map<string, AutomaticEmail> | null>(null);
  if (lastSaved.current === null) lastSaved.current = new Map(emails.map((e) => [stableKey(e), clone(e)]));
  const snapshot = (e: AutomaticEmail) => lastSaved.current!.set(stableKey(e), clone(e));
  // Which email is open lives in the URL (?email=…), so the browser's back button returns to the list
  // with its tab and tag filter as they were.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const editId = params.get("email");
  const goTo = (email: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (email) next.set("email", email);
    else next.delete("email");
    const qs = next.toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    // Offline, a router navigation can't fetch the page and falls through to the browser's own error page.
    if (!navigator.onLine) window.history.pushState(null, "", url);
    else router.push(url);
  };
  // The save timer reads the latest edits when it fires, not the ones from when it started.
  const emailsRef = useRef(emails);
  useEffect(() => {
    emailsRef.current = emails;
  }, [emails]);
  /* Save status, timer and generation per email (by stable key), so leaving one email mid-save and
     opening another never mixes them up, and coming back shows that email's own "Saved / Not saved". */
  const [statuses, setStatuses] = useState<Record<string, SaveStatus>>({});
  const statusRef = useRef<Record<string, SaveStatus>>({});
  const setStatus = (key: string, status: SaveStatus) => {
    statusRef.current = { ...statusRef.current, [key]: status };
    setStatuses((m) => (m[key] === status ? m : { ...m, [key]: status }));
  };
  const [modal, setModal] = useState<{ kind: ModalKind; id: string } | null>(null);
  // New ids continue after the highest one in use, so restored emails never collide with new ones.
  const newId = () =>
    real ? nextLocalId() : `e${Math.max(99, ...emailsRef.current.map((e) => Number(e.id.replace(/\D/g, "")) || 0)) + 1}`;
  const saveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  // Real saves run one at a time, so a slow one can't land after a newer one. Only the newest for an email sets its status.
  const saving = useRef<Promise<unknown>>(Promise.resolve());
  const saveGens = useRef(new Map<string, number>());
  const bumpGen = (key: string) => {
    const gen = (saveGens.current.get(key) ?? 0) + 1;
    saveGens.current.set(key, gen);
    return gen;
  };
  /** The stable key of an email by its id or key (a new email keeps its local id as its key). */
  const keyFor = (id: string) => {
    const e = byKey(emailsRef.current, id);
    return e ? stableKey(e) : id;
  };
  /** Runs after every earlier save, even one that threw, and never breaks the queue for later ones. */
  function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = saving.current.catch(() => {}).then(job);
    saving.current = run.catch(() => {});
    return run;
  }

  const cur = byKey(emails, editId);
  const saved: SaveStatus = (cur && statuses[stableKey(cur)]) || "saved";

  function patchEmail(id: string, patch: Partial<AutomaticEmail>) {
    const apply = (list: AutomaticEmail[]) => list.map((e) => (e.id === id || e.clientKey === id ? { ...e, ...patch } : e));
    emailsRef.current = apply(emailsRef.current);
    setEmails(apply);
  }

  /**
   * Real data: writes the email as it is now. A new email is created first; it keeps its local id as its key
   * (so the editor isn't rebuilt) and the address changes to its real id without a reload.
   */
  async function persist(key: string): Promise<boolean> {
    const e = byKey(emailsRef.current, key);
    if (!e || !catalog) return false;
    let id = e.id;
    if (isNew(id)) {
      const created = await createAutomaticEmail();
      if (!created.ok) return false;
      const local = e.id;
      id = created.id;
      const swap = (list: AutomaticEmail[]) => list.map((x) => (x.id === local ? { ...x, id: created.id, clientKey: local } : x));
      emailsRef.current = swap(emailsRef.current);
      setEmails(swap);
      const next = new URLSearchParams(window.location.search);
      if (next.get("email") === local) {
        next.set("email", id);
        window.history.replaceState(null, "", `${pathname}?${next}`);
      }
    }
    const latest = byKey(emailsRef.current, id);
    if (!latest || latest.state !== "draft") return true;
    const result = await saveAutomaticEmail(id, toPatch(latest, catalog));
    if (!result.ok) return false;
    if (!delayRefused(latest)) {
      snapshot(latest);
      return true;
    }
    const last = lastSaved.current!.get(stableKey(latest));
    snapshot({ ...latest, delay: last?.delay ?? "same", days: last?.days ?? defaultFor("days"), unit: last?.unit ?? "days", daysEdited: last?.daysEdited ?? false });
    return false;
  }
  /** Real data: the email's database id, saving a new email first so a file has an email to belong to. */
  async function savedId(key: string): Promise<string | null> {
    const e = byKey(emailsRef.current, key);
    if (e && !isNew(e.id)) return e.id;
    await enqueue(() => persistSafe(key));
    const after = byKey(emailsRef.current, key);
    return after && !isNew(after.id) ? after.id : null;
  }

  /** persist, but a thrown server action (network blip, 5xx, deploy) counts as a failed save. */
  async function persistSafe(key: string): Promise<boolean> {
    try {
      return await persist(key);
    } catch (error) {
      console.error("Saving the automatic email failed:", error);
      return false;
    }
  }

  /** The save for one email, now. Real data: queued behind earlier saves. */
  function runSave(key: string, gen: number, manual: boolean): Promise<unknown> {
    saveTimers.current.delete(key);
    if (real) {
      return enqueue(async () => {
        const ok = await persistSafe(key);
        if (gen !== saveGens.current.get(key)) return;
        // A failed save shows inline in the editor (errors aren't toasts: they can vanish unread).
        setStatus(key, ok ? "saved" : "error");
        const e = byKey(emailsRef.current, key);
        if (ok && manual && e) toast({ title: `“${displayName(e)}” saved as a draft`, description: "It won't send until you publish it." });
      });
    }
    if (failSaves) {
      // A failed save shows inline in the editor (errors aren't toasts: they can vanish unread).
      setStatus(key, "error");
      return Promise.resolve();
    }
    const e = byKey(emailsRef.current, key);
    if (e && delayRefused(e)) {
      setStatus(key, "error");
      return Promise.resolve();
    }
    if (e) snapshot(e);
    setStatus(key, "saved");
    if (manual && e) toast({ title: `“${displayName(e)}” saved as a draft`, description: "It won't send until you publish it." });
    return Promise.resolve();
  }

  // Demo: a simulated save; `failSaves` makes every attempt fail. A manual save also confirms with a toast.
  function save(id: string, manual = false) {
    const key = keyFor(id);
    clearTimeout(saveTimers.current.get(key));
    setStatus(key, "saving");
    const gen = bumpGen(key);
    saveTimers.current.set(
      key,
      setTimeout(() => void runSave(key, gen, manual), manual ? 400 : 700),
    );
  }
  /** Sends an email's waiting save now instead of when its timer fires. Resolves once every queued save is done. */
  function flush(key: string): Promise<unknown> {
    if (saveTimers.current.has(key)) {
      clearTimeout(saveTimers.current.get(key));
      void runSave(key, saveGens.current.get(key) ?? 0, false);
    }
    return saving.current;
  }
  /** Drops an email's waiting save (it's being trashed or left on demo data). */
  function dropSave(key: string) {
    clearTimeout(saveTimers.current.get(key));
    saveTimers.current.delete(key);
    bumpGen(key);
  }
  const flushRef = useRef(flush);
  useEffect(() => {
    // Unmounting (another admin page): every waiting save goes now rather than being lost.
    const timers = saveTimers.current;
    return () => {
      for (const key of [...timers.keys()]) {
        if (real) void flushRef.current(key);
        else clearTimeout(timers.get(key));
      }
    };
  }, [real]);

  function update(patch: Partial<AutomaticEmail>) {
    if (!editId) return;
    // The editors report their content once on mount; only a real change counts as an edit worth saving.
    const current = byKey(emailsRef.current, editId) as Record<string, unknown> | undefined;
    const changed = Object.entries(patch).some(([k, v]) => norm(current?.[k]) !== norm(v));
    if (!changed) return;
    patchEmail(editId, patch);
    if (current?.state === "draft") save(editId);
  }

  // Real data: one fallback per personalized field, shared by every email. Put back if it doesn't save.
  function changeFallback(id: string, value: string) {
    const before = fallbacks[id];
    setFallbacks((f) => ({ ...f, [id]: value }));
    const revert = () => {
      setFallbacks((f) => {
        const next = { ...f };
        if (before === undefined) delete next[id];
        else next[id] = before;
        return next;
      });
      toast({ title: SOMETHING_WRONG });
    };
    void setEmailFallback(id, value)
      .then((result) => {
        if (!result.ok) revert();
      })
      .catch(revert);
  }

  // Real data: who the Outbox has the open email queued for, and its edited / approved / waiting counts.
  const [outbox, setOutbox] = useState<Record<string, Recipient[] | "failed">>({});
  const curId = cur?.id;
  const curState = cur?.state;
  useEffect(() => {
    if (!real || !curId || isNew(curId) || curState !== "published") return;
    let live = true;
    void loadEmailOutbox(curId).then((result) => {
      if (!live) return;
      if (!result.ok) {
        setOutbox((o) => ({ ...o, [curId]: "failed" }));
        return;
      }
      setOutbox((o) => ({ ...o, [curId]: result.recipients }));
      const apply = (list: AutomaticEmail[]) => list.map((e) => (e.id === curId ? { ...e, ...result.counts } : e));
      emailsRef.current = apply(emailsRef.current);
      setEmails(apply);
    });
    return () => {
      live = false;
    };
  }, [real, curId, curState]);

  /** Each email keeps its own save status, so reopening one whose save failed still says so. */
  function open(id: string, fresh = false) {
    if (fresh) setStatus(id, "idle");
    goTo(id);
  }

  /* Focus follows the page (WAI-ARIA, GOV.UK): opening an email starts at the top with focus on its
     title (the title field for a draft), and coming back puts focus on the email you opened. */
  const lastOpened = useRef<string | null>(null);
  useEffect(() => {
    if (editId) {
      const opened = byKey(emailsRef.current, editId);
      const key = opened ? stableKey(opened) : editId;
      // A new email getting its real id on first save is the same page: leave focus where the admin is typing.
      if (lastOpened.current === key) return;
      window.scrollTo({ top: 0 });
      lastOpened.current = key;
      (document.getElementById("title-input") ?? document.getElementById("editor-title"))?.focus();
    } else if (lastOpened.current) {
      const id = byKey(emailsRef.current, lastOpened.current)?.id ?? lastOpened.current;
      document.querySelector<HTMLButtonElement>(`[data-email-id="${CSS.escape(id)}"]`)?.focus();
      lastOpened.current = null;
    }
  }, [editId]);

  function create() {
    const id = newId();
    // Real data: a tag email starts from the first tag, as the demo does, so the picker never opens blank.
    const e = real ? { ...newEmail(id), tag: catalog?.names[0] ?? "" } : newEmail(id);
    setEmails((list) => [...list, e]);
    snapshot(e);
    open(id, true);
  }

  function duplicateFailed(e: AutomaticEmail) {
    setBanner(
      <Notice tone="danger" alert>
        Couldn&apos;t duplicate “{displayName(e)}”. Check your connection, then try again.{" "}
        <Button $variant="outline" $size="sm" onClick={() => void duplicate(e)}>
          Try again
        </Button>
      </Notice>,
    );
  }

  /** A draft "Copy of …" that opens straight away, with a toast. */
  async function duplicate(e: AutomaticEmail) {
    if (lab.is("duplicate-failed")) return duplicateFailed(e);
    let id = newId();
    if (real) {
      await flush(keyFor(e.id));
      let result: Awaited<ReturnType<typeof duplicateAutomaticEmail>>;
      try {
        result = await duplicateAutomaticEmail(e.id);
      } catch {
        result = { ok: false };
      }
      if (!result.ok) return duplicateFailed(e);
      id = result.id;
    }
    setBanner(null);
    const copy: AutomaticEmail = {
      ...clone(e),
      id,
      // As duplicate_automatic_email names it.
      name: real ? `Copy of ${e.name}`.slice(0, 200) : `Copy of ${e.name}`,
      state: "draft",
      edited: 0,
      approved: 0,
      waiting: 0,
      wasPublished: false,
      clientKey: undefined,
    };
    setEmails((list) => [...list, copy]);
    snapshot(copy);
    open(id);
    toast({ title: `“${displayName(copy)}” created as a draft` });
  }

  /* Moving to trash has no confirmation: the email moves at once and a toast offers Undo for 5 seconds.
     The server call waits until then, so Undo never has to bring anything back. It's sent straight away if
     the page is hidden, closed or left, through a keepalive request that outlives the tab, and on real data a
     close while it's still on its way asks the browser to wait. If it fails, the email goes back where it was and a banner says so. */
  /* Discarding a never-published draft is the same call (it goes to trash on the server), but the
     Trash tab never lists emails that were never published, so to the admin it's simply gone. */
  const pendingTrash = useRef(new Map<string, { email: AutomaticEmail; timer: ReturnType<typeof setTimeout> }>());
  const trashing = useRef(0);
  const trashRef = useRef<(e: AutomaticEmail) => void>(() => {});
  const realRef = useRef(real);
  function commitTrash(id: string) {
    const p = pendingTrash.current.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    pendingTrash.current.delete(id);
    // The demo's state is already trash; a new email that was never saved has nothing on the server.
    if (!realRef.current || isNew(id)) return;
    trashing.current += 1;
    const putBack = () => {
      const apply = (list: AutomaticEmail[]) => list.map((x) => (x.id === id ? { ...x, state: p.email.state } : x));
      emailsRef.current = apply(emailsRef.current);
      setEmails(apply);
      trashFailed(p.email);
    };
    // A route with keepalive, not a server action: the request survives the tab closing (see the route).
    void fetch("/api/automatic-emails/trash", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
      keepalive: true,
    })
      .then((res) => {
        if (!res.ok) putBack();
      })
      .catch(putBack)
      .finally(() => {
        trashing.current -= 1;
      });
  }
  function commitAllTrash() {
    for (const id of [...pendingTrash.current.keys()]) commitTrash(id);
  }
  function trashFailed(e: AutomaticEmail) {
    setBanner(
      <Notice tone="danger" alert>
        Couldn&apos;t {isDiscardable(e) ? "discard" : "move"} “{displayName(e)}”{isDiscardable(e) ? "" : " to trash"}. Check your connection, then try again.{" "}
        <Button $variant="outline" $size="sm" onClick={() => trashRef.current(e)}>
          Try again
        </Button>
      </Notice>,
    );
  }
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") commitAllTrash();
    };
    const onUnload = (event: BeforeUnloadEvent) => {
      commitAllTrash();
      if (trashing.current > 0) event.preventDefault();
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", commitAllTrash);
    window.addEventListener("beforeunload", onUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", commitAllTrash);
      window.removeEventListener("beforeunload", onUnload);
      commitAllTrash();
    };
    // Registered once; it reads only refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function trash(e: AutomaticEmail) {
    if (lab.is("trash-failed")) {
      // From the list, a banner says so. From the editor nothing is shown yet: the editor needs an
      // inline error slot for this (it isn't edited here), so for now it stays open and unchanged.
      if (!editId) trashFailed(e);
      return;
    }
    setBanner(null);
    const id = e.id;
    const discard = isDiscardable(e);
    // As before: an edit still waiting to save is dropped with the email, and reopening it after Undo reads "Saved".
    const key = keyFor(id);
    dropSave(key);
    if (statusRef.current[key] === "saving" || statusRef.current[key] === "error") setStatus(key, "saved");
    patchEmail(id, { state: "trash" });
    if (editId) goTo(null);
    const timer = setTimeout(() => commitTrash(id), UNDO_MS);
    pendingTrash.current.set(id, { email: e, timer });
    toast({
      title: discard ? `“${displayName(e)}” discarded` : `“${displayName(e)}” moved to trash`,
      actionLabel: "Undo",
      onAction: () => {
        const p = pendingTrash.current.get(id);
        if (!p) {
          toast({
            title: "It's too late to undo",
            description: discard ? "Discarded drafts can't be brought back." : "Emails in trash can't be restored.",
          });
          return;
        }
        clearTimeout(p.timer);
        pendingTrash.current.delete(id);
        patchEmail(id, { state: p.email.state });
        toast({ title: `“${displayName(e)}” restored` });
      },
    });
  }
  useEffect(() => {
    trashRef.current = trash;
    realRef.current = real;
    flushRef.current = flush;
  });

  /**
   * After the editor closes an email, however it closed (Back in the page, the browser's Back, opening
   * another email). A new email left untouched is removed. Real data: an edit still waiting is saved now;
   * if that save fails, the list goes back to what's saved and a toast says so.
   */
  async function settle(key: string) {
    const e = byKey(emailsRef.current, key);
    if (!e) return;
    const status = statusRef.current[key];
    if (status === "idle") {
      // A new email left untouched was never saved, so it doesn't stay behind as an empty draft.
      if (e.state === "draft") setEmails((list) => list.filter((x) => stableKey(x) !== key));
      return;
    }
    if (!real) {
      // Demo: as before, a save still waiting is dropped and the email counts as saved.
      dropSave(key);
      if (status === "saving" || status === "error") setStatus(key, "saved");
      return;
    }
    if (e.state !== "draft" || !status || status === "saved") return;
    // Finish the last save in the background; if it can't, the list goes back to what's saved.
    clearTimeout(saveTimers.current.get(key));
    saveTimers.current.delete(key);
    const gen = bumpGen(key);
    setStatus(key, "saving");
    const ok = await enqueue(() => persistSafe(key));
    // Reopened and edited again meanwhile: the newer save owns the status.
    if (gen !== saveGens.current.get(key)) return;
    if (ok) {
      setStatus(key, "saved");
      return;
    }
    const last = lastSaved.current!.get(key);
    const now = byKey(emailsRef.current, key);
    const revert = (list: AutomaticEmail[]) =>
      !now || isNew(now.id) ? list.filter((x) => stableKey(x) !== key) : list.map((x) => (stableKey(x) === key && last ? { ...last, id: x.id, clientKey: x.clientKey } : x));
    emailsRef.current = revert(emailsRef.current);
    setEmails(revert);
    setStatus(key, "saved");
    toast({ title: "Your latest changes didn't save." });
  }
  const settleRef = useRef(settle);
  useEffect(() => {
    settleRef.current = settle;
  });
  const prevEditId = useRef(editId);
  useEffect(() => {
    const prev = prevEditId.current;
    prevEditId.current = editId;
    if (!prev) return;
    const key = keyFor(prev);
    // A new email getting its real id on first save is the same email, still open.
    if (editId && keyFor(editId) === key) return;
    void settleRef.current(key);
  }, [editId]);

  function leave() {
    goTo(null);
  }

  /** Real data: what's saved is what the test sends, so the latest edits go first, as for Publish. */
  async function sendTest(key: string, personId: string | null): Promise<boolean> {
    clearTimeout(saveTimers.current.get(key));
    saveTimers.current.delete(key);
    const gen = bumpGen(key);
    setStatus(key, "saving");
    const ok = await enqueue(() => persistSafe(key));
    if (gen === saveGens.current.get(key)) setStatus(key, ok ? "saved" : "error");
    const id = byKey(emailsRef.current, key)?.id;
    if (!ok || !id || isNew(id)) {
      toast({ title: "Your latest changes didn't save." });
      return false;
    }
    let message: string | undefined;
    try {
      const result = await sendAutomaticEmailTest(id, personId);
      if (result.status === "success") return true;
      message = result.message;
    } catch (error) {
      console.error("Sending the test failed:", error);
    }
    toast({ title: message ?? SOMETHING_WRONG });
    return false;
  }

  async function confirm(): Promise<ConfirmResult> {
    if (!modal) return null;
    const e = byKey(emails, modal.id);
    if (!e) {
      setModal(null);
      return null;
    }
    if (modal.kind === "leave") {
      // Only reached when the last save failed.
      setModal(null);
      leave();
      return null;
    }
    if (modal.kind === "unpublish") {
      if (real) {
        const result = await unpublishAutomaticEmail(e.id);
        if (!result.ok) return true;
      }
      setModal(null);
      patchEmail(e.id, { state: "draft", wasPublished: true, waiting: e.waiting + e.approved, approved: 0, edited: 0 });
      setStatus(stableKey(e), "saved");
      toast({ title: `“${displayName(e)}” unpublished`, description: "Sending is paused until you publish it again." });
      return null;
    }
    // Publish. Real data: what's saved is what publishes, so the latest edits go first.
    let id = e.id;
    if (real) {
      const key = keyFor(modal.id);
      clearTimeout(saveTimers.current.get(key));
      saveTimers.current.delete(key);
      const gen = bumpGen(key);
      setStatus(key, "saving");
      const ok = await enqueue(() => persistSafe(modal.id));
      if (gen === saveGens.current.get(key)) setStatus(key, ok ? "saved" : "error");
      if (!ok) return true;
      id = byKey(emailsRef.current, modal.id)?.id ?? e.id;
      // A thrown action is caught by the dialog, which shows its "Couldn't publish" line.
      const result = await publishAutomaticEmail(id);
      if (!result.ok) return true;
      if (result.blockers.length) return `To publish: ${result.blockers.join(", ")}.`;
    }
    setModal(null);
    patchEmail(id, { state: "published", wasPublished: true });
    toast({ title: `“${displayName(e)}” published`, description: "It starts sending on schedule." });
    return null;
  }

  const modalEmail = modal && byKey(emails, modal.id);

  // What the list shows for the State lab's data states.
  let shownEmails = empty ? [] : emails;
  if (lab.is("published-empty")) shownEmails = shownEmails.filter((e) => e.state !== "published");
  if (lab.is("drafts-empty")) shownEmails = shownEmails.filter((e) => e.state !== "draft");
  if (lab.is("trash-empty")) shownEmails = shownEmails.filter((e) => e.state !== "trash");
  if (lab.longText) shownEmails = shownEmails.map(longText);
  if (lab.manyItems) shownEmails = manyEmails(shownEmails);

  const queued = cur && outbox[cur.id];
  const realEditor: RealEditor | undefined =
    real && cur
      ? {
          // Only a published email has a queue; a draft's audience has no backend to preview (gaps file).
          eligible: cur.state === "published" && Array.isArray(queued) ? toEligible(queued) : null,
          recipients: Array.isArray(queued) ? queued : [],
          fallbacks,
          onFallbackChange: changeFallback,
          footer: initial?.footer ? <FooterContent doc={initial.footer} /> : null,
          replyTo: initial?.replyTo ?? null,
          sendTest: (personId) => sendTest(stableKey(cur), personId),
          uploadImage: uploadMessageImage,
          uploadAttachment: async (file, onProgress) => {
            const start = await startAttachmentUpload(file.name);
            if (!start.ok) throw new Error("Couldn't start the upload");
            await putFile(start.signedUrl, file, start.contentType, onProgress);
            const id = await savedId(stableKey(cur));
            if (!id) throw new Error("Couldn't save the email");
            const added = await addAttachment(id, start.path, file.name);
            if (!added.ok) throw new Error("Couldn't attach the file");
            return added.id;
          },
          removeAttachment: (id) => {
            void removeAttachment(id).then((r) => {
              if (!r.ok) toast({ title: "Couldn't remove the attachment", description: "Reload the page and try again." });
            });
          },
        }
      : undefined;

  const screen = (
    <>
      {editId && !realLoadFailed && (!cur || lab.notFound) ? (
        <NotFound onBack={() => goTo(null)} />
      ) : cur && !realLoadFailed ? (
        <EmailEditor
          key={stableKey(cur)}
          email={cur}
          real={realEditor}
          saved={saved}
          onUpdate={update}
          onRetrySave={() => save(cur.id)}
          onAsk={(kind) => (kind === "trash" ? trash(cur) : setModal({ kind, id: cur.id }))}
          // Only a failed save asks; one still on its way finishes in the background (settle).
          onBack={() => (cur.state === "draft" && saved === "error" ? setModal({ kind: "leave", id: cur.id }) : leave())}
        />
      ) : (
        <EmailList
          emails={shownEmails}
          loading={load}
          loadFailed={lab.loadFailed || realLoadFailed}
          onRetry={() => router.refresh()}
          tagsFailed={lab.is("tags-failed")}
          onRetryTags={() => router.refresh()}
          banner={banner}
          onCreate={create}
          onOpen={open}
          onDuplicate={(e) => void duplicate(e)}
          onTrash={trash}
        />
      )}

      <AlertDialog open={!!modalEmail} onOpenChange={(isOpen) => !isOpen && setModal(null)}>
        {modal && modalEmail && (
          <ConfirmContent
            kind={modal.kind}
            email={modalEmail}
            real={real}
            failed={modal.kind === "publish" && lab.is("publish-failed")}
            onConfirm={() => confirm()}
          />
        )}
      </AlertDialog>
    </>
  );
  return catalog ? <TagsProvider value={catalog}>{screen}</TagsProvider> : screen;
}

/** Dialogs open focused on themselves, not on a button: the title and text are read first, and Tab goes in order. */
function focusDialogItself(event: Event) {
  event.preventDefault();
  (event.currentTarget as HTMLElement | null)?.focus();
}

function confirmCopy(kind: ModalKind, e: AutomaticEmail, real: boolean) {
  const name = displayName(e);
  if (kind === "unpublish") {
    const lines = ["Sending stops until you publish again."];
    if (e.edited) lines.push(`${e.edited}${e.edited === 1 ? " email you edited in the Outbox" : " emails you edited in the Outbox"} will lose those edits.`);
    if (e.approved) lines.push(`${e.approved}${e.approved === 1 ? " email you approved needs" : " emails you approved need"} approval again.`);
    if (e.waiting) lines.push(`${e.waiting}${e.waiting === 1 ? " email waiting for review comes" : " emails waiting for review come"} back when you publish.`);
    return { title: `Unpublish “${name}”?`, lines, confirm: "Unpublish", cancel: "Cancel", danger: false };
  }
  if (kind === "publish" && missingAttachment(e)) {
    return {
      title: "Publish without an attachment?",
      lines: ["The email mentions an attachment, but nothing is attached."],
      confirm: "Publish anyway",
      cancel: "Go back",
      danger: false,
    };
  }
  if (kind === "publish") {
    const lines = [`It sends ${timingPhrase(e)}.`, `Who gets it: ${audienceSentence(effectiveAudience(e))}`];
    if (e.wasPublished) {
      const back = e.waiting + e.approved;
      if (back) lines.push(`${back}${back === 1 ? " email comes" : " emails come"} back for review.`);
      // Real data: nothing counts who was missed while it was unpublished yet (gaps file), so the line is left out.
      if (!real) lines.push("2 members missed this email while it was unpublished. They wait for your approval in Waiting for you.");
    }
    return { title: `Publish “${name}”?`, lines, confirm: "Publish", cancel: "Cancel", danger: false };
  }
  return {
    title: "Leave without saving?",
    lines: ["Your latest changes didn't save. If you leave now, they're lost."],
    confirm: "Leave anyway",
    cancel: "Stay",
    danger: true,
  };
}

function ConfirmContent({
  kind,
  email,
  real,
  failed,
  onConfirm,
}: {
  kind: ModalKind;
  email: AutomaticEmail;
  real: boolean;
  /** The action fails (State lab): the dialog stays open and says so. */
  failed?: boolean;
  /** Resolves to null when it worked (the dialog closes), else what to say. */
  onConfirm: () => Promise<ConfirmResult>;
}) {
  const copy = confirmCopy(kind, email, real);
  const [error, setError] = useState<ConfirmResult>(null);
  const busy = useRef(false);
  const done = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const what = kind === "publish" ? "publish" : "do that";
  return (
    <AlertDialogContent
      onOpenAutoFocus={(event) => {
        opener.current = document.activeElement as HTMLElement | null;
        focusDialogItself(event);
      }}
      /* No trigger opens this dialog, so Radix has nowhere to put focus back. Focus returns to the button that
         opened it, or to the email's title once it's published or unpublished and that button is gone. */
      onCloseAutoFocus={(event) => {
        event.preventDefault();
        const target = done.current ? (document.getElementById("title-input") ?? document.getElementById("editor-title")) : opener.current;
        target?.focus();
      }}
    >
      <AlertDialogTitle>{copy.title}</AlertDialogTitle>
      {error && (
        <Notice tone="danger" alert>
          {typeof error === "string" ? error : <>Couldn&apos;t {what}. Check your connection, then try again.</>}
        </Notice>
      )}
      {copy.lines.map((line) => (
        <AlertDialogDescription key={line}>{line}</AlertDialogDescription>
      ))}
      {/* Real data can't preview a draft's audience yet (gaps file): the count is left out rather than guessed. */}
      {kind === "publish" && !real && !missingAttachment(email) && <EligibleAccordion email={email} />}
      <AlertDialogActions>
        <AlertDialogCancel asChild>
          <Button $variant="outline">{copy.cancel}</Button>
        </AlertDialogCancel>
        <Button
          $variant={copy.danger ? "danger" : "primary"}
          onClick={async () => {
            if (failed) return setError(true);
            if (busy.current) return;
            busy.current = true;
            // A thrown server action reads as the design's "Couldn't …" line, and the button works again.
            let result: ConfirmResult = true;
            try {
              result = await onConfirm();
              if (result === null && kind !== "leave") done.current = true;
            } catch {
              result = true;
            } finally {
              busy.current = false;
            }
            setError(result);
          }}
        >
          {copy.confirm}
        </Button>
      </AlertDialogActions>
    </AlertDialogContent>
  );
}

function EligibleAccordion({ email }: { email: AutomaticEmail }) {
  const members = upcomingRecipients(email);
  if (!members.length) return <AlertDialogDescription>No members are scheduled to get this yet.</AlertDialogDescription>;
  return (
    <>
      <AlertDialogDescription>
        {members.length === 1 ? "1 member is scheduled to get this." : `${members.length} members are scheduled to get this.`}
      </AlertDialogDescription>
      <Accordion type="single" collapsible>
        <AccordionItem value="members">
          <AccordionTrigger>View members</AccordionTrigger>
          <AccordionContent>
            <div>
              <MemberRows members={members} />
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </>
  );
}

/** Many emails, for the State lab: copies of the real ones, so pagination, search and chips have something to page. */
function manyEmails(emails: AutomaticEmail[]): AutomaticEmail[] {
  if (!emails.length) return emails;
  return Array.from({ length: 120 }, (_, i) => {
    const e = emails[i % emails.length];
    return { ...e, id: `${e.id}-many-${i}`, name: `${e.name} ${Math.floor(i / emails.length) + 1}` };
  });
}

/** An email link that doesn't exist any more (or never did). */
function NotFound({ onBack }: { onBack: () => void }) {
  return (
    <Page>
      <Button $variant="ghost" $size="sm" onClick={onBack} style={{ alignSelf: "flex-start" }}>
        <Icon icon={ArrowLeft} size={14} />
        Automatic emails
      </Button>
      <PageTitle id="editor-title" tabIndex={-1}>
        This automatic email doesn&apos;t exist
      </PageTitle>
      <p style={{ margin: 0, color: "var(--color-text-muted)" }}>It may have been moved to trash and removed, or the link is wrong.</p>
    </Page>
  );
}

/** Stores an image placed in a message and returns the public URL members' mail apps load it from. */
async function uploadMessageImage(file: File): Promise<string> {
  const start = await startImageUpload(file.name);
  if (!start.ok) throw new Error("Couldn't start the upload");
  await putFile(start.signedUrl, file, start.contentType);
  return start.publicUrl;
}
