/**
 * Balance Service
 * Calculates and caches group / net balances using the graph engine.
 */

import { prisma, redis } from '../config/database.js';
import {
  buildDebtGraph,
  computeNetBalances,
  optimalSettle,
  greedySettle,
  mediumGroupGreedySettle,
} from '../algorithms/graphEngine.js';

const CACHE_TTL = 60; // seconds

// ── helpers ───────────────────────────────────────────────────────────────────
function cacheKey(type, id) {
  return `fairshare:${type}:${id}`;
}

async function fromCache(key) {
  try {
    const raw = await redis.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function toCache(key, value, ttl = CACHE_TTL) {
  try {
    await redis.set(key, JSON.stringify(value), 'EX', ttl);
  } catch {
    // non-fatal — cache write failure should not break the request
  }
}

// ── Fetch expense data from DB ────────────────────────────────────────────────
async function fetchGroupExpenses(groupId) {
  return prisma.expense.findMany({
    where: { groupId },
    include: { splits: true },
  });
}

// ── getGroupBalance ───────────────────────────────────────────────────────────
/**
 * Returns the current balance state for a group.
 *
 * @param {string} groupId
 * @returns {{
 *   balances: Array<{userId, name, email, balance}>,
 *   settlements: Array<{from, to, amount}>,
 *   graph: object
 * }}
 */
export async function getGroupBalance(groupId) {
  const key = cacheKey('group', groupId);
  const cached = await fromCache(key);
  if (cached) return cached;

  const expenses = await fetchGroupExpenses(groupId);
  const members = await prisma.groupMember.findMany({
    where: { groupId },
    include: { user: { select: { id: true, name: true, email: true } } },
  });

  const graph = buildDebtGraph(expenses);
  const netBalances = computeNetBalances(graph);

  // Ensure every member appears even if they have no balance
  for (const m of members) {
    if (!netBalances.has(m.userId)) {
      netBalances.set(m.userId, 0);
    }
  }

  const balances = members.map((m) => ({
    userId: m.userId,
    name: m.user.name,
    email: m.user.email,
    balance: netBalances.get(m.userId) ?? 0,
  }));

  // Choose settlement algorithm based on group size
  const size = members.length;
  let settlements;
  if (size <= 8) {
    settlements = optimalSettle(netBalances);
  } else if (size <= 20) {
    settlements = mediumGroupGreedySettle(netBalances);
  } else {
    settlements = greedySettle(netBalances);
  }

  // Enrich settlement entries with user names
  const userMap = Object.fromEntries(members.map((m) => [m.userId, m.user]));
  const enrichedSettlements = settlements.map((s) => ({
    ...s,
    fromName: userMap[s.from]?.name ?? s.from,
    toName: userMap[s.to]?.name ?? s.to,
  }));

  const result = {
    balances,
    settlements: enrichedSettlements,
    totalExpenses: expenses.reduce((sum, e) => sum + e.amount, 0),
    expenseCount: expenses.length,
  };

  await toCache(key, result);
  return result;
}

// ── getNetBalance ─────────────────────────────────────────────────────────────
/**
 * Returns the net balance for a user across ALL their groups.
 *
 * @param {string} userId
 * @returns {{
 *   total: number,
 *   perGroup: Array<{groupId, groupName, balance}>,
 *   owes: number,
 *   owed: number
 * }}
 */
export async function getNetBalance(userId) {
  const key = cacheKey('user', userId);
  const cached = await fromCache(key);
  if (cached) return cached;

  // Get all groups the user belongs to
  const memberships = await prisma.groupMember.findMany({
    where: { userId },
    include: {
      group: {
        include: {
          expenses: { include: { splits: true } },
        },
      },
    },
  });

  const perGroup = [];
  let total = 0;

  for (const { group } of memberships) {
    const graph = buildDebtGraph(group.expenses);
    const balances = computeNetBalances(graph);
    const balance = balances.get(userId) ?? 0;

    perGroup.push({
      groupId: group.id,
      groupName: group.name,
      groupEmoji: group.emoji,
      balance,
    });

    total += balance;
  }

  total = Math.round(total * 100) / 100;
  const owed = perGroup.reduce((s, g) => s + Math.max(0, g.balance), 0);
  const owes = perGroup.reduce((s, g) => s + Math.max(0, -g.balance), 0);

  const result = {
    total: Math.round(total * 100) / 100,
    owed: Math.round(owed * 100) / 100,
    owes: Math.round(owes * 100) / 100,
    perGroup,
  };

  await toCache(key, result);
  return result;
}

// ── invalidateBalance ─────────────────────────────────────────────────────────
/**
 * Purge cached balances for a group and all its members.
 * Call this after any expense create / update / delete or settlement.
 *
 * @param {string} groupId
 */
export async function invalidateBalance(groupId) {
  try {
    // Delete group-level cache
    await redis.del(cacheKey('group', groupId));

    // Delete user-level caches for every member
    const members = await prisma.groupMember.findMany({ where: { groupId } });
    const userKeys = members.map((m) => cacheKey('user', m.userId));
    if (userKeys.length > 0) {
      await redis.del(...userKeys);
    }
  } catch (err) {
    console.error('[balanceService] Cache invalidation error:', err.message);
  }
}
