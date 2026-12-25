// Predictions baseline manual-editing tests. Run with:  node --test tests/
"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { load, stateFrom } = require("./load.js");

const FIRE = load();
const S = FIRE.state;

function freshPredictions() {
  return { baselineSavedAt: null, accounts: [], years: [], actuals: {} };
}

test("manual baseline: setting values creates the year and totals them", () => {
  const pr = freshPredictions();
  S.setBaselineValue(pr, 2027, "Pension", 100000);
  const row = S.setBaselineValue(pr, 2027, "Bank", 250000);
  assert.equal(pr.years.length, 1);
  assert.equal(row.year, 2027);
  assert.equal(row.total, 350000);
  assert.equal(row.manual, true);
  // Editing one account re-totals from the per-account values.
  S.setBaselineValue(pr, 2027, "Pension", 120000);
  assert.equal(row.total, 370000);
});

test("manual baseline: years stay sorted and independent", () => {
  const pr = freshPredictions();
  S.setBaselineValue(pr, 2030, "Pension", 500);
  S.setBaselineValue(pr, 2027, "Pension", 100);
  S.setBaselineValue(pr, 2028, "Pension", 200);
  assert.equal(pr.years.map((r) => r.year).join(","), "2027,2028,2030");
  assert.equal(pr.years.map((r) => r.total).join(","), "100,200,500");
});

test("manual baseline: clearing a value removes it from the total", () => {
  const pr = freshPredictions();
  S.setBaselineValue(pr, 2027, "Pension", 100000);
  S.setBaselineValue(pr, 2027, "Bank", 50000);
  const row = S.setBaselineValue(pr, 2027, "Pension", null);
  assert.equal(row.perGroup["Pension"], undefined);
  assert.equal(row.total, 50000);
  // Clearing the last value leaves an empty (zero) row until removed.
  S.setBaselineValue(pr, 2027, "Bank", "");
  assert.equal(row.total, 0);
  assert.equal(pr.years.length, 1);
});

test("manual baseline: invalid values are treated as cleared, never NaN", () => {
  const pr = freshPredictions();
  const row = S.setBaselineValue(pr, 2027, "Pension", "not-a-number");
  assert.equal(row.total, 0);
  assert.ok(isFinite(row.total));
  S.setBaselineValue(pr, 2027, "Pension", 700);
  S.setBaselineValue(pr, 2027, "Pension", NaN);
  assert.equal(row.total, 0);
});

test("manual baseline: editing a frozen baseline row keeps other accounts", () => {
  const pr = freshPredictions();
  pr.baselineSavedAt = "2026-12-25T00:00:00.000Z";
  pr.years = [{ year: 2027, age: 32, total: 300000, perGroup: { "Pension": 100000, "Bank": 200000 } }];
  const row = S.setBaselineValue(pr, 2027, "Pension", 90000);
  assert.equal(row.perGroup["Bank"], 200000);
  assert.equal(row.total, 290000);
  assert.equal(row.age, 32);
});

test("manual baseline: add/remove year", () => {
  const pr = freshPredictions();
  const row = S.baselineRow(pr, 2029, true);
  assert.equal(row.total, 0);
  assert.equal(Object.keys(row.perGroup).length, 0);
  assert.equal(S.baselineRow(pr, 2029, true), row); // no duplicate
  assert.equal(S.removeBaselineYear(pr, 2029), true);
  assert.equal(pr.years.length, 0);
  assert.equal(S.removeBaselineYear(pr, 2029), false);
  assert.equal(S.baselineRow(pr, 2029, false), null);
});

test("manual baseline: old saved plans without predictions fields migrate", () => {
  const st = stateFrom(FIRE);
  delete st.predictions;
  const migrated = stateFrom(FIRE, st);
  assert.deepEqual(migrated.predictions.years, []);
  assert.deepEqual(migrated.predictions.actuals, {});
  // And a malformed predictions blob is normalized, not crashed on.
  const st2 = stateFrom(FIRE);
  st2.predictions = { years: "nope", actuals: 42, accounts: null };
  const migrated2 = stateFrom(FIRE, st2);
  assert.deepEqual(migrated2.predictions.years, []);
  assert.deepEqual(migrated2.predictions.actuals, {});
  assert.deepEqual(migrated2.predictions.accounts, []);
});

test("manual baseline: manually set baseline survives export/import round-trip", () => {
  const st = stateFrom(FIRE);
  S.setBaselineValue(st.predictions, 2027, "Pension", 123456);
  const roundTripped = stateFrom(FIRE, st);
  assert.equal(roundTripped.predictions.years[0].year, 2027);
  assert.equal(roundTripped.predictions.years[0].total, 123456);
  assert.equal(roundTripped.predictions.years[0].manual, true);
});

test("groups: predictionGroups lists canonical groups present, then custom", () => {
  const st = stateFrom(FIRE);
  st.accounts = [
    { id: "a1", name: "Phoenix pension", kind: "pension", group: "Pension", balance: 1 },
    { id: "a2", name: "Harel pension", kind: "pension", group: "Pension", balance: 1 },
    { id: "a3", name: "Study fund", kind: "study_fund", group: "Study fund", balance: 1 },
    { id: "a4", name: "Checking", kind: "cash", group: "Bank", balance: 1 },
    { id: "a5", name: "Custom", kind: "taxable", group: "Kids", balance: 1 },
  ];
  st.income.grants = [{ id: "g1", name: "RSU" }];
  const groups = S.predictionGroups(st);
  assert.equal(groups.join(","), "Bank,Study fund,Pension,Equity,Kids");
});

test("groups: old per-account baseline/actuals migrate to per-group totals", () => {
  const st = stateFrom(FIRE);
  st.accounts = [
    { id: "p1", name: "Phoenix", kind: "pension", group: "Pension", balance: 1 },
    { id: "p2", name: "Harel", kind: "pension", group: "Pension", balance: 1 },
    { id: "s1", name: "Study", kind: "study_fund", group: "Study fund", balance: 1 },
    { id: "b1", name: "Checking", kind: "cash", group: "Bank", balance: 1 },
  ];
  st.predictions = {
    baselineSavedAt: "2026-12-25T00:00:00.000Z",
    accounts: [
      { id: "p1", name: "Phoenix", kind: "pension" },
      { id: "p2", name: "Harel", kind: "pension" },
      { id: "s1", name: "Study", kind: "study_fund" },
      { id: "b1", name: "Checking", kind: "cash" },
      { id: "grant-g1", name: "RSU (vested)", kind: "rsu" },
    ],
    years: [{ year: 2027, total: 1000000, perAccount: { p1: 300000, p2: 100000, s1: 200000, b1: 50000, "grant-g1": 350000 } }],
    actuals: { 2026: { total: 900000, perAccount: { p1: 280000, p2: 90000, s1: 180000, b1: 50000, "grant-g1": 300000 }, savedAt: "2026-12-25T00:00:00.000Z" } },
  };
  const migrated = stateFrom(FIRE, st);
  const row = migrated.predictions.years[0];
  assert.equal(row.perAccount, undefined);
  assert.equal(row.perGroup.Pension, 400000);
  assert.equal(row.perGroup["Study fund"], 200000);
  assert.equal(row.perGroup.Bank, 50000);
  assert.equal(row.perGroup.Equity, 350000);
  assert.equal(row.total, 1000000);
  const act = migrated.predictions.actuals[2026];
  assert.equal(act.perAccount, undefined);
  assert.equal(act.perGroup.Pension, 370000);
  assert.equal(act.total, 900000);
});

test("groups: aggregateToGroups respects custom group names", () => {
  const st = stateFrom(FIRE);
  st.accounts = [
    { id: "a1", name: "One", kind: "taxable", group: "Kids", balance: 1 },
    { id: "a2", name: "Two", kind: "taxable", group: "Kids", balance: 1 },
  ];
  const out = S.aggregateToGroups(st, { a1: 10, a2: 5, unknown: 7 });
  assert.equal(out.Kids, 15);
  assert.equal(out.Other, 7);
});
