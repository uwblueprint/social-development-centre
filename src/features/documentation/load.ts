import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { Marked, type Token, type Tokens } from "marked";
import type { DocEntry, DocKind } from "./search";

/**
 * Reads `docs/user-guide/admin-*.md` and turns each into HTML for the Documentation page, plus one search entry per
 * section. The Markdown is ours (checked into the repo), so rendering it as HTML is safe. How to write guides:
 * `.claude/skills/user-docs/SKILL.md`. Extensions on top of GitHub Markdown:
 *
 * - `<!-- search: words, more words -->` right under a heading: what people might type to find that section.
 * - `:::dev` … `:::`: the developer reference for a task. Only shows with Settings → Developer mode on. Repo paths in
 *   backticks inside it link to GitHub.
 * - `:::related` … `:::`: related guides as cards, one `- [Title](./admin-x.md#heading) — why it's related` per line.
 * - `:::diagram name` + a caption line + `:::`: a diagram drawn by DocsDiagrams.tsx, with its caption.
 * - `![alt](img/… "Caption")`: an image with a caption under it.
 */
const GUIDE_DIR = path.join(process.cwd(), "docs", "user-guide");

/** Repo paths in a dev block link here, so a developer can jump from a guide to the code. */
const REPO_BLOB = "https://github.com/uwblueprint/social-development-centre/blob/main/";
const REPO_PATH = /^(src|supabase|docs|scripts|tests)\/[\w./\-[\]()]+$/;

/** The guides in sidebar order, grouped like the sidebar (adminNav.ts). Files not listed don't show. */
export const GUIDES = [
  { id: "common-jobs", label: "Common jobs", group: "Start here" },
  { id: "getting-started", label: "Getting started", group: "Start here" },
  { id: "people", label: "People", group: "Everyday" },
  { id: "member-side", label: "What members see", group: "Your team" },
  { id: "outbox", label: "Outbox", group: "Everyday" },
  { id: "automatic-emails", label: "Automatic emails", group: "Set up" },
  { id: "tags", label: "Tags", group: "Set up" },
  { id: "join-page", label: "Join page", group: "Set up" },
  { id: "payments", label: "Payments", group: "Insights" },
  { id: "community-survey", label: "Community survey", group: "Insights" },
  { id: "signup-links", label: "Signup links", group: "Insights" },
  { id: "admins", label: "Admins", group: "Your team" },
  { id: "settings", label: "Settings", group: "Your team" },
] as const;

export type GuideId = (typeof GUIDES)[number]["id"];

export interface TocEntry {
  id: string;
  label: string;
  level: 2 | 3;
}

export interface Guide {
  id: string;
  label: string;
  group: string;
  /** The guide's first paragraph, for its card on the home page. */
  description: string;
  html: string;
  toc: TocEntry[];
}

/** Headings that hold other sections rather than being one: their h3s are the entries. */
const CONTAINERS: Record<string, DocKind> = { troubleshooting: "problem", "common-questions": "task" };
/** Headings that are never a search result. */
const SKIP = new Set(["related-guides", "related"]);

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/<[^>]+>|[*`]/g, "")
    .replace(/[’']/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Markdown to the words a person reads: no links' targets, images, code ticks or table bars. */
export function plain(md: string): string {
  return md
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^[\s|:-]*-{3,}[\s|:-]*$/gm, " ")
    .replace(/^\s*[-+*]\s+/gm, "")
    .replace(/[*_`#>|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** `./admin-x.md#heading` → `?guide=x#x-heading`; `#heading` → `#guide-heading`. */
function guideHref(href: string, current: string): string | null {
  const other = /^\.?\/?admin-([a-z-]+)\.md(?:#(.*))?$/.exec(href);
  if (other) return `?guide=${other[1]}${other[2] ? `#${other[1]}-${other[2]}` : ""}`;
  if (href.startsWith("#")) return `#${current}-${href.slice(1)}`;
  return null;
}

const LABELS: Record<string, string> = Object.fromEntries(GUIDES.map((g) => [g.id, g.label]));

function parseGuide(md: string, guideId: string, guideLabel: string): { html: string; toc: TocEntry[]; entries: DocEntry[]; description: string } {
  const toc: TocEntry[] = [];
  const used = new Set<string>();
  let inDev = false;
  const marked = new Marked({ gfm: true });

  marked.use({
    extensions: [
      {
        name: "dev",
        level: "block",
        start: (src: string) => src.match(/^:::dev/m)?.index,
        tokenizer(src: string) {
          const m = /^:::dev[^\n]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
          if (!m) return undefined;
          const token = { type: "dev", raw: m[0], tokens: [] as Token[] };
          this.lexer.blockTokens(m[1], token.tokens);
          return token;
        },
        renderer(token) {
          inDev = true;
          const body = this.parser.parse(token.tokens ?? []);
          inDev = false;
          return `<aside class="doc-dev" aria-label="Developer reference"><p class="doc-dev-title">Developer reference</p>${body}</aside>\n`;
        },
      },
      {
        name: "related",
        level: "block",
        start: (src: string) => src.match(/^:::related/m)?.index,
        tokenizer(src: string) {
          const m = /^:::related[^\n]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
          if (!m) return undefined;
          const items = m[1]
            .split("\n")
            .map((line) => /^-\s*\[(.+?)\]\((.+?)\)\s*[—–-]\s*(.+)$/.exec(line.trim()))
            .filter((x): x is RegExpExecArray => !!x)
            .map(([, title, href]) => ({ title, href }));
          return { type: "related", raw: m[0], items };
        },
        renderer(token) {
          const cards = (token.items as { title: string; href: string }[]).map(({ title, href }) => {
            const target = guideHref(href, guideId) ?? href;
            const guide = /^\.?\/?admin-([a-z-]+)\.md/.exec(href)?.[1] ?? guideId;
            const where = LABELS[guide] ?? "";
            // The picture is drawn by PageArt (DocumentationTabs portals it into data-art), the same as the home page's tiles.
            return `<li><a class="doc-card" href="${escapeHtml(target)}"><span class="doc-card-art" data-art="${escapeHtml(guide)}"></span><span class="doc-card-title">${escapeHtml(title)}</span>${where && where !== title ? `<span class="doc-card-eyebrow">${escapeHtml(where)}</span>` : ""}</a></li>`;
          });
          return `<ul class="doc-cards" aria-label="Related">${cards.join("")}</ul>\n`;
        },
      },
      {
        name: "demo",
        level: "block",
        start: (src: string) => src.match(/^:::demo/m)?.index,
        tokenizer(src: string) {
          const m = /^:::demo ([a-z-]+)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
          if (!m) return undefined;
          return { type: "demo", raw: m[0], name: m[1], caption: m[2].trim() };
        },
        renderer(token) {
          // A short looping animation of one action, drawn by ActionDemos.tsx.
          return `<figure class="doc-figure"><div class="doc-demo" data-demo="${escapeHtml(token.name as string)}"></div><figcaption>${escapeHtml(token.caption as string)}</figcaption></figure>\n`;
        },
      },
      {
        name: "diagram",
        level: "block",
        start: (src: string) => src.match(/^:::diagram/m)?.index,
        tokenizer(src: string) {
          const m = /^:::diagram ([a-z-]+)[ \t]*\n([\s\S]*?)\n:::[ \t]*(?:\n|$)/.exec(src);
          if (!m) return undefined;
          return { type: "diagram", raw: m[0], name: m[1], caption: m[2].trim() };
        },
        renderer(token) {
          // A region you can Tab to: on a phone the diagram scrolls sideways inside its frame.
          return `<figure class="doc-figure"><div class="doc-diagram" data-diagram="${escapeHtml(token.name as string)}" role="region" tabindex="0" aria-label="Diagram: ${escapeHtml(token.caption as string)}"></div><figcaption>${escapeHtml(token.caption as string)}</figcaption></figure>\n`;
        },
      },
    ],
    renderer: {
      heading({ tokens, depth, text }: Tokens.Heading) {
        const inner = this.parser.parseInline(tokens);
        // The file's h1 is the page title, shown by the page itself.
        if (depth === 1) return "";
        // Ids are prefixed by guide, so a link names the guide and the section.
        let id = `${guideId}-${slug(text)}`;
        while (used.has(id)) id += "-2";
        used.add(id);
        if (depth <= 3) toc.push({ id, label: text.replace(/[*`]/g, ""), level: depth as 2 | 3 });
        const level = Math.min(depth, 4);
        // Selecting a heading copies a link to it (DocumentationTabs.tsx).
        return `<h${level} id="${id}"><a class="doc-anchor" href="#${id}" title="Copy a link to this section">${inner}</a></h${level}>\n`;
      },
      html({ text }: Tokens.HTML | Tokens.Tag) {
        // The search comments are for the index, not the page.
        return /^\s*<!--/.test(text) ? "" : text;
      },
      codespan({ text }: Tokens.Codespan) {
        const p = text.replace(/&amp;/g, "&");
        if (inDev && REPO_PATH.test(p))
          return `<a href="${REPO_BLOB}${encodeURI(p)}" target="_blank" rel="noopener noreferrer"><code>${text}</code></a>`;
        return `<code>${text}</code>`;
      },
      link({ href, tokens }: Tokens.Link) {
        const inner = this.parser.parseInline(tokens);
        const internal = guideHref(href, guideId);
        if (internal) return `<a href="${internal}">${inner}</a>`;
        const external = /^https?:/.test(href);
        return `<a href="${href}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${inner}</a>`;
      },
      image({ href, text, title }: Tokens.Image) {
        // Screenshots live in docs/user-guide/img; the page serves them from /documentation-assets.
        const src = href.startsWith("img/") ? `/documentation-assets/${href.slice(4)}` : href;
        const img = `<img src="${src}" alt="${escapeHtml(text)}" loading="lazy" />`;
        return title ? `<figure class="doc-figure">${img}<figcaption>${escapeHtml(title)}</figcaption></figure>` : img;
      },
      table(token: Tokens.Table) {
        // Wide tables scroll inside their own frame instead of widening the page.
        return `<div class="doc-table" role="region" aria-label="Table" tabindex="0">${marked.Renderer.prototype.table.call(this, token)}</div>`;
      },
    },
  });

  const tokens = marked.lexer(md);

  // Search entries: walk the top-level tokens, one entry per section.
  const entries: DocEntry[] = [];
  const ids = new Set<string>();
  const idFor = (text: string) => {
    let id = `${guideId}-${slug(text)}`;
    while (ids.has(id)) id += "-2";
    ids.add(id);
    return id;
  };
  let description = "";
  let h2: { slug: string } | null = null;
  let current: DocEntry | null = null;
  let pendingKeywords = false;
  for (const t of tokens) {
    if (t.type === "heading") {
      const h = t as Tokens.Heading;
      if (h.depth === 1) continue;
      const id = idFor(h.text);
      const s = slug(h.text);
      if (h.depth === 2) h2 = { slug: s };
      current = null;
      pendingKeywords = false;
      if (h.depth > 3 || SKIP.has(s)) continue;
      const container = h2 && CONTAINERS[h2.slug];
      if (h.depth === 2 && CONTAINERS[s]) continue;
      if (h.depth === 3 && !container) continue; // an h3 inside a task belongs to that task's text
      const kind: DocKind = h.depth === 3 && container ? container : guideId === "common-jobs" ? "journey" : "task";
      current = { guide: guideId, guideLabel, id, title: h.text.replace(/[*`]/g, ""), kind, keywords: [], text: "", summary: "" };
      entries.push(current);
      pendingKeywords = true;
      continue;
    }
    if (!description && !h2 && t.type === "paragraph") description = plain(t.raw);
    if (!current) continue;
    if (t.type === "html" && pendingKeywords) {
      const m = /<!--\s*search:\s*([\s\S]*?)-->/.exec(t.raw);
      if (m) current.keywords = m[1].split(",").map((k) => k.trim()).filter(Boolean);
      pendingKeywords = false;
      continue;
    }
    pendingKeywords = false;
    if (t.type === "dev" || t.type === "related" || t.type === "diagram" || t.type === "demo") continue;
    if (!current.summary && t.type === "paragraph") current.summary = plain(t.raw);
    current.text = `${current.text} ${plain(t.raw)}`.trim();
  }

  const html = marked.parser(tokens);
  return { html, toc, entries, description };
}

export async function loadGuides(): Promise<{ guides: Guide[]; entries: DocEntry[] }> {
  const files = new Set((await readdir(GUIDE_DIR)).filter((f) => f.startsWith("admin-") && f.endsWith(".md")));
  const guides: Guide[] = [];
  const entries: DocEntry[] = [];
  for (const g of GUIDES) {
    const file = `admin-${g.id}.md`;
    if (!files.has(file)) continue;
    const parsed = parseGuide(await readFile(path.join(GUIDE_DIR, file), "utf8"), g.id, g.label);
    guides.push({ id: g.id, label: g.label, group: g.group, description: parsed.description, html: parsed.html, toc: parsed.toc });
    entries.push(...parsed.entries);
  }
  return { guides, entries };
}
