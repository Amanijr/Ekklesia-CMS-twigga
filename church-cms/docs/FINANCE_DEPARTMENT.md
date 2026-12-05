# Full Financial Department — delivery notes

Phased extend of the Stage-4 ledger (not a rebuild). Money stays integer minor units + currency; RLS via `app.church_id`.

| Phase | Focus | Key artifacts |
|---|---|---|
| 1 Makeup | Categories, financial accounts, settings, posted overview | `0034`, `/finance-categories`, `/financial-accounts`, `/finance/overview` |
| 2 Income | recorded→verified→posted; tithe privacy | `0035`, `/offerings/{id}/verify\|reject`, member gifts |
| 3 Expenditure | Approve ≠ pay | `0036`, `/expenses/{id}/pay`, `disbursements:pay` |
| 4 Partnerships | Silent ministry partnerships; verify→journal + due allocation | `0037`/`0040`, `/partnerships/*`, aggregates ≥N |
| 4b Giving queries | Member correction queue (no silent gift edits) | `/finance/giving-queries`, member `/giving` |
| 5 Budgets + transfers | Budget approve; FA cashbook transfers | `0038`, `/budgets/{id}/submit`, `/account-transfers` |
| 6 Reconciliation | Statement vs cleared lines | `0039`, `/account-reconciliations` |
| 7 Reporting | Finance CSV pack | `POST /exports` kinds: finance (+ expenses/journals/pledges/trial_balance) |
| 8 Hardening | SoD templates, privacy tests, DB smoke | `pnpm db:smoke:finance-department` |
| 9 Giving member | Private notes, statements, query queue, partnership exports | `pnpm db:smoke:giving-member` |
| 9 Approval caps (FIN-CFG-08) | Optional expense/budget auto-approve thresholds | `thresholds.expenseAutoApproveMaxMinor` / `budgetAutoApproveMaxMinor`; `/finance/approval-caps`; Settings → Approvals |

## Invariants (must hold)

1. Posted journals balance; reverse via compensating entry only.  
2. Expense: requester ≠ approver; payer ≠ approver. Under-threshold auto-approve still requires a separate `disbursements:pay` step.  
3. Offerings: FO writes; CFS verifies; `person_id` redacted unless `people:read_restricted`.  
4. Transfers and recon require dedicated write perms; recon completes only when difference = 0.  
5. Export offerings never include `person_id` (only `attributed` flag).

## Ops

```bash
pnpm db:migrate          # through 0040 (giving member foundation)
pnpm db:smoke:rematrix   # APPLY_REMATRIX=1 when seeding new perms
pnpm db:smoke:finance-department
pnpm db:smoke:giving-member
pnpm test                # includes SoD + offering privacy + giving privacy + recon math
```
