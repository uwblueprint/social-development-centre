"use client";

import * as React from "react";
import Link from "next/link";
import { styled } from "next-yak";
import { CircleAlert, Download, FileSpreadsheet, FileUp, X } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/Accordion";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Dialog, DialogActions, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/Dialog";
import { DisabledReason } from "@/components/ui/DisabledReason";
import { ErrorSummary } from "@/components/ui/ErrorSummary";
import { Field } from "@/components/ui/Field";
import { FileUpload, type FileRejection } from "@/components/ui/FileUpload";
import { Icon } from "@/components/ui/Icon";
import { Select } from "@/components/ui/Select";
import { Table, type TableColumn } from "@/components/ui/Table";
import { Tag, TagList } from "@/components/ui/Tag";
import { TODAY, plural } from "./data";
import { TemplatePreview } from "./TemplatePreview";
import { useStateLab } from "@/app/design/_state-lab/useStateLab";
import { tagsHref } from "@/lib/links";
import { BusyButton, DIALOG_NOT_APPLICABLE, Lock, NO_CONFLICT, NO_ITEMS, SubmitNote, useSubmit } from "./DialogStates";
import {
  MAX_IMPORT_ROWS,
  templateCsv,
  checkRows,
  detectFields,
  downloadCsv,
  parseCsv,
  toCsv,
  type CheckedRow,
  type ImportField,
  type ImportTier,
  type RowIssue,
} from "./csv";

/** One person to create. The caller adds the id and the "Joined" activity, as it does for Add member. */
export interface NewMember {
  firstName: string;
  lastName: string;
  email: string;
  tags: string[];
  /** The tier named in the file, if any. */
  tier?: ImportTier;
  joinedAt: string;
  howJoined: string;
}

/** People already in the directory whose tags the import adds to (only when the admin ticks the box). */
export interface TagUpdate {
  email: string;
  tags: string[];
}

export interface ImportMembersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Emails already in the directory. Compared case-insensitively. */
  existingEmails: Set<string>;
  /** Tag names that exist, so "volunteer" in the file takes the spelling "Volunteer". */
  knownTags: string[];
  /** The tiers the file can name. Left out where no tier can be stored (real data): the Tier column is hidden. */
  tiers?: ImportTier[];
  /** Called once with everyone to add. The caller shows the toast with Undo. */
  onImport: (people: NewMember[], tagUpdates: TagUpdate[]) => void;
}

/* ---------- layout ---------- */

/* Wide dialog: the kit Dialog tops out at 480px, so this widens it for the preview. Still 90vw on a phone. */
const WideContent = styled(DialogContent)`
  && {
    max-width: 640px;
  }
`;

const Body = styled.div`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
`;

const Form = styled.form`
  display: contents;
`;

const Hint = styled.p`
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  color: var(--color-text-muted);
`;

/* People already in the directory, one per line as "Name (email)": no table, no headers. */
const PeopleList = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  font-size: var(--text-sm);
  line-height: var(--leading-body);
  overflow-wrap: anywhere;
`;

const Start = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--space-2);
  /* Pulled up over the sheet's faded bottom, so the sheet carries on to the left of the actions (PM, 24 Nov). The
     sheet is aria-hidden and fades to nothing there, so nothing is covered. */
  margin-top: calc((var(--control-height) + var(--space-3)) * -1);
  position: relative;
`;

/* The chosen file: one flat row, no box. */
const FileRow = styled.div`
  display: flex;
  align-items: center;
  gap: var(--space-3);
  font-size: var(--text-sm);
  line-height: var(--leading-body);

  & > svg {
    flex: none;
    color: var(--color-text-muted);
  }
`;

const FileName = styled.span`
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
`;

const FileSize = styled.span`
  flex: none;
  color: var(--color-text-muted);
`;

/* Square icon-only button, as wide as it is tall. */
const IconButton = styled(Button)`
  flex: none;
  aspect-ratio: 1;
  padding: 0;
`;

const Mapping = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-3) var(--space-4);

  @media (max-width: 480px) {
    grid-template-columns: minmax(0, 1fr);
  }
`;

const Lead = styled.p`
  margin: 0;
  font-size: var(--text-md);
  line-height: var(--leading-body);
  font-weight: var(--weight-medium);
  color: var(--color-text);
`;

const NewTags = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--space-2);
  font-size: var(--text-sm);
  color: var(--color-text-muted);
`;

const TagsLink = styled(Link)`
  color: inherit;
  text-decoration: underline;
`;

const Section = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: var(--space-3);
`;

/* A capped, scrollable list. Focusable so keyboard users can scroll it; the ring is drawn inside. */
const Scroll = styled.div`
  align-self: stretch;
  max-height: 40vh;
  overflow-y: auto;
  overflow-x: hidden;

  /* Fits the dialog: columns share the width and long text wraps inside its cell. */
  && table {
    min-width: 0;
    table-layout: fixed;
  }

  && td {
    overflow-wrap: anywhere;
    white-space: normal;
  }

  &:focus-visible {
    outline: none;
    box-shadow: var(--focus-ring-inset);
  }
`;

const Muted = styled.span`
  color: var(--color-text-muted);
`;

const Reason = styled.span`
  display: inline-flex;
  align-items: center;
  gap: var(--space-2);

  & svg {
    flex: none;
    color: var(--color-danger);
  }
`;

/* ---------- copy ---------- */

const fieldOptions = (withTier: boolean) => [
  { value: "email", label: "Email" },
  { value: "firstName", label: "First name" },
  { value: "lastName", label: "Last name" },
  { value: "tags", label: "Tags" },
  ...(withTier ? [{ value: "tier", label: "Tier" }] : []),
  { value: "skip", label: "Don't import" },
];

const ISSUE_TEXT: Record<Exclude<RowIssue, "tier">, string> = {
  missing: "No email",
  invalid: "Check the email address",
  duplicate: "Repeats an earlier row in this file",
  existing: "Already added",
};

const STEPS = ["Download a template", "Upload your spreadsheet", "Match columns", "Review"];

/** Spreadsheets saved as .csv. Windows often reports them as application/vnd.ms-excel, so both are taken. */
const SPREADSHEET_TYPES = ["text/csv", "application/vnd.ms-excel"] as const;

/** Rows shown per section; the rest are counted ("and 230 more"). */
const SHOW_ROWS = 50;

const isError = (r: CheckedRow) => r.issue === "missing" || r.issue === "invalid" || r.issue === "duplicate" || r.issue === "tier";
const issueText = (r: CheckedRow) => (r.issue === "tier" ? `"${r.tierText}" isn't one of your tiers` : ISSUE_TEXT[r.issue as Exclude<RowIssue, "tier">]);
const fullName = (r: CheckedRow) => [r.firstName, r.lastName].filter(Boolean).join(" ");
const count = (n: number) => n.toLocaleString("en-CA");

function fileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* ---------- review tables ---------- */

const readyColumns = (withTier: boolean): TableColumn<CheckedRow>[] => [
  { key: "name", header: "Name", render: (r) => fullName(r) || <Muted>No name</Muted> },
  { key: "email", header: "Email", render: (r) => r.email },
  {
    key: "tags",
    header: "Tags",
    render: (r) =>
      r.tags.length ? (
        <TagList>
          {r.tags.map((t) => (
            <Tag key={t}>{t}</Tag>
          ))}
        </TagList>
      ) : null,
    isEmpty: (r) => !r.tags.length,
  },
  ...(withTier ? [{ key: "tier", header: "Tier", render: (r: CheckedRow) => r.tier?.name ?? null, isEmpty: (r: CheckedRow) => !r.tier }] : []),
];

const ERROR_COLUMNS: TableColumn<CheckedRow>[] = [
  { key: "row", header: "Row", render: (r) => `Row ${r.line}`, width: "5rem" },
  { key: "value", header: "Person", render: (r) => r.email || fullName(r) || <Muted>Blank</Muted> },
  {
    key: "issue",
    header: "Problem",
    render: (r) => (
      <Reason>
        <Icon icon={CircleAlert} size={16} />
        {issueText(r)}
      </Reason>
    ),
  },
];

/** A capped table of rows, with "and N more" under it when there are more than SHOW_ROWS. */
function RowsTable({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: TableColumn<CheckedRow>[];
  rows: CheckedRow[];
}) {
  return (
    <Scroll role="region" aria-label={label} tabIndex={0}>
      <Table columns={columns} rows={rows.slice(0, SHOW_ROWS)} getRowId={(r) => String(r.line)} aria-label={label} />
      {rows.length > SHOW_ROWS && <Hint>and {count(rows.length - SHOW_ROWS)} more</Hint>}
    </Scroll>
  );
}

/* ---------- component ---------- */

export function ImportMembersDialog({ open, onOpenChange, ...rest }: ImportMembersDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <WideContent
        onOpenAutoFocus={(event) => {
          // Opened by pointer: the dialog itself, no ring on any button. Opened from the keyboard: straight to the
          // primary action, so Enter continues (same rule as the Outbox approve dialog).
          event.preventDefault();
          const content = event.currentTarget as HTMLElement;
          const keyboard = document.documentElement.getAttribute("data-input-modality") === "keyboard";
          (keyboard ? content.querySelector<HTMLElement>("button[data-primary], button[type=\"submit\"]") ?? content : content).focus();
        }}
      >
        {/* Mounted only while open, so closing the dialog resets every step. */}
        <ImportBody onOpenChange={onOpenChange} {...rest} />
      </WideContent>
    </Dialog>
  );
}

function ImportBody({
  onOpenChange,
  existingEmails,
  knownTags,
  tiers,
  onImport,
}: Omit<ImportMembersDialogProps, "open">) {
  const [step, setStep] = React.useState(0);
  const [file, setFile] = React.useState<{ name: string; size: number }>();
  const [headers, setHeaders] = React.useState<string[]>([]);
  const [data, setData] = React.useState<string[][]>([]);
  const [fields, setFields] = React.useState<ImportField[]>([]);
  const [fileError, setFileError] = React.useState<string>();
  const [mapError, setMapError] = React.useState<string>();
  // Set when a file is read, so editing the matches doesn't make the step vanish under the person.
  const [matchNeeded, setMatchNeeded] = React.useState(false);
  const [addTags, setAddTags] = React.useState(false);
  const uploadButton = React.useRef<HTMLButtonElement>(null);
  const removeButton = React.useRef<HTMLButtonElement>(null);
  // Where focus goes once the drop zone and the file row swap, so it never falls back to the page.
  const focusNext = React.useRef<"upload" | "remove" | undefined>(undefined);

  const lab = useStateLab({ notApplicable: [...DIALOG_NOT_APPLICABLE, ...NO_ITEMS, ...NO_CONFLICT] });
  const sub = useSubmit(lab);

  React.useEffect(() => {
    if (focusNext.current === "upload") uploadButton.current?.focus();
    if (focusNext.current === "remove") removeButton.current?.focus();
    focusNext.current = undefined;
  }, [file]);

  const tagsMapped = fields.includes("tags");
  // The match step only appears when the file's headers didn't all match the template on their own.
  const stepCount = matchNeeded ? STEPS.length : STEPS.length - 1;
  const stepNumber = !matchNeeded && step > 2 ? step : step + 1;
  const rows = React.useMemo(() => checkRows(data, fields, existingEmails, knownTags, tiers), [data, fields, existingEmails, knownTags, tiers]);
  const ready = rows.filter((r) => !r.issue);
  const existing = rows.filter((r) => r.issue === "existing");
  const errors = rows.filter(isError);
  const tagUpdates = addTags && tagsMapped ? existing.filter((r) => r.tags.length) : [];
  const newTags = [...new Map(ready.flatMap((r) => r.tags).concat(tagUpdates.flatMap((r) => r.tags)).map((t) => [t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""), t])).values()].filter(
    (t) => !knownTags.includes(t),
  );

  function rejectFile(reason: FileRejection) {
    setFileError(
      reason === "type"
        ? "Choose a spreadsheet saved as .csv."
        : "That file is too large. Split it into smaller files and choose one.",
    );
  }

  async function readFile(picked: File) {
    setFileError(undefined);
    let parsed: string[][];
    try {
      parsed = parseCsv(await picked.text());
    } catch {
      parsed = [];
    }
    if (parsed.length < 2) {
      setFileError("We couldn't find any people in that file. Check it has a header row and at least one person, then choose it again.");
      return;
    }
    if (parsed.length - 1 > MAX_IMPORT_ROWS) {
      setFileError(`That file has ${count(parsed.length - 1)} rows. You can import up to ${count(MAX_IMPORT_ROWS)} at a time, so split it into smaller files.`);
      return;
    }
    const [head, ...body] = parsed;
    focusNext.current = "remove";
    setFile({ name: picked.name, size: picked.size });
    setHeaders(head.map((h) => h.trim()));
    setData(body);
    const detected = detectFields(head, Boolean(tiers));
    setFields(detected);
    setMatchNeeded(!detected.includes("email") || detected.includes("skip"));
    setMapError(undefined);
    setAddTags(false);
  }

  function removeFile() {
    focusNext.current = "upload";
    setFile(undefined);
    setHeaders([]);
    setData([]);
    setFields([]);
  }

  function setField(index: number, value: ImportField) {
    setMapError(undefined);
    // A field comes from one column only: picking it here frees it from the column that had it.
    setFields((cur) => cur.map((f, i) => (i === index ? value : value !== "skip" && f === value ? "skip" : f)));
  }

  /** Continue on steps 1 to 3, Add on step 4, so Enter in a field does what the primary button does. */
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 1 && !file) {
      setFileError("Choose a spreadsheet to upload");
      return;
    }
    if (step === 2 && !fields.includes("email")) {
      setMapError("Choose which column has email addresses. Every person needs one.");
      return;
    }
    if (step < 3) {
      setStep(step === 1 && !matchNeeded ? 3 : step + 1);
      return;
    }
    if (sub.busy || (!ready.length && !tagUpdates.length)) return;
    sub.run(() => {
      const people: NewMember[] = ready.map((r) => ({
        firstName: r.firstName,
        lastName: r.lastName,
        email: r.email,
        tags: r.tags,
        tier: r.tier,
        joinedAt: TODAY,
        howJoined: "Added by an admin",
      }));
      onImport(
        people,
        tagUpdates.map((r) => ({ email: r.email, tags: r.tags })),
      );
      onOpenChange(false);
    });
  }

  /** Saves the template, then moves on to the upload. If saving fails, stay here and say so. */
  function downloadTemplate() {
    try {
      downloadCsv("people-template.csv", templateCsv(Boolean(tiers)));
    } catch {
      setFileError("We couldn't download the template. Try again.");
      return;
    }
    setFileError(undefined);
    setStep(1);
  }

  function downloadErrors() {
    const out = [[...headers, "Issue"], ...errors.map((r) => [...r.raw, issueText(r)])];
    downloadCsv(`${file?.name.replace(/\.csv$/i, "") || "import"}-errors.csv`, toCsv(out));
  }

  return (
    <>
      <DialogTitle>Import people from a spreadsheet</DialogTitle>
      <DialogDescription>
        Step {stepNumber} of {stepCount}: {STEPS[step]}
      </DialogDescription>

      <Form onSubmit={submit} noValidate>
        <Body>
          {step === 0 && (
            <>
              {/* The sheet first, then the actions under it (PM, 24 Nov). */}
              <TemplatePreview withTier={Boolean(tiers)} onDownload={downloadTemplate} />
              {fileError && step === 0 && (
                <Reason role="alert">
                  <Icon icon={CircleAlert} size={16} />
                  {fileError}
                </Reason>
              )}
              <Start>
                <Button type="submit" $variant="secondary">
                  Next
                </Button>
                <Button type="button" data-primary="" onClick={downloadTemplate}>
                  <Icon icon={Download} size={16} />
                  Download a template
                </Button>
              </Start>
            </>
          )}

          {step === 1 && (
            <Field label="Spreadsheet" error={fileError}>
              {(props) =>
                file ? (
                  <FileRow>
                    <Icon icon={FileSpreadsheet} size={20} />
                    <FileName>{file.name}</FileName>
                    <FileSize>{fileSize(file.size)}</FileSize>
                    <IconButton
                      {...props}
                      ref={removeButton}
                      type="button"
                      $variant="ghost"
                      aria-label={`Remove ${file.name}`}
                      onClick={removeFile}
                    >
                      <Icon icon={X} size={16} />
                    </IconButton>
                  </FileRow>
                ) : (
                  <FileUpload
                    {...props}
                    ref={uploadButton}
                    accept={SPREADSHEET_TYPES}
                    onFile={(f) => void readFile(f)}
                    onReject={rejectFile}
                    action="Upload"
                    prompt="or drag and drop a spreadsheet here"
                    dropPrompt="Drop the spreadsheet to upload it"
                    limits={`.csv, up to ${count(MAX_IMPORT_ROWS)} people`}
                  />
                )
              }
            </Field>
          )}

          {step === 2 && (
            <>
              <Hint>
                We found {plural(data.length, "row")} in {file?.name}. Check what each column holds.
              </Hint>
              {mapError && (
                <ErrorSummary title="Choose a column for email addresses" errors={[{ fieldId: "import-column-0", message: mapError }]} />
              )}
              <Mapping>
                {headers.map((h, i) => (
                  <Field
                    key={i}
                    id={`import-column-${i}`}
                    label={h || `Column ${i + 1}`}
                    hint={data[0]?.[i] ? `For example: ${data[0][i]}` : undefined}
                  >
                    {(props) => (
                      <Select {...props} options={fieldOptions(Boolean(tiers))} value={fields[i]} onValueChange={(v) => setField(i, v as ImportField)} />
                    )}
                  </Field>
                ))}
              </Mapping>
              <Hint>Separate several tags in one cell with ; or |. Leave Tier blank for no tier.</Hint>
            </>
          )}

          {step === 3 && (
            <Lock disabled={sub.busy}>
              <Lead>
                {ready.length ? `${plural(ready.length, "person", "people")} will be added` : "Nobody in this file can be added yet"}
              </Lead>
              {newTags.length > 0 && (
                <NewTags>
                  <span>{plural(newTags.length, "new tag")} will be created:</span>
                  {newTags.map((t) => (
                    <Tag key={t}>{t}</Tag>
                  ))}
                  <span>
                    Manage them on the <TagsLink href={tagsHref()} target="_blank" rel="noopener">Tags page</TagsLink>.
                  </span>
                </NewTags>
              )}
              <Accordion type="multiple" defaultValue={ready.length ? ["ready"] : errors.length ? ["errors"] : []}>
                {ready.length > 0 && (
                  <AccordionItem value="ready">
                    <AccordionTrigger>Ready to add ({count(ready.length)})</AccordionTrigger>
                    <AccordionContent>
                      <RowsTable label="People ready to add" columns={readyColumns(Boolean(tiers))} rows={ready} />
                    </AccordionContent>
                  </AccordionItem>
                )}

                {existing.length > 0 && (
                  <AccordionItem value="existing">
                    <AccordionTrigger>Already added ({count(existing.length)})</AccordionTrigger>
                    <AccordionContent>
                      <Section>
                        {/* Just who, as "Name (email)": the section title already says they're skipped (PM). */}
                        <PeopleList aria-label="People already added">
                          {existing.map((r) => {
                            const name = fullName(r);
                            return <li key={r.line}>{name ? `${name} (${r.email})` : r.email}</li>;
                          })}
                        </PeopleList>
                        {tagsMapped && (
                          <Checkbox
                            label="Add their tags to the people already added"
                            checked={addTags}
                            onCheckedChange={(v) => setAddTags(v === true)}
                          />
                        )}
                      </Section>
                    </AccordionContent>
                  </AccordionItem>
                )}

                {errors.length > 0 && (
                  <AccordionItem value="errors">
                    <AccordionTrigger>Can&apos;t be added ({count(errors.length)})</AccordionTrigger>
                    <AccordionContent>
                      <Section>
                        <RowsTable label="Rows that can't be added" columns={ERROR_COLUMNS} rows={errors} />
                        <Button type="button" $variant="secondary" $size="sm" onClick={downloadErrors}>
                          <Icon icon={Download} size={16} />
                          Download these rows
                        </Button>
                      </Section>
                    </AccordionContent>
                  </AccordionItem>
                )}
              </Accordion>
            </Lock>
          )}

          {step === 3 && <SubmitNote submit={sub} />}
        </Body>

        {step > 0 && (
          <DialogActions>
            <Button type="button" $variant="secondary" data-back="" disabled={sub.busy} onClick={() => setStep(step === 3 && !matchNeeded ? 1 : step - 1)}>
              Back
            </Button>
            {step < 3 ? (
              <Button type="submit">Continue</Button>
            ) : ready.length > 0 ? (
              <BusyButton busy={sub.busy} icon={FileUp}>
                Add {plural(ready.length, "person", "people")}
              </BusyButton>
            ) : tagUpdates.length > 0 ? (
              <BusyButton busy={sub.busy} icon={FileUp}>
                Add their tags to the people already added
              </BusyButton>
            ) : (
              /* NEEDS APPROVAL: reason copy is a proposal. */
              <DisabledReason reason="Nobody in this file can be added yet. Go back to match the columns, or choose another file.">
                <Button type="button" disabled>
                  Add 0 people
                </Button>
              </DisabledReason>
            )}
          </DialogActions>
        )}
      </Form>
    </>
  );
}
