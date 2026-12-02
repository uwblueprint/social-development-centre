import type { FooterDoc } from "./doc";

/** The default footer's line for members (defaultFooterDoc in doc.ts). */
const MEMBER_REASON = /You're getting this because you're an SDC member\.\s*/g;

/**
 * The Settings footer for someone who isn't a member (a referred friend, someone who just cancelled).
 * Everything admins wrote stays (SDC's name and mailing address are in there somewhere), except the default
 * "you're a member" sentence, and a paragraph that held only that. If admins reworded the sentence, their
 * wording stays. The refer and cancel links drop out when rendered, because they get no address.
 */
export function nonMemberFooter(footer: FooterDoc): FooterDoc {
  const strip = (node: FooterDoc): FooterDoc =>
    node.text !== undefined
      ? { ...node, text: node.text.replace(MEMBER_REASON, "") }
      : node.content
        ? { ...node, content: node.content.map(strip).filter((n) => n.text !== "") }
        : node;
  const paragraphs = footer.content ?? [];
  return { ...footer, content: paragraphs.map(strip).filter((p, i) => p.content?.length || !paragraphs[i].content?.length) };
}
