/**
 * Graph-based debt settlement engine for Fairshare
 *
 * Nodes  = users
 * Edges  = directed weighted debt relationships  (A → B means A owes B)
 *
 * Public API:
 *   buildDebtGraph      (expenses)             → adjacency map
 *   computeNetBalances  (graph)                → net balance per node
 *   optimalSettle       (balances)             → min-transaction DFS (≤8 people)
 *   greedySettle        (balances)             → greedy fallback (>8 people)
 *   mediumGroupGreedySettle (balances)          → greedy fallback for 8–20 people
 *   settleWithPayer     (expenses)             → direct payer settlement
 *   crossGroupOptimal   (groups, expenses)     → merge all groups, solve once
 *   humanMode           (balances, mode)       → 'fastest' | 'fair' | 'social'
 */

// ── 1. buildDebtGraph ─────────────────────────────────────────────────────────
/**
 * Build a directed weighted adjacency map from a list of expenses.
 * Each expense has splits: [{ userId, amount }] and paidById.
 *
 * edge[from][to] = amount  means  `from` owes `to` that amount.
 *
 * @param {Array} expenses  Prisma Expense objects with .splits and .paidById
 * @returns {Map<string, Map<string, number>>} adjacency map
 */
export function buildDebtGraph(expenses) {
  /** @type {Map<string, Map<string, number>>} */
  const graph = new Map();

  const ensure = (id) => {
    if (!graph.has(id)) graph.set(id, new Map());
  };

  for (const expense of expenses) {
    const payer = expense.paidById;
    ensure(payer);

    for (const split of expense.splits) {
      const debtor = split.userId;
      if (debtor === payer) continue; // payer's own share — skip

      ensure(debtor);

      // debtor → payer
      const debtorMap = graph.get(debtor);
      debtorMap.set(payer, (debtorMap.get(payer) ?? 0) + split.amount);

      // Cancel out any opposite direction
      const payerMap = graph.get(payer);
      if (payerMap.has(debtor)) {
        const opposite = payerMap.get(debtor);
        if (opposite <= split.amount) {
          debtorMap.set(payer, (debtorMap.get(payer) ?? 0) - opposite);
          payerMap.delete(debtor);
        } else {
          payerMap.set(debtor, opposite - split.amount);
          debtorMap.delete(payer);
        }
      }
    }
  }

  // Remove zero-weight edges
  for (const [from, targets] of graph) {
    for (const [to, amount] of targets) {
      if (Math.abs(amount) < 0.01) targets.delete(to);
    }
    if (targets.size === 0) graph.delete(from);
  }

  return graph;
}

// ── 2. computeNetBalances ────────────────────────────────────────────────────
/**
 * Compute the net balance for each user from the adjacency graph.
 * Positive balance = net creditor (others owe you).
 * Negative balance = net debtor  (you owe others).
 *
 * @param {Map<string, Map<string, number>>} graph
 * @returns {Map<string, number>} userId → net balance
 */
export function computeNetBalances(graph) {
  const balances = new Map();

  const credit = (id, amount) =>
    balances.set(id, (balances.get(id) ?? 0) + amount);
  const debit = (id, amount) =>
    balances.set(id, (balances.get(id) ?? 0) - amount);

  for (const [from, targets] of graph) {
    for (const [to, amount] of targets) {
      debit(from, amount);
      credit(to, amount);
    }
  }

  // Round to avoid floating-point dust
  for (const [id, bal] of balances) {
    balances.set(id, Math.round(bal * 100) / 100);
  }

  return balances;
}

// ── 3. optimalSettle (DFS backtracking, ≤8 people) ──────────────────────────
/**
 * Find the minimum number of transactions to settle all debts.
 * Uses DFS with pruning — exponential in theory but fast for ≤8 people.
 *
 * @param {Map<string, number>} balances  net balance per user
 * @returns {Array<{from, to, amount}>} settlement list
 */
export function optimalSettle(balances) {
  // Filter out zero balances
  const people = [];
  for (const [id, bal] of balances) {
    if (Math.abs(bal) >= 0.01) {
      people.push({ id, bal: Math.round(bal * 100) / 100 });
    }
  }

  if (people.length === 0) return [];

  // For large groups fall back to greedy
  if (people.length > 8) return greedySettle(balances);

  let best = [];
  let bestLen = Infinity;

  function dfs(bals, txns) {
    // Prune if already worse than best
    if (txns.length >= bestLen) return;

    // Find first non-zero balance
    const firstNonZero = bals.findIndex((b) => Math.abs(b.bal) >= 0.01);
    if (firstNonZero === -1) {
      // All settled
      if (txns.length < bestLen) {
        bestLen = txns.length;
        best = [...txns];
      }
      return;
    }

    const creditor = bals[firstNonZero];

    // Try settling with every debtor
    for (let i = firstNonZero + 1; i < bals.length; i++) {
      const debtor = bals[i];
      if (Math.abs(debtor.bal) < 0.01) continue;
      // Need opposite signs
      if ((creditor.bal > 0) === (debtor.bal > 0)) continue;

      const amount = Math.min(Math.abs(creditor.bal), Math.abs(debtor.bal));
      const newBals = bals.map((b) => ({ ...b }));

      if (creditor.bal > 0) {
        // debtor owes creditor
        txns.push({ from: debtor.id, to: creditor.id, amount: Math.round(amount * 100) / 100 });
        newBals[firstNonZero].bal = Math.round((creditor.bal - amount) * 100) / 100;
        newBals[i].bal = Math.round((debtor.bal + amount) * 100) / 100;
      } else {
        // creditor owes debtor
        txns.push({ from: creditor.id, to: debtor.id, amount: Math.round(amount * 100) / 100 });
        newBals[firstNonZero].bal = Math.round((creditor.bal + amount) * 100) / 100;
        newBals[i].bal = Math.round((debtor.bal - amount) * 100) / 100;
      }

      dfs(newBals, txns);
      txns.pop();
    }
  }

  dfs(people, []);
  return best;
}

// ── 4. greedySettle ──────────────────────────────────────────────────────────
/**
 * Greedy two-pointer approach: sort creditors and debtors, match largest first.
 * O(n log n) — good for large groups.
 *
 * @param {Map<string, number>} balances
 * @returns {Array<{from, to, amount}>}
 */
export function greedySettle(balances) {
  const creditors = [];
  const debtors = [];

  for (const [id, bal] of balances) {
    const rounded = Math.round(bal * 100) / 100;
    if (rounded > 0.01) creditors.push({ id, amount: rounded });
    else if (rounded < -0.01) debtors.push({ id, amount: -rounded });
  }

  // Sort descending by amount
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transactions = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const c = creditors[ci];
    const d = debtors[di];
    const amount = Math.min(c.amount, d.amount);

    transactions.push({
      from: d.id,
      to: c.id,
      amount: Math.round(amount * 100) / 100,
    });

    c.amount = Math.round((c.amount - amount) * 100) / 100;
    d.amount = Math.round((d.amount - amount) * 100) / 100;

    if (c.amount < 0.01) ci++;
    if (d.amount < 0.01) di++;
  }

  return transactions;
}

// ── 5. mediumGroupGreedySettle ────────────────────────────────────────────────
/**
 * Greedy fallback for medium groups (8–20 people).
 * Identical algorithm to greedySettle but separated to mark the tier boundary.
 * Produces good but not guaranteed-optimal results — O(n log n).
 *
 * Previously named minCostFlow (misleading — this is NOT a flow algorithm).
 *
 * @param {Map<string, number>} balances
 * @returns {Array<{from, to, amount}>}
 */
export function mediumGroupGreedySettle(balances) {
  const nodes = [...balances.values()].filter((v) => Math.abs(v) >= 0.01);
  if (nodes.length === 0) return [];
  if (nodes.length <= 8) return optimalSettle(balances);
  return greedySettle(balances);
}

/**
 * @deprecated Renamed to mediumGroupGreedySettle — kept for backwards compat.
 */
export const minCostFlow = mediumGroupGreedySettle;

// ── 6. settleWithPayer ───────────────────────────────────────────────────────
/**
 * Produce settlement transactions that reflect the original payer relationships.
 * Each debtor pays directly the person who paid for the expense they joined.
 * Does NOT simplify — preserves the semantics of "you owe Alice for dinner".
 *
 * @param {Array} expenses  with .splits, .paidById, .amount
 * @returns {Array<{from, to, amount, description, expenseId}>}
 */
export function settleWithPayer(expenses) {
  const transactions = [];

  for (const expense of expenses) {
    const payer = expense.paidById;

    for (const split of expense.splits) {
      if (split.userId === payer) continue;
      if (split.amount < 0.01) continue;

      transactions.push({
        from: split.userId,
        to: payer,
        amount: Math.round(split.amount * 100) / 100,
        description: expense.description,
        expenseId: expense.id,
      });
    }
  }

  return transactions;
}

// ── 7. crossGroupOptimal ─────────────────────────────────────────────────────
/**
 * Merge balances across multiple groups and solve globally.
 * This allows debts to cancel across group boundaries — fewer total payments.
 *
 * @param {Array<{groupId, expenses: Array}>} groups
 * @returns {Array<{from, to, amount}>}
 */
export function crossGroupOptimal(groups) {
  // Merge all net balances across groups
  const merged = new Map();

  for (const { expenses } of groups) {
    const graph = buildDebtGraph(expenses);
    const groupBalances = computeNetBalances(graph);

    for (const [userId, bal] of groupBalances) {
      merged.set(userId, (merged.get(userId) ?? 0) + bal);
    }
  }

  // Round merged balances
  for (const [id, bal] of merged) {
    merged.set(id, Math.round(bal * 100) / 100);
  }

  const totalPeople = merged.size;
  if (totalPeople <= 8) return optimalSettle(merged);
  if (totalPeople <= 20) return mediumGroupGreedySettle(merged);
  return greedySettle(merged);
}

// ── 8. humanMode ─────────────────────────────────────────────────────────────
/**
 * Return settlement transactions adjusted for human preferences.
 *
 * Modes:
 *   'fastest' — minimize number of transactions (optimal / greedy)
 *   'fair'    — each person only pays someone they directly owe (graph edges)
 *   'social'  — respect existing relationships (who paid whom most often)
 *
 * @param {Map<string, number>} balances  net balances
 * @param {'fastest'|'fair'|'social'} mode
 * @param {object} options
 * @param {Map<string,Map<string,number>>} [options.graph]     for 'fair' mode
 * @param {Array}                          [options.history]   for 'social' mode
 * @returns {Array<{from, to, amount}>}
 */
export function humanMode(balances, mode = 'fastest', options = {}) {
  switch (mode) {
    case 'fastest': {
      const size = [...balances.values()].filter((b) => Math.abs(b) >= 0.01).length;
      if (size <= 8) return optimalSettle(balances);
      if (size <= 20) return mediumGroupGreedySettle(balances);
      return greedySettle(balances);
    }

    case 'fair': {
      // Each debtor pays exactly whom they directly owe in the debt graph
      const { graph } = options;
      if (!graph) return greedySettle(balances); // fallback

      const transactions = [];
      for (const [from, targets] of graph) {
        for (const [to, amount] of targets) {
          if (amount >= 0.01) {
            transactions.push({ from, to, amount: Math.round(amount * 100) / 100 });
          }
        }
      }
      return transactions;
    }

    case 'social': {
      // Prefer paying people you've interacted with most
      const { history = [] } = options;

      // Build interaction frequency map: userId → Map<counterpartyId, count>
      const freq = new Map();
      for (const txn of history) {
        if (!freq.has(txn.from)) freq.set(txn.from, new Map());
        if (!freq.has(txn.to)) freq.set(txn.to, new Map());
        const fromMap = freq.get(txn.from);
        const toMap = freq.get(txn.to);
        fromMap.set(txn.to, (fromMap.get(txn.to) ?? 0) + 1);
        toMap.set(txn.from, (toMap.get(txn.from) ?? 0) + 1);
      }

      // Start with greedy result, then try to swap recipients towards frequent partners
      const base = greedySettle(balances);

      // Sort each debtor's payments: prefer creditors they've interacted with more
      const byDebtor = new Map();
      for (const txn of base) {
        if (!byDebtor.has(txn.from)) byDebtor.set(txn.from, []);
        byDebtor.get(txn.from).push({ ...txn });
      }

      const result = [];
      for (const [debtor, txns] of byDebtor) {
        const debtorFreq = freq.get(debtor) ?? new Map();
        // Sort by interaction frequency with creditor (desc)
        txns.sort(
          (a, b) => (debtorFreq.get(b.to) ?? 0) - (debtorFreq.get(a.to) ?? 0)
        );
        result.push(...txns);
      }

      return result;
    }

    default:
      return greedySettle(balances);
  }
}
