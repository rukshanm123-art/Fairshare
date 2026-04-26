/**
 * Fraud & Mistake Detection Service
 * Runs heuristic checks on incoming expenses to catch errors before they persist.
 */

// Severity levels
const SEVERITY = {
  INFO: 'info',
  WARNING: 'warning',
  ERROR: 'error',
};

// ── detectDuplicates ──────────────────────────────────────────────────────────
/**
 * Flag when the same description + amount appears within 24 hours.
 *
 * @param {{ description: string, amount: number, date?: Date }} expense
 * @param {Array<{ description: string, amount: number, date: Date }>} recentExpenses
 * @returns {{ isDuplicate: boolean, duplicateOf?: object, message?: string }}
 */
export function detectDuplicates(expense, recentExpenses) {
  const WINDOW_MS = 24 * 60 * 60 * 1000; // 24 hours
  const expenseDate = expense.date ? new Date(expense.date) : new Date();

  const normalize = (str) => str.toLowerCase().trim().replace(/\s+/g, ' ');

  const duplicate = recentExpenses.find((recent) => {
    const recentDate = new Date(recent.date);
    const withinWindow = Math.abs(expenseDate - recentDate) <= WINDOW_MS;
    const sameAmount = Math.abs(recent.amount - expense.amount) < 0.01;
    const sameDesc = normalize(recent.description) === normalize(expense.description);
    return withinWindow && sameAmount && sameDesc;
  });

  if (duplicate) {
    return {
      isDuplicate: true,
      duplicateOf: duplicate,
      message: `This looks like a duplicate of "${duplicate.description}" ($${duplicate.amount}) added recently.`,
    };
  }

  return { isDuplicate: false };
}

// ── detectOutlier ─────────────────────────────────────────────────────────────
/**
 * Flag when an expense amount is more than 3 standard deviations above the mean.
 *
 * @param {{ amount: number }} expense
 * @param {Array<{ amount: number }>} groupExpenses   historical expenses in the group
 * @returns {{ isOutlier: boolean, zScore?: number, mean?: number, stdDev?: number, message?: string }}
 */
export function detectOutlier(expense, groupExpenses) {
  if (groupExpenses.length < 5) {
    // Not enough data to establish a baseline
    return { isOutlier: false };
  }

  const amounts = groupExpenses.map((e) => e.amount);
  const mean = amounts.reduce((s, a) => s + a, 0) / amounts.length;

  const variance =
    amounts.reduce((s, a) => s + Math.pow(a - mean, 2), 0) / amounts.length;
  const stdDev = Math.sqrt(variance);

  if (stdDev < 0.01) return { isOutlier: false }; // all amounts identical

  const zScore = (expense.amount - mean) / stdDev;
  const roundedZ = Math.round(zScore * 100) / 100;

  if (zScore > 3) {
    return {
      isOutlier: true,
      zScore: roundedZ,
      mean: Math.round(mean * 100) / 100,
      stdDev: Math.round(stdDev * 100) / 100,
      message: `Amount $${expense.amount} is unusually high (${roundedZ}× std dev above group average of $${Math.round(mean * 100) / 100}).`,
    };
  }

  return { isOutlier: false, zScore: roundedZ };
}

// ── detectUnusualPayer ────────────────────────────────────────────────────────
/**
 * Flag when a person who rarely pays suddenly pays a large amount.
 *
 * Heuristic: if the payer has < 10% of historical payment count AND
 * the amount is > 2× the payer's usual average, it is flagged.
 *
 * @param {{ paidById: string, amount: number }} expense
 * @param {Array<{ paidById: string, amount: number }>} history  all past expenses
 * @returns {{ isUnusual: boolean, payerStats?: object, message?: string }}
 */
export function detectUnusualPayer(expense, history) {
  if (history.length < 10) return { isUnusual: false }; // insufficient baseline

  const { paidById, amount } = expense;

  // Payment counts and totals per user
  const payerMap = new Map();
  for (const h of history) {
    if (!payerMap.has(h.paidById)) payerMap.set(h.paidById, { count: 0, total: 0 });
    const p = payerMap.get(h.paidById);
    p.count += 1;
    p.total += h.amount;
  }

  const totalPayments = history.length;
  const payerStats = payerMap.get(paidById) ?? { count: 0, total: 0 };
  const payerShare = payerStats.count / totalPayments;
  const payerAvg = payerStats.count > 0 ? payerStats.total / payerStats.count : 0;

  const rarelyPays = payerShare < 0.1;
  const bigAmount = payerAvg > 0 && amount > payerAvg * 2;
  const neverPaid = payerStats.count === 0;

  if (neverPaid && amount > 50) {
    return {
      isUnusual: true,
      payerStats: { ...payerStats, sharePercent: 0 },
      message: `This person has never paid before but is now paying $${amount}. Please verify.`,
    };
  }

  if (rarelyPays && bigAmount) {
    return {
      isUnusual: true,
      payerStats: {
        ...payerStats,
        sharePercent: Math.round(payerShare * 100),
        avgAmount: Math.round(payerAvg * 100) / 100,
      },
      message: `This person usually pays $${Math.round(payerAvg * 100) / 100} on average but is paying $${amount}. Please verify.`,
    };
  }

  return { isUnusual: false, payerStats: { ...payerStats, sharePercent: Math.round(payerShare * 100) } };
}

// ── detectRoundingIssue ───────────────────────────────────────────────────────
/**
 * Ensure that the sum of all splits equals the total expense amount.
 * Flags discrepancies > $0.02 (allowing for intentional rounding).
 *
 * @param {{ amount: number }} expense
 * @param {Array<{ amount: number }>} splits
 * @returns {{ hasIssue: boolean, diff?: number, message?: string }}
 */
export function detectRoundingIssue(expense, splits) {
  if (!splits || splits.length === 0) return { hasIssue: false };

  const splitTotal = splits.reduce((s, split) => s + split.amount, 0);
  const diff = Math.abs(expense.amount - splitTotal);

  if (diff > 0.02) {
    return {
      hasIssue: true,
      diff: Math.round(diff * 100) / 100,
      splitTotal: Math.round(splitTotal * 100) / 100,
      message: `Split amounts ($${Math.round(splitTotal * 100) / 100}) don't match total ($${expense.amount}). Difference: $${Math.round(diff * 100) / 100}.`,
    };
  }

  return { hasIssue: false, diff: Math.round(diff * 100) / 100 };
}

// ── runAllChecks ──────────────────────────────────────────────────────────────
/**
 * Run all fraud/mistake checks and return an array of warnings.
 *
 * @param {object} expense           the expense being added/updated
 * @param {{
 *   recentExpenses:  Array,
 *   groupExpenses:   Array,
 *   paymentHistory:  Array,
 *   splits:          Array
 * }} context
 * @returns {Array<{
 *   type: string,
 *   severity: 'info'|'warning'|'error',
 *   message: string,
 *   data: object
 * }>}
 */
export function runAllChecks(expense, context = {}) {
  const {
    recentExpenses = [],
    groupExpenses = [],
    paymentHistory = [],
    splits = [],
  } = context;

  const warnings = [];

  // 1. Duplicate check
  const dupResult = detectDuplicates(expense, recentExpenses);
  if (dupResult.isDuplicate) {
    warnings.push({
      type: 'duplicate',
      severity: SEVERITY.WARNING,
      message: dupResult.message,
      data: { duplicateOf: dupResult.duplicateOf },
    });
  }

  // 2. Outlier check
  const outlierResult = detectOutlier(expense, groupExpenses);
  if (outlierResult.isOutlier) {
    warnings.push({
      type: 'outlier',
      severity: SEVERITY.WARNING,
      message: outlierResult.message,
      data: { zScore: outlierResult.zScore, mean: outlierResult.mean, stdDev: outlierResult.stdDev },
    });
  }

  // 3. Unusual payer check
  const unusualResult = detectUnusualPayer(expense, paymentHistory);
  if (unusualResult.isUnusual) {
    warnings.push({
      type: 'unusual_payer',
      severity: SEVERITY.WARNING,
      message: unusualResult.message,
      data: { payerStats: unusualResult.payerStats },
    });
  }

  // 4. Rounding / split-sum check
  const roundingResult = detectRoundingIssue(expense, splits);
  if (roundingResult.hasIssue) {
    warnings.push({
      type: 'rounding',
      severity: SEVERITY.ERROR,
      message: roundingResult.message,
      data: { diff: roundingResult.diff, splitTotal: roundingResult.splitTotal },
    });
  }

  // 5. Negative amount
  if (expense.amount <= 0) {
    warnings.push({
      type: 'invalid_amount',
      severity: SEVERITY.ERROR,
      message: 'Expense amount must be greater than zero.',
      data: { amount: expense.amount },
    });
  }

  // 6. Future date warning
  const expenseDate = expense.date ? new Date(expense.date) : null;
  if (expenseDate && expenseDate > new Date()) {
    warnings.push({
      type: 'future_date',
      severity: SEVERITY.INFO,
      message: `Expense is dated in the future (${expenseDate.toDateString()}). Was this intentional?`,
      data: { date: expenseDate },
    });
  }

  return warnings;
}
