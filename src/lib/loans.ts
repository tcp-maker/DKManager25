import type { EconomyState, LoanBalance } from '../types/economy';

export const LOAN_MINIMUM_WEEKS = 20;
export const LOAN_MINIMUM_PRINCIPAL_RATE = 1 / LOAN_MINIMUM_WEEKS;

const positiveInteger = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0;

/** Legacy saves have only total debt. Treat the outstanding principal as a new amortization base. */
export const normalizeLoanBalances = (debt: number, raw: unknown): LoanBalance[] => {
  if (!positiveInteger(debt)) return [];
  if (Array.isArray(raw)) {
    const ids = new Set<string>();
    const valid: LoanBalance[] = [];
    for (const entry of raw) {
      if (!entry || typeof entry !== 'object') continue;
      const { id, principal, remaining } = entry as Partial<LoanBalance>;
      if (typeof id !== 'string' || !id || ids.has(id) || !positiveInteger(principal)
        || !positiveInteger(remaining) || remaining > principal) continue;
      ids.add(id);
      valid.push({ id, principal, remaining });
    }
    if (valid.reduce((sum, loan) => sum + loan.remaining, 0) === debt) return valid;
  }
  return [{ id: 'legacy-debt', principal: debt, remaining: debt }];
};

/** Round upward in whole kroner so a single loan is repaid in at most 20 minimum payments. */
export const getMinimumLoanPayment = (loan: LoanBalance) =>
  Math.min(loan.remaining, Math.ceil(loan.principal / LOAN_MINIMUM_WEEKS));

export const getRepaymentPlan = (economy: Pick<EconomyState, 'debt' | 'loanBalances' | 'preferredWeeklyRepayment'>) => {
  const loans = normalizeLoanBalances(economy.debt, economy.loanBalances);
  const minimum = loans.reduce((sum, loan) => sum + getMinimumLoanPayment(loan), 0);
  const requested = positiveInteger(economy.preferredWeeklyRepayment) ? economy.preferredWeeklyRepayment : minimum;
  const amount = Math.min(economy.debt, Math.max(minimum, requested));
  return { loans, minimum, amount, max: economy.debt,
    remainingAtMinimum: loans.reduce((weeks, loan) => Math.max(weeks, Math.ceil(loan.remaining / getMinimumLoanPayment(loan))), 0) };
};

/** Every loan gets its fixed minimum first. Additional principal goes to the oldest active loan first. */
export const applyLoanRepayment = (economy: Pick<EconomyState, 'debt' | 'loanBalances' | 'preferredWeeklyRepayment'>) => {
  const { loans, minimum, amount } = getRepaymentPlan(economy);
  let extra = amount - minimum;
  const nextLoans = loans.map(loan => {
    const afterMinimum = loan.remaining - getMinimumLoanPayment(loan);
    const additional = Math.min(afterMinimum, extra);
    extra -= additional;
    return { ...loan, remaining: afterMinimum - additional };
  }).filter(loan => loan.remaining > 0);
  const debt = nextLoans.reduce((sum, loan) => sum + loan.remaining, 0);
  return { amount, debt, loanBalances: nextLoans,
    preferredWeeklyRepayment: debt > 0 ? economy.preferredWeeklyRepayment : null };
};
