"use client";

import * as React from "react";
import QRCode from "qrcode";
import { useToast } from "@/components/ui/Toast";
import { signupLinkUrl, type SignupLink } from "./links";

/** Copies a link's URL and confirms with a toast. */
export function useCopyLink() {
  const { toast } = useToast();
  return async (link: SignupLink) => {
    try {
      await navigator.clipboard.writeText(signupLinkUrl(link.slug));
      toast({ title: "Member join link copied to clipboard", description: link.name });
    } catch {
      toast({ title: "Couldn’t copy the link", description: "Your browser blocked it. Try again." });
    }
  };
}

/** The code as a PNG data URL, drawn in the browser. Colors come from the --qr-* tokens. */
function useQrImage(url: string): { image: string | null; failed: boolean; retry: () => void } {
  const [result, setResult] = React.useState<{ url: string; data: string | null } | null>(null);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let current = true;
    const styles = getComputedStyle(document.documentElement);
    QRCode.toDataURL(url, {
      width: 576,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: styles.getPropertyValue("--qr-ink").trim(),
        light: styles.getPropertyValue("--qr-ground").trim(),
      },
    })
      .then((data) => {
        if (current) setResult({ url, data });
      })
      .catch(() => {
        // data: null means it failed; the dialog says so and offers Try again.
        if (current) setResult({ url, data: null });
      });
    return () => {
      current = false;
    };
  }, [url, attempt]);
  const settled = result?.url === url;
  return {
    image: settled ? result.data : null,
    failed: settled && result.data === null,
    retry: () => {
      setResult(null);
      setAttempt((n) => n + 1);
    },
  };
}

export interface LinkActions {
  link: SignupLink;
  url: string;
  /** The QR code as a PNG data URL, or null while it draws or if drawing failed. */
  image: string | null;
  /** The code couldn't be drawn; `retryImage` draws it again. */
  imageFailed: boolean;
  retryImage: () => void;
  copyLink: () => void;
  download: () => void;
}

/** The link dialog's data and actions: the URL, the QR image, copy link and download. */
export function useLinkActions(link: SignupLink): LinkActions {
  const copy = useCopyLink();
  const url = signupLinkUrl(link.slug);
  const { image, failed, retry } = useQrImage(url);

  function download() {
    if (!image) return;
    const anchor = document.createElement("a");
    anchor.href = image;
    anchor.download = `${link.slug.slice(0, 80)}.png`;
    anchor.click();
  }

  return { link, url, image, imageFailed: failed, retryImage: retry, copyLink: () => copy(link), download };
}
