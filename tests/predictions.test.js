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
  S.setBaselineValue(pr, 2027, "acc-a", 100000);
  const row = S.setBaselineValue(pr, 2027, "acc-b", 250000);
  assert.equal(pr.years.length, 1);
  assert.equal(row.year, 2027);
  assert.equal(row.total, 350000);
  assert.equal(row.manual, true);
  // Editing one account re-totals from the per-account values.
  S.setBaselineValue(pr, 2027, "acc-a", 120000);
  assert.equal(row.total, 370000);
});

test("manual baseline: years stay sorted and independent", () => {
  const pr = freshPredictions();
  S.setBaselineValue(pr, 2030, "acc-a", 500);
  S.setBaselineValue(pr, 2027, "acc-a", 100);
  S.setBaselineValue(pr, 2028, "acc-a", 200);
  assert.deepEqual(pr.years.map((r) => r.year), [2027, 2028, 2030]);
  assert.deepEqual(pr.years.map((r) => r.total), [100, 200, 500]);
});

test("manual baseline: clearing a value removes it from the total", () => {
  const pr = freshPredictions();
  S.setBaselineValue(pr, 2027, "acc-a", 100000);
  S.setBaselineValue(pr, 2027, "acc-b", 50000);
  const row = S.setBaselineValue(pr, 2027, "acc-a", null);
  assert.equal(row.perAccount["acc-a"], undefined);
  assert.equal(row.total, 50000);
  // Clearing the last value leaves an empty (zero) row until removed.
  S.setBaselineValue(pr, 2027, "acc-b", "");
  assert.equal(row.total, 0);
  assert.equal(pr.years.length, 1);
});

test("manual baseline: invalid values are treated as cleared, never NaN", () => {
  const pr = freshPredictions();
  const row = S.setBaselineValue(pr, 2027, "acc-a", "not-a-number");
  assert.equal(row.total, 0);
  assert.ok(isFinite(row.total));
  S.setBaselineValue(pr, 2027, "acc-a", 700);
  S.setBaselineValue(pr, 2027, "acc-a", NaN);
  assert.equal(row.total, 0);
});

test("manual baseline: editing a frozen baseline row keeps other accounts", () => {
  const pr = freshPredictions();
  pr.baselineSavedAt = "2026-12-25T00:00:00.000Z";
  pr.years = [{ year: 2027, age: 32, total: 300000, perAccount: { "acc-a": 100000, "acc-b": 200000 } }];
  const row = S.setBaselineValue(pr, 2027, "acc-a", 90000);
  assert.equal(row.perAccount["acc-b"], 200000);
  assert.equal(row.total, 290000);
  assert.equal(row.age, 32);
});

test("manual baseline: add/remove year", () => {
  const pr = freshPredictions();
  const row = S.baselineRow(pr, 2029, true);
  assert.equal(row.total, 0);
  assert.equal(Object.keys(row.perAccount).length, 0);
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
  S.setBaselineValue(st.predictions, 2027, "acc-a", 123456);
  const roundTripped = stateFrom(FIRE, st);
  assert.equal(roundTripped.predictions.years[0].year, 2027);
  assert.equal(roundTripped.predictions.years[0].total, 123456);
  assert.equal(roundTripped.predictions.years[0].manual, true);
});
