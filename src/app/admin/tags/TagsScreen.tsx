"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { styled } from "next-yak";
import { CircleAlert, RotateCw, Tags as TagsIcon } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { useLabLoad, useStateLab } from "@/app/design/_state-lab/useStateLab";
import { createTag, deleteTag as deleteTagAction, renameTag as renameTagAction, setTagColor } from "@/features/members/actions";
import type { TagEmailUse } from "@/features/tags/usage";
import { useWhenOn } from "../people/DialogStates";
import { StatusBanner } from "../people/ListStates";
import { ConfirmDialog } from "../people/dialogs";
import { dbTagColor } from "../people/real";
import { demoData, longTags, manyTags, ordered, toScreen, type TagColor, type TagItem, type TagsData, type TagsInitial } from "./data";
import { NewTag } from "./NewTag";
import { Grid, IN_USE, ListLoading, RegionFailed, TagCard, plural } from "./parts";

/** People's words for a save that failed; the change is already put back on screen. */
const SAVE_FAILED = "Couldn't save. Try again in a moment.";
/** What rename_tag says when the name is taken (renameTag's field error). */
const SERVER_TAKEN = "Another tag already has this name.";

const Alert = styled.div`
  display: contents;
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-width: 0;
`;

/**
 * `initial` is the real data, read by page.tsx. Without it (NEXT_PUBLIC_DEMO_DATA=1) the page runs on the demo data
 * and the State lab.
 */
export function TagsScreen({ initial }: { initial?: TagsInitial }) {
  return (
    <AppToastProvider>
      <Screen initial={initial} />
    </AppToastProvider>
  );
}

let seq = 0;

function Screen({ initial }: { initial?: TagsInitial }) {
  const { toast } = useToast();
  const real = initial !== undefined;
  const lab = useStateLab({
    data: [
      {
        id: "people-failed",
        label: "Couldn't load people",
        description: "The people counts fail (member_tags). Each card shows a dash for people and the page offers Try again. Emails and editing still work.",
      },
    ],
    actions: [
      {
        id: "in-use",
        label: "Delete refused: an email uses it",
        description: "delete_tag returns in_use: an email still lists the tag in a condition row it removed, which this page doesn't count. The tag comes back and a toast says why.",
      },
    ],
    notApplicable: ["notFound", "noPermission", "sessionExpired", "readOnly", "sectionEmpty", "partialData", "staleData", "conflict", "rateLimited", "actionDenied"],
  });
  const load = useLabLoad(lab);
  const router = useRouter();
  const [refreshing, startRefresh] = React.useTransition();

  /* ---------- data ---------- */

  const [data, setData] = React.useState<TagsData | null>(() => (initial ? toScreen(initial) : demoData()));
  /* Real data: a fresh read from the server (Try again) replaces what's on screen. */
  const [seenInitial, setSeenInitial] = React.useState(initial);
  if (initial && initial !== seenInitial) {
    setSeenInitial(initial);
    setData(toScreen(initial));
  }
  const setTags = (change: (tags: TagItem[]) => TagItem[]) => setData((d) => d && { ...d, tags: change(d.tags) });

  /* The lab's Many items adds 200 tags to the list itself, so they can be edited like the rest. */
  const [many, setMany] = React.useState(false);
  if (lab.manyItems !== many) {
    setMany(lab.manyItems);
    setTags((tags) => (lab.manyItems ? manyTags(tags) : tags.filter((t) => !t.id.startsWith("demo:many:"))));
  }

  /* Demo: Try again clears a failure until its switch is turned on again. */
  const [cleared, setCleared] = React.useState({ page: false, people: false, emails: false });
  const [retrying, setRetrying] = React.useState(false);
  useWhenOn(lab.loadFailed, () => setCleared((c) => ({ ...c, page: false })));
  useWhenOn(lab.is("people-failed"), () => setCleared((c) => ({ ...c, people: false })));
  useWhenOn(lab.sectionFailed, () => setCleared((c) => ({ ...c, emails: false })));
  function retry(part: "page" | "people" | "emails") {
    if (real) return startRefresh(() => router.refresh());
    setRetrying(true);
    window.setTimeout(() => {
      setRetrying(false);
      setCleared((c) => ({ ...c, [part]: true }));
    }, 800);
  }

  const pageFailed = (lab.loadFailed && !cleared.page) || data === null;
  const peopleFailed = lab.is("people-failed") && !cleared.people;
  const emailsFailed = (lab.sectionFailed && !cleared.emails) || !data?.uses;
  const loading = load.loading || (retrying && pageFailed) || (refreshing && pageFailed);

  /* Every tag on screen, in the one order (colour, then A to Z), reshaped by the lab. */
  const pool = React.useMemo(() => {
    if (!data || lab.empty) return [];
    let list = ordered(data.tags);
    if (lab.singleItem) list = list.slice(0, 1);
    if (lab.longText) list = longTags(list);
    if (peopleFailed) list = list.map((t) => ({ ...t, people: null }));
    return list;
  }, [data, lab.empty, lab.singleItem, lab.longText, peopleFailed]);
  const uses = emailsFailed ? null : data?.uses ?? null;
  const usesOf = (id: string): TagEmailUse[] | null => (uses ? (uses.get(id) ?? []) : null);
  const names = pool.map((t) => t.name);

  /* ---------- connection ---------- */

  const offlineReason = (verb: string) => (lab.offline ? `You're offline. Reconnect to ${verb}` : null);
  const wasReconnecting = React.useRef(false);
  React.useEffect(() => {
    if (wasReconnecting.current && !lab.reconnecting) toast({ title: "Back online" });
    wasReconnecting.current = lab.reconnecting;
  }, [lab.reconnecting, toast]);

  /* ---------- changes ---------- */

  const renameIn = (id: string, to: string) => setTags((tags) => tags.map((t) => (t.id === id ? { ...t, name: to } : t)));
  const recolorIn = (id: string, color: TagColor) => setTags((tags) => tags.map((t) => (t.id === id ? { ...t, color } : t)));

  async function create(name: string, color: TagColor): Promise<string | null> {
    if (!real) {
      if (lab.validationError) return SERVER_TAKEN;
      setTags((tags) => [...tags, { id: `demo:new:${++seq}`, name, color, people: 0 }]);
      toast({ title: `Created the ${name} tag` });
      return null;
    }
    const made = await createTag(name).catch(() => null);
    if (!made || made.status === "error" || !made.data) return made?.fieldErrors?.name ?? "Couldn't create the tag. Try again in a moment.";
    const id = made.data.tagId;
    let saved: TagColor = undefined;
    if (color) {
      const result = await setTagColor(id, dbTagColor(color)).catch(() => null);
      if (result?.status === "success") saved = color;
      else toast({ title: SAVE_FAILED, tone: "danger" });
    }
    setTags((tags) => (tags.some((t) => t.id === id) ? tags : [...tags, { id, name, color: saved, people: 0 }]));
    toast({ title: `Created the ${name} tag` });
    return null;
  }

  async function rename(tag: TagItem, to: string): Promise<string | null> {
    const from = tag.name;
    if (!real && lab.validationError) return SERVER_TAKEN;
    renameIn(tag.id, to);
    const putBack = () => renameIn(tag.id, from);
    if (!real && lab.saveFailed) {
      putBack();
      toast({ title: SAVE_FAILED, tone: "danger" });
      return null;
    }
    if (real) {
      const result = await renameTagAction(tag.id, to).catch(() => null);
      if (!result || result.status === "error") {
        putBack();
        if (result?.fieldErrors?.name) return result.fieldErrors.name;
        toast({ title: SAVE_FAILED, tone: "danger" });
        return null;
      }
    }
    let done = false;
    const undo = () => {
      if (done) return;
      done = true;
      if (lab.undoExpired) return toast({ title: "Couldn't undo because the change was already saved" });
      putBack();
      if (!real) return toast({ title: `Renamed ${to} back to ${from}` });
      void renameTagAction(tag.id, from)
        .catch(() => null)
        .then((result) => {
          if (result?.status === "success") return toast({ title: `Renamed ${to} back to ${from}` });
          renameIn(tag.id, to);
          toast({ title: `Couldn't undo. The tag is still called ${to}`, tone: "danger" });
        });
    };
    toast({ title: `Renamed ${from} to ${to}`, actionLabel: "Undo", onAction: undo });
    return null;
  }

  function recolor(tag: TagItem, color: TagColor) {
    const before = tag.color;
    recolorIn(tag.id, color);
    if (!real) {
      if (lab.saveFailed) {
        recolorIn(tag.id, before);
        toast({ title: SAVE_FAILED, tone: "danger" });
      }
      return;
    }
    void setTagColor(tag.id, dbTagColor(color))
      .catch(() => null)
      .then((result) => {
        if (result?.status === "success") return;
        recolorIn(tag.id, before);
        toast({ title: SAVE_FAILED, tone: "danger" });
      });
  }

  const [confirming, setConfirming] = React.useState<TagItem | null>(null);

  function remove(tag: TagItem) {
    setTags((tags) => tags.filter((t) => t.id !== tag.id));
    /* Tags are always shown in the shared order, so putting it back anywhere puts it back in its place. */
    const putBack = () => setTags((tags) => (tags.some((t) => t.id === tag.id) ? tags : [...tags, tag]));
    if (!real) {
      if (lab.is("in-use") || lab.saveFailed) {
        putBack();
        return toast({ title: lab.is("in-use") ? IN_USE : SAVE_FAILED, tone: "danger" });
      }
      let done = false;
      const undo = () => {
        if (done) return;
        done = true;
        if (lab.undoExpired) return toast({ title: "Couldn't undo because the change was already saved" });
        putBack();
        toast({ title: `Restored the ${tag.name} tag` });
      };
      return toast({ title: `Deleted the ${tag.name} tag`, actionLabel: "Undo", onAction: undo });
    }
    /* Real data: no Undo, as on People (putting it back would re-add it to everyone and start their "tag added" emails again). */
    void deleteTagAction(tag.id)
      .catch(() => ({ status: "error" as const, message: undefined }))
      .then((result) => {
        if (result.status !== "error") return toast({ title: `Deleted the ${tag.name} tag` });
        putBack();
        toast({ title: result.message === "in_use" ? IN_USE : SAVE_FAILED, tone: "danger" });
      });
  }

  /* ---------- page ---------- */

  const busy = refreshing || retrying;

  let body: React.ReactNode;
  if (loading) {
    body = <ListLoading takingLonger={load.takingLonger} />;
  } else if (pageFailed) {
    body = (
      <Alert role="alert">
        <EmptyState
          icon={CircleAlert}
          title="Couldn't load tags"
          description="Try again in a moment. If it keeps happening, tell an SDC admin."
          action={
            <Button type="button" $variant="outline" $size="sm" onClick={() => retry("page")}>
              <Icon icon={RotateCw} size={16} />
              Try again
            </Button>
          }
        />
      </Alert>
    );
  } else if (!pool.length) {
    body = <EmptyState icon={TagsIcon} title="No tags yet" description="Tags group people. Automatic emails can use them to choose who gets an email" />;
  } else {
    body = (
      <Stack>
        {peopleFailed && <RegionFailed message="Couldn't load people" onRetry={() => retry("people")} />}
        {emailsFailed && <RegionFailed message="Couldn't load automatic emails" onRetry={() => retry("emails")} />}
        <Grid aria-label="Tags" aria-busy={busy || undefined}>
          {pool.map((t) => (
            <TagCard
              key={t.id}
              tag={t}
              uses={usesOf(t.id)}
              names={names}
              offlineReason={offlineReason}
              onRename={rename}
              onRecolor={recolor}
              onAskDelete={setConfirming}
            />
          ))}
        </Grid>
      </Stack>
    );
  }

  const ready = !loading && !pageFailed;
  return (
    <>
      <StatusBanner offline={lab.offline} reconnecting={lab.reconnecting} signedOut={false} onSignIn={() => {}} />
      <ListPage>
        <ListPageHeader
          title="Tags"
          actions={ready && <NewTag names={names} lab={lab} offlineReason={offlineReason("create a tag")} onCreate={create} />}
        />
        {body}
      </ListPage>
      {confirming && (
        <ConfirmDialog
          open
          onOpenChange={() => setConfirming(null)}
          title={`Delete the ${confirming.name} tag?`}
          description={
            confirming.people === null
              ? "This removes it from everyone who has it"
              : confirming.people
                ? `This removes it from ${plural(confirming.people, "person", "people")}`
                : "No one has this tag"
          }
          confirm="Delete tag"
          onConfirm={() => {
            const tag = confirming;
            setConfirming(null);
            remove(tag);
          }}
        />
      )}
    </>
  );
}
