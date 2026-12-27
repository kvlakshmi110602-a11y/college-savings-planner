"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_PLAN, validate, collegeYearCosts, projectSavings, requiredMonthly, statusFor, analyze, coverageLevels, sensitivity, createStore } = require("../lib/college");

test("defaults: 12 years to college, future cost well above today's dollars", () => {
  const a = analyze({});
  assert.equal(a.yearsToCollege, 12);
  assert.equal(a.totalInTodaysDollarsCents, 11200000); // $28,000 x 4
  assert.equal(a.firstYearCostCents, 4482890); // $28,000 x 1.04^12
  assert.equal(a.totalFutureCostCents, 19036432);
});

test("zero inflation: every college year costs today's price", () => {
  const years = collegeYearCosts(validate({ costInflationPct: 0 }));
  assert.ok(years.every((y) => y.costCents === DEFAULT_PLAN.currentAnnualCostCents));
});

test("year costs keep inflating through college, not just to start", () => {
  const years = collegeYearCosts(validate({}));
  for (let i = 1; i < years.length; i++) assert.ok(years[i].costCents > years[i - 1].costCents);
  assert.equal(years[3].childAge, 21);
});

test("zero return and zero step-up: projection is savings + contributions exactly", () => {
  const plan = validate({ annualReturnPct: 0, annualStepUpPct: 0 });
  const s = projectSavings(plan);
  assert.equal(s.months, 144);
  assert.equal(s.contributedCents, 30000 * 144);
  assert.equal(s.projectedCents, 1200000 + 30000 * 144);
  assert.equal(s.growthCents, 0);
});

test("step-up raises later contributions", () => {
  const flat = projectSavings(validate({ annualReturnPct: 0, annualStepUpPct: 0 }));
  const stepped = projectSavings(validate({ annualReturnPct: 0, annualStepUpPct: 3 }));
  assert.ok(stepped.contributedCents > flat.contributedCents);
  assert.equal(stepped.balanceByYearCents.length, 13); // today + 12 years
});

test("defaults: target, gap, funded ratio, status", () => {
  const a = analyze({});
  assert.equal(a.coverageTargetCents, 14277324); // 75% of total future cost
  assert.equal(a.targetCents, 13277324); // less $10,000 other funding
  assert.equal(a.projectedSavingsCents, 9643351);
  assert.equal(a.gapCents, 3633973);
  assert.equal(a.surplusCents, 0);
  assert.equal(a.fundedRatioPct, 72.6);
  assert.equal(a.status, "behind");
});

test("required monthly is exact: it reaches the target, one cent less does not", () => {
  const plan = validate({});
  const a = analyze({});
  assert.equal(a.requiredMonthlyCents, 45082); // $450.82/month starting, +3%/yr
  assert.ok(projectSavings(plan, a.requiredMonthlyCents).projectedCents >= a.targetCents);
  assert.ok(projectSavings(plan, a.requiredMonthlyCents - 1).projectedCents < a.targetCents);
  assert.equal(a.extraMonthlyNeededCents, 15082);
});

test("already-funded plan needs $0/month and reports a surplus", () => {
  const a = analyze({ currentSavingsCents: 20000000 });
  assert.equal(a.requiredMonthlyCents, 0);
  assert.equal(a.gapCents, 0);
  assert.ok(a.surplusCents > 0);
  assert.equal(a.status, "on-track");
});

test("college starting now: no growth time, required monthly is null with a warning", () => {
  const a = analyze({ childAge: 18 });
  assert.equal(a.yearsToCollege, 0);
  assert.equal(a.projectedSavingsCents, DEFAULT_PLAN.currentSavingsCents);
  assert.equal(a.requiredMonthlyCents, null);
  assert.ok(a.warnings.some((w) => w.includes("lump sum")));
});

test("status bands at the boundaries", () => {
  assert.equal(statusFor(100), "on-track");
  assert.equal(statusFor(99.9), "close");
  assert.equal(statusFor(80), "close");
  assert.equal(statusFor(79.9), "behind");
  assert.equal(statusFor(50), "behind");
  assert.equal(statusFor(49.9), "at-risk");
});

test("coverage levels: 50% is on track, 100% needs more per month", () => {
  const levels = coverageLevels({});
  assert.deepEqual(levels.map((l) => l.coveragePct), [50, 75, 100]);
  assert.equal(levels[0].status, "on-track");
  assert.equal(levels[0].requiredMonthlyCents, 25331);
  assert.equal(levels[2].requiredMonthlyCents, 64833);
  assert.ok(levels[2].targetCents > levels[1].targetCents);
});

test("sensitivity moves the gap in the expected directions", () => {
  const s = sensitivity({});
  const base = analyze({}).gapCents;
  const byLabel = Object.fromEntries(s.map((x) => [x.label, x]));
  assert.ok(byLabel["Return −2% (lower growth)"].gapCents > base);
  assert.ok(byLabel["Return +2% (higher growth)"].gapCents < base);
  assert.ok(byLabel["Cost inflation +2% (costs rise faster)"].gapCents > base);
  assert.ok(byLabel["Contribute +$100/month"].gapCents < byLabel["Contribute +$50/month"].gapCents);
  assert.ok(byLabel["Start one year later (child one year older)"].gapCents > base);
});

test("warnings: return below inflation and zero contribution with a gap", () => {
  const a = analyze({ annualReturnPct: 2, costInflationPct: 5, monthlyContributionCents: 0 });
  assert.ok(a.warnings.some((w) => w.includes("below college-cost inflation")));
  assert.ok(a.warnings.some((w) => w.includes("No monthly contribution")));
});

test("validation rejects out-of-range and non-integer money with field errors", () => {
  assert.throws(() => validate({ childAge: 40 }), (e) => Boolean(e.errors.childAge));
  assert.throws(() => validate({ monthlyContributionCents: 100.5 }), (e) => Boolean(e.errors.monthlyContributionCents));
  assert.throws(() => validate({ targetCoveragePct: 0 }), (e) => Boolean(e.errors.targetCoveragePct));
  assert.throws(() => analyze({ annualReturnPct: "high" }), (e) => Boolean(e.errors.annualReturnPct));
});

test("scenario store adds, lists, and removes with analysis attached", () => {
  const store = createStore();
  const item = store.add("Base plan", {});
  assert.equal(item.name, "Base plan");
  assert.equal(item.analysis.status, "behind");
  assert.equal(store.list().length, 1);
  assert.equal(store.remove(item.id), true);
  assert.equal(store.remove(item.id), false);
  assert.equal(store.list().length, 0);
});
