import { useEffect, useState } from "react";
import type { Analysis, CollegePlan } from "../types";

const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

const STATUS_LABEL: Record<Analysis["status"], string> = {
  "on-track": "On track",
  close: "Close",
  behind: "Behind",
  "at-risk": "At risk",
};

export function CollegePlanner() {
  const [plan, setPlan] = useState<CollegePlan | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/defaults")
      .then((r) => r.json())
      .then((d) => setPlan(d.defaultPlan))
      .catch(() => setError("Could not load defaults."));
  }, []);

  useEffect(() => {
    if (!plan) return;
    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(plan),
    })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(Object.values(d.fields || {}).join("; ") || d.error);
        setAnalysis(d.analysis);
        setError("");
      })
      .catch((e) => setError(String(e.message || e)));
  }, [plan]);

  if (!plan) return <p>Loading planner…</p>;
  const set = (field: keyof CollegePlan) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setPlan({ ...plan, [field]: Number(e.target.value) });
  const setDollars = (field: keyof CollegePlan) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setPlan({ ...plan, [field]: Math.round(Number(e.target.value) * 100) });

  return (
    <main>
      <h1>College Savings Planner</h1>
      <p>Sample data only — an illustrative estimate, not financial advice.</p>
      <form aria-label="College savings inputs" onSubmit={(e) => e.preventDefault()}>
        <label>Child's age <input type="number" min={0} max={25} value={plan.childAge} onChange={set("childAge")} /></label>
        <label>College start age <input type="number" min={16} max={30} value={plan.collegeStartAge} onChange={set("collegeStartAge")} /></label>
        <label>Years in college <input type="number" min={1} max={6} value={plan.yearsInCollege} onChange={set("yearsInCollege")} /></label>
        <label>Annual cost today ($) <input type="number" min={0} value={plan.currentAnnualCostCents / 100} onChange={setDollars("currentAnnualCostCents")} /></label>
        <label>Cost inflation (%/yr) <input type="number" step="0.1" value={plan.costInflationPct} onChange={set("costInflationPct")} /></label>
        <label>Already saved ($) <input type="number" min={0} value={plan.currentSavingsCents / 100} onChange={setDollars("currentSavingsCents")} /></label>
        <label>Monthly contribution ($) <input type="number" min={0} value={plan.monthlyContributionCents / 100} onChange={setDollars("monthlyContributionCents")} /></label>
        <label>Contribution step-up (%/yr) <input type="number" step="0.1" value={plan.annualStepUpPct} onChange={set("annualStepUpPct")} /></label>
        <label>Assumed return (%/yr) <input type="number" step="0.1" value={plan.annualReturnPct} onChange={set("annualReturnPct")} /></label>
        <label>Target coverage (%) <input type="number" min={1} max={100} value={plan.targetCoveragePct} onChange={set("targetCoveragePct")} /></label>
        <label>Other funding — grants/family ($) <input type="number" min={0} value={plan.otherFundingCents / 100} onChange={setDollars("otherFundingCents")} /></label>
      </form>

      {error && <p role="alert">{error}</p>}
      {analysis && (
        <section aria-live="polite" aria-label="Projection results">
          <h2>
            {STATUS_LABEL[analysis.status]} — {analysis.fundedRatioPct}% funded
          </h2>
          <ul>
            <li>Future cost, {plan.yearsInCollege} years: {money(analysis.totalFutureCostCents)} (vs {money(analysis.totalInTodaysDollarsCents)} in today's dollars)</li>
            <li>Savings target ({plan.targetCoveragePct}% coverage, after other funding): {money(analysis.targetCents)}</li>
            <li>Projected savings at college start: {money(analysis.projectedSavingsCents)} ({money(analysis.contributedCents)} contributed, {money(analysis.growthCents)} growth)</li>
            <li>{analysis.gapCents > 0 ? `Gap: ${money(analysis.gapCents)}` : `Surplus: ${money(analysis.surplusCents)}`}</li>
            <li>
              Required monthly contribution:{" "}
              {analysis.requiredMonthlyCents === null
                ? "no time left — lump sum needed"
                : `${money(analysis.requiredMonthlyCents)}/month`}
            </li>
          </ul>
          <table>
            <caption>Projected cost by college year</caption>
            <thead><tr><th scope="col">Year</th><th scope="col">Age</th><th scope="col">Cost</th></tr></thead>
            <tbody>
              {analysis.yearCosts.map((y) => (
                <tr key={y.year}><th scope="row">Year {y.year}</th><td>{y.childAge}</td><td>{money(y.costCents)}</td></tr>
              ))}
            </tbody>
          </table>
          {analysis.warnings.map((w) => <p key={w} role="note">{w}</p>)}
          <p>{analysis.disclaimer}</p>
        </section>
      )}
    </main>
  );
}
