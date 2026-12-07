import { useMemo } from "react";
import {
  CUSTOMER_MILESTONES,
  DEFAULT_TARGETS,
  MILESTONES,
  MIN_SAMPLE,
  useCustomerFunnel,
  usePipelineConversions,
  useStageNames,
  type BoardKind,
  type CustomerMilestone,
  type MilestoneCode,
  type PeriodDays,
  type PipelineColumn,
  type PipelineScope,
} from "@/data";

export const DEFAULT_CUSTOMER_TARGETS = {
  contactToMeeting: 40,
  meetingToSale: 50,
  saleToDitto: 40,
} as const;

export type ConversionOutlineTone = "ideal" | "warn" | "bad" | "none";

/**
 * Grades a conversion rate against its ideal target:
 *  - rate >= ideal             -> "ideal" (no colored outline)
 *  - rate <= ideal / 2         -> "bad"   (red outline)
 *  - ideal / 2 < rate < ideal  -> "warn"  (light orange outline)
 *  - null rate or no target    -> "none"
 */
export function conversionOutlineTone(
  rate: number | null,
  ideal: number | null,
): ConversionOutlineTone {
  if (rate === null || ideal === null || !Number.isFinite(ideal) || ideal <= 0) return "none";
  if (rate >= ideal) return "ideal";
  if (rate <= ideal / 2) return "bad";
  return "warn";
}

export interface StepConversion {
  key: string;
  fromKey: string;
  toKey: string;
  fromLabel: string;
  toLabel: string;
  fromCount: number;
  toCount: number;
  rate: number | null;
  display: string;
  ideal: number | null;
  tone: ConversionOutlineTone;
}

export interface ColumnConversion {
  columnId: string;
  fromColumnId: string;
  fromLabel: string;
  toLabel: string;
  fromCount: number;
  toCount: number;
  rate: number | null;
  display: string;
  ideal: number | null;
  tone: ConversionOutlineTone;
}

/**
 * Formats milestone-to-milestone conversion percentage, returning en-dash ("–")
 * strictly whenever the denominator sample is below MIN_SAMPLE (10).
 */
export function formatConversionRate(
  fromCount: number,
  toCount: number,
): { rate: number | null; display: string } {
  if (!Number.isFinite(fromCount) || fromCount < MIN_SAMPLE) {
    return { rate: null, display: "\u2013" };
  }
  const rate = Math.min(100, Math.round((toCount / fromCount) * 100));
  return { rate, display: `${rate}%` };
}

/**
 * Computes column-to-column conversions for every progress column after the first.
 * Shows the exact rounded percentage whenever the previous column has at least 1
 * person (e.g., 2 of 5 -> 40%), and grades it against the segment's ideal target.
 */
export function computeColumnConversions(
  columns: readonly PipelineColumn<string>[],
  columnCounts: Readonly<Record<string, number>> | null | undefined,
  milestoneTargets: Readonly<Record<string, number>>,
): Map<string, ColumnConversion> {
  const out = new Map<string, ColumnConversion>();
  if (!columnCounts) return out;
  const progress = columns.filter((c) => c.kind !== "fixed");
  if (progress.length < 2) return out;

  // Locate milestone indices so multi-step segments distribute the milestone ideal target evenly per hop.
  const milestoneIndices: { idx: number; id: string }[] = [];
  for (let i = 0; i < progress.length; i += 1) {
    if (progress[i].kind === "milestone") {
      milestoneIndices.push({ idx: i, id: progress[i].id });
    }
  }

  const idealForHop = (toIndex: number): number | null => {
    for (let m = 0; m < milestoneIndices.length - 1; m += 1) {
      const start = milestoneIndices[m].idx;
      const end = milestoneIndices[m + 1].idx;
      if (toIndex > start && toIndex <= end) {
        const target = milestoneTargets[milestoneIndices[m + 1].id];
        if (!Number.isFinite(target) || target <= 0) return null;
        const hops = end - start;
        if (hops <= 1) return target;
        return Math.round(Math.pow(target / 100, 1 / hops) * 100);
      }
    }
    return null;
  };

  for (let i = 1; i < progress.length; i += 1) {
    const prev = progress[i - 1];
    const curr = progress[i];
    const fromCount = columnCounts[prev.id] ?? 0;
    const toCount = columnCounts[curr.id] ?? 0;
    const rate = fromCount > 0 ? Math.min(100, Math.round((toCount / fromCount) * 100)) : null;
    const display = rate === null ? "\u2013" : `${rate}%`;
    const ideal = idealForHop(i);
    out.set(curr.id, {
      columnId: curr.id,
      fromColumnId: prev.id,
      fromLabel: prev.label,
      toLabel: curr.label,
      fromCount,
      toCount,
      rate,
      display,
      ideal,
      tone: conversionOutlineTone(rate, ideal),
    });
  }
  return out;
}

export function useBoardStepConversions(
  board: BoardKind,
  scope: PipelineScope,
  periodDays: PeriodDays = 90,
  columns: readonly PipelineColumn<string>[] = [],
) {
  const recruiting = usePipelineConversions(scope, periodDays);
  const customer = useCustomerFunnel(scope, periodDays);
  const recruitingNames = useStageNames("recruiting");
  const customerNames = useStageNames("customer");

  return useMemo(() => {
    const names = board === "recruiting" ? recruitingNames : customerNames;
    const keys: readonly string[] = board === "recruiting" ? MILESTONES : CUSTOMER_MILESTONES;

    const getCount = (key: string): number => {
      if (board === "recruiting") {
        return recruiting?.counts[key as MilestoneCode] ?? 0;
      }
      return customer?.counts[key as CustomerMilestone] ?? 0;
    };

    const recruitingTargets = recruiting?.targets ?? DEFAULT_TARGETS;
    const milestoneTargets: Record<string, number> =
      board === "recruiting"
        ? {
            first_meeting: recruitingTargets.contactToMeeting,
            first_plan: recruitingTargets.meetingToPlan,
            registered: recruitingTargets.planToRegistered,
          }
        : {
            first_meeting: DEFAULT_CUSTOMER_TARGETS.contactToMeeting,
            first_sale: DEFAULT_CUSTOMER_TARGETS.meetingToSale,
            on_ditto: DEFAULT_CUSTOMER_TARGETS.saleToDitto,
          };

    const steps: StepConversion[] = [];
    for (let i = 0; i < keys.length - 1; i += 1) {
      const fromKey = keys[i];
      const toKey = keys[i + 1];
      const fromLabel = names.name(fromKey);
      const toLabel = names.name(toKey);
      const fromCount = getCount(fromKey);
      const toCount = getCount(toKey);
      const { rate, display } = formatConversionRate(fromCount, toCount);
      const ideal = milestoneTargets[toKey] ?? null;
      steps.push({
        key: `${fromKey}->${toKey}`,
        fromKey,
        toKey,
        fromLabel,
        toLabel,
        fromCount,
        toCount,
        rate,
        display,
        ideal,
        tone: conversionOutlineTone(rate, ideal),
      });
    }

    const columnCounts = board === "recruiting" ? recruiting?.columnCounts : customer?.columnCounts;
    const columnConversions = computeColumnConversions(columns, columnCounts, milestoneTargets);

    return {
      steps,
      columnConversions,
      recruiting,
      customer,
      names,
      keys,
    };
  }, [board, columns, recruiting, customer, recruitingNames, customerNames]);
}
