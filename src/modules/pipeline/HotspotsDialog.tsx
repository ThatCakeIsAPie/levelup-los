import { useMemo, useState } from "react";
import { ArrowRight, Flame, TrendingDown } from "lucide-react";
import { Sensitive, ToneChip } from "@/components/brand";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  CUSTOMER_MILESTONES,
  MILESTONES,
  MIN_SAMPLE,
  PIPELINE_PERIODS,
  useCurrentUser,
  type BoardKind,
  type PeriodDays,
  type PipelineScope,
} from "@/data";
import { cn } from "@/lib/utils";
import { formatConversionRate, useBoardStepConversions } from "./stepConversions";

export interface HotspotsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  board: BoardKind;
  scope: PipelineScope;
  periodDays: PeriodDays;
  onPeriodChange: (days: PeriodDays) => void;
  focusStepKey?: string | null;
}

const PERIOD_LABEL: Record<PeriodDays, string> = {
  30: "30 days",
  90: "90 days",
  180: "6 months",
  365: "12 months",
};

export function HotspotsDialog({
  open,
  onOpenChange,
  board,
  scope,
  periodDays,
  onPeriodChange,
  focusStepKey,
}: HotspotsDialogProps) {
  const me = useCurrentUser();
  const [stepSelection, setStepSelection] = useState<{
    focusProp: string | null;
    key: string | null;
  }>({
    focusProp: focusStepKey ?? null,
    key: focusStepKey ?? null,
  });

  const selectedStepKey =
    stepSelection.focusProp === (focusStepKey ?? null) ? stepSelection.key : (focusStepKey ?? null);

  const { steps, recruiting, customer, names, keys } = useBoardStepConversions(
    board,
    scope,
    periodDays,
  );

  // Determine the lowest-converting step among those with enough sample.
  const lowestStep = useMemo(() => {
    const measurable = steps.filter((s) => s.rate !== null);
    if (measurable.length === 0) return null;
    return measurable.reduce((min, cur) => ((cur.rate ?? 101) < (min.rate ?? 101) ? cur : min));
  }, [steps]);

  const activeStep = steps.find((s) => s.key === selectedStepKey) ?? lowestStep ?? steps[0] ?? null;

  const personRows = useMemo(() => {
    if (board === "recruiting") {
      return (recruiting?.rows ?? []).map((r) => ({
        id: r.personId,
        name: r.name,
        isMine: r.personId === me.personId,
        counts: MILESTONES.map((k) => r.counts[k] ?? 0),
      }));
    }
    return (customer?.rows ?? []).map((r) => ({
      id: r.personId,
      name: r.name,
      isMine: r.personId === me.personId,
      counts: CUSTOMER_MILESTONES.map((k) => r.counts[k] ?? 0),
    }));
  }, [board, recruiting, customer, me.personId]);

  const activeStepIndex = activeStep
    ? Math.max(
        0,
        steps.findIndex((s) => s.key === activeStep.key),
      )
    : 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{board === "customer" ? "Customer" : "Recruiting"} conversion hotspots</span>
          </DialogTitle>
          <DialogDescription>
            Step-to-step conversion rates and per-person breakdown. Percentages show “–” when sample
            size is below {MIN_SAMPLE}.
          </DialogDescription>
        </DialogHeader>

        {/* Period switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-2 pb-3">
          <span className="text-xs font-medium text-muted-foreground">Timeframe</span>
          <div className="flex flex-wrap gap-1">
            {PIPELINE_PERIODS.map((p) => (
              <Button
                key={p}
                type="button"
                size="sm"
                variant={periodDays === p ? "secondary" : "ghost"}
                onClick={() => onPeriodChange(p)}
                className="h-7 px-2.5 text-xs"
              >
                {PERIOD_LABEL[p]}
              </Button>
            ))}
          </div>
        </div>

        {/* Step cards */}
        <div className="grid gap-2 sm:grid-cols-3">
          {steps.map((step) => {
            const isSelected = activeStep?.key === step.key;
            const isDropOff = lowestStep?.key === step.key && (step.rate ?? 100) < 50;
            return (
              <button
                key={step.key}
                type="button"
                onClick={() =>
                  setStepSelection({
                    focusProp: focusStepKey ?? null,
                    key: step.key,
                  })
                }
                className={cn(
                  "flex flex-col gap-1 rounded-xl border p-3 text-left transition-colors",
                  isSelected
                    ? "border-primary bg-primary-soft/40"
                    : "border-line bg-surface hover:bg-surface-2",
                )}
              >
                <div className="flex flex-wrap items-center gap-1 text-[11px] font-medium text-muted-foreground">
                  <span>{step.fromLabel}</span>
                  <ArrowRight className="h-3 w-3 shrink-0" />
                  <span>{step.toLabel}</span>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xl font-semibold tabular-nums text-foreground">
                      {step.display}
                    </span>
                    {isDropOff ? <ToneChip tone="warn">Hotspot</ToneChip> : null}
                  </div>
                  <span className="text-xs tabular-nums text-muted-foreground">
                    {step.toCount} / {step.fromCount}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Hotspot insight summary */}
        <div className="rounded-xl border border-line bg-surface-2/60 p-3 text-xs text-muted-foreground">
          {board === "recruiting" && recruiting?.gap ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                <TrendingDown className="h-3.5 w-3.5 text-warn-ink" />
                <span>
                  Biggest drop-off: {names.name(recruiting.gap.from)} →{" "}
                  {names.name(recruiting.gap.to)}
                </span>
              </div>
              {recruiting.tip ? <p>{recruiting.tip}</p> : null}
            </div>
          ) : lowestStep ? (
            <div className="flex items-center gap-1.5">
              <TrendingDown className="h-3.5 w-3.5 shrink-0 text-warn-ink" />
              <span>
                Lowest step in this period:{" "}
                <strong className="font-medium text-foreground">
                  {lowestStep.fromLabel} → {lowestStep.toLabel} ({lowestStep.display})
                </strong>
                . Focus follow-ups on moving cards past {lowestStep.fromLabel}.
              </span>
            </div>
          ) : (
            <p className="text-muted-foreground">
              Not enough contacts yet (need at least {MIN_SAMPLE} at a step) to flag a drop-off
              hotspot.
            </p>
          )}
        </div>

        {/* Per-person breakdown */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Per-person breakdown
            </h3>
            {activeStep ? (
              <span className="text-xs text-muted-foreground">
                Showing {activeStep.fromLabel} → {activeStep.toLabel}
              </span>
            ) : null}
          </div>

          {personRows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-line p-4 text-center text-xs text-muted-foreground">
              No individual breakdown available in this scope.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-line bg-surface-2/60 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Person</th>
                    {keys.map((k) => (
                      <th key={k} className="px-2 py-2 text-right font-medium tabular-nums">
                        {names.name(k)}
                      </th>
                    ))}
                    <th className="px-3 py-2 text-right font-medium">Step rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2">
                  {personRows.map((row) => {
                    const fromVal = row.counts[activeStepIndex] ?? 0;
                    const toVal = row.counts[activeStepIndex + 1] ?? 0;
                    const { display } = formatConversionRate(fromVal, toVal);
                    return (
                      <tr key={row.id} className="bg-surface">
                        <td className="px-3 py-2 font-medium text-foreground">
                          <Sensitive kind="name">{row.name}</Sensitive>
                          {row.isMine ? (
                            <span className="ml-1.5 text-[10px] text-muted-foreground">(you)</span>
                          ) : null}
                        </td>
                        {row.counts.map((cnt, idx) => (
                          <td
                            key={keys[idx]}
                            className="px-2 py-2 text-right tabular-nums text-muted-foreground"
                          >
                            {cnt}
                          </td>
                        ))}
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-foreground">
                          {display}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
