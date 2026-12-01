import { domToCanvas } from "modern-screenshot";

export type Area = { x: number; y: number; width: number; height: number };

/** Marks the tool's own UI so it never shows up in a screenshot. */
export const BUG_BASH_ATTR = "data-bug-bash";

/*
 * Two ways to take the screenshot:
 * 1. Tab capture (preferred): the browser's own "share this tab" stream, so the picture is exactly what
 *    people see, bugs included. The browser asks once per page load; the stream stays open after that.
 * 2. Redraw (fallback, when sharing is declined or unsupported): the page is drawn again from the DOM.
 *    Close, but fonts and some layout can differ, so it's only used when tab capture isn't available.
 */

let stream: MediaStream | null = null;
let video: HTMLVideoElement | null = null;

function streamIsLive() {
  return !!stream && stream.getVideoTracks()[0]?.readyState === "live" && !!video;
}

/** Ask to share this tab (needs a click or key press to have just happened). Resolves false if declined. */
export async function prepareTabCapture(): Promise<boolean> {
  if (streamIsLive()) return true;
  if (!navigator.mediaDevices?.getDisplayMedia) return false;
  try {
    const options = {
      video: { displaySurface: "browser" },
      audio: false,
      // Chrome: offer this tab first and only, so nobody shares their whole screen by mistake.
      preferCurrentTab: true,
      selfBrowserSurface: "include",
      surfaceSwitching: "exclude",
      monitorTypeSurfaces: "exclude",
    } as DisplayMediaStreamOptions;
    const next = await navigator.mediaDevices.getDisplayMedia(options);
    const track = next.getVideoTracks()[0];
    if (!track || track.getSettings().displaySurface !== "browser") {
      next.getTracks().forEach((t) => t.stop());
      return false;
    }
    const element = document.createElement("video");
    element.muted = true;
    element.playsInline = true;
    element.srcObject = next;
    await element.play();
    track.addEventListener("ended", () => {
      stream = null;
      video = null;
    });
    stream = next;
    video = element;
    return true;
  } catch {
    return false;
  }
}

function crop(source: CanvasImageSource, area: Area | null, scale: number, offset = { x: 0, y: 0 }): Promise<Blob> {
  const rect = area ?? { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(rect.width * scale));
  out.height = Math.max(1, Math.round(rect.height * scale));
  const ctx = out.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas is not available"));
  ctx.drawImage(source, (rect.x + offset.x) * scale, (rect.y + offset.y) * scale, out.width, out.height, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) =>
    out.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Couldn't encode the screenshot"))), "image/png"),
  );
}

async function fontCss(): Promise<string | undefined> {
  // The redraw can't read cross-origin stylesheets, so hand it the font CSS directly (Switzer from Fontshare).
  const link = document.querySelector<HTMLLinkElement>('link[rel="stylesheet"][href*="fontshare"]');
  if (!link) return undefined;
  try {
    const css = await (await fetch(link.href)).text();
    return css.replace(/url\((['"]?)\/\//g, "url($1https://");
  } catch {
    return undefined;
  }
}

/** Takes a screenshot of `area` (viewport pixels), or the whole viewport when `area` is null. */
export async function captureArea(area: Area | null): Promise<Blob> {
  if (streamIsLive() && video) {
    // Give the stream a moment to show the page without the selection overlay.
    await new Promise((resolve) => setTimeout(resolve, 250));
    return crop(video, area, video.videoWidth / window.innerWidth);
  }

  const scale = Math.min(window.devicePixelRatio || 1, 2);
  const canvas = await domToCanvas(document.documentElement, {
    scale,
    backgroundColor: getComputedStyle(document.body).backgroundColor,
    filter: (node) => !(node instanceof Element && node.hasAttribute(BUG_BASH_ATTR)),
    font: { cssText: await fontCss() },
  });
  // The redraw starts at the top of the document, so add how far the window has scrolled.
  return crop(canvas, area, scale, { x: window.scrollX, y: window.scrollY });
}
