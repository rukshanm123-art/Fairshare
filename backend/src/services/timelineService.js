/**
 * Debt Timeline Service
 * Priority-queue-based debt aging and prioritisation.
 */

import { prisma } from '../config/database.js';
import { buildDebtGraph } from '../algorithms/graphEngine.js';

// ── helpers ───────────────────────────────────────────────────────────────────
function ageInDays(date) {
  return Math.max(0, (Date.now() - new Date(date).getTime()) / (1000 * 60 * 60 * 24));
}

function priorityScore(amount, ageInDays) {
  // Higher score = should settle sooner
  // Older + larger debts rank higher
  return amount * Math.log(ageInDays + 1);
}

// ── fetchUserDebts ─────────────────────────────────────────────────────────────
/**
 * Get all unsettled debts for a user across all their groups,
 * annotated with age and priority score.
 *
 * @param {string} userId
 * @returns {Array<DebtEntry>}
 */
async function fetchUserDebts(userId) {
  // Get all groups the user is in, including their expenses and splits
  const memberships = await prisma.groupMember.findMany({
    where: { userId },
    include: {
      group: {
        include: {
          expenses: {
            include: {
              splits: true,
              paidBy: { select: { id: true, name: true, email: true } },
            },
            orderBy: { date: 'asc' },
          },
        },
      },
    },
  });

  const debts = [];

  for (const { group } of memberships) {
    for (const expense of group.expenses) {
      // Find if the user owes money for this expense
      const mySplit = expense.splits.find((s) => s.userId === userId);
      if (!mySplit) continue;
      if (expense.paidById === userId) continue; // user paid, doesn't owe
      if (mySplit.amount < 0.01) continue;

      const age = ageInDays(expense.date);
      const score = priorityScore(mySplit.amount, age);

      debts.push({
        expenseId: expense.id,
        groupId: group.id,
        groupName: group.name,
        groupEmoji: group.emoji,
        description: expense.description,
        category: expense.category,
        totalAmount: expense.amount,
        myShare: Math.round(mySplit.amount * 100) / 100,
        creditorId: expense.paidById,
        creditorName: expense.paidBy.name,
        creditorEmail: expense.paidBy.email,
        date: expense.date,
        ageInDays: Math.round(age * 10) / 10,
        priorityScore: Math.round(score * 100) / 100,
        currency: expense.currency,
      });
    }
  }

  return debts;
}

// ── getDebtTimeline ───────────────────────────────────────────────────────────
/**
 * Return all debts for a user, sorted oldest first (highest priority first).
 *
 * @param {string} userId
 * @returns {Array<DebtEntry>}
 */
export async function getDebtTimeline(userId) {
  const debts = await fetchUserDebts(userId);
  // Sort oldest first
  return debts.sort((a, b) => b.ageInDays - a.ageInDays);
}

// ── getPriorityQueue ──────────────────────────────────────────────────────────
/**
 * Return debts sorted by priority score (amount × log(age+1)) descending.
 * Largest old debts appear first.
 *
 * @param {string} userId
 * @returns {Array<DebtEntry>}
 */
export async function getPriorityQueue(userId) {
  const debts = await fetchUserDebts(userId);
  return debts.sort((a, b) => b.priorityScore - a.priorityScore);
}

// ── getOverdueDebts ───────────────────────────────────────────────────────────
/**
 * Return debts older than thresholdDays.
 *
 * @param {string} userId
 * @param {number} thresholdDays   default 30
 * @returns {Array<DebtEntry>}
 */
export async function getOverdueDebts(userId, thresholdDays = 30) {
  const debts = await fetchUserDebts(userId);
  return debts
    .filter((d) => d.ageInDays >= thresholdDays)
    .sort((a, b) => b.ageInDays - a.ageInDays);
}

// ── getDebtSummary ────────────────────────────────────────────────────────────
/**
 * Aggregate summary of a user's debt situation.
 *
 * @param {string} userId
 * @returns {{
 *   totalOwed:     number,   // how much others owe the user
 *   totalOwe:      number,   // how much the user owes others
 *   netBalance:    number,
 *   oldestDebt:    DebtEntry|null,
 *   priorityDebts: Array<DebtEntry>,   // top 3 by priority score
 *   overdueCount:  number,
 *   debtCount:     number
 * }}
 */
export async function getDebtSummary(userId) {
  const [myDebts, memberships] = await Promise.all([
    fetchUserDebts(userId),
    prisma.groupMember.findMany({
      where: { userId },
      include: {
        group: {
          include: {
            expenses: {
              include: { splits: true },
              where: { paidById: userId },
            },
          },
        },
      },
    }),
  ]);

  // How much others owe the user (user is creditor)
  let totalOwed = 0;
  for (const { group } of memberships) {
    for (const expense of group.expenses) {
      for (const split of expense.splits) {
        if (split.userId !== userId && split.amount >= 0.01) {
          totalOwed += split.amount;
        }
      }
    }
  }

  const totalOwe = myDebts.reduce((s, d) => s + d.myShare, 0);
  const netBalance = Math.round((totalOwed - totalOwe) * 100) / 100;

  const sorted = [...myDebts].sort((a, b) => b.priorityScore - a.priorityScore);
  const oldestDebt = myDebts.length > 0
    ? myDebts.reduce((oldest, d) => d.ageInDays > oldest.ageInDays ? d : oldest, myDebts[0])
    : null;

  return {
    totalOwed: Math.round(totalOwed * 100) / 100,
    totalOwe: Math.round(totalOwe * 100) / 100,
    netBalance,
    oldestDebt,
    priorityDebts: sorted.slice(0, 3),
    overdueCount: myDebts.filter((d) => d.ageInDays >= 30).length,
    debtCount: myDebts.length,
  };
}
