"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { styled } from "next-yak";
import { ReceiptText } from "lucide-react";
import { ListPage, ListPageHeader } from "@/components/patterns/ListPage";
import { PageLoading } from "@/components/patterns/PageLoading";
import { PaymentsLoading } from "./PaymentsLoading";
import { EmptyState } from "@/components/ui/EmptyState";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/Tabs";
import { AppToastProvider, useToast } from "@/components/ui/Toast";
import { BSF_SUPPORT_EMAIL } from "@/lib/contact";
import { matchPayment } from "./actions";
import { updateManualPaymentTierAndAmount } from "@/features/payments/manual";
import { EarnedCard, SourcesCard, TierEarnedCard } from "./Chart";
import { formatMoney, NO_TIER, type Bucket, type Payment, type PaymentsData, type Person } from "./data";
import {
  DownloadButton,
  Figures,
  MatchDialog,
  PaymentSheet,
  PeriodPicker,
  Transactions,
  useLoadedOnce,
  usePaymentsView,
  useUndo,
  type PaymentsView,
} from "./parts";
import { BlockFailed, labData, lockReason, PageNotices, useRefreshing, useRetry, usePaymentsLab, type PaymentsLab } from "./states";

/*
 * An insights page with two jobs: hand finance a spreadsheet that ties out, and answer questions from
 * the board, funders or a member. One range of months in the header (the last 12 months by default) drives all three tabs. To-dos (failed
 * or paused payments, unmatched money, unfinished approvals) live in Notifications, not here.
 *
 * What loads when (docs/backend/payments-insights.md): the page arrives with the open tab's numbers.
 * The chart, each tab (Radix mounts only the open one) and each page of transactions load when first
 * shown. The spreadsheet is built when asked for.
 */
/*
 * The period and download sit in the header's row. When the header is too narrow for both beside the title
 * (the header is a size container), they fill a row of their own, and stack on phones, so they share one right edge.
 */
const HeaderControls = styled.div`
  display: contents;

  @container (max-width: 640px) {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    width: 100cqi;

    & > * {
      flex: 1 1 auto;
    }
  }
`;

/** `loadFailed`: the real data couldn't be read (load.ts); the page says so with Try again. */
export function PaymentsPage({ data, loadFailed = false }: { data: PaymentsData; loadFailed?: boolean }) {
  return (
    <AppToastProvider>
      {/* useSearchParams (the view state in the address) needs a Suspense boundary. */}
      <React.Suspense fallback={<PaymentsLoading />}>
        <LabScreen data={data} loadFailed={loadFailed} />
      </React.Suspense>
    </AppToastProvider>
  );
}

/**
 * The page in whatever state the State lab (or, for real, the backend) puts it: the demo data each data state
 * stands for, then the page-wide states (no access, not found, couldn't load) before the screen itself.
 */
function LabScreen({ data, loadFailed }: { data: PaymentsData; loadFailed: boolean }) {
  const pl = usePaymentsLab();
  const router = useRouter();
  const { lab } = pl;
  // The flags that change the demo data. The screen starts over when they change, as it would on a new load.
  const dataKey = [lab.empty, lab.sectionEmpty, lab.singleItem, lab.manyItems, lab.partialData, lab.longText, lab.is("range-empty"), lab.is("no-tiers"), pl.partial].join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const shown = React.useMemo(() => labData(data, lab), [data, dataKey]);
  const page = useRetry(pl.pageFailed || loadFailed);
  const retryPage = () => {
    page.retry();
    if (loadFailed) router.refresh();
  };


  if (page.failed || page.retrying) {
    return page.retrying ? (
      <PageLoading title="Payments" />
    ) : (
      <ListPage>
        <ListPageHeader title="Payments" />
        <BlockFailed title="Couldn't load payments" description={`If it keeps happening, email ${BSF_SUPPORT_EMAIL}`} onRetry={retryPage} />
      </ListPage>
    );
  }
  return <Screen key={dataKey} data={shown} pl={pl} />;
}

function Screen({ data, pl }: { data: PaymentsData; pl: PaymentsLab }) {
  const view = usePaymentsView(data);
  const router = useRouter();
  const { toast } = useToast();
  const record = useUndo(pl.lab.undoExpired);
  // A new range reloads every region; what's on screen stays, marked busy, until it arrives.
  const refreshing = useRefreshing(`${view.current.from}:${view.current.to}`, pl.refreshFor);
  const [matching, setMatching] = React.useState<string | null>(null);
  const opened = view.payment ? (view.data.payments.find((p) => p.id === view.payment) ?? null) : null;

  /**
   * Real data: assign_payment first, then the row changes. There's no unassign_payment yet, so the toast has no Undo.
   * Returns the failure for the dialog to show, or null once it's saved.
   */
  async function save(payment: Payment, person: Person) {
    const result = await matchPayment(payment.id, person.id);
    const code = result.status === "success" ? null : (result.data?.code ?? "failed");
    if (code === "already_assigned") router.refresh();
    if (code) return code;
    view.setData((d) => ({ ...d, payments: d.payments.map((p) => (p.id === payment.id ? { ...p, personId: person.id } : p)) }));
    setMatching(null);
    toast({ title: `Matched ${formatMoney(payment.amount)} to ${person.name || person.email}` });
    router.refresh();
    return null;
  }

  function match(payment: Payment, person: Person) {
    const set = (personId: string | null) =>
      view.setData((d) => {
        const tierId = personId ? (d.people.find((x) => x.id === personId)?.tierId ?? null) : null;
        return { ...d, payments: d.payments.map((p) => (p.id === payment.id ? { ...p, personId, tierId } : p)) };
      });
    set(person.id);
    setMatching(null);
    const amount = formatMoney(payment.amount);
    record(`Matched ${amount} to ${person.name}`, `Unmatched ${amount} from ${person.name}`, () => set(null));
  }

  /*
   * One rule with People (docs/product/payment-edit-states.md): a manual payment's tier and amount can change. The
   * new tier becomes the person's only when this is their latest payment for their own membership.
   */
  function edit(payment: Payment, tierId: string | null, amount: number) {
    const own = view.data.payments.filter((p) => p.personId === payment.personId && p.kind === "payment");
    const latest = own.reduce<Payment | undefined>((a, p) => (!a || p.paidAt > a.paidAt ? p : a), undefined)?.id === payment.id;
    const personTier = view.data.people.find((p) => p.id === payment.personId)?.tierId ?? "";
    const set = (next: { tierId: string | null; amount: number }, person: string) =>
      view.setData((d) => ({
        ...d,
        payments: d.payments.map((p) => (p.id === payment.id ? { ...p, ...next } : p)),
        people: latest ? d.people.map((p) => (p.id === payment.personId ? { ...p, tierId: person } : p)) : d.people,
      }));
    const before = { tierId: payment.tierId, amount: payment.amount };
    set({ tierId, amount }, tierId ?? "");
    const label = (t: string | null, a: number) => `${view.data.tiers.find((x) => x.id === t)?.name ?? NO_TIER}, ${formatMoney(a)}`;
    /* Real data: update_payment decides whose tier moves; the page is read again either way. */
    if (view.data.live) {
      const save = (next: { tierId: string | null; amount: number }, was: { tierId: string | null; amount: number }) =>
        updateManualPaymentTierAndAmount(payment.id, next.tierId, next.amount, was)
          .catch(() => null)
          .then((result) => {
            router.refresh();
            if (result?.status === "success") return true;
            toast({ title: "Couldn't save the payment. Try again" });
            return false;
          });
      void save({ tierId, amount }, before).then((ok) => {
        if (!ok) return set(before, personTier);
        record(
          `Changed payment to ${label(tierId, amount)}`,
          `Changed payment back to ${label(before.tierId, before.amount)}`,
          () => {
            set(before, personTier);
            void save(before, { tierId, amount });
          },
          false,
        );
      });
      return;
    }
    window.setTimeout(() => {
      if (pl.lab.saveFailed) {
        set(before, personTier);
        toast({ title: "Couldn't save the payment. Try again" });
        return;
      }
      record(`Changed payment to ${label(tierId, amount)}`, `Changed payment back to ${label(before.tierId, before.amount)}`, () => set(before, personTier));
    }, 300);
  }

  // A chart period opens Transactions for that week, month, quarter or year, and focus follows so keyboard users land there.
  const transactionsPanel = React.useRef<HTMLDivElement>(null);
  const focusPanel = React.useRef(false);
  // Only keyboard use paints a ring on the panel; a mouse click lands focus there quietly.
  const byKeyboard = React.useRef(false);
  React.useEffect(() => {
    const onKey = () => (byKeyboard.current = true);
    const onPointer = () => (byKeyboard.current = false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);
  function pick(bucket: Bucket) {
    view.setBucket(bucket);
    focusPanel.current = true;
  }
  React.useEffect(() => {
    if (focusPanel.current && view.tab === "transactions") {
      focusPanel.current = false;
      const panel = transactionsPanel.current;
      requestAnimationFrame(() => {
        if (!panel) return;
        if (byKeyboard.current) panel.setAttribute("data-ring", "");
        else panel.removeAttribute("data-ring");
        panel.focus({ preventScroll: false });
      });
    }
  }, [view.tab]);

  const empty = view.data.payments.length === 0;
  const header = (
    <ListPageHeader
      title="Payments"
      actions={
        !empty && (
          <>
            <HeaderControls>
              <PeriodPicker view={view} pl={pl} />
              <DownloadButton view={view} pl={pl} />
            </HeaderControls>
          </>
        )
      }
    />
  );
  const notices = <PageNotices lab={pl.lab} today={view.data.today} />;
  // No payments yet (as at launch): Overview and Transactions say so. Tiers are set up on the Join page.
  const noPayments = <EmptyState icon={ReceiptText} title="No payments yet" description="Payments show here once someone pays through a signup link" />;

  return (
    <ListPage>
      {header}
      {notices}
      <Tabs value={view.tab} onValueChange={view.setTab}>
        <TabsList aria-label="Payments">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="transactions">Transactions</TabsTrigger>
        </TabsList>
        <Panel value="overview">
          {empty ? noPayments : <Overview view={view} pl={pl} refreshing={refreshing} onPick={pick} />}
        </Panel>
        <Panel value="transactions" ref={transactionsPanel} tabIndex={-1}>
          {empty ? (
            noPayments
          ) : (
            <Transactions
              key={view.current.from + view.current.to}
              view={view}
              pl={pl}
              refreshing={refreshing}
              onOpen={(p) => (p.personId ? view.openPayment(p.id) : setMatching(p.id))}
            />
          )}
        </Panel>
      </Tabs>
      <MatchDialog key={matching ?? "none"} view={view} pl={pl} paymentId={matching} onClose={() => setMatching(null)} onMatched={match} onSave={view.data.live ? save : undefined} />
      <PaymentSheet
        view={view}
        payment={opened}
        onClose={view.closePayment}
        onEdit={edit}
        locked={lockReason(pl.lab, "save changes")}
      />
    </ListPage>
  );
}

/* The kit pads a tab panel by --space-5; under tabs that sit right on a table, one step is enough. */
const Panel = styled(TabsContent)`
  padding-top: var(--space-4);

  &:not([data-ring]):focus-visible {
    box-shadow: none;
  }
`;

const OverviewSection = styled.section`
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-width: 0;
  /* The chart grid below sizes its columns by this section's width (a container can't query itself). */
  container-type: inline-size;
`;

/* Earned full width; the two breakdowns share a row when there's room. */
const ChartGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--space-4);
  min-width: 0;

  /* Earned by tier and Raised by signup link sit side by side once the content is 1024px wide; below that they stack. */
  @container (min-width: 1024px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

/** Number cards, then chart cards. Each chart loads on its own the first time it's shown for a range. */
function Overview({ view, pl, refreshing, onPick }: { view: PaymentsView; pl: PaymentsLab; refreshing: boolean; onPick: (bucket: Bucket) => void }) {
  const ready = useLoadedOnce(`chart:${view.current.from}:${view.current.to}`) && !pl.loading;
  const charts = { data: view.data, period: view.period, current: view.current, ready, pl, refreshing };
  // An organisation with no tiers or no signup links has nothing to chart there: that card isn't drawn at all.
  const showTiers = view.data.tiers.length > 0;
  const showLinks = view.data.sources.length > 0;
  return (
    <OverviewSection aria-label="Overview">
      <Figures view={view} pl={pl} refreshing={refreshing} />
      <ChartGrid>
        <EarnedCard {...charts} onPick={onPick} />
        {showTiers && <TierEarnedCard {...charts} wide={!showLinks} />}
        {showLinks && <SourcesCard {...charts} wide={!showTiers} />}
      </ChartGrid>
    </OverviewSection>
  );
}
