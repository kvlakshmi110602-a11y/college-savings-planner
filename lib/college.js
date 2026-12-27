"use strict";
/**
 * College Savings Planner — pure domain core.
 *
 * Projects the future cost of college (today's annual cost inflated to the
 * start age and through each college year), projects savings growth month by
 * month (current balance + monthly contributions with an annual step-up), and
 * compares the two against a target coverage share. All money is integer
 * cents; rounding happens once per defined step. Sample data only — this is
 * an illustrative planning estimate, not financial advice and not a quote.
 */

const DEFAULT_PLAN = Object.freeze({
  childAge: 6,
  collegeStartAge: 18,
  yearsInCollege: 4,
  currentAnnualCostCents: 2800000, // $28,000/yr in today's dollars (sample)
  costInflationPct: 4,
  currentSavingsCents: 1200000, // $12,000 already saved (sample)
  monthlyContributionCents: 30000, // $300/month
  annualStepUpPct: 3, // contribution rises 3% each year
  annualReturnPct: 6,
  targetCoveragePct: 75, // aim to pre-fund 75% of total cost
  otherFundingCents: 1000000, // $10,000 grants / family help (sample)
});

const LIMITS = {
  childAge: [0, 25],
  collegeStartAge: [16, 30],
  yearsInCollege: [1, 6],
  currentAnnualCostCents: [1, 20000000],
  costInflationPct: [0, 15],
  currentSavingsCents: [0, 100000000],
  monthlyContributionCents: [0, 10000000],
  annualStepUpPct: [0, 20],
  annualReturnPct: [0, 15],
  targetCoveragePct: [1, 100],
  otherFundingCents: [0, 100000000],
};

function validate(input) {
  const plan = { ...DEFAULT_PLAN, ...(input || {}) };
  const errors = {};
  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    const v = plan[field];
    if (typeof v !== "number" || !Number.isFinite(v)) errors[field] = "must be a number";
    else if (v < min || v > max) errors[field] = `must be between ${min} and ${max}`;
  }
  for (const f of ["childAge", "collegeStartAge", "yearsInCollege"]) {
    if (!errors[f] && !Number.isInteger(plan[f])) errors[f] = "must be a whole number";
  }
  for (const f of ["currentAnnualCostCents", "currentSavingsCents", "monthlyContributionCents", "otherFundingCents"]) {
    if (!errors[f] && !Number.isInteger(plan[f])) errors[f] = "must be whole cents";
  }
  if (Object.keys(errors).length) {
    const err = new Error("Validation failed");
    err.errors = errors;
    throw err;
  }
  return plan;
}

/** Future cost of each college year, in cents (rounded per year). */
function collegeYearCosts(plan) {
  const yearsToCollege = Math.max(0, plan.collegeStartAge - plan.childAge);
  const years = [];
  for (let i = 0; i < plan.yearsInCollege; i++) {
    const exponent = yearsToCollege + i;
    years.push({
      year: i + 1,
      childAge: plan.collegeStartAge + i,
      costCents: Math.round(plan.currentAnnualCostCents * Math.pow(1 + plan.costInflationPct / 100, exponent)),
    });
  }
  return years;
}

/**
 * Month-by-month savings simulation until college starts.
 * Effective monthly rate from the annual return; contribution lands at
 * month end and steps up once every 12 months. Returns the balance at
 * college start, total contributed, growth, and a yearly balance curve.
 */
function projectSavings(plan, monthlyContributionCents = plan.monthlyContributionCents) {
  const months = Math.max(0, plan.collegeStartAge - plan.childAge) * 12;
  const monthlyRate = Math.pow(1 + plan.annualReturnPct / 100, 1 / 12) - 1;
  let balance = plan.currentSavingsCents;
  let contributed = 0;
  const balanceByYearCents = [Math.round(balance)];
  for (let m = 1; m <= months; m++) {
    const yearIndex = Math.floor((m - 1) / 12);
    const contribution = monthlyContributionCents * Math.pow(1 + plan.annualStepUpPct / 100, yearIndex);
    balance = balance * (1 + monthlyRate) + contribution;
    contributed += contribution;
    if (m % 12 === 0) balanceByYearCents.push(Math.round(balance));
  }
  const projectedCents = Math.round(balance);
  return {
    months,
    projectedCents,
    contributedCents: Math.round(contributed),
    growthCents: projectedCents - plan.currentSavingsCents - Math.round(contributed),
    balanceByYearCents,
  };
}

/**
 * Smallest starting monthly contribution (whole cents, same step-up) whose
 * projection reaches the target. Binary search over the simulation, so the
 * answer is exact for this model rather than a closed-form approximation.
 * Returns null when college starts now and a gap remains (lump sum needed),
 * and 0 when current savings alone already reach the target.
 */
function requiredMonthly(plan, targetCents) {
  if (projectSavings(plan, 0).projectedCents >= targetCents) return 0;
  if (plan.collegeStartAge <= plan.childAge) return null;
  let lo = 0;
  let hi = 100; // $1/month, doubled until it reaches the target
  while (projectSavings(plan, hi).projectedCents < targetCents && hi < 100000000) hi *= 2;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (projectSavings(plan, mid).projectedCents >= targetCents) hi = mid;
    else lo = mid;
  }
  return hi;
}

function statusFor(fundedRatioPct) {
  if (fundedRatioPct >= 100) return "on-track";
  if (fundedRatioPct >= 80) return "close";
  if (fundedRatioPct >= 50) return "behind";
  return "at-risk";
}

function analyze(input) {
  const plan = validate(input);
  const yearsToCollege = Math.max(0, plan.collegeStartAge - plan.childAge);
  const yearCosts = collegeYearCosts(plan);
  const totalFutureCostCents = yearCosts.reduce((s, y) => s + y.costCents, 0);
  const totalInTodaysDollarsCents = plan.currentAnnualCostCents * plan.yearsInCollege;
  // Target = coverage share of total future cost, less other funding.
  const coverageTargetCents = Math.round((totalFutureCostCents * plan.targetCoveragePct) / 100);
  const targetCents = Math.max(0, coverageTargetCents - plan.otherFundingCents);

  const savings = projectSavings(plan);
  const gapCents = Math.max(0, targetCents - savings.projectedCents);
  const surplusCents = Math.max(0, savings.projectedCents - targetCents);
  const fundedRatioPct = targetCents === 0 ? 100 : Math.round((savings.projectedCents / targetCents) * 1000) / 10;
  const required = requiredMonthly(plan, targetCents);

  const warnings = [];
  if (yearsToCollege === 0) warnings.push("College starts now or has already started — there is no time left for contributions to grow; any gap is a lump sum needed today.");
  if (plan.monthlyContributionCents === 0 && gapCents > 0) warnings.push("No monthly contribution is set, so the gap will not close on growth alone at these assumptions.");
  if (plan.annualReturnPct < plan.costInflationPct) warnings.push("Assumed return is below college-cost inflation, so savings lose ground against future costs every year.");
  if (plan.otherFundingCents > coverageTargetCents) warnings.push("Other funding exceeds the coverage target, so the savings target is zero — check the inputs.");
  if (required !== null && required > plan.monthlyContributionCents && gapCents > 0)
    warnings.push("Current monthly contribution is below the amount needed to hit the target by college start.");

  return {
    plan,
    yearsToCollege,
    yearCosts,
    firstYearCostCents: yearCosts[0].costCents,
    totalFutureCostCents,
    totalInTodaysDollarsCents,
    coverageTargetCents,
    targetCents,
    projectedSavingsCents: savings.projectedCents,
    contributedCents: savings.contributedCents,
    growthCents: savings.growthCents,
    balanceByYearCents: savings.balanceByYearCents,
    gapCents,
    surplusCents,
    fundedRatioPct,
    status: statusFor(fundedRatioPct),
    requiredMonthlyCents: required,
    extraMonthlyNeededCents: required === null ? null : Math.max(0, required - plan.monthlyContributionCents),
    warnings,
    disclaimer: "Illustrative estimate with sample data and assumed inflation/return rates. Not financial advice and not a guarantee of future costs or returns.",
  };
}

/** Coverage-level comparison: what 50% / 75% / 100% pre-funding requires. */
function coverageLevels(input) {
  const plan = validate(input);
  return [50, 75, 100].map((pct) => {
    const a = analyze({ ...plan, targetCoveragePct: pct });
    return {
      coveragePct: pct,
      targetCents: a.targetCents,
      gapCents: a.gapCents,
      fundedRatioPct: a.fundedRatioPct,
      status: a.status,
      requiredMonthlyCents: a.requiredMonthlyCents,
    };
  });
}

/** One-variable-at-a-time sensitivity around the base plan. */
function sensitivity(input) {
  const plan = validate(input);
  const variants = [
    { label: "Return −2% (lower growth)", change: { annualReturnPct: Math.max(0, plan.annualReturnPct - 2) } },
    { label: "Return +2% (higher growth)", change: { annualReturnPct: Math.min(15, plan.annualReturnPct + 2) } },
    { label: "Cost inflation +2% (costs rise faster)", change: { costInflationPct: Math.min(15, plan.costInflationPct + 2) } },
    { label: "Contribute +$50/month", change: { monthlyContributionCents: plan.monthlyContributionCents + 5000 } },
    { label: "Contribute +$100/month", change: { monthlyContributionCents: plan.monthlyContributionCents + 10000 } },
    { label: "Start one year later (child one year older)", change: { childAge: Math.min(25, plan.childAge + 1) } },
  ];
  return variants.map(({ label, change }) => {
    const a = analyze({ ...plan, ...change });
    return {
      label,
      projectedSavingsCents: a.projectedSavingsCents,
      targetCents: a.targetCents,
      gapCents: a.gapCents,
      fundedRatioPct: a.fundedRatioPct,
      status: a.status,
      requiredMonthlyCents: a.requiredMonthlyCents,
    };
  });
}

/** In-memory saved-scenario store (resets on restart — stated plainly). */
function createStore() {
  let nextId = 1;
  const items = [];
  return {
    list: () => items.slice(),
    add(name, planInput) {
      const plan = validate(planInput);
      const item = { id: nextId++, name: String(name || `Scenario ${nextId - 1}`).slice(0, 80), plan, analysis: analyze(plan) };
      items.push(item);
      return item;
    },
    remove(id) {
      const i = items.findIndex((x) => x.id === Number(id));
      if (i === -1) return false;
      items.splice(i, 1);
      return true;
    },
  };
}

module.exports = { DEFAULT_PLAN, LIMITS, validate, collegeYearCosts, projectSavings, requiredMonthly, statusFor, analyze, coverageLevels, sensitivity, createStore };
