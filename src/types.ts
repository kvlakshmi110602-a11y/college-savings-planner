export interface CollegePlan {
  childAge: number;
  collegeStartAge: number;
  yearsInCollege: number;
  currentAnnualCostCents: number;
  costInflationPct: number;
  currentSavingsCents: number;
  monthlyContributionCents: number;
  annualStepUpPct: number;
  annualReturnPct: number;
  targetCoveragePct: number;
  otherFundingCents: number;
}

export type FundedStatus = "on-track" | "close" | "behind" | "at-risk";

export interface Analysis {
  yearsToCollege: number;
  yearCosts: { year: number; childAge: number; costCents: number }[];
  totalFutureCostCents: number;
  totalInTodaysDollarsCents: number;
  targetCents: number;
  projectedSavingsCents: number;
  contributedCents: number;
  growthCents: number;
  balanceByYearCents: number[];
  gapCents: number;
  surplusCents: number;
  fundedRatioPct: number;
  status: FundedStatus;
  requiredMonthlyCents: number | null;
  extraMonthlyNeededCents: number | null;
  warnings: string[];
  disclaimer: string;
}
