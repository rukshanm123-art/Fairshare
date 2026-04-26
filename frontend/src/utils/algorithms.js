/**
 * Client-side debt simplification algorithms.
 * Mirrors the backend graphEngine for offline / preview use.
 */

function toCents(n) { return Math.round(n * 100); }
function fromCents(c) { return c / 100; }

export function buildDebtGraph(expenses) {
  const graph = new Map();
  for (const exp of expenses) {
    const payer = exp.paidById;
    if (!graph.has(payer)) graph.set(payer, new Map());
    for (const split of exp.splits) {
      if (split.userId === payer) continue;
      const debtor = split.userId;
      if (!graph.has(debtor)) graph.set(debtor, new Map());
      const cur = graph.get(debtor).get(payer) ?? 0;
      const reverse = graph.get(payer).get(debtor) ?? 0;
      if (reverse > 0) {
        const net = fromCents(toCents(reverse) - toCents(split.amount));
        if (net >= 0) {
          graph.get(payer).set(debtor, net);
          graph.get(debtor).delete(payer);
        } else {
          graph.get(debtor).set(payer, -net);
          graph.get(payer).delete(debtor);
        }
      } else {
        graph.get(debtor).set(payer, fromCents(toCents(cur) + toCents(split.amount)));
      }
    }
  }
  return graph;
}

export function computeNetBalances(graph) {
  const net = new Map();
  for (const [from, edges] of graph) {
    for (const [to, amount] of edges) {
      net.set(from, (net.get(from) ?? 0) - amount);
      net.set(to,   (net.get(to)   ?? 0) + amount);
    }
  }
  // Round to avoid float dust
  for (const [k, v] of net) net.set(k, Math.round(v * 100) / 100);
  return net;
}

export function greedySettle(netBalances) {
  const debtors  = [];
  const creditors = [];
  for (const [id, bal] of netBalances) {
    if (bal < -0.005) debtors.push({ id, amount: -bal });
    else if (bal > 0.005) creditors.push({ id, amount: bal });
  }
  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const txns = [];
  let d = 0, c = 0;
  while (d < debtors.length && c < creditors.length) {
    const pay = Math.min(debtors[d].amount, creditors[c].amount);
    txns.push({ from: debtors[d].id, to: creditors[c].id, amount: Math.round(pay * 100) / 100 });
    debtors[d].amount -= pay;
    creditors[c].amount -= pay;
    if (debtors[d].amount < 0.005) d++;
    if (creditors[c].amount < 0.005) c++;
  }
  return txns;
}

export function optimalSettle(netBalances) {
  const nonZero = [...netBalances.values()].filter((v) => Math.abs(v) > 0.005);
  if (nonZero.length > 8) return greedySettle(netBalances);

  const entries = [...netBalances.entries()].filter(([, v]) => Math.abs(v) > 0.005);
  let best = [];

  function dfs(balances) {
    const first = balances.find((b) => b.amount < -0.005);
    if (!first) { if (best.length === 0 || dfs.txns.length < best.length) best = [...dfs.txns]; return; }
    if (best.length > 0 && dfs.txns.length >= best.length) return;
    for (const cred of balances) {
      if (cred.amount < 0.005) continue;
      const pay = Math.min(-first.amount, cred.amount);
      dfs.txns.push({ from: first.id, to: cred.id, amount: Math.round(pay * 100) / 100 });
      const next = balances.map((b) => {
        if (b.id === first.id) return { ...b, amount: b.amount + pay };
        if (b.id === cred.id)  return { ...b, amount: b.amount - pay };
        return b;
      });
      dfs(next);
      dfs.txns.pop();
    }
  }

  dfs.txns = [];
  dfs(entries.map(([id, amount]) => ({ id, amount })));
  return best;
}
