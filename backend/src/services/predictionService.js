/**
 * Prediction Service
 * Analyzes past expense patterns to make smart suggestions.
 */

import { prisma } from '../config/database.js';

// ── analyzePaymentPatterns ────────────────────────────────────────────────────
/**
 * For a given user in a group, return which categories they tend to pay for
 * and how frequently they contribute.
 *
 * @param {string} userId
 * @param {string} groupId
 * @returns {{
 *   categoryBreakdown: Array<{category, count, totalAmount, avgAmount}>,
 *   paymentFrequency: number,   // avg days between payments
 *   preferredSplitType: string,
 *   totalPaid: number,
 *   paymentCount: number
 * }}
 */
export async function analyzePaymentPatterns(userId, groupId) {
  const expenses = await prisma.expense.findMany({
    where: { groupId, paidById: userId },
    orderBy: { date: 'asc' },
  });

  if (expenses.length === 0) {
    return {
      categoryBreakdown: [],
      paymentFrequency: null,
      preferredSplitType: 'equal',
      totalPaid: 0,
      paymentCount: 0,
    };
  }

  // Category breakdown
  const catMap = new Map();
  for (const e of expenses) {
    const cat = e.category || 'general';
    if (!catMap.has(cat)) catMap.set(cat, { count: 0, total: 0 });
    const entry = catMap.get(cat);
    entry.count += 1;
    entry.total += e.amount;
  }

  const categoryBreakdown = [...catMap.entries()]
    .map(([category, data]) => ({
      category,
      count: data.count,
      totalAmount: Math.round(data.total * 100) / 100,
      avgAmount: Math.round((data.total / data.count) * 100) / 100,
    }))
    .sort((a, b) => b.count - a.count);

  // Payment frequency (avg days between payments)
  let paymentFrequency = null;
  if (expenses.length >= 2) {
    const dates = expenses.map((e) => new Date(e.date).getTime());
    const gaps = [];
    for (let i = 1; i < dates.length; i++) {
      gaps.push((dates[i] - dates[i - 1]) / (1000 * 60 * 60 * 24));
    }
    paymentFrequency = Math.round(gaps.reduce((s, g) => s + g, 0) / gaps.length);
  }

  // Preferred split type
  const splitMap = new Map();
  for (const e of expenses) {
    const st = e.splitType || 'equal';
    splitMap.set(st, (splitMap.get(st) ?? 0) + 1);
  }
  const preferredSplitType = [...splitMap.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'equal';

  const totalPaid = Math.round(expenses.reduce((s, e) => s + e.amount, 0) * 100) / 100;

  return {
    categoryBreakdown,
    paymentFrequency,
    preferredSplitType,
    totalPaid,
    paymentCount: expenses.length,
  };
}

// ── suggestPayer ──────────────────────────────────────────────────────────────
/**
 * Suggest who is most likely to pay for a given category in the group.
 *
 * @param {string} groupId
 * @param {string} category
 * @returns {{
 *   suggestedPayerId: string,
 *   suggestedPayerName: string,
 *   confidence: number,   // 0–1
 *   reason: string
 * }}
 */
export async function suggestPayer(groupId, category) {
  const expenses = await prisma.expense.findMany({
    where: { groupId, category },
    include: { paidBy: { select: { id: true, name: true } } },
  });

  if (expenses.length === 0) {
    // Fall back to most frequent overall payer in the group
    const allExpenses = await prisma.expense.findMany({
      where: { groupId },
      include: { paidBy: { select: { id: true, name: true } } },
    });

    if (allExpenses.length === 0) {
      return { suggestedPayerId: null, suggestedPayerName: null, confidence: 0, reason: 'No expense history' };
    }

    const payerCount = new Map();
    for (const e of allExpenses) {
      payerCount.set(e.paidById, {
        count: (payerCount.get(e.paidById)?.count ?? 0) + 1,
        name: e.paidBy.name,
      });
    }
    const top = [...payerCount.entries()].sort((a, b) => b[1].count - a[1].count)[0];
    return {
      suggestedPayerId: top[0],
      suggestedPayerName: top[1].name,
      confidence: 0.4,
      reason: `${top[1].name} pays most often overall in this group`,
    };
  }

  // Count by payer for this category
  const payerCount = new Map();
  for (const e of expenses) {
    payerCount.set(e.paidById, {
      count: (payerCount.get(e.paidById)?.count ?? 0) + 1,
      name: e.paidBy.name,
    });
  }

  const top = [...payerCount.entries()].sort((a, b) => b[1].count - a[1].count)[0];
  const confidence = Math.min(1, top[1].count / expenses.length);

  return {
    suggestedPayerId: top[0],
    suggestedPayerName: top[1].name,
    confidence: Math.round(confidence * 100) / 100,
    reason: `${top[1].name} usually pays for ${category} in this group (${top[1].count}/${expenses.length} times)`,
  };
}

// ── predictSplitType ──────────────────────────────────────────────────────────
/**
 * Predict the most common split type used by a user in a group.
 *
 * @param {string} userId
 * @param {string} groupId
 * @returns {string}  e.g. 'equal' | 'exact' | 'percentage' | 'shares'
 */
export async function predictSplitType(userId, groupId) {
  const expenses = await prisma.expense.findMany({
    where: { groupId, paidById: userId },
    select: { splitType: true },
  });

  if (expenses.length === 0) return 'equal';

  const freq = new Map();
  for (const e of expenses) {
    const st = e.splitType || 'equal';
    freq.set(st, (freq.get(st) ?? 0) + 1);
  }

  return [...freq.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

// ── getPaymentFrequency ───────────────────────────────────────────────────────
/**
 * Return the average number of days between payments for a user (across all groups).
 *
 * @param {string} userId
 * @returns {number|null}  avg days, or null if insufficient history
 */
export async function getPaymentFrequency(userId) {
  const expenses = await prisma.expense.findMany({
    where: { paidById: userId },
    orderBy: { date: 'asc' },
    select: { date: true },
  });

  if (expenses.length < 2) return null;

  const dates = expenses.map((e) => new Date(e.date).getTime());
  const gaps = [];
  for (let i = 1; i < dates.length; i++) {
    gaps.push((dates[i] - dates[i - 1]) / (1000 * 60 * 60 * 24));
  }

  return Math.round((gaps.reduce((s, g) => s + g, 0) / gaps.length) * 10) / 10;
}

// ── suggestAutoAssign ─────────────────────────────────────────────────────────
/**
 * Given a partially-filled expense (groupId, category, amount),
 * suggest the most likely payer and split type.
 *
 * @param {{ groupId: string, category: string, amount: number }} expense
 * @returns {{
 *   suggestedPayerId: string,
 *   suggestedPayerName: string,
 *   suggestedSplitType: string,
 *   payerConfidence: number,
 *   reason: string
 * }}
 */
export async function suggestAutoAssign(expense) {
  const { groupId, category } = expense;

  const [payerSuggestion, members] = await Promise.all([
    suggestPayer(groupId, category || 'general'),
    prisma.groupMember.findMany({
      where: { groupId },
      include: { user: { select: { id: true } } },
    }),
  ]);

  let suggestedSplitType = 'equal';
  if (payerSuggestion.suggestedPayerId) {
    suggestedSplitType = await predictSplitType(payerSuggestion.suggestedPayerId, groupId);
  }

  return {
    suggestedPayerId: payerSuggestion.suggestedPayerId,
    suggestedPayerName: payerSuggestion.suggestedPayerName,
    suggestedSplitType,
    payerConfidence: payerSuggestion.confidence,
    memberCount: members.length,
    reason: payerSuggestion.reason,
  };
}
