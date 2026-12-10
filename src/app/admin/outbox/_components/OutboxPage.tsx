"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keyframes, styled } from "next-yak";
import { useHeldChanges, type OutboxChange } from "@/features/outbox/commit";
import type { OutboxInitial } from "@/features/outbox/queries";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import {
  SAVING_FOR,
  SEARCH_FOR,
  SLOW_SEARCH_FOR,
  useLabDeferred,
  useLabLoad,
  useStateLab,
} from "@/app/design/_state-lab/useStateLab";
import {
  automaticEmailHref,
  draftOf,
  templateFor,
  fmtDay,
  isLive,
  seedSends,
  SEND_TIME,
  setServerToday,
  SUNDAY_TODAY,
  TODAY,
  type Send,
  type TemplateKey,
} from "../_data";
import type { BulkKind, OpenEmail, PanelMode } from "../_types";
import { OutboxLockProvider, type Busy } from "../_lock";
import { manySends } from "../_manyItems";
import { shortDate as rowDate, listSends } from "../_recipients";
import { outboxData } from "../_longText";
import { OutboxDataProvider, type OutboxData } from "../_outboxData";
import { BulkDialog } from "./BulkDialog";
import { EmailView } from "./EmailView";
import { docsEqual, docToPlainText, isEmptyDoc } from "../_emailDoc";
import { OfflineBanner } from "./OfflineBanner";
import { OutboxAccessState } from "./OutboxAccessState";
import { OutboxCalendar } from "./OutboxCalendar";
import { ConflictDialog, SessionExpiredDialog, type Conflict } from "./OutboxDialogs";
import { OutboxStatePanel } from "./OutboxStatePanel";
import { RecipientsPanel } from "./RecipientsPanel";
import { useExtraSkipLinks } from "@/components/patterns/SkipLinks";
import { StaleStrip } from "./StatusStrip";

/*
 * The Outbox on a calendar: the left panel lists who an email is going to (For review, All, and
 * Couldn't send when something failed); the right side is the month calendar, which an email
 * replaces when you open one. With `initial` (page.tsx, real data) changes are held for their Undo and then
 * saved (features/outbox/commit.ts); without it the screen runs on demo data with the State lab.
 */

const Layout = styled.div`
  /* The list panel's side inset: the same 32px as every ListPage, so the title and rows line up with other pages. */
  --outbox-inset: var(--space-6);

  display: grid;
  grid-template-columns: minmax(0, var(--list-pane-width)) minmax(0, 1fr);
  align-items: start;
  min-height: 100vh;

  @media (max-width: 899px) {
    grid-template-columns: minmax(0, 1fr);
  }
  /* Phones: the 16px ListPage uses there. */
  @media (max-width: 767px) {
    --outbox-inset: var(--space-4);
  }
`;

const Main = styled.div`
  min-width: 0;
  padding: var(--space-5) var(--space-6) var(--space-8);

  /* Side by side, the calendar fills the page height; stacked, it stays its natural height. */
  @media (min-width: 900px) {
    display: flex;
    flex-direction: column;
    min-height: 100vh;
  }
`;

/* The email view arrives with a short fade and a 4px nudge, so moving to the next email reads as a change, not a jump. */
const arrive = keyframes`
  from {
    opacity: 0;
    transform: translateY(4px);
  }
`;

const Arrive = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1;
  min-width: 0;
  animation: ${arrive} var(--duration) var(--ease-out);
`;

/** How long a tab switch takes to load in the demo. */
const SLOW_TAB_SWITCH_FOR = 3000;
const TAB_NAMES: Record<PanelMode, string> = { review: "For review", all: "All", failed: "Couldn't send" };

const noneSelected = () => new Set<string>();

/** How long an approved row shows its new state before it collapses out of For review. */
const CONFIRM_HOLD = 600;
/** The collapse (--duration-slow), plus a beat. */
const COLLAPSE_FOR = 270;
/** A second approve inside this window is ignored, so a double press never approves two emails or skips one. */
const APPROVE_GUARD = CONFIRM_HOLD;

const whenText = (day: number) => (day === 0 ? "today" : day === 1 ? "tomorrow" : fmtDay(day));

type Approved = { send: Send; phase: "confirmed" | "leaving"; text: string };

/** The list tab in the address (?tab=all, ?tab=couldnt-send); For review is the default and stays out. */
export const TAB_PARAM: Record<PanelMode, string | null> = { review: null, all: "all", failed: "couldnt-send" };
const tabFromParam = (value: string | null | undefined): PanelMode =>
  value === TAB_PARAM.all ? "all" : value === TAB_PARAM.failed ? "failed" : "review";

/** The browser's own idea of being online. Changes need the server, so they wait while it's down. */
function useOnline() {
  const [online, setOnline] = React.useState(true);
  React.useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}

/** The fields an Outbox change touches; a change and its rollback patch only these, by id. */
type SendFields = Pick<Send, "status" | "day" | "fail" | "subject" | "body">;
const fieldsOf = (s: Send): SendFields => ({ status: s.status, day: s.day, fail: s.fail, subject: s.subject, body: s.body });
const itemOf = (s: Send) => ({ occurrence_id: s.occurrenceId ?? "", person_id: s.personId ?? "" });

interface OutboxScreenProps {
  /** Real data from the server; absent on demo data. */
  initial?: OutboxInitial;
  /** The tab the address asked for (?tab=). */
  initialTab?: string;
}

interface OutboxScreenInnerProps extends OutboxScreenProps {
  /** The admin portal's own toast, which stays up after leaving the Outbox: a change sent on leaving reports a failure there. */
  leaveToast: ReturnType<typeof useToast>["toast"];
}

function OutboxScreen({ initial, initialTab, leaveToast }: OutboxScreenInnerProps) {
  const { toast } = useToast();
  const router = useRouter();
  const real = !!initial;
  // Row dates (dayDate, fmtDay) count from the server's today, as the calendar does.
  setServerToday(initial?.today ?? null);
  const offlineNow = !useOnline();
  const lab = useStateLab({
    data: [
      { id: "after-send", label: `Today, after the ${SEND_TIME} send`, description: "Today's emails have gone out; the calendar counts them as sent." },
      { id: "today-sunday", label: "Today is a Sunday", description: "The calendar starts on today's own week." },
      { id: "calendar-failed", label: "Calendar failed", description: "The calendar can't load; the list works." },
      { id: "slow-tab-switch", label: "Slow tab switch", description: "Switching tabs takes a few seconds to load." },
    ],
    // SDC has only admins: there is no viewer role and no action one admin can't do.
    notApplicable: ["readOnly", "actionDenied", "notFound"],
  });
  const load = useLabLoad(lab);
  const offline = lab.offline || offlineNow;

  // The seed emails (or the server's), and the extra ones State lab "Many items" adds (kept apart so switching it off loses nothing).
  const [coreSends, setCore] = React.useState<Send[]>(() => initial?.sends ?? seedSends());
  const [extraSends, setExtra] = React.useState<Send[]>(() => (initial ? [] : manySends()));
  /*
   * Real data: the changes held or in flight, as patches by send id. A refresh (Try again, or after another admin
   * got there first) brings the server's Outbox back; these are applied on top so a held change doesn't flicker back.
   */
  const pending = React.useRef(new Map<number, Map<string, Partial<SendFields>>>());
  const nextPending = React.useRef(0);
  const [prevInitial, setPrevInitial] = React.useState(initial);
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    if (initial) {
      const held = pending;
      setCore(() => {
        const patches = [...held.current.values()];
        return initial.sends.map((s) => patches.reduce((acc, p) => (p.has(s.id) ? { ...acc, ...p.get(s.id) } : acc), s));
      });
    }
  }
  const [templates, setTemplates] = React.useState<Set<TemplateKey>>(new Set());
  // The text submitted from the search field. The list follows it after a short search, and keeps the previous results meanwhile.
  const [submittedQuery, setSubmittedQuery] = React.useState("");
  const search = useLabDeferred(submittedQuery, lab.slowLoading ? SLOW_SEARCH_FOR : SEARCH_FOR);
  const query = search.value;
  const [chosenMode, setMode] = React.useState<PanelMode>(() => tabFromParam(initialTab));
  // A link to another tab while already here (a notification, say) changes only ?tab=: follow it.
  const tabParam = useSearchParams().get("tab");
  const [prevTabParam, setPrevTabParam] = React.useState(tabParam);
  if (prevTabParam !== tabParam) {
    setPrevTabParam(tabParam);
    setMode(tabFromParam(tabParam));
  }
  const [selected, setSelected] = React.useState<Set<string>>(noneSelected);
  const [closedDays, setClosedDays] = React.useState<Set<number>>(new Set());
  const [pickedDay, setPickedDay] = React.useState<number | null>(null);
  // Days picked with a box on the calendar: the list shows only those (empty: every day).
  const [dayFilter, setDayFilter] = React.useState<Set<number>>(() => new Set());
  const [hoverDay, setHoverDay] = React.useState<number | null>(null);
  const [openState, setOpen] = React.useState<OpenEmail | null>(null);
  const [bulk, setBulk] = React.useState<{ kind: BulkKind; ids: string[] } | null>(null);
  // Demo stand-in for "its content is cached": an email counts as loaded once it has been opened.
  const [loaded, setLoaded] = React.useState<Set<string>>(new Set());
  // The email that went out at the send time while the connection was down, so it says so on coming back.
  const [sentWhileOffline, setSentWhileOffline] = React.useState<string | null>(null);
  // An action in flight (State lab Saving), a conflict dialog, the server's field errors, and signing back in.
  const [busy, setBusy] = React.useState<Busy | null>(null);
  const [conflict, setConflict] = React.useState<Conflict>(null);
  const [fieldErrors, setFieldErrors] = React.useState<{ subject?: string; body?: string } | null>(null);
  const [signedIn, setSignedIn] = React.useState(false);
  const [refreshed, setRefreshed] = React.useState(false);
  // Approving: rows still showing in For review while they confirm and collapse, calendar entries that are changing colour, undone rows coming back.
  const [approved, setApproved] = React.useState<ReadonlyMap<string, Approved>>(new Map());
  const [settling, setSettling] = React.useState<ReadonlySet<string>>(new Set());
  const [entering, setEntering] = React.useState<ReadonlySet<string>>(new Set());

  const timers = React.useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  React.useEffect(() => {
    const all = timers.current;
    return () => all.forEach((id) => window.clearTimeout(id));
  }, []);
  // Delayed work reads the lab as it is when it finishes, not when it started.
  const labRef = React.useRef(lab);
  React.useEffect(() => {
    labRef.current = lab;
  });
  // True while the last approve is still animating.
  const approving = React.useRef(false);

  const expired = lab.sessionExpired && !signedIn;
  // Switching Session expired or Stale data off starts them over (state reset while rendering, not in an effect).
  const [prevFlags, setPrevFlags] = React.useState({ session: lab.sessionExpired, stale: lab.staleData });
  if (prevFlags.session !== lab.sessionExpired || prevFlags.stale !== lab.staleData) {
    setPrevFlags({ session: lab.sessionExpired, stale: lab.staleData });
    if (!lab.sessionExpired) setSignedIn(false);
    if (!lab.staleData) setRefreshed(false);
  }

  // Real data: a part the server couldn't load shows the same error state as the lab's.
  const realListFailed = !!initial?.failed.list;
  const realCalendarFailed = !!initial?.failed.calendar;
  // State lab: Empty is no emails at all; Loading and Couldn't load have nothing to show yet either.
  const loadFailed = lab.loadFailed || realListFailed;
  const pageNoData = lab.empty || load.loading || loadFailed;
  const listFailed = loadFailed || lab.sectionFailed;
  const showList = !load.loading && !listFailed;
  const calendarStatus = load.loading ? "loading" : loadFailed || lab.is("calendar-failed") || realCalendarFailed ? "failed" : "ready";

  const every = React.useMemo(() => {
    const all = lab.manyItems ? [...coreSends, ...extraSends] : coreSends;
    // Single item: exactly one email (a $1,000+ thank-you to review).
    return lab.singleItem ? all.filter((s) => s.id === "big-5:2") : all;
  }, [coreSends, extraSends, lab.manyItems, lab.singleItem]);
  const sends = React.useMemo(() => (pageNoData ? [] : every), [pageNoData, every]);

  // State lab: Long text, Many items and Partial data change the members and automatic emails the screen shows.
  const demoData = outboxData({ longText: lab.longText, manyItems: lab.manyItems, partialData: lab.partialData });
  // Real data has the footer saved in Settings and no Resend (no backend for it yet).
  const realData = React.useMemo<OutboxData | null>(
    () => (initial ? { members: initial.members, templates: initial.templates, footer: initial.footer, canResend: false } : null),
    [initial],
  );
  const data = realData ?? demoData;

  const open = pageNoData ? null : openState;
  const openRef = React.useRef(openState);
  React.useEffect(() => {
    openRef.current = openState;
  });
  const openSend = open ? (sends.find((s) => s.id === open.id) ?? null) : null;

  const afterSend = lab.is("after-send") || !!initial?.afterSend;
  const realToday = React.useMemo(() => {
    if (!initial) return null;
    const [y, m, d] = initial.today.split("-").map(Number);
    return new Date(y, m - 1, d);
  }, [initial]);
  // Lays the calendar out as if today were Sunday, Nov 1: every send keeps its day relative to today.
  const calendarToday = lab.is("today-sunday") ? SUNDAY_TODAY : (realToday ?? TODAY);
  const wasOffline = React.useRef(false);
  const wasReconnecting = React.useRef(false);
  const afterSendAtDrop = React.useRef(false);

  // Coming back online: say so, and if the send time passed meanwhile, say what happened to the open email.
  React.useEffect(() => {
    if (offline && !wasOffline.current) afterSendAtDrop.current = afterSend;
    if (!offline && wasOffline.current) {
      toast({ title: "Back online." });
      const wentOut = openSend && openSend.day === 0 && (openSend.status === "scheduled" || openSend.status === "pending");
      setSentWhileOffline(!afterSendAtDrop.current && afterSend && wentOut ? openSend.id : null);
    }
    wasOffline.current = offline;
  }, [offline, afterSend, openSend, toast]);

  // Caught up after reconnecting.
  React.useEffect(() => {
    if (wasReconnecting.current && !lab.reconnecting) toast({ title: "You're up to date." });
    wasReconnecting.current = lab.reconnecting;
  }, [lab.reconnecting, toast]);

  // State lab One section empty: the list has nothing while the calendar still has its days.
  const listLive = React.useMemo(() => (lab.sectionEmpty ? [] : sends.filter(isLive)), [lab.sectionEmpty, sends]);
  // Once nothing has failed, the Couldn't send tab goes away; fall back to For review.
  const mode: PanelMode = chosenMode === "failed" && !listLive.some((s) => s.status === "couldnt") ? "review" : chosenMode;

  // Switching tabs is instant: every email is already here and a tab is a filter. Only the State lab's
  // "Slow tab switch" simulates a slow server: the new tab shows its loading underline and skeleton rows until the delay ends.
  const tabSwitch = useLabDeferred(mode, SLOW_TAB_SWITCH_FOR);
  const loadingTab = lab.is("slow-tab-switch") && tabSwitch.pending ? TAB_NAMES[mode] : null;

  // What was selected belongs to the old list: it clears at once on a switch.
  const [prevMode, setPrevMode] = React.useState(mode);
  if (prevMode !== mode) {
    setPrevMode(mode);
    setSelected(noneSelected());
  }

  const showTab = (tab: PanelMode) => setMode(tab);

  // The tab lives in the address (?tab=all, ?tab=couldnt-send), rewritten in place so switching tabs adds no history
  // entry and doesn't reload the page's data. Only once there's data: until then "Couldn't send" can't show yet.
  React.useEffect(() => {
    if (pageNoData) return;
    const url = new URL(window.location.href);
    const value = TAB_PARAM[mode];
    if (url.searchParams.get("tab") === value) return;
    if (value) url.searchParams.set("tab", value);
    else url.searchParams.delete("tab");
    window.history.replaceState(window.history.state, "", url);
  }, [mode, pageNoData]);

  /** Changes emails by id, wherever they live (the seed or the extra ones). */
  const patchById = (changes: Map<string, Send>) => {
    const apply = (list: Send[]) => list.map((s) => changes.get(s.id) ?? s);
    setCore(apply);
    setExtra(apply);
  };

  /**
   * Runs a change the server would make: rate limits first, then (State lab Saving) a few seconds in flight,
   * then it either fails, hits a conflict, or applies.
   */
  const attempt = (o: { kind: Busy["kind"]; label: string; apply: () => void; fail: () => void; conflict?: () => void }) => {
    if (busy) return;
    if (labRef.current.rateLimited) {
      toast({ title: "Too many changes at once. Try again in 30 seconds.", tone: "danger" });
      return;
    }
    const settle = () => {
      const l = labRef.current;
      if (l.saveFailed) o.fail();
      else if (l.conflict && o.conflict) o.conflict();
      else o.apply();
    };
    if (labRef.current.saving) {
      setBusy({ kind: o.kind, label: o.label });
      later(() => {
        setBusy(null);
        settle();
      }, SAVING_FOR);
    } else settle();
  };

  const failed = (what: string, retry: () => void, fromBulk: boolean, n: number) => {
    const target = n === 1 ? "the email" : `${n} emails`;
    if (fromBulk) closeBulk();
    toast({ title: `Couldn't ${what} ${target}`, tone: "danger", actionLabel: "Try again", onAction: retry });
  };

  const closeBulk = () => setBulk(null);

  /** Sets these fields on emails by id, on whatever the emails are now (a refresh may have replaced them). */
  const patchFields = (patch: Map<string, Partial<SendFields>>) => {
    const apply = (list: Send[]) => list.map((s) => (patch.has(s.id) ? { ...s, ...patch.get(s.id) } : s));
    setCore(apply);
    setExtra(apply);
  };

  /** Puts emails back as they were. */
  const restore = (prev: Send[]) => patchFields(new Map(prev.map((s) => [s.id, fieldsOf(s)])));

  const { hold } = useHeldChanges(real ? () => router.refresh() : undefined);
  /** An undo that has nothing to cancel (demo data): always in time. */
  const noHeld = () => true;

  /**
   * Real data: holds a change for its Undo, then saves it. `patch` is what the screen already shows for it, kept
   * across a refresh until the server has it. If saving fails, the screen goes back to `prev` and says so, with
   * Try again; if some had already left the Outbox, it says so and refreshes. Returns the Undo: false once it was saved.
   * Demo data: nothing to save.
   */
  const persist = (
    change: OutboxChange,
    prev: Send[],
    patch: Map<string, Partial<SendFields>>,
    failTitle: string,
    draft?: { failed: () => void; retried: () => void; stale: () => boolean },
  ): (() => boolean) => {
    if (!real) return noHeld;
    const key = nextPending.current++;
    pending.current.set(key, patch);
    const settle = () => pending.current.delete(key);
    const held = hold(change, {
      onSaved: ({ gone }) => {
        settle();
        if (gone === 0) return;
        toast({
          title: gone === 1 ? "That email had already changed. The Outbox is up to date now." : `${gone} emails had already changed. The Outbox is up to date now.`,
        });
        router.refresh();
      },
      onFailed: () => {
        settle();
        restore(prev);
        draft?.failed();
        toast({
          title: failTitle,
          tone: "danger",
          actionLabel: "Try again",
          onAction: () => {
            if (draft?.stale()) return;
            patchFields(patch);
            draft?.retried();
            persist(change, prev, patch, failTitle, draft);
          },
        });
      },
      // Sent on leaving the Outbox and it failed: the same message, on the page the admin is on now.
      onLeaveFailed: (retry) => leaveToast({ title: failTitle, tone: "danger", actionLabel: "Try again", onAction: retry }),
    });
    return () => {
      const undone = held.undo();
      if (undone) settle();
      return undone;
    };
  };

  /** "Couldn't approve the email", "Couldn't delete 3 emails". */
  const failTitle = (what: string, n: number) => `Couldn't ${what} ${n === 1 ? "the email" : `${n} emails`}`;

  /** Undo for a change with no animation. */
  const undoPlain = (prev: Send[], undoHeld: () => boolean) => {
    if (labRef.current.undoExpired || !undoHeld()) {
      toast({ title: "Couldn't undo because the change was already saved", tone: "danger" });
      return;
    }
    restore(prev);
  };

  const dropApproved = (ids: string[]) =>
    setApproved((m) => {
      const next = new Map(m);
      ids.forEach((id) => next.delete(id));
      return next;
    });

  const undoApprove = (prev: Send[], undoHeld: () => boolean) => {
    if (labRef.current.undoExpired || !undoHeld()) {
      toast({ title: "Couldn't undo because the change was already saved", tone: "danger" });
      return;
    }
    const ids = prev.map((s) => s.id);
    restore(prev);
    dropApproved(ids);
    setEntering(new Set(ids));
    later(() => setEntering(new Set()), COLLAPSE_FOR + 100);
    if (prev.length === 1) {
      // The email comes back to For review and opens again, wherever the view had moved on to.
      setMode("review");
      setSelected(noneSelected());
      setOpen({ id: prev[0].id, editing: false, ...draftOf(prev[0], data.members[prev[0].member], data.templates) });
      setLoaded((l) => new Set(l).add(prev[0].id));
    }
  };

  // An approved email goes out on its day; one due today or earlier goes with the next run: today's if it hasn't
  // happened yet (real data), else tomorrow's.
  const approvedDay = (s: Send) => Math.max(s.day, real && !afterSend ? 0 : 1);

  /** The row and calendar animation after approving, the next email, and the undo toast. Undo works after the view moved on. */
  const commitApprove = (targets: Send[], nextId: string | null, doneNote?: string) => {
    closeBulk();
    approving.current = true;
    later(() => {
      approving.current = false;
    }, APPROVE_GUARD);
    const ids = targets.map((s) => s.id);
    const patch = new Map(targets.map((s): [string, Partial<SendFields>] => [s.id, { status: "scheduled", day: approvedDay(s) }]));
    patchFields(patch);
    const undoHeld = persist({ kind: "approve", items: targets.map(itemOf) }, targets, patch, failTitle("approve", targets.length));
    setSelected(noneSelected());
    // Rows keep their place in For review, showing the new state, then collapse; the calendar entries change colour in place.
    setApproved((m) => {
      const next = new Map(m);
      for (const s of targets) next.set(s.id, { send: s, phase: "confirmed", text: `Scheduled · ${rowDate(approvedDay(s))}` });
      return next;
    });
    setSettling(new Set(targets.map((s) => `${approvedDay(s)}:${s.template}`)));
    later(() => setSettling(new Set()), CONFIRM_HOLD + COLLAPSE_FOR);
    later(
      () => setApproved((m) => new Map([...m].map(([id, a]): [string, Approved] => [id, ids.includes(id) ? { ...a, phase: "leaving" } : a]))),
      CONFIRM_HOLD,
    );
    later(() => dropApproved(ids), CONFIRM_HOLD + COLLAPSE_FOR);
    // "Approve" keeps the email view open on the next email that needs review; otherwise back to the calendar.
    if (nextId) openEmail(nextId);
    else setOpen(null);
    const day = approvedDay(targets[0]);
    toast({
      title: targets.length === 1 ? `Approved. Scheduled for ${whenText(day)} at ${SEND_TIME}.` : `Approved ${targets.length} emails.`,
      description: doneNote,
      actionLabel: "Undo",
      onAction: () => undoApprove(targets, undoHeld),
    });
  };

  const approve = (ids: string[], nextId: string | null = null, doneNote?: string) => {
    // Ignored while the last approve is still animating: no double approve, no skipped email.
    if (approving.current) return;
    const targets = sends.filter((s) => ids.includes(s.id));
    if (targets.length === 0) return;
    const fromBulk = bulk !== null;
    const retry = () => approve(ids, nextId, doneNote);
    attempt({
      kind: "approve",
      label: "Approving…",
      apply: () => commitApprove(targets, nextId, doneNote),
      fail: () => failed("approve", retry, fromBulk, targets.length),
      conflict:
        targets.length === 1
          ? () => {
              // Someone else approved it: it is scheduled either way, so show that, and say so.
              closeBulk();
              const day = Math.max(targets[0].day, 1);
              patchById(new Map([[targets[0].id, { ...targets[0], status: "scheduled" as const, day }]]));
              setOpen(null);
              setConflict({ kind: "approve", dayText: whenText(day) });
            }
          : undefined,
    });
  };

  /** Delete and resend: one change with an undo toast. */
  const change = (kind: "delete" | "resend", ids: string[], patchOf: (s: Send) => Partial<SendFields>, title: string) => {
    const targets = sends.filter((s) => ids.includes(s.id));
    if (targets.length === 0) return;
    const fromBulk = bulk !== null;
    attempt({
      kind,
      label: kind === "delete" ? "Deleting…" : "Resending…",
      apply: () => {
        closeBulk();
        const patch = new Map(targets.map((s): [string, Partial<SendFields>] => [s.id, patchOf(s)]));
        patchFields(patch);
        // Resend has no backend (it only shows on demo data), so only a delete is saved.
        const undoHeld =
          kind === "delete" ? persist({ kind: "remove", items: targets.map(itemOf) }, targets, patch, failTitle("delete", targets.length)) : noHeld;
        setSelected(noneSelected());
        setOpen(null);
        toast({ title, actionLabel: "Undo", onAction: () => undoPlain(targets, undoHeld) });
      },
      fail: () => failed(kind === "delete" ? "delete" : "resend", () => change(kind, ids, patchOf, title), fromBulk, targets.length),
    });
  };

  const remove = (ids: string[]) => change("delete", ids, () => ({ status: "removed" }), ids.length === 1 ? "Email deleted." : `${ids.length} emails deleted.`);
  // Resend goes out with the next daily run, never straight away. Each failure needs its own fix, so there is no "and next".
  const resend = (ids: string[]) =>
    change(
      "resend",
      ids,
      () => ({ status: "scheduled", day: 1 }),
      ids.length === 1 ? `Will resend tomorrow at ${SEND_TIME}.` : `Will resend ${ids.length} emails tomorrow at ${SEND_TIME}.`,
    );

  const confirmBulk = (kind: BulkKind, ids: string[]) => {
    if (kind === "approve") approve(ids);
    else remove(ids);
  };

  /**
   * Leaving an email mid-edit (another email, Previous / Next, Back to calendar) doesn't ask first: the edits are
   * dropped and a toast says so, with Undo to go straight back to that email with the edits as they were.
   */
  const leaveEdits = () => {
    if (!open?.editing || !openSend) return;
    const saved = draftOf(openSend, data.members[openSend.member], data.templates);
    if (docsEqual(open.draftSubject, saved.draftSubject) && docsEqual(open.draftBody, saved.draftBody)) return;
    const before = open;
    toast({
      title: "Discarded your changes.",
      actionLabel: "Undo",
      onAction: () => {
        setOpen(before);
        setFieldErrors(null);
      },
    });
  };

  const closeEmail = () => {
    leaveEdits();
    setOpen(null);
  };

  const openEmail = (id: string) => {
    const send = every.find((s) => s.id === id);
    // Offline, only emails that were opened before are loaded.
    if (!send || (offline && !loaded.has(id))) return;
    if (open?.id !== id) leaveEdits();
    setOpen({ id, editing: false, ...draftOf(send, data.members[send.member], data.templates) });
    setLoaded((l) => new Set(l).add(id));
    setSentWhileOffline(null);
    setFieldErrors(null);
  };

  /*
   * The open email lives in the address (?email=<id>), so the browser's Back and Forward buttons work: opening an
   * email adds a history entry, closing it goes back one, and switching emails in place (next, approve and next)
   * only rewrites the entry. A page loaded with ?email= opens that email.
   */
  const emailInUrl = () => new URL(window.location.href).searchParams.get("email");
  const writeUrl = (id: string | null, how: "push" | "replace") => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set("email", id);
    else url.searchParams.delete("email");
    window.history[how === "push" ? "pushState" : "replaceState"](window.history.state, "", url);
  };
  const pushedEntry = React.useRef(false);
  const startId = React.useRef<string | null>(null);
  const started = React.useRef(false);
  // The handlers read the page as it is now, not as it was when they were attached.
  const syncRef = React.useRef({ open: openEmail, close: () => setOpen(null), openId: null as string | null });
  React.useEffect(() => {
    syncRef.current = { open: openEmail, close: () => { leaveEdits(); setOpen(null); }, openId: open?.id ?? null };
  });
  // First thing on mount: what the address asked for, before anything below can rewrite it.
  React.useEffect(() => {
    startId.current = emailInUrl();
  }, []);
  React.useEffect(() => {
    if (started.current || pageNoData) return;
    started.current = true;
    const id = startId.current;
    if (!id) return;
    if (every.some((s) => s.id === id)) syncRef.current.open(id);
    else {
      startId.current = null;
      writeUrl(null, "replace");
    }
  }, [pageNoData]); // eslint-disable-line react-hooks/exhaustive-deps -- runs once, when there is data to open from
  React.useEffect(() => {
    const onPop = () => {
      const id = emailInUrl();
      pushedEntry.current = id !== null;
      if (id === null) {
        if (syncRef.current.openId) syncRef.current.close();
      } else if (id !== syncRef.current.openId) syncRef.current.open(id);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const openId = open?.id ?? null;
  React.useEffect(() => {
    if (startId.current) {
      // Still waiting for the email in the address to open.
      if (!openId) return;
      startId.current = null;
    }
    if (emailInUrl() === openId) return;
    if (openId === null) {
      if (pushedEntry.current) window.history.back();
      else writeUrl(null, "replace");
      pushedEntry.current = false;
    } else if (emailInUrl()) {
      writeUrl(openId, "replace");
    } else {
      writeUrl(openId, "push");
      pushedEntry.current = true;
    }
  }, [openId]);

  // The open email's place in the list as it shows now: same tab, template filter, search and order as the panel.
  const visible = React.useMemo(() => listSends(listLive, mode, templates, query, data), [listLive, mode, templates, query, data]);
  const at = openSend ? visible.findIndex((s) => s.id === openSend.id) : -1;
  const prevSend = at > 0 ? visible[at - 1] : null;
  const nextSend = at >= 0 ? (visible[at + 1] ?? null) : null;
  // "1 of 1" says nothing: with a single email the position and its arrows go away.
  const position = at >= 0 && visible.length > 1 ? { index: at + 1, count: visible.length } : null;
  // "Approve" goes to the next email in this order, wrapping round, that is still waiting for review.
  // Previous and Next only move through the list and don't act, so they ignore this.
  const nextToDo = React.useMemo(() => {
    if (!openSend || openSend.status !== "review") return null;
    for (let i = 0; i < visible.length; i++) {
      const s = visible[(at + 1 + i + visible.length) % visible.length];
      if (s.id !== openSend.id && s.status === "review") return s;
    }
    return null;
  }, [visible, at, openSend]);
  // Nothing else, in any tab or filter, is waiting for review: only then is it "everything".
  const othersToDo = openSend ? listLive.some((s) => s.id !== openSend.id && s.status === "review") : false;
  // Offline, only emails opened before can be opened.
  const canOpen = (s: Send | null) => !!s && (!offline || loaded.has(s.id));

  /** Counts each email's saves of edits, so an older save's Try again can't save over a newer one. */
  const editSaves = React.useRef(new Map<string, number>());
  const startEditSave = (id: string) => {
    const n = (editSaves.current.get(id) ?? 0) + 1;
    editSaves.current.set(id, n);
    return () => editSaves.current.get(id) !== n;
  };

  /** The edits are saved: the email follows its template again if it matches it. */
  const commitSave = () => {
    if (!open || !openSend) return;
    const stale = startEditSave(open.id);
    const before = openSend;
    const template = templateFor(data.templates[openSend.template], data.members[openSend.member]);
    // Each field that matches its template again follows the template, not a copy of it.
    const subject = docsEqual(open.draftSubject, template.subject) ? null : open.draftSubject;
    const body = docsEqual(open.draftBody, template.body) ? null : open.draftBody;
    const patch = new Map<string, Partial<SendFields>>([[open.id, { subject, body }]]);
    patchFields(patch);
    // A failed save opens the editor again on the typed text, as long as the admin is still on this email as it was left.
    let shown: OpenEmail = { ...open, editing: false };
    const flipIfUnchanged = (editing: boolean) => {
      if (openRef.current !== shown) return;
      shown = { ...shown, editing };
      setOpen(shown);
    };
    // The subject is stored as plain text and the message as an Email Editor document, this member's details already in them.
    const undoHeld = persist(
      { kind: "edit", ...itemOf(openSend), subject: subject ? docToPlainText(subject) : null, body },
      [before],
      patch,
      "Couldn't save your edits",
      { failed: () => flipIfUnchanged(true), retried: () => flipIfUnchanged(false), stale },
    );
    setOpen(shown);
    setFieldErrors(null);
    toast({ title: "Saved.", actionLabel: "Undo", onAction: () => undoPlain([before], undoHeld) });
  };

  const saveEdits = () => {
    if (!open || !openSend) return;
    // An email always has a subject and a message (bug bash, 28 Nov): spaces alone count as empty.
    const blank = (doc: typeof open.draftSubject) => isEmptyDoc(doc) || !docToPlainText(doc).trim();
    if (blank(open.draftSubject) || blank(open.draftBody)) {
      setFieldErrors({
        ...(blank(open.draftSubject) ? { subject: "Add a subject." } : {}),
        ...(blank(open.draftBody) ? { body: "Add a message." } : {}),
      });
      return;
    }
    // State lab Validation error: the server rejects the subject (and an empty message) and says where.
    if (lab.validationError) {
      setFieldErrors({
        subject: isEmptyDoc(open.draftSubject) ? "Add a subject." : "Shorten the subject to 60 characters or fewer.",
        ...(isEmptyDoc(open.draftBody) ? { body: "Add a message." } : {}),
      });
      return;
    }
    attempt({
      kind: "save",
      label: "Saving…",
      apply: commitSave,
      fail: () => {
        const stale = startEditSave(open.id);
        toast({
          title: "Couldn't save your edits",
          tone: "danger",
          actionLabel: "Try again",
          onAction: () => {
            if (!stale()) saveEdits();
          },
        });
      },
      conflict: () => setConflict({ kind: "edit" }),
    });
  };

  const changeOpen = (next: OpenEmail) => {
    // Typing again clears what the server said was wrong.
    if (open && (next.draftSubject !== open.draftSubject || next.draftBody !== open.draftBody)) setFieldErrors(null);
    setOpen(next);
  };

  /** Drops this email's edits so it follows its template again. */
  const resetEmail = () => {
    if (!openSend) return;
    const before = openSend;
    const patch = new Map<string, Partial<SendFields>>([[openSend.id, { subject: null, body: null }]]);
    patchFields(patch);
    // A reset is a save of this email's edits too: it and an earlier or later save can't Try again over each other.
    const stale = startEditSave(openSend.id);
    const undoHeld = persist({ kind: "edit", ...itemOf(openSend), subject: null, body: null }, [before], patch, "Couldn't save your edits", {
      failed: () => {},
      retried: () => {},
      stale,
    });
    toast({ title: "Reset to the original template.", actionLabel: "Undo", onAction: () => undoPlain([before], undoHeld) });
  };

  /** Drops the edits typed so far, back to the template the email has. */
  const resetDraft = () => {
    if (!open || !openSend) return;
    const before = open;
    const template = templateFor(data.templates[openSend.template], data.members[openSend.member]);
    setOpen({ ...open, draftSubject: template.subject, draftBody: template.body });
    toast({ title: "Reset to the original template.", actionLabel: "Undo", onAction: () => setOpen(before) });
  };

  /** A calendar entry: clicking filters the list to its template, and clicking it again lifts the filter. */
  const filterTemplate = (key: TemplateKey, tab: PanelMode) => {
    if (templates.has(key)) {
      setTemplates(new Set());
      return;
    }
    setTemplates(new Set([key]));
    showTab(tab);
    setPickedDay(null);
  };

  const openAutomaticEmail = (key: TemplateKey) => window.open(automaticEmailHref(key), "_blank", "noopener,noreferrer");

  /** A box over the calendar: All, showing only those days (opened if they were folded). */
  const pickDays = (days: number[]) => {
    setDayFilter(new Set(days));
    setPickedDay(null);
    setClosedDays((closed) => {
      const next = new Set(closed);
      days.forEach((d) => next.delete(d));
      return next;
    });
    showTab("all");
  };

  const pickDay = (day: number, tab: PanelMode) => {
    setDayFilter(new Set());
    setPickedDay(day);
    // Picking a day opens it in All, even if it was collapsed.
    setClosedDays((days) => {
      const next = new Set(days);
      next.delete(day);
      return next;
    });
    showTab(tab);
  };

  const lock = React.useMemo(
    () => ({ offline: offline, sessionExpired: expired, reconnecting: lab.reconnecting, busy }),
    [offline, expired, lab.reconnecting, busy],
  );

  // The shell supplies "Skip to main content"; the Outbox adds a jump past the review list to the calendar.
  useExtraSkipLinks(open && openSend || lab.noPermission ? [] : [{ targetId: "outbox-calendar-title", label: "Skip to calendar" }]);

  if (lab.noPermission) return <OutboxAccessState />;

  return (
    <OutboxDataProvider value={data}>
      <OutboxLockProvider value={lock}>
        <OfflineBanner offline={offline} reconnecting={lab.reconnecting} />
        {lab.staleData && !refreshed && (
          <StaleStrip
            updated="yesterday at 10:30 AM"
            onRefresh={() => {
              setRefreshed(true);
              toast({ title: "Refreshed." });
            }}
          />
        )}
        <Layout>
          {!showList ? (
            <OutboxStatePanel
              state={load.loading ? "loading" : "failed"}
              listOnly={!lab.loadFailed && lab.sectionFailed}
              takingLonger={load.takingLonger}
              // The lab can't switch itself off, so in the demo retrying fails again.
              onRetry={() => (real ? router.refresh() : toast({ title: "Still can't load the Outbox.", tone: "danger" }))}
            />
          ) : (
            <RecipientsPanel
              sends={listLive}
              mode={mode}
              onMode={(tab) => {
                showTab(tab);
                setPickedDay(null);
              }}
              selected={selected}
              onSelected={setSelected}
              openId={open?.id ?? null}
              onOpen={openEmail}
              offline={offline}
              loaded={loaded}
              pickedDay={pickedDay}
              closedDays={closedDays}
              onClosedDays={setClosedDays}
              onHoverDay={setHoverDay}
              onBulk={(kind, ids) => {
                setBulk({ kind, ids });
              }}
              onResend={data.canResend ? resend : undefined}
              templates={templates}
              onTemplates={setTemplates}
              days={dayFilter}
              onDays={setDayFilter}
              query={query}
              onQuery={setSubmittedQuery}
              searching={search.pending}
              approved={approved}
              entering={entering}
              loadingTab={loadingTab}
            />
          )}
          {/* An open email is text to read: no selection box can start anywhere on its side, margins included. */}
          <Main aria-busy={load.loading} data-no-marquee={open && openSend ? "" : undefined}>
            <Arrive key={open && openSend ? open.id : "calendar"}>
              {open && openSend ? (
                <EmailView
                  send={openSend}
                  open={open}
                  onChange={changeOpen}
                  onBack={closeEmail}
                  onSave={saveEdits}
                  position={position}
                  hasPrev={!!prevSend}
                  hasNext={!!nextSend}
                  canOpenPrev={canOpen(prevSend)}
                  canOpenNext={canOpen(nextSend)}
                  onPrev={() => prevSend && openEmail(prevSend.id)}
                  onNext={() => nextSend && openEmail(nextSend.id)}
                  sends={sends}
                  onApprove={() => approve([openSend.id], nextToDo?.id ?? null, !othersToDo && mode === "review" ? "That's everything to review." : undefined)}
                  onResend={data.canResend ? () => resend([openSend.id]) : undefined}
                  onDelete={() => {
                    setBulk({ kind: "delete", ids: [openSend.id] });
                  }}
                  onReset={resetEmail}
                  onResetDraft={resetDraft}
                  errors={fieldErrors}
                  sentNote={sentWhileOffline === openSend.id ? `Sent at ${SEND_TIME} while you were offline.` : null}
                />
              ) : (
                <OutboxCalendar
                  sends={sends}
                  pickedDay={pickedDay}
                  hoverDay={hoverDay}
                  afterSend={afterSend}
                  today={calendarToday}
                  activeTemplates={templates}
                  onPickDay={pickDay}
                  filterDays={dayFilter}
                  onPickDays={pickDays}
                  onFilterTemplate={filterTemplate}
                  onOpenTemplate={openAutomaticEmail}
                  settling={settling}
                  status={calendarStatus}
                  takingLonger={load.takingLonger}
                  onRetry={() => (real ? router.refresh() : toast({ title: "Still can't load the calendar.", tone: "danger" }))}
                />
              )}
            </Arrive>
          </Main>

          <BulkDialog bulk={bulk} sends={sends} onConfirm={confirmBulk} onClose={closeBulk} />
          <SessionExpiredDialog
            open={expired}
            onSignIn={() => {
              setSignedIn(true);
            }}
          />
          <ConflictDialog
            conflict={conflict}
            onKeepMine={() => {
              setConflict(null);
              commitSave();
            }}
            onUseTheirs={() => {
              if (open && openSend) setOpen({ ...open, editing: false, ...draftOf(openSend, data.members[openSend.member], data.templates) });
              setConflict(null);
            }}
            onClose={() => setConflict(null)}
          />
        </Layout>
      </OutboxLockProvider>
    </OutboxDataProvider>
  );
}

/** `initial`: the server's Outbox (page.tsx); without it, demo data. `initialTab`: the address's ?tab=. */
export function OutboxPage({ initial, initialTab }: OutboxScreenProps) {
  // The admin shell's toasts (AdminShell): they outlive this page, unlike the provider below.
  const { toast: leaveToast } = useToast();
  return (
    <AppToastProvider>
      <OutboxScreen initial={initial} initialTab={initialTab} leaveToast={leaveToast} />
    </AppToastProvider>
  );
}

/** The Outbox while its data loads (loading.tsx): the list's skeleton beside the calendar's. */
export function OutboxLoading() {
  return (
    <Layout>
      <OutboxStatePanel state="loading" onRetry={() => {}} />
      <Main aria-busy>
        <OutboxCalendar
          sends={[]}
          pickedDay={null}
          hoverDay={null}
          afterSend={false}
          activeTemplates={NO_TEMPLATES}
          onPickDay={() => {}}
          onFilterTemplate={() => {}}
          onOpenTemplate={() => {}}
          status="loading"
        />
      </Main>
    </Layout>
  );
}

const NO_TEMPLATES = new Set<TemplateKey>();
