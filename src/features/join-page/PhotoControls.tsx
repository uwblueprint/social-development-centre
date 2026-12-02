"use client";

import * as React from "react";
import { ImageUp, RefreshCw, Trash2 } from "lucide-react";
import { styled } from "next-yak";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { Icon } from "@/components/ui/Icon";
import { FileUpload, FileUploadButton, type FileRejection } from "@/components/ui/FileUpload";
import { Input } from "@/components/ui/Input";
import { ALT_MAX_LENGTH, PHOTO_MAX_BYTES, PHOTO_TYPES, uploadCommunityPhoto, type CommunityPhoto } from "./communityPhoto";

/*
 * The community photo's controls (moved from Settings, 28 Nov): the photo, Replace and Remove on it, and its
 * alt text. The Join page editor holds the photo in its draft, so it publishes with everything else; upload
 * state (in flight, an error) stays here, outside the draft and its undo history.
 */

/** Upload state, outside the draft. */
export interface PhotoUpload {
  uploading: boolean;
  error?: string;
}

const REJECTED: Record<FileRejection, string> = {
  type: "Choose a JPG, PNG or WebP image.",
  size: "Choose an image under 5 MB.",
};
const UPLOAD_FAILED = "The photo didn’t upload. Try again.";

/* The photo, then its alt text, one gap apart. Each Field's own label is kept for screen readers only. */
const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--gap, var(--space-2));
  min-width: 0;

  & > div > div:first-child {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
`;

/*
 * The photo at full width. Replace and Remove sit on it, on a scrim, shown on hover, when a button inside has
 * keyboard focus, or after a click or tap on the photo (for anyone who can't hover). Hidden actions take no
 * clicks, so the first tap on a phone opens them rather than pressing one.
 */
const Frame = styled.div`
  position: relative;
  display: flex;
  align-items: center;
  width: 100%;
  /* Room for both buttons stacked, so a wide, short photo never clips them. */
  min-height: calc(2 * var(--control-height) + var(--space-2) + 2 * var(--space-3));
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
  background: var(--color-surface);
  cursor: pointer;
`;

const Preview = styled.img`
  display: block;
  width: 100%;
  height: auto;
  max-height: 400px;
  object-fit: contain;
  transition: opacity var(--duration) var(--ease-out);

  &[data-uploading] {
    opacity: 0.6;
  }
`;

const Actions = styled.div`
  position: absolute;
  inset: 0;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  padding: var(--space-3);
  background: var(--color-overlay);
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--duration) var(--ease-out);

  ${Frame}:hover > &,
  ${Frame}[data-open] > &,
  &:focus-within {
    opacity: 1;
    pointer-events: auto;
  }
`;

export function CommunityPhotoControls({
  photo,
  upload: state,
  onPhoto,
  onAlt,
  onUpload,
}: {
  photo: CommunityPhoto | null;
  upload: PhotoUpload;
  /** A new photo (after it uploads), or null to remove it. */
  onPhoto: (photo: CommunityPhoto | null) => void;
  onAlt: (alt: string) => void;
  onUpload: (state: PhotoUpload) => void;
}) {
  const [open, setOpen] = React.useState(false);
  // While a file uploads it previews here; it joins the draft once it's up.
  const [pending, setPending] = React.useState<{ url: string; fileName: string } | null>(null);
  const uploadButton = React.useRef<HTMLButtonElement>(null);
  // After Remove the photo and its buttons are gone, so focus moves to Upload rather than falling to the page.
  const focusUpload = React.useRef(false);
  const shown = pending ?? (photo ? { url: photo.url, fileName: photo.fileName } : null);

  const hasPhoto = shown !== null;
  React.useEffect(() => {
    if (focusUpload.current && !hasPhoto) uploadButton.current?.focus();
    focusUpload.current = false;
  }, [hasPhoto]);

  async function upload(file: File) {
    const url = URL.createObjectURL(file);
    setPending({ url, fileName: file.name });
    onUpload({ uploading: true });
    const result = await uploadCommunityPhoto(file, url);
    setPending(null);
    if (result.ok) {
      onUpload({ uploading: false });
      onPhoto({ url: result.url, fileName: file.name, alt: photo?.alt ?? "" });
    } else {
      URL.revokeObjectURL(url);
      onUpload({ uploading: false, error: UPLOAD_FAILED });
    }
  }

  function remove() {
    focusUpload.current = true;
    setOpen(false);
    onUpload({ uploading: false });
    onPhoto(null);
  }

  const picker = {
    accept: PHOTO_TYPES,
    maxBytes: PHOTO_MAX_BYTES,
    onFile: (file: File) => {
      setOpen(false);
      void upload(file);
    },
    onReject: (reason: FileRejection) => onUpload({ uploading: false, error: REJECTED[reason] }),
  };

  return (
    <Stack>
      <Field label="Photo" error={state.error}>
        {(props) =>
          shown ? (
            // A pointer path only: keyboard users reach the same buttons by Tab, which reveals them.
            <Frame
              data-open={open || state.uploading ? "" : undefined}
              onClick={(e) => {
                if (e.target === e.currentTarget || e.target instanceof HTMLImageElement) setOpen((o) => !o);
              }}
              onMouseLeave={() => setOpen(false)}
            >
              {/* An object URL or a storage URL of any size, so a plain img rather than next/image. */}
              <Preview src={shown.url} alt={photo?.alt ?? ""} data-uploading={state.uploading ? "" : undefined} />
              <Actions>
                <FileUploadButton {...props} {...picker} busy={state.uploading}>
                  <Icon icon={RefreshCw} size={16} />
                  Replace photo
                </FileUploadButton>
                <Button type="button" $variant="danger" disabled={state.uploading} onClick={remove}>
                  <Icon icon={Trash2} size={16} />
                  Remove photo
                </Button>
              </Actions>
            </Frame>
          ) : (
            <FileUpload
              ref={uploadButton}
              {...props}
              {...picker}
              icon={ImageUp}
              action="Upload"
              prompt="or drag and drop a photo here"
              dropPrompt="Drop the photo to upload it"
              limits="JPG, PNG or WebP, up to 5 MB"
            />
          )
        }
      </Field>
      {photo && (
        <Field label="Alt text">
          {(props) => (
            <Input {...props} placeholder="Alt text" maxLength={ALT_MAX_LENGTH} value={photo.alt} onChange={(e) => onAlt(e.target.value)} />
          )}
        </Field>
      )}
    </Stack>
  );
}
