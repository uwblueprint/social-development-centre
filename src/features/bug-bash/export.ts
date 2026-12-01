import type { BugBashComment } from "./store";
import { createZip, type ZipEntry } from "./zip";

const pad = (n: number) => String(n).padStart(2, "0");

const formatTime = (iso: string) =>
  new Date(iso).toLocaleString("en-CA", { dateStyle: "medium", timeStyle: "short" });

function screenshotName(index: number) {
  return `screenshots/${pad(index + 1)}.png`;
}

function markdown(comments: BugBashComment[], downloadedAt: Date) {
  const lines = [
    "# Bug bash comments",
    "",
    `${comments.length} ${comments.length === 1 ? "comment" : "comments"}, downloaded ${formatTime(downloadedAt.toISOString())}`,
    comments[0] ? `Browser: ${comments[0].userAgent}` : "",
    "",
  ];
  comments.forEach((c, i) => {
    lines.push(
      `## ${i + 1}. ${c.pageTitle || c.path}`,
      "",
      c.text
        .split("\n")
        .map((line) => `> ${line}`)
        .join("\n"),
      "",
      `- Page: ${c.url}`,
      `- When: ${formatTime(c.createdAt)}`,
      `- Window: ${c.viewport.width} × ${c.viewport.height}`,
      `- Screenshot: ${c.image ? screenshotName(i) : "none (couldn't be taken)"}`,
      "",
    );
  });
  return lines.join("\n");
}

/** Builds the zip people send to Slack: a readable comments.md, comments.json and the screenshots. */
export async function downloadZip(comments: BugBashComment[]) {
  const now = new Date();
  const entries: ZipEntry[] = [{ name: "comments.md", data: markdown(comments, now) }];
  entries.push({
    name: "comments.json",
    data: JSON.stringify(
      comments.map((c, i) => ({
        number: i + 1,
        text: c.text,
        url: c.url,
        path: c.path,
        pageTitle: c.pageTitle,
        createdAt: c.createdAt,
        viewport: c.viewport,
        area: c.area,
        screenshot: c.image ? screenshotName(i) : null,
        userAgent: c.userAgent,
      })),
      null,
      2,
    ),
  });
  for (const [i, c] of comments.entries()) {
    if (c.image) entries.push({ name: screenshotName(i), data: new Uint8Array(await c.image.arrayBuffer()) });
  }

  const stamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
  const url = URL.createObjectURL(createZip(entries));
  const link = document.createElement("a");
  link.href = url;
  link.download = `bug-bash-${stamp}.zip`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
