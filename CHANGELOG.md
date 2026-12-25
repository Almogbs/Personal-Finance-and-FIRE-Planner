# Changelog

All notable changes are documented here. Format loosely follows
[Keep a Changelog](https://keepachangelog.com/).

## 1.36.0

- **Predictions are tracked by account group, not per account.** The Predictions detail table now
  has one row per group — **Bank, Brokerage, Study fund, Pension, Equity** (or a custom group from
  the Accounts page) — so e.g. both pension accounts show as one Pension total and the study fund
  as one line. Predicted (baseline) and Actual are both set per group and year; saving a baseline
  or recording actuals aggregates by group. Existing per-account baselines/actuals migrate
  automatically by summing each account into its group, totals preserved exactly. The
  include/exclude-pension chart toggle now excludes the pension group(s).
- Tests for group ordering, custom groups, and per-account → per-group migration
  (`tests/predictions.test.js`, 32 tests total).

## 1.35.0

- **Predictions baseline can be set manually, per year and per account.** The **Predicted
  (baseline)** column in the Predictions detail table is now editable, exactly like Actual: select a
  year and type each account's predicted balance; the year total, grid box, deltas and chart update
  as you type, and the total is always the sum of the per-account values. Editing a year with no
  baseline creates one, **📌 Add baseline year** creates an empty baseline year to fill in, and
  **✕ Remove baseline** deletes a year's baseline. Manually edited years are marked as such.
  **Save/Update baseline** still overwrites the whole baseline from today's projection. No state
  shape change — existing saved/cloud plans keep working.
- Tests for manual baseline editing (create/edit/clear, sorting, invalid values, migration of old
  plans, export/import round-trip) in `tests/predictions.test.js`.

## 1.34.0

- **This month's paycheck is no longer expected twice.** Balances are entered as of today, but the
  projection replayed the current month in full — so on the 23rd, with December's paycheck and
  benefit already in the bank (and the pension/study-fund deposits already in those accounts), the
  forecast still added another salary, another deposit and another month of spending and growth.
  Now, past a **configurable day of the month** — **Income → Month settled after day**, default
  **10** (Israeli salary is due by the 9th), **31** = always expect the paycheck, **0** = never — the
  current month counts as already settled: no salary, contributions, extra income, rent, mortgage,
  spending, pension annuity or growth is projected for it, and the first projected flows are next
  month's. A dated RSU vest still ahead that month still vests. On or before the configured day the
  paycheck is still to come, so the month is projected as before. Existing plans pick up the
  default automatically. The dashboard savings rate and the allocation preview now read the first
  projected month instead of the (possibly settled, partial) first annual row.
- Tests for the settled month, the configured-day boundary (including 0, 31 and a missing value),
  and a future dated vest inside a settled month (`node --test tests/engine.test.js`); the test
  fixtures pin their as-of date so they no longer depend on the day they run.

## 1.33.0

Tax-model corrections.

- **2026 income-tax brackets.** The 2026 budget widened the 20% band to ₪228,000/yr and the 31% band to
  ₪301,200/yr (35% now ends at ₪560,280). The engine still used the 2025 table, overstating tax by up
  to ≈ ₪420/mo on salaries above ₪16,150/mo — and on RSU sales and pension income.
- **Credit points in retirement.** Pension annuity tax now subtracts your credit points (2.25 standard),
  accrued for the months with no salary. It used to ignore them, overstating tax by ≈ ₪545/mo.
- **Capital gains on the real gain.** Shekel-denominated accounts now index their cost basis to CPI
  monthly, so only growth above inflation is taxed (USD accounts stay nominal under the constant-FX
  model). A sale at a real loss is tax-free, and basis now leaves pro-rata with the units sold.
- **35% credit on your own pension deposit** (section 45A, up to 7% of salary, salary capped at an
  editable ceiling, default ₪9,700/mo) is included in the gross-mode payslip and shown on the Income page.
- **Monthly pension exemption.** The entitling-pension exemption is granted only for months the annuity
  is paid and you are past the exemption age, so a partial first year (or the year you turn 67) no
  longer gets a full year's exemption.
- **Raises are taxed progressively.** Gross mode recomputes the payslip each projection year from the
  grown gross, with brackets, credits, NI thresholds and ceilings indexed to inflation. Previously
  take-home grew one-for-one with gross.
- Tests for each rule (`node --test tests/`).

## 1.32.0

- **All balances are shown before tax, RSU grants included.** Grants were previously reported net of
  their deferred Section-102 tax while every other account was gross; now every account, group total,
  stacked chart, table column and CSV value is before tax.
- **Two headline figures everywhere — Total assets and Liquid (after tax).**
  - *Total assets*: every account before tax, including pension, grants and real-estate equity.
  - *Liquid (after tax)*: what selling every non-pension financial account would put in your hand —
    capital-gains tax on money-market/taxable/custom gains, the full Section-102 sale tax on grants
    (ordinary slice at your marginal rate, stacked), nothing on cash or the study fund. Pension and
    real estate are excluded. Computed for today and for every projection year; the tax is exposed as
    `liquidTax` (CSV `liquid_tax`).
  - Shown on the Dashboard (now, at retirement, chart), the header, the Projections table and CSV,
    and the Coast/Barista tables and charts.
  - FIRE coverage, the withdrawal rate at retirement, the "could sustain X/mo" figure and the return
    sensitivity chart now use the after-tax Liquid.
  - The previous "drawable this year" sum is still available as `drawable`.
- **Start-of-month timing.** Contributions, vests, income, spending, surplus deposits and withdrawals
  all happen on the first day of the month; growth is applied after them. Surplus is invested in the
  month it arises (fixed allocation rules are ₪/month) instead of at year end. A deficit first reverses
  that calendar year's own surplus deposits, untaxed, before selling anything — so a year that is
  net-positive overall still never sells.
- **Tests.** `node --test tests/` runs engine tests (valuation, timing, no-spurious-selling across plan
  shapes, same-year pull-back). No dependencies.
- *Note:* Predictions actuals saved before this version stored the older total (grants after tax), so
  they read slightly low against the new before-tax predictions. Re-save the year to refresh.

## 1.31.0

- **The engine is now a real monthly model.** `project()` integrates in calendar months and aggregates
  each year into one annual row. Both series are returned: `rows` (one per calendar year — unchanged
  shape, so every chart, table and CSV keeps working) and the new `monthly` (one per month, with
  `exactAge`, `month`, and the running cash `buffer`). `monthly` sums exactly to `rows`.
  - Rates convert to their monthly equivalent `(1+r)^(1/12)−1`, so twelve months compound to exactly
    the stated annual rate. The old `firstYearFrac` fudge is gone — the first year is partial because
    the loop genuinely starts in the as-of month.
  - **Contributions are deposited monthly**, so money saved in January compounds for the rest of that
    year. Previously a whole year of contributions was added *after* that year's growth and earned
    nothing until the next year. This alone lifts long-run balances by roughly 4–5%.
  - **Every age boundary now lands on your real birthday** instead of snapping to 1 January: retirement,
    pension access, per-account `accessAge`, spending-category and extra-income windows, grant vesting
    windows, and the old-age pension start.
  - **The retirement year is split.** You earn salary up to your birthday and draw down after it. On the
    sample plan that recovers **₪173,855** of salary in 2042 (7 of 12 months worked) that the yearly
    model discarded entirely, and correspondingly reduces that year's withdrawals. Annual rows now carry
    `workingMonths` (0–12) next to `working`.
  - **Withdrawals happen in the month the money is actually needed**, not as one year-end lump.
  - Window *durations* are deliberately unchanged (`endAge` keeps its inclusive-whole-year meaning), so
    only the month a window opens and closes moves — its length does not.
- **No spurious selling.** Monthly net flows land in a cash float: a negative float is funded
  immediately, a positive float is invested at year end. Verified across 28 plan shapes that no year
  which was net-positive overall now sells anything.
- **Annual tax still settles annually**, because Israeli tax is defined on annual totals. The pension
  annuity's entitling-pension exemption accrues year-to-date and charges the monthly increment (exact
  even when the annuity starts mid-year), and Section-102 ordinary income stacks on a year-to-date base
  so a sale in March is priced below one in November.
- **`monthly` CSV export** — a second button on the Projections tab dumps one row per month straight
  from the engine, so you can see exactly which month a boundary or vest lands in.
- **The safe-retirement-age search now bisects** instead of scanning every age, bounded below by the
  deterministic earliest age. Monte Carlo success is monotonic in the retirement age, so this is
  equivalent; without it the monthly engine would have taken ~24s and frozen the tab. It now runs
  faster than the previous yearly implementation did.
- Real estate is unaffected to the shekel: property growth, rent, mortgage payments, debt and equity
  come out **identical** to the yearly model, because monthly compounding of a property equals its
  annual rate and the amortizer was already monthly.

## 1.30.1

- **Fixed a one-year off-by-one in the "Income & withdrawals by phase" age ranges.** Both ends of each
  phase were labelled with the age at *year-end*, but a phase runs from the **start** of its first year
  to the **end** of its last. The start label was therefore a year late, which made each range read one
  year shorter than the phase's own year count (`ages 29y 5m–37y 5m` for a 9-year phase) and opened a
  phantom one-year gap between consecutive phases (`…–37y 5m` followed by `38y 5m–…`). Ranges now read
  `ages 28y 5m–37y 5m` and consecutive phases meet exactly. Projection figures were never affected —
  only the label. The no-birth-date fallback is unchanged, since its inclusive whole-age endpoints
  already read continuously.

## 1.30.0

- **RSU Section-102 tax is now charged on sale, not on vest.** Under the capital-gains track the taxable
  event is the release from the trustee, so grant accounts now hold **gross** share value plus a deferred
  tax liability instead of being seeded net. The amount that was previously handed to the tax authority
  years early now keeps compounding until the shares are actually sold — worth roughly **+12%** on the
  grant pot at retirement for the sample plan, and **+21%** for a grant whose basis equals its current
  price.
- **The grant-basis slice is taxed at your real marginal rate, not a flat 47%.** It is stacked on the
  sale year's other ordinary taxable income (salary + taxable pension) and priced with the same
  progressive `TAX_BRACKETS` already used for salary and pension. A retiree with no other income pays
  **10%** on that slice; the old flat 47% was only correct for someone already in the top bracket.
  Selling two grants in one year pushes the second slice into higher brackets, as a real tax return would.
- **Reported balances stay net.** Net worth, liquid, and the FIRE-eligible pot subtract the tax that
  would fall due if the grant were sold that year, so nothing is flattered by money that is owed.
  Each projection row exposes the figure as `rsuDeferredTax`.
- The gross sale needed to deliver a given net withdrawal is solved by **bisection**, because
  progressive brackets make the effective rate depend on how much you sell.
- The per-grant **"Ord. tax %"** field is now only a fallback for the **what-if switch tool** (which has
  no modeled sale year to stack onto) and is labelled as such. Plans with no equity grants are
  bit-for-bit unchanged.

## 1.29.0

- **"Include pension" toggle on the stacked charts** — both the Projections tab's "All entities over
  time (stacked)" and the Coast/Barista expanders' stacked charts can now hide the pension stack
  (display-only; group colors stay stable, all-zero groups drop out). Matches the toggle already on
  the Predictions chart.

## 1.28.1

- **Coast/Barista projection expanders now include the exact Projections-style
  "All entities over time (stacked)" chart** (per-group stacked bars) for the scenario, side by side
  with the net-worth-vs-baseline comparison line.

## 1.28.0

- **Draggable spending categories** — every category row has a ⠿ handle: drag to **reorder** within
  the list (drops after the target when dragging down, before when dragging up), or **drop onto an
  “Edit list” chip to move the category to that list** (previously impossible without retyping).
  ↑/↓ arrow buttons cover touch screens, where HTML5 drag-and-drop doesn't fire.
- **Withdrawal order: draggable + only relevant types** — the list gets the same ⠿ drag handles
  (arrows stay), and **account types with no “Count in FIRE” account are hidden** (e.g. an
  un-ticked money market), listed in a small "Hidden" note instead. Hidden types keep their stored
  position — they reappear in place if an account becomes eligible again — and the arrows/drag
  correctly skip over them.

## 1.27.0

- **Coast & Barista projection expanders** — each panel on the FIRE tab gains a **📈 Show projection**
  button that unfolds a full Projections-style view of the scenario (collapsed by default so it takes
  no space): an **age slider** (defaults to the computed earliest age), a **baseline-vs-scenario
  net-worth chart**, a survival/final-net-worth summary, and a **year-by-year table** (year, exact
  age, phase — including a "coast" phase — income, spend, withdrawals, per-group balances, total,
  liquid). Everything recomputes live as you drag the age.
- **Predictions chart** — new **"Include pension"** toggle (exclude pension balances from both the
  predicted and actual lines, display-only) and **denser horizontal gridlines** (10 ticks) so values
  are readable off the axis. Baselines saved from now on remember each account's type.

## 1.26.1

- **Spending total follows the Edit-list chips** — the line under the categories table now sums the
  list you're viewing ("Total of list “Lean”: …") instead of always showing the active list, with a
  hint when the viewed list isn't the active one (the doughnut and projections still use the active
  list; the 🏠 mortgage all-in suffix shows only for the active list).
- **Vest editor marks post-retirement events** — vests dated in/after your retirement year were
  already excluded from the projection (employment ends), but were labeled "future vest"; they now
  show "after retirement — not counted ✗".

## 1.26.0

- **Monte Carlo moved into the 🔥 FIRE tab** (own nav entry removed) — all risk analysis now lives
  with the rest of the FIRE maths.
- **Mortgage payment shows up in Spending** — a read-only 🏠 row in the categories table, a slice in
  the mix doughnut, and an "all-in" monthly total; opt-out toggle (display only — the cashflow always
  pays the mortgage).
- **Mortgage tab works as a pure what-if simulator** — new **"Include in my plan"** toggle: unticked,
  nothing touches net worth/income/spending/survival, while all simulator outputs still render. New
  **deal-economics cards**: total repayment (principal + interest), interest as % of principal, rent
  collected until payoff, and **net cost after rent**. The value/debt/equity and rent-vs-payments
  charts are computed from the tab's own simulation, so they work in both modes.
- **What-if supports properties** — plan properties appear as sell-side holdings (growth = appreciation
  + rent yield), and a custom **🏠 property** source/target models rent yield, purchase costs
  (מס רכישה + fees, shown as an up-front deduction in the result), and sale tax on the gain (מס שבח).

## 1.25.0

- **🎲 New Monte Carlo tab** — sequence-of-returns risk analysis: N randomized runs of the full plan
  (one return shock per account type per year, volatility editable per type), reporting the
  **success rate**, a **net-worth percentile fan chart** (p10–p90), the **final-net-worth
  distribution**, the typical depletion age of failing paths, and the **safe retirement age at your
  target confidence** (with one-click apply). Zero volatility reproduces the deterministic
  projection exactly.
- **🏠 Mortgage tab is now a maslulim simulator** — one row per Israeli track: קל"צ, קבועה צמודה,
  פריים, משתנה כל 5 (linked/unlinked), each with **Spitzer or קרן שווה** amortization; a **rate
  scenario** panel (prime drift over N years, step per 5-yr reset) drives a **monthly-payment-over-
  time chart** per track and in total; per-track **peak payment** and total interest; and a mix
  summary that checks the **Bank-of-Israel composition rule** (≥⅓ fixed, prime ≤⅔). Existing loans
  migrate (CPI-linked → קבועה צמודה).
- **RSU schedule is now fully either/or** — a grant with a dated 📅 schedule derives its
  **currently-vested shares from past-dated events** (the Vested sh. cell becomes computed and
  greyed out alongside Sh./yr and the vest window), and every schedule edit updates the vested
  count, totals, and charts **live while typing** — no reload needed.

## 1.24.0

- **🏠 New Mortgage & Real Estate tab** — model properties (value, appreciation, rent) and mortgages
  (remaining principal, rate, years left, CPI-linked; one row per track for mixed Israeli loans).
  Monthly Spitzer amortization with computed payment / total interest / payoff year, value-vs-debt-
  vs-equity and rent-vs-payments charts. Fully integrated into the plan: equity counts in net worth
  (never as liquid/FIRE money), rent adds to income, payments to outgoings — Dashboard, Projections,
  CSV, and survival checks all include it.
- **🇮🇱 Bituach Leumi old-age pension built-in** — opt-in on the Pension tab (default ₪1,838/mo
  today's ₪ from age 70, CPI-linked, untaxed); flows into retirement income everywhere.
- **🏖️/☕ Coast & Barista FIRE on the FIRE tab** — earliest age to stop saving entirely (and still
  retire on schedule), and earliest age to drop to part-time given a configurable net income until a
  given age.
- **Bug fixes**
  - Pension annuity tax is now computed once on the **combined** annuity — multiple pension pots no
    longer each claim a full entitling-pension exemption.
  - Step-changes: the **List selector is always clickable** — picking a list switches the step to
    "Use list" mode automatically (previously it rendered disabled).
  - Grants: when a grant has a dated 📅 schedule, the now-ignored **Sh./yr and vest-window cells are
    greyed out** ("— 📅") so the either/or is obvious; *Vested sh.* (shares you already hold) still applies.
  - Pie-chart legends no longer clip long labels (ellipsized to fit; compact rows for many slices).
  - FIRE tab / Dashboard earliest-age searches and the sensitivity chart are **debounced** — sliders
    stay responsive.
  - The Tracker's "current month" now respects the as-of date override.
  - Cloud-sync config failures (offline/local) no longer spam the console; added a favicon.
  - Removed the dead `useCategoriesInRetirement` field.
- **UI**
  - **₪ Real / Nominal toggle in the header** — flip the whole app between today's ₪ and nominal.
  - Compact header on narrow screens (secondary metrics hide under 700px).
  - Number inputs show a thousands-separated tooltip for values ≥ 1,000.
  - Dashboard gains a **Real-estate equity** card when property is modeled; the vest-count button
    updates live while editing a schedule.

## 1.23.0

- **Accurate dates & ages everywhere** — every projection row now carries its **calendar year**, and
  the UI pairs it with your **exact age in years + months** from your birth date ("2033 · 32y 4m")
  instead of the old rounded "2033 · age 32". Milestones (retirement, pension access, depletion,
  earliest-retirement) show "2041 (age 45y 3m)". Charts' x-axes are calendar years.
- **Header overhaul** — the tagline is gone (plan name stays); the header now shows net worth,
  **retirement year + exact age**, **net worth at retirement**, and **time to retirement (y+m)**.
- **Dashboard** — new metric card for **Liquid (excl. pension) at retirement**, plus a new
  **Allocation at retirement** pie next to the current-allocation one.
- **RSU vesting schedules** — each grant can now carry explicit **dated vest events** (date + share
  count, several per grant with different amounts). Dated vests replace the flat "shares/yr" model
  for that grant, price each vest at the grant's growth compounded to its date, and stop at
  retirement. Edit via the new 📅 Schedule column on the Income page.
- **Multiple spending lists** — categories now live in named lists ("Default", "With kids", "Lean"…).
  Toggle the **active list** (drives projections & tracker), duplicate/rename/delete lists, and use a
  **step-change in "Use list" mode** to switch the plan to a different list from a given age.
- **Tracker: per-month exclusions** — skip a category in one specific month/year (🚫 skip) without
  removing it from the budget; totals, tiles, and charts respect the exclusion. The tracker budgets
  against the active spending list.
- **Predictions rebuilt around calendar years** — boxes are per **calendar year** (no age labels),
  you can **add past years and type actuals manually** (per account, editable in the detail table),
  and the baseline/record flow is explained on-page ("Save a baseline → record actuals → compare").
- **Dark-mode fix** — the highlighted retirement/depletion rows in the year-by-year table were
  unreadable in dark mode.
- **Pension model corrected against current Israeli law** (2026 figures):
  - The annuity tax exemption now follows the **actual statutory schedule** — 52% ≤2024, 57% 2025,
    **57.5% 2026, 62.5% 2027, 67% from 2028** (the old "67% from 2025" plan was rescheduled). Auto by
    default, manual override available.
  - The exemption **only applies from age 67** (גיל הזכאות / קיבוע זכויות): an annuity drawn at 60 is
    modeled as fully taxable until 67, then the exemption kicks in — the Pension page shows net both
    at access and from 67.
  - **Lump-sum mode now enforces the minimum-annuity rule** (קצבה מזערית ₪5,306/mo, 2026): the pot
    needed to secure it is annuitized; only the excess is withdrawn, tax-free up to the exempt-capital
    ceiling (exemption% × ceiling × 180 months, from age 67) and at marginal rates beyond.
  - Pension access age minimum raised to the legal **60**; coefficient guidance updated (~186–200 at
    67, higher at 60); default balance fee aligned with the state-selected default funds (0.22%/yr).
  - Payroll defaults refreshed to 2026: employee NI+health **4.27% / 12.17%**, threshold ₪7,703/mo,
    ceiling ₪51,910/mo (auto-migrated only if you never changed them), plus a hint about the
    comprehensive-fund deposit cap (₪5,645/mo ≈ salary ₪27,538/mo).

## 1.22.4

- **Live stock prices are now keyless** — removed the Finnhub API-key path (and the key input). Quotes
  come from Yahoo Finance through a public CORS proxy; no sign-up or key required.
- **Projections** — moved "Income & withdrawals by phase" up, directly below the stacked all-entities chart.
- **Equity grants** — each grant gets a **“ret age”** checkbox that ties its *vest-until* to your
  retirement age; toggling the retirement age anywhere updates the grant's vesting (and every downstream
  number) automatically.

## 1.22.3

- **"FIRE age" renamed to "Retirement age"** across the UI (the FIRE tab and FIRE target keep their name).
- **Shared Retirement-age control** — the same value is now editable on the Dashboard, Market &
  Assumptions, **and Projections** pages; change it anywhere and the whole plan updates.
- **🔎 Find earliest retirement age** button on the Dashboard, Market & Assumptions, and Projections
  pages — computes the earliest survivable retirement age (from your real spending) and applies it in one click.
- **More dashboard stats** — added metric cards for years to retirement, current savings rate, net worth
  at retirement, and the withdrawal rate you'd need at retirement.

## 1.22.0

- **Theoretical FIRE target confined to the 🔥 FIRE tab** — the `fixed spend ÷ SWR` portfolio target (and
  the 4/3.5/3% variants and the returns-sensitivity chart) now appear **only** on the FIRE tab. The
  dashboard's old "FIRE target coverage" is replaced by a **Retirement readiness** panel driven by your
  real projected spending (non-pension assets at FIRE age, modeled retirement spend, years covered, and
  whether the plan survives), and the header's "FIRE target" metric was removed.
- **Dedicated 🔥 FIRE tab** — the theoretical FIRE maths (fixed monthly spend, safe withdrawal rate,
  portfolio target at SWR / 4% / 3.5% / 3%, coverage, and earliest-FIRE age) moved off the Spending and
  Market pages into their own tab. **Projections now use your real Spending categories & step-changes by
  default**; a checkbox on the FIRE tab opts into using the fixed FIRE spend for the retirement phase.
- **Income & withdrawals by phase** moved from Predictions to the **Projections** tab.
- **Withdrawal order** now skips accounts you un-tick from **“Count in FIRE”** — that money is never
  drawn down in retirement.
- **“Spending used by age”** preview now shows contiguous **age ranges** per rule, so a single step (which
  persists forward) no longer looks like a step at every later checkpoint age.

## 1.21.1

- **Per-holding gain vs buy value %** on taxable/brokerage accounts — capital-gains tax now applies to
  the gain portion only (cost basis is derived from the gain%). A card hint shows the implied buy value
  and taxable gain.
- **Configurable retirement withdrawal order** — reorder which account types are drained first to cover
  a spending shortfall, on the Market & Assumptions page.
- **Brokerage pie charts** on the Accounts page: a brokerage-accounts breakdown and a cost-basis-vs-gains split.
- **Tracker redesign** (Predictions-style): click a **month tile** to load and log that month's recurring
  spending, and log **one-off / annual** costs once per **year** in a separate year-tile section (no
  longer duplicated inside every month). Live-updating variance/subtotals, per-entry notes, and monthly
  and yearly budget-vs-actual charts.
- **Header decluttered** — removed the Save/Load buttons (use the Save / Load page) and made the banner
  compact on mobile.
- **Google sign-in** no longer gets stuck on an old account — sign-out revokes the grant and disables
  auto-select, so the account chooser reappears.

## 1.x

A standalone, offline personal-finance & FIRE planner for Israel. Highlights:

- **Accounts** — cash, money market, taxable brokerage, Keren Hishtalmut, pension, and equity
  grants, in ILS or USD; per-account returns, contributions, access age, notes, management fees
  (deposit + balance for pension; balance for study funds), and a per-holding gain-vs-buy-value % so
  capital-gains tax applies to gains only. A configurable withdrawal order controls drawdown priority.
- **Income** — gross-salary mode computes net take-home and infers pension & Keren Hishtalmut deposits
  via Israeli payroll rules (income tax with credit points, National Insurance + health, taxable
  imputations), or enter net directly. Editable contribution rates (employee/employer/severance).
- **Equity grants** — zero, one, or many RSU/option grants, each with its own price, growth, vesting
  window, basis, and Section-102 tax treatment. Optional live price fetch.
- **Spending** — categories (monthly or yearly) with growth and age windows, life-stage step changes,
  a total, and a "which rule decides spend at each age" preview.
- **Pension (Israel)** — monthly קצבה = pot ÷ conversion coefficient, with the entitling-pension tax
  exemption, bracketed tax, CPI-linking, and a lump/drawdown alternative.
- **Projections** — year-by-year balances to the end age, aggregated by account group, with a
  month-prorated current year, real/nominal toggle, and CSV export.
- **Predictions** — save a baseline and compare recorded yearly actuals vs prediction, per account.
- **Tracker** — log actual spend vs budget with a **month/year tile picker** (like Predictions): click a
  month to log recurring spending and a year to log one-off/annual costs; live-updating variance,
  subtotals, and per-entry notes.
- **What-if / Switch** — model selling a holding and reinvesting the net into another (custom holdings
  supported), with tax-aware keep-vs-switch analysis.
- **Dashboard** — net worth to end age, allocation, FIRE target coverage, earliest-FIRE age, pension
  annuity estimate.
- **Extras** — dark mode, age from date of birth (with optional network/manual as-of date), optional
  live USD/ILS and stock-price fetch, and JSON save/load (your data stays in your browser and in files
  you export).

> Educational model only — not financial, tax, or investment advice.
