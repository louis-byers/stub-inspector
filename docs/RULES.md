# Paystub Checker: rules

Status: Phase 0 draft. **Contract rules are not settled.** Anything that depends on an owner answer is marked with its question number from [section 9](#9-questions-for-the-owner), for example (Q4). The engine won't show a dollar figure that depends on an unanswered question.

This tool flags inconsistencies and asks for a review. It doesn't decide what anyone is legally owed. The legal summaries below are for designing checks and are not legal advice.

All example figures are invented.

## 1. Notation

| Symbol | Meaning |
| --- | --- |
| `r`, `h`, `a`, `y` | A line's printed rate, hours, current amount and YTD amount |
| `B(d)` | The confirmed base rate on date `d` |
| `p(c)` | The percentage for differential code `c`, from the rule profile |
| `E` | The expected rate for a line |
| `cents(x)` | `x` rounded to the nearest cent, halves away from zero |
| `u` | Half of the last decimal place printed in the rate (0.0005 for three decimals) |

**Sign convention:** a positive impact means the line was underpaid. A negative impact means it was overpaid.

**Tolerance.** The proposal suggests one cent per line. That alone would raise false alarms, because the stub prints a rounded rate: at three decimals, 80 hours can legitimately differ by four cents. Proposed instead (Q16):

```
tolerance(line) = $0.01 + u × h
```

**Confirming the base rate.** The tool lists every distinct rate found on base-rate lines, with the hours paid at each. If there is only one, it is offered as the default. If there are several, none is preselected, because the most common rate may be the wrong one. No check that needs `B` runs until the user confirms it.

## 2. Line categories

The browser assigns every line a category. Codes it doesn't recognise are shown to the user to classify.

| Category | Examples | Checks applied |
| --- | --- | --- |
| `BASE_RATE` | Regular, Orientation, Inservice, meal break | 1, 3, 6, 7 |
| `PAID_LEAVE` | Protected sick leave, PTO | 1 (against the leave rate, Q5), 3, 6, 7 |
| `PERCENT_DIFFERENTIAL` | Per diem, BSN | 2, 3, 5, 6, 7 |
| `FLAT_DIFFERENTIAL` | Certification, evening, night, weekend (Q6) | 3, 5, 6, 7 |
| `OVERTIME_TYPE` | Excess of shift, call-back in overtime, premium pay overtime | 4, 6, 7 |
| `LUMP_SUM` | Education, extra-shift compensation, standby (Q12) | 7, 8 |
| `UNPAID` | Unpaid time off, low census | Hours only |
| `CORRECTION` | Retroactive pay, adjustments, reversals | 9 |
| `RECOVERY` | Deduction that recovers an overpayment | 9 |
| `UNKNOWN` | Anything else | 6, 7, 8; the user is asked to classify it |

## 3. Check catalogue

### Check 1: base rate inconsistency

Applies to `BASE_RATE` lines, and to `PAID_LEAVE` lines once Q5 is answered.

```
E = B(d)
discrepancy if |cents(E × h) − cents(r × h)| > tolerance
impact = cents(E × h) − cents(r × h)
```

- If the base rate changed during the period, the line may match the rate on either side of the date. The stub doesn't show which hours fell on which side, so any remaining doubt is "needs review" with no dollar figure.
- If the stub omits `r` but shows `h` and `a`, use `r = a ÷ h` and `impact = cents(E × h) − a`.
- **Small drift.** If printed hours are rounded to two decimals and payroll calculates from exact minutes, the printed rate can wobble slightly. A difference of no more than `0.005 × E` on a line is labelled "small drift, possibly hours rounding" and has no dollar figure (Q16).

*Example: base $40.00, 10 hours paid at $38.00. Expected $400.00, paid $380.00, impact $20.00.*

### Check 2: derived differential error

Applies to `PERCENT_DIFFERENTIAL` lines.

```
E = p(c) × B(d)
impact = cents(E × h) − cents(r × h)
```

If `r` matches `p(c)` times another base rate seen on the stub, the explanation says the line follows the other base rate. This groups findings by cause and doesn't change the amount. The percentage and what it applies to are owner questions (Q3, Q4).

### Check 3: mid-period rate split

```
finding if one code has two or more distinct rates (beyond tolerance) in a period
        and no confirmed effective date falls inside that period
```

Never has a dollar figure. Any money is already counted by check 1 or 2 on the individual lines.

### Check 4: premium / overtime rate error

See [section 5](#5-overtime). "Needs review" with no dollar figure until Q7 to Q11 are answered.

### Check 5: differential hours coverage

```
H_worked = sum of h over the profile's worked-hour codes
H_diff   = sum of h over lines with differential code c
finding if |H_worked − H_diff| > 0.01 hours
```

Runs only for differentials the profile marks as applying to all worked hours (Q6). Always "needs review".

### Check 6: line arithmetic

```
finding if |cents(r × h) − a| > tolerance
impact = cents(r × h) − a
```

A line with an amount but no hours or no rate is `UNVERIFIABLE`, not wrong.

**No double counting.** Checks 1 and 2 compare expected rate with printed rate, and check 6 compares printed rate with the amount paid. Together they add up to exactly `cents(E × h) − a`.

### Check 7: YTD continuity

For each pay code across consecutive stubs, where one period starts the day after the previous one ends:

```
finding if y(previous) + sum of a(current lines for the code) ≠ y(current)
```

- Split lines for one code are added together first.
- YTD resets with the first pay date of a new year. The tool doesn't collect pay dates, so for periods ending from December 15 to January 20 it also accepts `y(current) = a(current)`.
- If stubs are missing between two periods, the check is skipped and the gap is shown.
- A YTD increase larger than the current amount is reported as "money may have been paid outside these stubs".

### Check 8: totals

```
finding if sum of current earnings amounts ≠ gross
finding if gross − total deductions ≠ net
```

Both allow one cent. Always "needs review", since the cause can't be known (Q17).

### Check 9: payroll corrections

See the next section.

### Which checks produce dollars

| Check | Dollar figure |
| --- | --- |
| 1 Base rate, 2 differentials, 6 arithmetic | Yes |
| 9 Corrections | Yes, for matched corrections and excess recoveries |
| 4 Overtime | Only after owner answers **and** with enough shift detail |
| 3, 5, 7, 8 | Never |

## 4. Payroll corrections and netting

### Matching

Corrections are processed in date order. For each one, the engine looks for earlier findings that still have a balance.

1. **Reversal.** A negative line that exactly cancels an earlier line with the same code is paired with it.
2. **Code family.** A general retro line can cover base-rate and differential findings. A retro overtime or premium line can cover only overtime-type findings (Q14).
3. **Amount or rate.** Among consecutive earlier periods, a candidate qualifies if either:
   - the correction equals the sum of outstanding balances, within the summed tolerances; or
   - the line shows hours and a rate, the rate equals the gap `E − r`, and the hours equal the hours affected.
4. **Exactly one candidate:** matched automatically, with the reasoning shown.
5. **None, or more than one:** marked "unmatched". The tool may suggest a partial match, but the user decides.

*Example: findings of $20.00 and $30.00 in two consecutive periods, then a retro line of $50.00. Only one combination fits, so it is matched. A retro line of $35.00 fits neither, so it is unmatched.*

Corrections paid outside the uploaded stubs are added as cards and go through the same steps.

### Totals

```
grossShortfall        = sum of positive impacts
correctionsReceived   = sum of corrections matched to shortfalls
overpaymentsFound     = sum of |negative impacts|
overpaymentsRecovered = recoveries matched to those overpayments, up to each overpayment's size
excessRecovered       = recoveries beyond the overpayment they were matched to

netOutstanding = grossShortfall + excessRecovered − correctionsReceived
                 − (overpaymentsFound − overpaymentsRecovered)
```

- If `netOutstanding` is negative, the tool says the stubs show a net overpayment. It isn't hidden or rounded up to zero.
- Dismissed findings are left out of every total and listed as dismissed in the workbook.
- A correction larger than its findings is capped at their balance. The rest is shown as unmatched.
- **Unmatched corrections don't change the net automatically.** Subtracting them might be wrong, and ignoring them might overstate the claim. The net is marked "provisional", and the letter can't be created until the user assigns each one or marks it as unrelated.
- A recovery is compared only with an overpayment the checks found or the user entered. If neither exists, it is "needs review".

Two sources the letter can rely on without claiming an amount:

- Oregon employers must explain in writing how earnings and deductions were calculated, including payroll code definitions, when asked: [ORS 652.610(5)](https://www.oregonlegislature.gov/bills_laws/ors/ors652.html).
- Deductions from wages, including recoveries, are limited to certain authorised kinds: ORS 652.610(3).

## 5. Overtime

### Two different tests

A line like "excess of shift" may be a **contract premium**, a **statutory overtime** payment, or both. They use different hours and different rates, so the tool keeps them apart.

| | Statutory overtime | Contract premium |
| --- | --- | --- |
| Source | Federal and Oregon law | Union contract |
| Triggered by | Hours worked in a workweek, or the 8-and-80 arrangement | Whatever the contract says, such as hours beyond the scheduled shift |
| Rate multiplied | The legal "regular rate" | The contract's own defined rate |
| Tool status | Formula known; needs weekly or daily hours | **Blocked on Q1 and Q7 to Q11** |

### Federal law

| Rule | Source |
| --- | --- |
| At least 1.5 times the regular rate after 40 hours in a workweek | [29 U.S.C. 207(a)(1)](https://www.law.cornell.edu/uscode/text/29/207) |
| Hospitals may use 8 hours a day and 80 in 14 days instead, **only under an agreement made beforehand** | 29 U.S.C. 207(j); [29 CFR 778.601](https://www.ecfr.gov/current/title-29/section-778.601) |
| The regular rate is total pay for the workweek, less listed exclusions, divided by hours worked | 29 U.S.C. 207(e); [29 CFR 778.108](https://www.ecfr.gov/current/title-29/section-778.108) and following |
| Each workweek stands alone; two weeks can't be averaged | [29 CFR 778.104](https://www.ecfr.gov/current/title-29/section-778.104) |
| Night-shift and similar differentials must be in the regular rate | [29 CFR 778.207(b)](https://www.ecfr.gov/current/title-29/section-778.207) |
| Two or more rates in a week: use the weighted average | [29 CFR 778.115](https://www.ecfr.gov/current/title-29/section-778.115) |
| Certain premiums already paid can count toward overtime due | 29 U.S.C. 207(h) |
| Cash paid in place of benefits can't be excluded under 207(e)(2) | *Flores v. City of San Gabriel*, [824 F.3d 890 (9th Cir. 2016)](https://law.justia.com/cases/federal/appellate-courts/ca9/14-56421/14-56421-2016-06-02.html). Holding taken from summaries and excerpts, not a full reading; possibly relevant to per diem differentials |

### Oregon law

| Rule | Source |
| --- | --- |
| 1.5 times the regular rate after 40 hours, using the federal regular-rate rules | [OAR 839-020-0030](https://oregon.public.law/rules/oar_839-020-0030); ORS 653.261 |
| Hospital 8-and-80 exception, with a prior agreement | [OAR 839-020-0125(2)(e)](https://oregon.public.law/rules/oar_839-020-0125) |

### Statutory formula

For one workweek, when all hours are known:

```
regularRate = (total pay for the week − excluded pay) ÷ hours worked
overtimePremiumDue = 0.5 × regularRate × overtimeHours
```

Straight time for the overtime hours is already in total pay, so only the extra half is added. `overtimeHours` is hours over 40. Under a confirmed 8-and-80 agreement, it is the greater of the hours over 8 in each day, added up, and the hours over 80 in the 14-day period. Paid leave isn't hours worked.

### Contract formula

```
E = multiplier × (B(d) + differentials the contract includes)
```

The structure is fixed; the multiplier, qualifying hours and included differentials all come from the profile.

### The contract

The owner confirmed which union contract applies. The repository calls it "Contract A"; its name and link stay in a private file. It expires in 2027, so its profile needs an end date and a successor.

| Topic | Section | What it says |
| --- | --- | --- |
| Workweek | 8.1 | Sunday to Saturday |
| Weekly threshold | 9.4.1 | 40 hours, or 8-and-80 if both sides agree |
| Excess of shift | 8.4.1, 9.4.3 | 1.5× for hours beyond the scheduled shift |
| Other 1.5× triggers | 9.4.2, 9.4.4, 9.4.5, 9.4.6 | Sixth consecutive day, consecutive weekends, call-back, holidays |
| Double time | None found | |
| Rate multiplied | 9.4 | "Regular hourly rate"; no definition found (Q10) |
| Pyramiding (stacking premiums) | 9.4 | Not allowed |
| Weekend differential | 9.10 | Not paid on 1.5× hours |
| Per diem differential | 3.6.3 | Percentage of the straight hourly rate; some nurses keep an older, higher percentage |
| Education differential | 9.12 | Percentage above the wage-table rate |
| Certification differential | 9.11 | Flat, on all compensated hours |
| PTO | 10.9.1 | Straight-time hourly rate |
| Overpayment recovery | 9.9 | Payroll deduction by agreement, up to 90 days back, with a written plan |
| Payroll code key | 9.16 | Payroll must provide one |

**Wage steps.** The contract pays by wage step, and a nurse moves up a step at the start of a pay period. So two base rates may be neighbouring steps, but a step increase doesn't explain two base rates within one period. The tool can't tell from a stub which step is right: that depends on the person's step date. The base-rate card therefore asks for it.

### What the tool shows

| What is known | Result |
| --- | --- |
| Hours and rate on the stub | Rate compared with the profile's expected rate, if the profile has one |
| Amount but no hours | Implied hours: `a ÷ E` (only if `E` is known) |
| Shift details added by the user | Hours checked by workweek, including weeks that span two stubs |
| Missing shift details or rules | "Needs review", with no dollar figure |

Workweeks that run past the uploaded stubs are marked incomplete and not checked. The workweek's start day comes from the profile (Q8).

## 6. Special cases that are not errors

| Case | Handling |
| --- | --- |
| Rate change on a confirmed effective date | Split lines either side are expected |
| Lump-sum or flat amounts | YTD and totals checks only |
| YTD shown with no current amount | Used for continuity, never flagged alone |
| Unpaid codes at $0 | Hours counted where relevant, never a shortfall |
| Paid leave | Compared with the profile's leave rate (Q5) |
| Rounding | Ignored within tolerance |
| Amount with no hours | Unverifiable, not wrong |
| YTD reset in a new year | Accepted |

## 7. Rule profiles

A profile is a versioned JSON file in `rules/`, changed only by pull request. It holds:

- its ID, the contract name and section references, and effective dates,
- each canonical code's category,
- differential percentages and what they apply to,
- the leave rate rule,
- overtime thresholds, multipliers and included differentials,
- the workweek start, and contract-wide effective dates.

It never holds an individual's base rate. Any unanswered rule is stored as `UNCONFIRMED`, and checks that need it return "needs review". An `UNCONFIRMED` value can't be read as a number; the types enforce this.

## 8. How assumptions feed the checks

Assumptions come from cards, filled in by hand or proposed by the assistant. The engine can't tell the two apart, and only accepted cards reach it.

| Assumption | Effect |
| --- | --- |
| Base rate from a date | Adds a step to `B(d)`; affects checks 1 to 4 |
| Pay code flagged | Highlights the code in findings. Never creates a finding or a dollar figure |
| Known shift (date, scheduled and worked hours, type) | Supplies hours for overtime and differential coverage |
| Outside correction | Adds a correction for matching |
| Correction assigned to a finding | Overrides automatic matching |
| Pay code classified | Sets the category of an unknown code |

- Contradictory assumptions, such as two base rates on one date, are rejected with an explanation.
- Findings that depend on an assumption say so, and the workbook lists every assumption used.
- The letter states assumptions as the user's own statements ("My records show a rate increase effective …").

## 9. Questions for the owner

**Needed before milestone 1.6 (rate checks)**

- **Q1.** *Answered 2026-12-19:* Contract A. Still to confirm before launch: do all expected users share it?
- **Q2.** *Answered 2026-12-19: yes,* percentages from the published contract may be committed. Wage tables are a separate question (Q18).
- **Q3.** *Mostly answered by sections 3.6.3 and 9.12:* each is a percentage of the base rate. Still open: does anyone keep an older, higher per diem percentage?
- **Q4.** *Answered 2026-12-19:* there is no legitimate reason for different base rates. The tool flags any two base rates in one period, and any change between periods without a confirmed effective date.
- **Q5.** PTO is paid at the straight-time hourly rate (10.9.1). Does the same apply to protected sick leave and other leave codes? Are any differentials added?
- **Q6.** Which differentials should cover all worked hours, and which only some? Do they apply to orientation, inservice and meal-break hours? Which are flat amounts?

**Needed before milestone 1.10 (overtime)**

- **Q7.** *Answered 2026-12-19:* "excess of shift" means any time beyond the scheduled shift for that day. Checking hours therefore needs scheduled and worked hours for each day.
- **Q8.** The workweek runs Sunday to Saturday (8.1). Does the 40-hour rule apply, or has an 8-and-80 arrangement been agreed?
- **Q9.** *Answered by section 9.4:* 1.5×, with no double time found.
- **Q10.** Which differentials are included in the rate being multiplied? The contract says "regular hourly rate" without defining it. Federal law requires shift differentials to be included for statutory overtime.
- **Q11.** Does the rate on an overtime-type line cover the whole hour, or only the extra premium on top of regular pay?
- **Q12.** What do amount-only lines mean, and which codes are flat amounts?

**Helpful at any point**

- **Q13.** Can you get payroll's code key? ORS 652.610(5) and section 9.16 support asking for it.
- **Q14.** Which codes are used for corrections and overpayment recoveries, and what does each retro code cover?
- **Q15.** When payroll fixes a rate, does it normally recalculate differentials and overtime too?
- **Q16.** Does payroll round hours, to what, and before or after calculating pay? Is the proposed tolerance acceptable?
- **Q17.** Does gross pay include any non-cash or employer-paid lines?
- **Q18.** *Resolved 2026-12-19:* wage tables aren't included, because no check needs them. The user confirms the base rate. Anything in a profile is visible to the public, in the repository and in the browser.
