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
  Link2,
  Mail,
  Route,
  Send,
  Settings,
  Smartphone,
  Sparkles,
  Tags,
  UserCog,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { styled } from "next-yak";
import { ListPage, useListParams } from "@/components/patterns/ListPage";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { SearchField } from "@/components/ui/SearchField";
import { useToast } from "@/components/ui/Toast";
import { useDeveloperMode } from "@/lib/developerMode";
import { Clouds } from "@/features/referrals/Clouds";
import { DEMOS } from "./ActionDemos";
import { DIAGRAMS } from "./DocsDiagrams";
import { PageArt } from "./PageArt";
import type { Guide } from "./load";
import { searchDocs, snippet, type DocEntry, type DocKind, type DocResult } from "./search";

/** The same icons as the sidebar items (adminNav.ts), so a guide is easy to match to its section. */
const GUIDE_ICON: Record<string, LucideIcon> = {
  "common-jobs": Route,
  "getting-started": Compass,
  people: UsersRound,
  "member-side": Smartphone,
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

const KIND_LABEL: Record<DocKind, string> = {
  journey: "Common job",
  task: "How to",
  problem: "Fix a problem",
};
const KIND_VARIANT: Record<DocKind, "primary" | "info" | "warning"> = {
  journey: "primary",
  task: "info",
  problem: "warning",
};

/**
 * Setup in the order SDC does it: the welcome email, then the join link, then meeting new members in People, then
 * helping members who get stuck. `progress` says which steps are done (read from the real data); the first one not
 * done leads Featured.
 */
const QUICKSTART = [
  { key: "emails", title: "Set up your welcome email", guide: "automatic-emails", id: "automatic-emails-write-a-new-automatic-email" },
  { key: "link", title: "Share your join link", guide: "signup-links", id: "signup-links-make-a-link-for-an-event" },
  { key: "people", title: "Meet new members in People", guide: "people", id: "people-see-someones-details" },
  { key: "members", title: "Help a member who is stuck", guide: "member-side", id: "" },
] as const;

/** Guides worth a look whatever stage SDC is at, shown under the recommended one (by heading id). */
const FEATURED = [
  { id: "outbox-someone-didnt-get-an-email", art: "outbox" },
  { id: "common-jobs-get-ready-for-the-agm", art: "community-survey" },
  { id: "common-jobs-add-someone-who-paid-by-cash-or-e-transfer", art: "payments" },
];

export type SetupProgress = Partial<Record<(typeof QUICKSTART)[number]["key"], boolean>>;

/** Things people come here to do, one shown in the search box each visit. */
const EXAMPLES = [
  "record a cash payment",
  "someone didn't get an email",
  "get ready for the AGM",
  "cancel a membership",
  "add a tag to many people",
  "change the welcome email",
  "make a signup link for an event",
  "invite another admin",
];

let picked: string | undefined;
const pickExample = () => (picked ??= EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);
const noSubscribe = () => () => {};

const hrefOf = (e: { guide: string; id: string }) => `?guide=${e.guide}#${e.id}`;

/*
 * Layout after Mintlify, Stripe and Ramp's help centres: a home page that starts from what people want to do (a
 * search box, common jobs, each section's tasks, and problems), and guide pages with a sticky "On this page" list
 * that highlights the section in view. Below 900px the list sits above the article instead.
 */
/* A guide page sits centred: the contents list and a 680px article, with the header above them. */
/* A guide page: the contents list on the far left, the article (with its title) centred in the rest. */
const Layout = styled.div`
  display: grid;
  /* An empty column on the right as wide as the contents list keeps the article centred on the page. */
  grid-template-columns: 200px minmax(0, 1fr) 200px;
  gap: var(--space-6);
  align-items: start;
  margin-bottom: var(--space-8);

  @media (max-width: 1279px) {
    grid-template-columns: 200px minmax(0, 1fr);
  }

  @media (max-width: 899px) {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-5);
  }
`;

const ArticleColumn = styled.div`
  width: 100%;
  /* About 70 characters a line, an easy reading width. */
  max-width: 600px;
  margin: 0 auto;
`;

const GuideTitle = styled.h1`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  margin: 0 0 var(--space-5);
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  letter-spacing: var(--tracking-tight);
  line-height: var(--leading-heading);
  color: var(--color-text);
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
  max-width: none;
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
  /* A link icon after the heading on hover and focus says it can be copied (the title says it too). Lucide "link". */
  .doc-anchor::after {
    content: "";
    display: inline-block;
    width: 16px;
    height: 16px;
    margin-left: var(--space-2);
    vertical-align: -2px;
    background-color: var(--color-text-muted);
    mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'/%3E%3Cpath d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'/%3E%3C/svg%3E")
      center / contain no-repeat;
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
  .doc-diagram {
    padding: var(--space-1) 0;
    overflow-x: auto;
  }
  /* Related guides: small illustrated tiles, the same as the home page's page tiles. */
  .doc-cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: var(--space-5) var(--space-4);
    margin: 0 0 var(--space-5);
    padding: 0;
    list-style: none;
  }
  .doc-cards li + li {
    margin-top: 0;
  }
  .doc-card {
    display: grid;
    align-content: start;
    gap: var(--space-1);
    color: var(--color-text);
    text-decoration: none;
  }
  .doc-card-art {
    display: block;
    margin-bottom: var(--space-1);
    transition: transform var(--duration) var(--ease);
  }
  .doc-card:hover .doc-card-art {
    transform: translateY(-2px);
  }
  .doc-card:hover .doc-card-title {
    text-decoration: underline;
  }
  .doc-card-title {
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    line-height: var(--leading-ui);
  }
  .doc-card-eyebrow {
    font-size: var(--text-xs);
    color: var(--color-text-muted);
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

/* Home: one centred column, search first (after GetYourGuide's and Intercom's help centres). */
/* The home page's frame: the clouds layer is placed against it and clipped to it. */
const HomeFrame = styled.div`
  position: relative;
`;

const Home = styled.div`
  position: relative;
  display: grid;
  gap: var(--space-7);
  width: 100%;
  max-width: 1040px;
  margin: var(--space-5) auto var(--space-8);
`;

/* The header: a centred title and search with room around them (after Vercel's and GetYourGuide's help pages). */
const Hero = styled.div`
  display: grid;
  justify-items: center;
  gap: var(--space-5);
  width: 100%;
  max-width: 640px;
  margin: 0 auto;
  padding: var(--space-8) 0 var(--space-3);

  & > :last-child {
    width: 100%;
  }
`;

const HomeTitle = styled.h1`
  margin: 0;
  font-size: var(--text-xl);
  font-weight: var(--weight-medium);
  letter-spacing: var(--tracking-tight);
  line-height: var(--leading-heading);
  color: var(--color-text);
  text-align: center;
`;

/* Featured articles (after Ramp's blog): four equal cards with a picture, where it lives, the title and a summary. */
const ArticleGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--space-5);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const ArticleCard = styled(Link)`
  display: grid;
  align-content: start;
  gap: var(--space-2);
  color: var(--color-text);
  text-decoration: none;

  & > span:first-child {
    margin-bottom: var(--space-1);
    transition: transform var(--duration) var(--ease);
  }
  &:hover > span:first-child {
    transform: translateY(-2px);
  }
  &:hover h3 {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-lg);
  }
  h3 {
    margin: 0;
    font-size: var(--text-md);
    font-weight: var(--weight-medium);
    line-height: var(--leading-heading);
  }
  p {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin: 0;
    font-size: var(--text-sm);
    line-height: var(--leading-body);
    color: var(--color-text-muted);
  }
`;

const TwoColumns = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  align-items: start;
  column-gap: var(--space-7);
`;

/* Pages as illustrated tiles: the picture, then the page name. */
const PageGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
  gap: var(--space-5) var(--space-4);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const PageTile = styled(Link)`
  display: grid;
  gap: var(--space-2);
  color: var(--color-text);
  text-decoration: none;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);

  & > span:first-child {
    transition: transform var(--duration) var(--ease);
  }
  &:hover > span:first-child {
    transform: translateY(-2px);
  }
  &:hover span:last-child {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-lg);
  }
`;

const Lead = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-prose);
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

const CardTitle = styled.span`
  display: flex;
  align-items: center;
  gap: var(--space-2);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

/* Home page lists: plain columns, no boxes. Rows separate with 1px lines, as in every kit list. */
const RowList = styled.ul`
  display: grid;
  border-top: 1px solid var(--color-border);
  margin: 0;
  padding: 0;
  list-style: none;
`;

const JobLink = styled(Link)`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  padding: var(--space-3) 0;
  border-bottom: 1px solid var(--color-border);
  font-size: var(--text-sm);
  line-height: var(--leading-ui);
  color: var(--color-text);
  text-decoration: none;

  svg {
    flex: none;
    color: var(--color-text-muted);
  }
  &:hover {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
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

const Results = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
  border-top: 1px solid var(--color-border);
`;

/* A search result: a row, not a box. Title, the matching words, then where it lives. */
const ResultLink = styled(Link)`
  display: grid;
  gap: var(--space-2);
  padding: var(--space-4) 0;
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text-muted);
  text-decoration: none;
  font-size: var(--text-sm);
  line-height: var(--leading-prose);

  &:hover ${CardTitle} {
    text-decoration: underline;
  }
  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring);
    border-radius: var(--radius-sm);
  }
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
    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    const frame = requestAnimationFrame(onScroll);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("scroll", onScroll, { capture: true });
    };
  }, [ids]);
  return active;
}

/** Diagrams are drawn by React (DocsDiagrams.tsx) into the empty slots the Markdown leaves for them. */
/** Elements in the guide's HTML that React draws into: diagrams (data-diagram) and related-guide pictures (data-art). */
function useSlots(ref: React.RefObject<HTMLElement | null>, html: string, attr: "diagram" | "art" | "demo") {
  const [slots, setSlots] = React.useState<{ el: HTMLElement; name: string }[]>([]);
  React.useEffect(() => {
    const root = ref.current;
    if (!root) return;
    setSlots([...root.querySelectorAll<HTMLElement>(`[data-${attr}]`)].map((el) => ({ el, name: el.dataset[attr] ?? "" })));
  }, [ref, html, attr]);
  return slots;
}

function GuideView({ guide }: { guide: Guide }) {
  const developer = useDeveloperMode();
  const { toast } = useToast();
  const article = React.useRef<HTMLElement>(null);
  const slots = useSlots(article, guide.html, "diagram");
  const artSlots = useSlots(article, guide.html, "art");
  const demoSlots = useSlots(article, guide.html, "demo");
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
      () =>
        toast({
          title: "Link copied",
          description: anchor.textContent ?? undefined,
        }),
      () =>
        toast({
          title: "Couldn't copy the link",
          description: "Copy it from the address bar instead.",
        }),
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
      <Layout>
        <Toc aria-label="On this page">
          <Crumb href="?">
            <Icon icon={ArrowLeft} size={16} />
            Documentation
          </Crumb>
          {guide.toc.length > 0 && (
            <>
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
            </>
          )}
        </Toc>
        <ArticleColumn>
          <GuideTitle>{guide.label}</GuideTitle>
          {developer && (
            <DevNote>
              Developer mode is on: each task ends with its developer reference (screen, server action, database). Turn it off in Settings.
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
          {artSlots.map(({ el, name }, i) => createPortal(<PageArt guide={name} />, el, `art-${i}`))}
          {demoSlots.map(({ el, name }) => {
            const Demo = DEMOS[name];
            return Demo ? createPortal(<Demo />, el, `demo-${name}`) : null;
          })}
        </ArticleColumn>
      </Layout>
    </ListPage>
  );
}

/* ---------- Home page ---------- */

function ResultItem({ r, query }: { r: DocResult; query: string }) {
  return (
    <li>
      <ResultLink href={hrefOf(r)}>
        <CardTitle>{r.title}</CardTitle>
        <span>{snippet(r.text, query)}</span>
        <ResultMeta>
          <Badge $variant={KIND_VARIANT[r.kind]}>{KIND_LABEL[r.kind]}</Badge>
          {r.kind !== "journey" && (
            <>
              <Icon icon={GUIDE_ICON[r.guide] ?? BookOpen} size={14} />
              {r.guideLabel}
            </>
          )}
        </ResultMeta>
      </ResultLink>
    </li>
  );
}

type Answer =
  | { state: "idle" }
  | { state: "loading" }
  | {
      state: "done";
      text: string;
      sources: {
        n: number;
        guide: string;
        id: string;
        title: string;
        guideLabel: string;
      }[];
    }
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
      setAnswer({
        state: "error",
        message: error instanceof Error ? error.message : "The answer didn't load.",
      });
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

function HomeView({
  guides,
  entries,
  aiEnabled,
  progress,
}: {
  guides: Guide[];
  entries: DocEntry[];
  aiEnabled: boolean;
  progress: SetupProgress;
}) {
  const { setParams } = useListParams();
  const q = useSearchParams().get("q") ?? "";
  const results = React.useMemo(() => (q.trim() ? searchDocs(entries, q, 12) : []), [entries, q]);
  const journeys = entries.filter((e) => e.kind === "journey");
  const pages = guides.filter((g) => g.id !== "common-jobs");
  const next = QUICKSTART.find((step) => progress[step.key] !== true)?.key;
  const half = Math.ceil(journeys.length / 2);
  // The recommended guide follows the quickstart: the next step's section, or the guide's intro when it has no section.
  const nextStep = QUICKSTART.find((step) => step.key === next) ?? QUICKSTART[0];
  const guideIntro = (id: string): DocEntry | undefined => {
    const g = guides.find((x) => x.id === id);
    return (
      g && {
        guide: g.id,
        guideLabel: g.label,
        id: "",
        title: g.label,
        kind: "task",
        keywords: [],
        text: g.description ?? "",
        summary: g.description ?? "",
      }
    );
  };
  const recommended = (nextStep.id && entries.find((e) => e.id === nextStep.id)) || guideIntro(nextStep.guide);
  const articles = [
    ...(recommended ? [{ entry: recommended, art: nextStep.guide as string }] : []),
    ...FEATURED.flatMap(({ id, art }) => {
      const entry = entries.find((e) => e.id === id);
      return entry ? [{ entry, art }] : [];
    }),
  ];
  const search = (value: string) => setParams({ q: value.trim() || undefined });
  // A different example each visit: the browser picks one, the server (and first render) shows the first.
  // Search is why people come here: the box is ready to type into as soon as the page opens (autoFocus doesn't apply
  // to a server-rendered input, so it's focused once mounted).
  const searchBox = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => searchBox.current?.focus({ preventScroll: true }), []);
  const example = React.useSyncExternalStore(noSubscribe, pickExample, () => EXAMPLES[0]);

  return (
    <ListPage>
      <HomeFrame>
        <Clouds placement="edges" />
        <Home>
          <Hero>
            <HomeTitle>How can we help?</HomeTitle>
            <SearchField
              aria-label="Search the documentation"
              placeholder={`Search, like ${example}`}
              defaultValue={q}
              onSearch={search}
              ref={searchBox}
            />
          </Hero>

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
                    Try fewer or different words, like the name of a page in the sidebar.{" "}
                    <TaskLink href="?" style={{ display: "inline" }}>
                      Clear the search
                    </TaskLink>
                  </Lead>
                )}
              </div>
            </section>
          ) : (
            <>
              <section aria-labelledby="docs-featured">
                <SectionTitle id="docs-featured">Featured</SectionTitle>
                <ArticleGrid>
                  {articles.map(({ entry, art }) => (
                    <li key={entry.id || entry.guide}>
                      <ArticleCard href={entry.id ? hrefOf(entry) : `?guide=${entry.guide}`}>
                        <PageArt guide={art} />
                        <h3>{entry.title}</h3>
                        {entry.summary && <p>{entry.summary}</p>}
                      </ArticleCard>
                    </li>
                  ))}
                </ArticleGrid>
              </section>

              <section aria-labelledby="docs-jobs">
                <SectionTitle id="docs-jobs">Common jobs</SectionTitle>
                <TwoColumns>
                  {[journeys.slice(0, half), journeys.slice(half)].map((column, c) => (
                    <RowList key={c}>
                      {column.map((j) => (
                        <li key={j.id}>
                          <JobLink href={hrefOf(j)}>
                            {j.title}
                            <Icon icon={ChevronRight} size={16} />
                          </JobLink>
                        </li>
                      ))}
                    </RowList>
                  ))}
                </TwoColumns>
              </section>

              <section aria-labelledby="docs-pages">
                <SectionTitle id="docs-pages">By page</SectionTitle>
                <PageGrid>
                  {pages.map((g) => (
                    <li key={g.id}>
                      <PageTile href={`?guide=${g.id}`}>
                        <PageArt guide={g.id} />
                        <span>{g.label}</span>
                      </PageTile>
                    </li>
                  ))}
                </PageGrid>
              </section>
            </>
          )}
        </Home>
      </HomeFrame>
    </ListPage>
  );
}

/** The Documentation page: the home page, or one guide when `?guide=` names it. */
export function DocumentationView({
  guides,
  entries,
  aiEnabled,
  progress = {},
}: {
  guides: Guide[];
  entries: DocEntry[];
  aiEnabled: boolean;
  progress?: SetupProgress;
}) {
  const requested = useSearchParams().get("guide");
  const guide = guides.find((g) => g.id === requested);
  return guide ? (
    <GuideView key={guide.id} guide={guide} />
  ) : (
    <HomeView guides={guides} entries={entries} aiEnabled={aiEnabled} progress={progress} />
  );
}
