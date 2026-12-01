"use client";

// Temporary bug bash tool (Nov 2026): select an area of any page, comment on it, download a zip for Slack.
// To remove: delete this folder and the <BugBash /> line in src/app/layout.tsx.
// Everything it renders or portals carries data-bug-bash: screenshots leave it out, and kit overlays (keepOpenForBugBash
// in src/components/ui/internal.tsx) stay open when it is clicked or focused, so an open dialog can be commented on.
// Remove that helper with the tool.

import * as React from "react";
import { keyframes, styled } from "next-yak";
import { usePathname } from "next/navigation";
import { AlertTriangle, Download, MessageSquare, MessageSquarePlus, Minimize2, Trash2 } from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogActions,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@/components/ui/AlertDialog";
import { Button, CancelButton } from "@/components/ui/Button";
import { Dialog, DialogActions, DialogClose, DialogContent, DialogTitle } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/Sheet";
import { Textarea } from "@/components/ui/Textarea";
import { Tooltip } from "@/components/ui/Tooltip";

import { useDeveloperMode } from "@/lib/developerMode";
import { BUG_BASH_ATTR, captureArea, prepareTabCapture, type Area } from "./capture";
import { downloadZip } from "./export";
import { clearComments, deleteComment, loadComments, saveComment, type BugBashComment } from "./store";

type Mode = "idle" | "selecting" | "capturing" | "composing";
type Draft = { id: string; area: Area | null; image: Blob | null; failed: boolean };

const MIN_DRAG = 8;
const COLLAPSED_KEY = "sdc-bug-bash-collapsed";
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
}

const nextFrame = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/** Only with developer mode on (Settings); off by default. */
export function BugBash() {
  return useDeveloperMode() ? <BugBashTool /> : null;
}

function BugBashTool() {
  const pathname = usePathname();
  const [comments, setComments] = React.useState<BugBashComment[]>([]);
  const [mode, setMode] = React.useState<Mode>("idle");
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(false);
  const [announcement, setAnnouncement] = React.useState("");

  React.useEffect(() => {
    loadComments()
      .catch(() => [])
      .then((stored) => {
        setComments(stored);
        try {
          setCollapsed(localStorage.getItem(COLLAPSED_KEY) === "1");
        } catch {}
      });
  }, []);

  const setCollapsedStored = (next: boolean) => {
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {}
  };

  const preparing = React.useRef(false);
  const startSelecting = React.useCallback(async () => {
    if (preparing.current) return;
    preparing.current = true;
    (document.activeElement as HTMLElement | null)?.blur?.();
    setPanelOpen(false);
    // The first time on a page load the browser asks to share this tab; declining falls back to a redraw.
    await prepareTabCapture();
    preparing.current = false;
    setMode("selecting");
  }, []);

  const capture = React.useCallback(async (area: Area | null) => {
    setMode("capturing");
    await nextFrame(); // let the selection overlay leave the screen first
    let image: Blob | null = null;
    try {
      image = await captureArea(area);
    } catch (error) {
      console.error("Bug bash screenshot failed", error);
    }
    setDraft({ id: crypto.randomUUID(), area, image, failed: !image });
    setMode("composing");
  }, []);

  // C: new comment. Shift+C: open the comments. Esc / Enter while selecting.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mode === "selecting") {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopImmediatePropagation();
          setMode("idle");
        } else if (e.key === "Enter") {
          e.preventDefault();
          e.stopImmediatePropagation();
          void capture(null);
        }
        return;
      }
      if (mode !== "idle" || e.repeat || e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
      if (e.code !== "KeyC") return;
      if (!e.shiftKey) {
        e.preventDefault();
        void startSelecting();
      } else {
        e.preventDefault();
        setPanelOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [mode, capture, startSelecting]);

  const save = async (text: string) => {
    if (!draft) return;
    const comment: BugBashComment = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      url: window.location.href,
      path: pathname ?? window.location.pathname,
      pageTitle: document.title,
      viewport: { width: window.innerWidth, height: window.innerHeight },
      area: draft.area,
      text,
      image: draft.image,
      userAgent: navigator.userAgent,
    };
    setComments((prev) => [...prev, comment]);
    setDraft(null);
    setMode("idle");
    setAnnouncement(`Comment ${comments.length + 1} saved`);
    try {
      await saveComment(comment);
    } catch {
      setAnnouncement("Couldn't store the comment in this browser. Download your comments before you reload.");
    }
  };

  const remove = async (id: string) => {
    setComments((prev) => prev.filter((c) => c.id !== id));
    await deleteComment(id).catch(() => {});
  };

  const removeAll = async () => {
    setComments([]);
    await clearComments().catch(() => {});
  };

  const count = comments.length;
  const commentsLabel = count === 1 ? "1 comment" : `${count} comments`;

  return (
    <>
      {mode === "idle" && !panelOpen && (
        <Bar {...{ [BUG_BASH_ATTR]: "" }} aria-label="Bug bash" $clearDevBadge={process.env.NODE_ENV === "development"}>
          {collapsed ? (
            <Tooltip content="Show bug bash tools" side="left" pinOnClick={false}>
              <Button $variant="ghost" $size="sm" aria-label={`Show bug bash tools, ${commentsLabel}`} onClick={() => setCollapsedStored(false)}>
                <Icon icon={MessageSquarePlus} />
                {count > 0 && <Count>{count}</Count>}
              </Button>
            </Tooltip>
          ) : (
            <>
              <Tooltip content={<>Select an area and comment <Kbd>C</Kbd></>} side="top" pinOnClick={false}>
                <Button $variant="secondary" $size="sm" onClick={startSelecting}>
                  <Icon icon={MessageSquarePlus} />
                  Add comment
                </Button>
              </Tooltip>
              <Tooltip content={<>Open comments <Kbd>Shift C</Kbd></>} side="top" pinOnClick={false}>
                <Button $variant="ghost" $size="sm" onClick={() => setPanelOpen(true)}>
                  <Icon icon={MessageSquare} />
                  {commentsLabel}
                </Button>
              </Tooltip>
              <Tooltip content="Hide" side="top" pinOnClick={false}>
                <Button $variant="ghost" $size="sm" aria-label="Hide bug bash tools" onClick={() => setCollapsedStored(true)}>
                  <Icon icon={Minimize2} />
                </Button>
              </Tooltip>
            </>
          )}
        </Bar>
      )}

      {mode === "capturing" && (
        <Working role="status" {...{ [BUG_BASH_ATTR]: "" }}>
          Taking screenshot…
        </Working>
      )}

      {mode === "selecting" && <SelectionOverlay onCancel={() => setMode("idle")} onSelect={capture} />}

      <Composer
        key={draft?.id ?? "none"}
        open={mode === "composing"}
        draft={draft}
        path={pathname ?? ""}
        onCancel={() => {
          setDraft(null);
          setMode("idle");
        }}
        onSave={save}
      />

      <CommentsPanel
        open={panelOpen}
        onOpenChange={setPanelOpen}
        comments={comments}
        onAdd={startSelecting}
        onDelete={remove}
        onDeleteAll={removeAll}
      />

      <VisuallyHidden role="status" {...{ [BUG_BASH_ATTR]: "" }}>
        {announcement}
      </VisuallyHidden>
    </>
  );
}

/* ---------- Selecting an area ---------- */

function SelectionOverlay({ onSelect, onCancel }: { onSelect: (area: Area | null) => void; onCancel: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const start = React.useRef<{ x: number; y: number } | null>(null);
  const [rect, setRect] = React.useState<Area | null>(null);

  React.useEffect(() => {
    ref.current?.focus();
  }, []);

  const toRect = (a: { x: number; y: number }, b: { x: number; y: number }): Area => ({
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  });

  return (
    // The overlay is pointer-driven (drag); its keyboard path is Enter (whole screen) and Esc, handled on window.
    <Overlay
      ref={ref}
      tabIndex={-1}
      aria-label="Select an area to screenshot. Press Enter for the whole screen, Escape to cancel."
      {...{ [BUG_BASH_ATTR]: "" }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = { x: e.clientX, y: e.clientY };
        setRect({ x: e.clientX, y: e.clientY, width: 0, height: 0 });
      }}
      onPointerMove={(e) => {
        if (start.current) setRect(toRect(start.current, { x: e.clientX, y: e.clientY }));
      }}
      onPointerUp={(e) => {
        if (!start.current) return;
        const area = toRect(start.current, { x: e.clientX, y: e.clientY });
        start.current = null;
        onSelect(area.width < MIN_DRAG || area.height < MIN_DRAG ? null : area);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onCancel();
      }}
    >
      {rect && rect.width > 0 ? (
        <Selection style={{ left: rect.x, top: rect.y, width: rect.width, height: rect.height }} />
      ) : (
        <Shade />
      )}
      <Hint aria-hidden>
        Drag to select an area, or click for the whole screen <Kbd>Esc</Kbd> to cancel
      </Hint>
    </Overlay>
  );
}

/* ---------- Writing the comment ---------- */

function Composer({
  open,
  draft,
  path,
  onCancel,
  onSave,
}: {
  open: boolean;
  draft: Draft | null;
  path: string;
  onCancel: () => void;
  onSave: (text: string) => void;
}) {
  const [text, setText] = React.useState("");
  const [error, setError] = React.useState<string | null>(null);
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const imageUrl = useObjectUrl(draft?.image ?? null);

  const submit = () => {
    if (!text.trim()) {
      setError("Write what you noticed before saving.");
      textareaRef.current?.focus();
      return;
    }
    onSave(text.trim());
  };

  // Over an open modal (a dialog, sheet or menu) this is a second Radix modal on top. Radix keeps one stack of focus
  // scopes and pauses the lower trap while a higher one is mounted, and lets only the top layer take pointer events,
  // so the textarea gets and keeps focus without touching the page's dialog. Portalling into that dialog instead would
  // tie the composer to whichever overlay happens to be open.
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onCancel()}>
      <DialogContent
        {...{ [BUG_BASH_ATTR]: "" }}
        aria-describedby={undefined}
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          textareaRef.current?.focus();
        }}
      >
        <DialogTitle>Add comment</DialogTitle>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <Stack>
            {imageUrl ? (
              <Shot>
                {/* eslint-disable-next-line @next/next/no-img-element -- a local blob URL, not an optimisable asset */}
                <img src={imageUrl} alt={`Screenshot of ${draft?.area ? "the selected area" : "the screen"} on ${path}`} />
              </Shot>
            ) : draft?.failed ? (
              <Notice>
                <Icon icon={AlertTriangle} />
                <span>Couldn&apos;t take a screenshot of this page. Your comment will be saved without one.</span>
              </Notice>
            ) : null}
            <Field label="Comment" hint={`On ${path}`} error={error}>
              {(props) => (
                <Textarea
                  {...props}
                  ref={textareaRef}
                  rows={4}
                  value={text}
                  placeholder="What's wrong, and what did you expect?"
                  onChange={(e) => {
                    setText(e.target.value);
                    if (error) setError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                      e.preventDefault();
                      submit();
                    }
                  }}
                />
              )}
            </Field>
          </Stack>
          <DialogActions>
            <DialogClose asChild>
              <CancelButton />
            </DialogClose>
            <Tooltip content={<Kbd>{isMac() ? "⌘ Enter" : "Ctrl Enter"}</Kbd>} pinOnClick={false}>
              <Button type="submit">Save comment</Button>
            </Tooltip>
          </DialogActions>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ---------- The list and download ---------- */

function CommentsPanel({
  open,
  onOpenChange,
  comments,
  onAdd,
  onDelete,
  onDeleteAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  comments: BugBashComment[];
  onAdd: () => void;
  onDelete: (id: string) => void;
  onDeleteAll: () => void;
}) {
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [downloadError, setDownloadError] = React.useState(false);

  const download = async () => {
    setDownloading(true);
    setDownloadError(false);
    try {
      await downloadZip(comments);
    } catch {
      setDownloadError(true);
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent {...{ [BUG_BASH_ATTR]: "" }}>
        <SheetHeader>
          <SheetTitle>Bug bash comments</SheetTitle>
          <SheetDescription>Kept in this browser until you delete them. Download the zip and send it to Slack.</SheetDescription>
        </SheetHeader>
        <SheetBody>
          {comments.length === 0 ? (
            <EmptyState
              icon={MessageSquare}
              title="No comments yet"
              description={<>Press <Kbd>C</Kbd> on any page to select an area and comment on it.</>}
              action={
                <Button $variant="secondary" onClick={onAdd}>
                  <Icon icon={MessageSquarePlus} />
                  Add comment
                </Button>
              }
            />
          ) : (
            <List>
              {comments.map((c, i) => (
                <CommentRow key={c.id} comment={c} number={i + 1} onDelete={() => onDelete(c.id)} />
              ))}
            </List>
          )}
          <Shortcuts aria-label="Keyboard shortcuts">
            <span><Kbd>C</Kbd> add comment</span>
            <span><Kbd>Shift C</Kbd> open comments</span>
            <span><Kbd>Enter</Kbd> whole screen</span>
            <span><Kbd>{isMac() ? "⌘ Enter" : "Ctrl Enter"}</Kbd> save</span>
            <span><Kbd>Esc</Kbd> cancel</span>
          </Shortcuts>
        </SheetBody>
        {comments.length > 0 && (
          <SheetFooter>
            {downloadError && (
              <FooterError role="alert">
                <Icon icon={AlertTriangle} />
                Couldn&apos;t build the zip. Try again.
              </FooterError>
            )}
            <Button $variant="danger-secondary" onClick={() => setConfirmOpen(true)}>
              <Icon icon={Trash2} />
              Delete all
            </Button>
            <Button onClick={download} aria-busy={downloading}>
              <Icon icon={Download} />
              {downloading ? "Building zip…" : `Download zip (${comments.length})`}
            </Button>
          </SheetFooter>
        )}

        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent {...{ [BUG_BASH_ATTR]: "" }}>
            <AlertDialogTitle>
              Delete all {comments.length} {comments.length === 1 ? "comment" : "comments"}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              They&apos;re only stored in this browser, so they can&apos;t be brought back. Download the zip first if you haven&apos;t sent it.
            </AlertDialogDescription>
            <AlertDialogActions>
              <AlertDialogCancel asChild>
                <CancelButton />
              </AlertDialogCancel>
              <AlertDialogAction asChild>
                <Button $variant="danger" onClick={onDeleteAll}>
                  <Icon icon={Trash2} />
                  Delete all
                </Button>
              </AlertDialogAction>
            </AlertDialogActions>
          </AlertDialogContent>
        </AlertDialog>
      </SheetContent>
    </Sheet>
  );
}

function CommentRow({ comment, number, onDelete }: { comment: BugBashComment; number: number; onDelete: () => void }) {
  const url = useObjectUrl(comment.image);
  const time = new Date(comment.createdAt).toLocaleTimeString("en-CA", { hour: "numeric", minute: "2-digit" });
  return (
    <Row>
      <Thumb>
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a local blob URL
          <img src={url} alt={`Screenshot for comment ${number}`} />
        ) : (
          <NoShot>No screenshot</NoShot>
        )}
      </Thumb>
      <RowText>
        <RowMeta>
          {number}. {comment.path} · {time}
        </RowMeta>
        <RowComment>{comment.text}</RowComment>
      </RowText>
      <Tooltip content="Delete" pinOnClick={false}>
        <Button $variant="ghost" $size="sm" aria-label={`Delete comment ${number}`} onClick={onDelete}>
          <Icon icon={Trash2} />
        </Button>
      </Tooltip>
    </Row>
  );
}

// One URL per screenshot for the life of the page; a handful of PNGs, so they're never revoked.
const objectUrls = new WeakMap<Blob, string>();
function useObjectUrl(blob: Blob | null) {
  return React.useMemo(() => {
    if (!blob || typeof window === "undefined") return null;
    let url = objectUrls.get(blob);
    if (!url) {
      url = URL.createObjectURL(blob);
      objectUrls.set(blob, url);
    }
    return url;
  }, [blob]);
}

/* ---------- Styles (layout only; visuals come from the kit and tokens) ---------- */

// Above toasts, so the tool can comment on anything, including an open dialog.
// In development it sits left of the Next.js dev badge (bottom-right, see next.config.ts).
const Bar = styled.nav<{ $clearDevBadge: boolean }>`
  position: fixed;
  right: ${({ $clearDevBadge }) => ($clearDevBadge ? "var(--space-8)" : "var(--space-4)")};
  bottom: var(--space-4);
  z-index: calc(var(--z-toast) + 1);
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-1);
  background: var(--color-surface-raised);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-md);
  pointer-events: auto;

  /* Phones: no room beside the dev badge, so sit above it. */
  @media (max-width: 479px) {
    right: var(--space-4);
    bottom: ${({ $clearDevBadge }) => ($clearDevBadge ? "var(--space-8)" : "var(--space-4)")};
  }
`;

const Count = styled.span`
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const Kbd = styled.kbd`
  display: inline-block;
  margin-left: var(--space-1);
  padding: 0 var(--space-1);
  border: 1px solid currentColor;
  border-radius: var(--radius-sm);
  font-family: var(--font-mono);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  opacity: 0.85;
`;

const Overlay = styled.div`
  position: fixed;
  inset: 0;
  z-index: calc(var(--z-toast) + 1);
  cursor: crosshair;
  touch-action: none;
  user-select: none;
  pointer-events: auto;
  outline: none;
`;

const Shade = styled.div`
  position: absolute;
  inset: 0;
  background: var(--color-overlay);
`;

// The giant shadow dims everything outside the selection, so the area reads as a window onto the page.
const Selection = styled.div`
  position: absolute;
  border: 1px solid var(--color-bg);
  outline: 2px solid var(--color-primary);
  box-shadow: 0 0 0 100vmax var(--color-overlay);
`;

const Hint = styled.div`
  position: absolute;
  top: var(--space-4);
  left: 50%;
  transform: translateX(-50%);
  max-width: calc(100vw - var(--space-6));
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-text);
  color: var(--color-bg);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  text-align: center;
  pointer-events: none;
  box-shadow: var(--shadow-md);
`;

const appear = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`;

// Waits before showing, so a quick tab capture (250ms) grabs its frame before the chip is drawn.
const Working = styled.div`
  position: fixed;
  left: 50%;
  bottom: var(--space-4);
  transform: translateX(-50%);
  z-index: calc(var(--z-toast) + 1);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-md);
  background: var(--color-text);
  color: var(--color-bg);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  opacity: 0;
  animation: ${appear} var(--duration) var(--ease-out) 400ms forwards;
`;

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

const Shot = styled.div`
  display: flex;
  justify-content: center;
  padding: var(--space-2);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);

  img {
    display: block;
    max-width: 100%;
    max-height: 240px;
    object-fit: contain;
  }
`;

const Notice = styled.p`
  display: flex;
  gap: var(--space-2);
  align-items: flex-start;
  margin: 0;
  padding: var(--space-3);
  border: 1px solid var(--color-warning-border);
  border-radius: var(--radius-md);
  background: var(--color-warning-subtle);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: var(--leading-body);

  svg {
    flex-shrink: 0;
    margin-top: 2px;
    color: var(--color-warning);
  }
`;

const List = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
`;

const Row = styled.li`
  display: grid;
  grid-template-columns: 72px 1fr auto;
  gap: var(--space-3);
  align-items: start;
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border);

  &:first-child {
    padding-top: 0;
  }
`;

const Thumb = styled.div`
  width: 72px;
  height: 54px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  overflow: hidden;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top left;
  }
`;

const NoShot = styled.span`
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: var(--space-1);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-subtle);
  text-align: center;
`;

const RowText = styled.div`
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
`;

const RowMeta = styled.span`
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const RowComment = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
`;

const Shortcuts = styled.p`
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-2) var(--space-4);
  margin: var(--space-5) 0 0;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);

  kbd {
    margin: 0 var(--space-1) 0 0;
  }
`;

const FooterError = styled.p`
  display: flex;
  gap: var(--space-1);
  align-items: center;
  margin: 0 auto 0 0;
  font-size: var(--text-xs);
  color: var(--color-danger);
`;

const VisuallyHidden = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;
