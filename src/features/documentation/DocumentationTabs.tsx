"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  ClipboardList,
  Compass,
  CreditCard,
  LayoutTemplate,
  LifeBuoy,
  Link2,
  Mail,
  Route,
  Send,
  Settings,
  Sparkles,
  Tags,
  UserCog,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { styled } from "next-yak";
import { ListPage, ListPageHeader, useListParams } from "@/components/patterns/ListPage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { SearchField } from "@/components/ui/SearchField";
import { useToast } from "@/components/ui/Toast";
import { useDeveloperMode } from "@/lib/developerMode";
import { DIAGRAMS } from "./DocsDiagrams";
import type { Guide } from "./load";
import { searchDocs, snippet, type DocEntry, type DocKind, type DocResult } from "./search";

/** The same icons as the sidebar items (adminNav.ts), so a guide is easy to match to its section. */
const GUIDE_ICON: Record<string, LucideIcon> = {
  "common-jobs": Route,
  "getting-started": Compass,
  people: UsersRound,
  outbox: Send,
  "automatic-emails": Mail,
  tags: Tags,
  "join-page": LayoutTemplate,
  payments: CreditCard,
  "community-survey": ClipboardList,
  "signup-links": Link2,
  admins: UserCog,
  settings: Settings,
};

const KIND_LABEL: Record<DocKind, string> = { journey: "Common job", task: "How to", problem: "Fix a problem" };
const KIND_VARIANT: Record<DocKind, "primary" | "info" | "warning"> = { journey: "primary", task: "info", problem: "warning" };

/** Searches people try first, shown under the empty search box. */
const SUGGESTIONS = ["Someone didn't get an email", "Get ready for the AGM", "Renewal reminders", "Cancel vs delete", "Payment not linked"];

const hrefOf = (e: { guide: string; id: string }) => `?guide=${e.guide}#${e.id}`;

/*
 * Layout after Mintlify, Stripe and Ramp's help centres: a home page that starts from what people want to do (a
 * search box, common jobs, each section's tasks, and problems), and guide pages with a sticky "On this page" list
 * that highlights the section in view. Below 900px the list sits above the article instead.
 */
const Layout = styled.div`
  display: grid;
  /* Text starts a fixed gap after the contents list (not centred); the spare width stays on the right. */
  grid-template-columns: 200px minmax(0, 1fr);
  gap: var(--space-8);
  align-items: start;

  @media (max-width: 899px) {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }
`;

const Toc = styled.nav`
  position: sticky;
  top: var(--space-5);
  max-height: calc(100vh - var(--space-7));
  overflow-y: auto;

  @media (max-width: 899px) {
    position: static;
    max-height: none;
    padding-bottom: var(--space-4);
    border-bottom: 1px solid var(--color-border);
  }
`;

const TocTitle = styled.p`
  margin: 0 0 var(--space-2);
  font-size: var(--text-xs);
  font-weight: var(--weight-medium);
  color: var(--color-text-muted);
`;

const TocList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  border-left: 1px solid var(--color-border);
`;

const TocLink = styled.a`
  display: block;
  margin-left: -1px;
  padding: 6px var(--space-3);
  border-left: 2px solid transparent;
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  text-decoration: none;
  transition:
    color var(--duration) var(--ease),
    border-color var(--duration) var(--ease);

  &[data-level="3"] {
    padding-top: var(--space-1);
    padding-bottom: var(--space-1);
    padding-left: var(--space-5);
  }
  &:hover {
    color: var(--color-text);
  }
  /* Current section: text color plus a left bar (never color alone). */
  &[aria-current="location"] {
    color: var(--color-text);
    font-weight: var(--weight-medium);
    border-left-color: var(--color-text);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
`;

const Prose = styled.article`
  min-width: 0;
  width: 100%;
  max-width: 60ch;
  font-size: var(--text-sm);
  line-height: var(--leading-prose);
  letter-spacing: var(--tracking-prose);
  color: var(--color-text-muted);

  & > :first-child {
    margin-top: 0;
  }
  h2,
  h3,
  h4 {
    scroll-margin-top: var(--space-5);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
  }
  h2,
  h3,
  h4,
  strong {
    color: var(--color-text);
  }
  h2 {
    margin: var(--space-5) 0 var(--space-3);
    padding-top: var(--space-5);
    border-top: 1px solid var(--color-border);
    font-size: var(--text-lg);
  }
  & > h2:first-child {
    padding-top: 0;
    border-top: 0;
  }
  h3 {
    margin: var(--space-5) 0 var(--space-2);
    font-size: var(--text-md);
  }
  h4 {
    margin: var(--space-4) 0 var(--space-2);
    font-size: var(--text-sm);
  }
  p,
  ul,
  ol,
  blockquote {
    margin: 0 0 var(--space-3);
  }
  ul,
  ol {
    padding-left: var(--space-5);
  }
  li + li {
    margin-top: var(--space-1);
  }
  li::marker {
    color: var(--color-text-muted);
  }
  /* Design system: emphasis is medium weight at the small size, never bold. */
  strong {
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    line-height: var(--leading-ui);
  }
  a {
    color: var(--color-text);
    text-decoration: underline;
    text-underline-offset: 3px;
    text-decoration-color: var(--color-border-strong);
  }
  a:hover {
    text-decoration-color: currentColor;
  }
  a:focus-visible,
  .doc-table:focus-visible,
  .doc-diagram:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
  code {
    padding: 1px var(--space-1);
    border-radius: var(--radius-sm);
    background: var(--color-bg-hover);
    font-family: var(--font-mono);
    font-size: var(--text-xs);
  }
  blockquote {
    padding: var(--space-3);
    border: 1px solid var(--color-info-border);
    border-radius: var(--radius-md);
    background: var(--color-info-subtle);
  }
  blockquote > :last-child {
    margin-bottom: 0;
  }
  hr {
    margin: var(--space-5) 0;
    border: 0;
    border-top: 1px solid var(--color-border);
  }
  img {
    display: block;
    max-width: 100%;
    height: auto;
    margin: var(--space-3) 0 var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }
  .doc-table {
    margin: 0 0 var(--space-4);
    overflow-x: auto;
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th,
  td {
    padding: var(--space-2) var(--space-3);
    border-bottom: 1px solid var(--color-border);
    text-align: left;
    vertical-align: top;
    line-height: var(--leading-ui);
  }
  th {
    background: var(--color-bg-hover);
    font-size: var(--text-xs);
    font-weight: var(--weight-medium);
    color: var(--color-text-muted);
    white-space: nowrap;
  }
  tr:last-child td {
    border-bottom: 0;
  }

  /* The developer reference under each task (:::dev in the Markdown): only with Developer mode on. */
  .doc-dev {
    display: none;
  }
  &[data-developer="on"] .doc-dev {
    display: block;
    margin: 0 0 var(--space-4);
    padding: var(--space-3);
    border: 1px dashed var(--color-border-strong);
    border-radius: var(--radius-md);
    background: var(--color-bg-hover);
    font-size: var(--text-xs);
    line-height: var(--leading-ui);
  }
  .doc-dev-title {
    margin: 0 0 var(--space-2);
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
  .doc-dev ul {
    margin: 0;
    padding-left: var(--space-4);
  }
  .doc-dev strong {
    font-size: var(--text-xs);
  }
  .doc-dev code {
    background: var(--color-bg);
    word-break: break-word;
  }
  .doc-dev a code {
    text-decoration: inherit;
  }
`;

/* What the guide pages add to the prose: copyable headings, figures with captions, related cards. */
const Article = styled(Prose)`
  h2,
  h3,
  h4 {
    position: relative;
  }
  .doc-anchor {
    color: inherit;
    text-decoration: none;
  }
  .doc-anchor:hover {
    text-decoration: underline;
    text-decoration-color: var(--color-border-strong);
  }
  /* A "#" after the heading on hover and focus says it can be copied (the text says it too, in the title). */
  .doc-anchor::after {
    content: "#";
    margin-left: var(--space-2);
    color: var(--color-text-muted);
    opacity: 0;
    transition: opacity var(--duration) var(--ease);
  }
  .doc-anchor:hover::after,
  .doc-anchor:focus-visible::after {
    opacity: 1;
  }
  .doc-figure {
    margin: var(--space-3) 0 var(--space-5);
  }
  .doc-figure img {
    margin: 0;
  }
  figcaption {
    margin-top: var(--space-2);
    font-size: var(--text-xs);
    line-height: var(--leading-ui);
    color: var(--color-text-muted);
  }
  /* Diagrams use the spare width to the right of the text on wide screens; narrower, they scroll in their frame. */
  @media (min-width: 1280px) {
    .doc-figure:has(.doc-diagram) {
      width: calc(100% + var(--space-8) * 4);
      max-width: none;
    }
  }
  .doc-diagram {
    padding: var(--space-4);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    background: var(--color-surface);
    overflow-x: auto;
  }
  .doc-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: var(--space-3);
    margin: 0 0 var(--space-4);
    padding: 0;
    list-style: none;
  }
  .doc-cards li + li {
    margin-top: 0;
  }
  .doc-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
    height: 100%;
    padding: var(--space-3);
    border: 1px solid var(--color-border);
    border-radius: var(--radius-md);
    text-decoration: none;
    color: var(--color-text-muted);
    transition: border-color var(--duration) var(--ease), background-color var(--duration) var(--ease);
  }
  .doc-card:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-hover);
  }
  .doc-card-eyebrow {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
  }
  .doc-card-title {
    font-weight: var(--weight-medium);
    color: var(--color-text);
  }
  .doc-card-why {
    font-size: var(--text-xs);
    line-height: var(--leading-ui);
  }
`;

const DevNote = styled.p`
  margin: 0 0 var(--space-4);
  padding: var(--space-2) var(--space-3);
  border: 1px dashed var(--color-border-strong);
  border-radius: var(--radius-md);
  font-size: var(--text-xs);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
`;

/* ---------- Home page ---------- */

const Home = styled.div`
  display: grid;
  gap: var(--space-7);
  max-width: 1040px;
`;

const SearchBlock = styled.div`
  display: grid;
  gap: var(--space-2);
  max-width: 640px;
`;

const Lead = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-prose);
  color: var(--color-text-muted);
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const SectionTitle = styled.h2`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-3);
  font-size: var(--text-md);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const Grid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: var(--space-3);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const CardLink = styled(Link)`
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  height: 100%;
  padding: var(--space-3) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  color: var(--color-text-muted);
  text-decoration: none;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  transition: border-color var(--duration) var(--ease), background-color var(--duration) var(--ease);

  &:hover {
    border-color: var(--color-border-strong);
    background: var(--color-bg-hover);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
  }
`;

const CardTitle = styled.span`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const SectionCard = styled.li`
  padding: var(--space-3) var(--space-4) var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
`;

const SectionHead = styled(Link)`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin-bottom: var(--space-2);
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  color: var(--color-text);
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
`;

const TaskList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`;

const TaskLink = styled(Link)`
  display: block;
  padding: var(--space-1) 0;
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text-muted);
  text-decoration: none;

  &:hover {
    color: var(--color-text);
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
`;

const Muted = styled.span`
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const Results = styled.ol`
  display: grid;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
  max-width: 760px;
`;

const ResultMeta = styled.span`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-xs);
  color: var(--color-text-muted);
`;

const AnswerBox = styled.section`
  max-width: 760px;
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  font-size: var(--text-sm);
  line-height: var(--leading-prose);
  color: var(--color-text);

  p {
    margin: 0 0 var(--space-2);
  }
`;

const Crumb = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: var(--space-1);
  margin-bottom: var(--space-4);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
  text-decoration: none;

  &:hover {
    color: var(--color-text);
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
`;

/* ---------- Guide page ---------- */

/** The id of the last heading scrolled past the top of the viewport, for the contents highlight. */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = React.useState(ids[0]);
  React.useEffect(() => {
    const headings = ids.map((id) => document.getElementById(id)).filter((el): el is HTMLElement => !!el);
    if (headings.length === 0) return;
    const onScroll = () => {
      let current = headings[0].id;
      for (const h of headings) if (h.getBoundingClientRect().top <= 96) current = h.id;
      setActive(current);
    };
    // Capture: the page scrolls inside the portal's main area, not the window.
    document.addEventListener("scroll", onScroll, { capture: true, passive: true });
    const frame = requestAnimationFrame(onScroll);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [ids]);
  return active;
}

/** Diagrams are drawn by React (DocsDiagrams.tsx) into the empty slots the Markdown leaves for them. */
function useDiagramSlots(ref: React.RefObject<HTMLElement | null>, html: string) {
  const [slots, setSlots] = React.useState<{ el: HTMLElement; name: string }[]>([]);
  React.useEffect(() => {
    const root = ref.current;
    if (!root) return;
    setSlots([...root.querySelectorAll<HTMLElement>("[data-diagram]")].map((el) => ({ el, name: el.dataset.diagram ?? "" })));
  }, [ref, html]);
  return slots;
}

function GuideView({ guide }: { guide: Guide }) {
  const developer = useDeveloperMode();
  const { toast } = useToast();
  const article = React.useRef<HTMLElement>(null);
  const slots = useDiagramSlots(article, guide.html);
  const ids = React.useMemo(() => guide.toc.map((t) => t.id), [guide.toc]);
  const active = useActiveHeading(ids);

  // Opening a link to a section scrolls to it once the guide has rendered.
  React.useEffect(() => {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (id) document.getElementById(id)?.scrollIntoView();
  }, [guide.id]);

  // Selecting a heading copies a link to it, to share with another admin.
  const onClick = (e: React.MouseEvent<HTMLElement>) => {
    const anchor = (e.target as HTMLElement).closest<HTMLAnchorElement>("a.doc-anchor");
    if (!anchor) return;
    e.preventDefault();
    const id = anchor.getAttribute("href")?.slice(1) ?? "";
    const url = `${window.location.origin}${window.location.pathname}?guide=${guide.id}#${id}`;
    window.history.replaceState(window.history.state, "", url);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
    navigator.clipboard.writeText(url).then(
      () => toast({ title: "Link copied", description: anchor.textContent ?? undefined }),
      () => toast({ title: "Couldn't copy the link", description: "Copy it from the address bar instead." }),
    );
  };

  // Sub-headings only show under the section you're reading, so long guides don't become a wall of links.
  const sectionOf = React.useMemo(() => {
    const map = new Map<string, string>();
    let section = "";
    for (const t of guide.toc) {
      if (t.level === 2) section = t.id;
      map.set(t.id, section);
    }
    return map;
  }, [guide.toc]);
  const activeSection = active ? sectionOf.get(active) : undefined;
  const visible = guide.toc.filter((t) => t.level === 2 || sectionOf.get(t.id) === activeSection);

  return (
    <ListPage>
      <div>
        <Crumb href="?">
          <Icon icon={ArrowLeft} size={16} />
          Documentation
        </Crumb>
        <ListPageHeader
          title={
            <CardTitle>
              <Icon icon={GUIDE_ICON[guide.id] ?? BookOpen} size={20} />
              {guide.label}
            </CardTitle>
          }
        />
      </div>
      <Layout>
        {guide.toc.length > 0 && (
          <Toc aria-label="On this page">
            <TocTitle>On this page</TocTitle>
            <TocList>
              {visible.map((t) => (
                <li key={t.id}>
                  <TocLink href={`#${t.id}`} data-level={t.level} aria-current={t.id === active ? "location" : undefined}>
                    {t.label}
                  </TocLink>
                </li>
              ))}
            </TocList>
          </Toc>
        )}
        <div>
          {developer && (
            <DevNote>
              Developer mode is on: each task ends with its developer reference (screen, server action, database). Turn it
              off in Settings.
            </DevNote>
          )}
          <Article
            ref={article}
            onClick={onClick}
            data-developer={developer ? "on" : undefined}
            dangerouslySetInnerHTML={{ __html: guide.html }}
          />
          {slots.map(({ el, name }) => {
            const Diagram = DIAGRAMS[name];
            return Diagram ? createPortal(<Diagram />, el, name) : null;
          })}
        </div>
      </Layout>
    </ListPage>
  );
}

/* ---------- Home page ---------- */

function ResultItem({ r, query }: { r: DocResult; query: string }) {
  return (
    <li>
      <CardLink href={hrefOf(r)}>
        <ResultMeta>
          <Badge $variant={KIND_VARIANT[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
          <Icon icon={GUIDE_ICON[r.guide] ?? BookOpen} size={14} />
          {r.guideLabel}
        </ResultMeta>
        <CardTitle>{r.title}</CardTitle>
        <span>{snippet(r.text, query)}</span>
      </CardLink>
    </li>
  );
}

type Answer =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "done"; text: string; sources: { n: number; guide: string; id: string; title: string; guideLabel: string }[] }
  | { state: "error"; message: string };

/** An answer written from the guides only, with the sections it used. Shown only when the server has an AI key. Keyed by the query, so a new search starts fresh. */
function AskAnswer({ query }: { query: string }) {
  const [answer, setAnswer] = React.useState<Answer>({ state: "idle" });
  async function ask() {
    setAnswer({ state: "loading" });
    try {
      const res = await fetch("/api/docs/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: query }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The answer didn't load.");
      setAnswer({ state: "done", text: data.answer, sources: data.sources });
    } catch (error) {
      setAnswer({ state: "error", message: error instanceof Error ? error.message : "The answer didn't load." });
    }
  }
  if (answer.state === "idle" || answer.state === "loading")
    return (
      <div>
        <Button type="button" $variant="secondary" onClick={ask} disabled={answer.state === "loading"}>
          <Icon icon={Sparkles} size={16} />
          {answer.state === "loading" ? "Writing an answer…" : "Get an answer from the guides"}
        </Button>
      </div>
    );
  if (answer.state === "error")
    return (
      <AnswerBox role="alert">
        <p>{answer.message}</p>
        <Button type="button" $variant="outline" $size="sm" onClick={ask}>
          Try again
        </Button>
      </AnswerBox>
    );
  return (
    <AnswerBox aria-label="Answer from the guides">
      <ResultMeta>
        <Icon icon={Sparkles} size={14} />
        Written by AI from the guides below. Check the steps in the guide before you act.
      </ResultMeta>
      {answer.text.split(/\n{2,}/).map((p, i) => (
        <p key={i}>{p}</p>
      ))}
      {answer.sources.length > 0 && (
        <ResultMeta>
          From:
          {answer.sources.map((s) => (
            <TaskLink key={s.n} href={hrefOf(s)} style={{ display: "inline" }}>
              [{s.n}] {s.guideLabel}: {s.title}
            </TaskLink>
          ))}
        </ResultMeta>
      )}
    </AnswerBox>
  );
}

function HomeView({ guides, entries, aiEnabled }: { guides: Guide[]; entries: DocEntry[]; aiEnabled: boolean }) {
  const { setParams } = useListParams();
  const q = useSearchParams().get("q") ?? "";
  const results = React.useMemo(() => (q.trim() ? searchDocs(entries, q, 12) : []), [entries, q]);
  const journeys = entries.filter((e) => e.kind === "journey");
  const problems = entries.filter((e) => e.kind === "problem");
  const groups = [...new Set(guides.map((g) => g.group))].filter((g) => g !== "Start here");
  const search = (value: string) => setParams({ q: value.trim() || undefined });

  return (
    <ListPage>
      <ListPageHeader title="Documentation" />
      <Home>
        <SearchBlock>
          <Lead>Search for something you want to do, or a problem you&apos;ve run into. You can use your own words.</Lead>
          <SearchField
            aria-label="Search the documentation"
            placeholder="Try “didn't get the email”, “AGM” or “cash payment”"
            defaultValue={q}
            onSearch={search}
          />
          {!q && (
            <Chips>
              People often look for:
              {SUGGESTIONS.map((s) => (
                <Button key={s} type="button" $variant="outline" $size="sm" onClick={() => search(s)}>
                  {s}
                </Button>
              ))}
            </Chips>
          )}
        </SearchBlock>

        {q ? (
          <section aria-label="Search results">
            <SectionTitle>
              {results.length ? `${results.length} ${results.length === 1 ? "match" : "matches"} for “${q}”` : `Nothing matches “${q}”`}
            </SectionTitle>
            <div style={{ display: "grid", gap: "var(--space-4)" }}>
              {aiEnabled && results.length > 0 && <AskAnswer key={q} query={q} />}
              {results.length ? (
                <Results>
                  {results.map((r) => (
                    <ResultItem key={`${r.guide}-${r.id}`} r={r} query={q} />
                  ))}
                </Results>
              ) : (
                <Lead>
                  Try fewer or different words, like the name of a page in the sidebar. Or browse the common jobs and
                  problems below. <TaskLink href="?" style={{ display: "inline" }}>Clear the search</TaskLink>
                </Lead>
              )}
            </div>
          </section>
        ) : (
          <>
            <section aria-labelledby="docs-jobs">
              <SectionTitle id="docs-jobs">
                <Icon icon={Route} size={18} />
                Common jobs
              </SectionTitle>
              <Grid>
                {journeys.map((j) => (
                  <li key={j.id}>
                    <CardLink href={hrefOf(j)}>
                      <CardTitle>
                        {j.title}
                        <Icon icon={ChevronRight} size={16} />
                      </CardTitle>
                      <span>{j.summary}</span>
                    </CardLink>
                  </li>
                ))}
              </Grid>
            </section>

            {groups.map((group) => (
              <section key={group} aria-labelledby={`docs-${group}`}>
                <SectionTitle id={`docs-${group}`}>{group}</SectionTitle>
                <Grid>
                  {guides
                    .filter((g) => g.group === group)
                    .map((g) => {
                      // "Parts of the page" is a reference table, not something to do: searchable, but not listed here.
                      const tasks = entries.filter((e) => e.guide === g.id && e.kind === "task" && !e.id.endsWith("parts-of-the-page"));
                      return (
                        <SectionCard key={g.id}>
                          <SectionHead href={`?guide=${g.id}`}>
                            <Icon icon={GUIDE_ICON[g.id] ?? BookOpen} size={16} />
                            {g.label}
                          </SectionHead>
                          <TaskList>
                            {tasks.slice(0, 6).map((t) => (
                              <li key={t.id}>
                                <TaskLink href={hrefOf(t)}>{t.title}</TaskLink>
                              </li>
                            ))}
                          </TaskList>
                          {tasks.length > 6 && (
                            <TaskLink href={`?guide=${g.id}`}>
                              <Muted>All {tasks.length} in {g.label}</Muted>
                            </TaskLink>
                          )}
                        </SectionCard>
                      );
                    })}
                  {group === "Your team" &&
                    guides
                      .filter((g) => g.id === "getting-started")
                      .map((g) => (
                        <SectionCard key={g.id}>
                          <SectionHead href={`?guide=${g.id}`}>
                            <Icon icon={Compass} size={16} />
                            {g.label}
                          </SectionHead>
                          <TaskList>
                            {entries
                              .filter((e) => e.guide === g.id && e.kind === "task")
                              .map((t) => (
                                <li key={t.id}>
                                  <TaskLink href={hrefOf(t)}>{t.title}</TaskLink>
                                </li>
                              ))}
                          </TaskList>
                        </SectionCard>
                      ))}
                </Grid>
              </section>
            ))}

            <section aria-labelledby="docs-problems">
              <SectionTitle id="docs-problems">
                <Icon icon={LifeBuoy} size={18} />
                Something went wrong?
              </SectionTitle>
              <Grid>
                {guides
                  .filter((g) => problems.some((p) => p.guide === g.id))
                  .map((g) => (
                    <SectionCard key={g.id}>
                      <SectionHead href={`?guide=${g.id}#${g.id}-troubleshooting`}>
                        <Icon icon={GUIDE_ICON[g.id] ?? BookOpen} size={16} />
                        {g.label}
                      </SectionHead>
                      <TaskList>
                        {problems
                          .filter((p) => p.guide === g.id)
                          .map((p) => (
                            <li key={p.id}>
                              <TaskLink href={hrefOf(p)}>{p.title}</TaskLink>
                            </li>
                          ))}
                      </TaskList>
                    </SectionCard>
                  ))}
              </Grid>
            </section>
          </>
        )}
      </Home>
    </ListPage>
  );
}

/** The Documentation page: the home page, or one guide when `?guide=` names it. */
export function DocumentationView({ guides, entries, aiEnabled }: { guides: Guide[]; entries: DocEntry[]; aiEnabled: boolean }) {
  const requested = useSearchParams().get("guide");
  const guide = guides.find((g) => g.id === requested);
  return guide ? <GuideView key={guide.id} guide={guide} /> : <HomeView guides={guides} entries={entries} aiEnabled={aiEnabled} />;
}
