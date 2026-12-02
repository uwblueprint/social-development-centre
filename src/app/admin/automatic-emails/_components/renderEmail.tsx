import { Fragment, type ReactNode } from "react";
import type { JSONContent } from "@tiptap/react";
import { HIGHLIGHT_HEX } from "@/app/design/email-editor/extensions/emailHighlight";
import { variableById } from "@/app/design/email-editor/variables";

/** A member's details by variable id, and the fallbacks for details they don't have. */
type Values = Record<string, string>;

function fill(id: string, values: Values, fallbacks: Values) {
  return values[id] || (fallbacks[id] ?? variableById(id)?.fallback ?? "");
}

/**
 * The editor's message JSON as the member would read it. Only what the editor allows, as the sent email
 * renders it (src/features/automatic-emails/render.ts): paragraphs, a heading, lists, quotes, images, bold,
 * italic, underline, strikethrough, highlight and links.
 */
export function renderEmailDoc(doc: JSONContent | undefined, values: Values, fallbacks: Values): ReactNode {
  function children(n: JSONContent): ReactNode {
    return (n.content ?? []).map((c, i) => <Fragment key={i}>{node(c)}</Fragment>);
  }
  function node(n: JSONContent): ReactNode {
    switch (n.type) {
      case "paragraph":
        return <p>{children(n)}</p>;
      case "heading":
        return <h1>{children(n)}</h1>;
      case "blockquote":
        return <blockquote>{children(n)}</blockquote>;
      case "bulletList":
        return <ul>{children(n)}</ul>;
      case "orderedList":
        return <ol>{children(n)}</ol>;
      case "listItem":
        return <li>{children(n)}</li>;
      case "hardBreak":
        return <br />;
      case "emailImage": {
        // Uploaded images have a public https URL; the demo editor's are blob: URLs, which only this browser can show.
        const src = String(n.attrs?.src ?? "");
        if (!/^(https:|blob:)/.test(src)) return null;
        const width = Math.min(Number(n.attrs?.width) || 600, 600);
        // eslint-disable-next-line @next/next/no-img-element -- user content, as it will appear in the email
        return <img src={src} alt={String(n.attrs?.alt ?? "")} width={width} />;
      }
      case "personalizedText": {
        const v = variableById(String(n.attrs?.id));
        // A link is made per person at send time: shown as a link with its words, going nowhere.
        if (v?.kind === "link")
          return <span data-link="">{v.example}</span>;
        return fill(String(n.attrs?.id), values, fallbacks);
      }
      case "text":
        return (n.marks ?? []).reduce<ReactNode>((inner, m) => {
          if (m.type === "bold") return <strong>{inner}</strong>;
          if (m.type === "italic") return <em>{inner}</em>;
          if (m.type === "underline") return <u>{inner}</u>;
          if (m.type === "strike") return <s>{inner}</s>;
          if (m.type === "highlight") return <span style={{ backgroundColor: HIGHLIGHT_HEX }}>{inner}</span>;
          if (m.type === "link") {
            return (
              <a href={String(m.attrs?.href ?? "")} target="_blank" rel="noopener noreferrer">
                {inner}
              </a>
            );
          }
          return inner;
        }, n.text ?? "");
      default:
        return children(n);
    }
  }
  return children(doc ?? {});
}

/** The subject line as plain text, filled in for one member. */
export function renderEmailText(doc: JSONContent | undefined, values: Values, fallbacks: Values): string {
  function walk(n: JSONContent): string {
    if (n.type === "text") return n.text ?? "";
    if (n.type === "personalizedText") return variableById(String(n.attrs?.id))?.kind === "link" ? "" : fill(String(n.attrs?.id), values, fallbacks);
    return (n.content ?? []).map(walk).join("");
  }
  return walk(doc ?? {});
}
