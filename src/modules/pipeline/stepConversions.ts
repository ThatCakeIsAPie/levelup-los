import { useMemo } from "react";
import {
  CUSTOMER_MILESTONES,
  MILESTONES,
  MIN_SAMPLE,
  useCustomerFunnel,
  usePipelineConversions,
  useStageNames,
  type BoardKind,
  type CustomerMilestone,
  type MilestoneCode,
  type PeriodDays,
  type PipelineScope,
} from "@/data";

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
}

/**
 * Formats step-to-step conversion percentage, returning en-dash ("–") strictly
 * whenever the denominator sample is below MIN_SAMPLE (10).
 */
export function formatConversionRate(
  fromCount: number,
  toCount: number,
): { rate: number | null; display: string } {
  if (!Number.isFinite(fromCount) || fromCount < MIN_SAMPLE) {
    return { rate: null, display: "\u2013" };
  }
  const rate = Math.round((toCount / fromCount) * 100);
  return { rate, display: `${rate}%` };
}

export function useBoardStepConversions(
  board: BoardKind,
  scope: PipelineScope,
  periodDays: PeriodDays = 90,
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

    const steps: StepConversion[] = [];
    for (let i = 0; i < keys.length - 1; i += 1) {
      const fromKey = keys[i];
      const toKey = keys[i + 1];
      const fromLabel = names.name(fromKey);
      const toLabel = names.name(toKey);
      const fromCount = getCount(fromKey);
      const toCount = getCount(toKey);
      const { rate, display } = formatConversionRate(fromCount, toCount);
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
      });
    }

    return {
      steps,
      recruiting,
      customer,
      names,
      keys,
    };
  }, [board, recruiting, customer, recruitingNames, customerNames]);
}
