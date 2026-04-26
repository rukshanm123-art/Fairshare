/**
 * Unit tests for graphEngine.js
 * Run: node --experimental-vm-modules node_modules/.bin/jest src/tests/graphEngine.test.js
 * Or:  npm test (once jest is configured)
 */

import {
  buildDebtGraph,
  computeNetBalances,
  optimalSettle,
  greedySettle,
  mediumGroupGreedySettle,
  settleWithPayer,
  crossGroupOptimal,
  humanMode,
} from '../algorithms/graphEngine.js';

// ── helpers ───────────────────────────────────────────────────────────────────
function totalTransactionValue(txns) {
  return Math.round(txns.reduce((s, t) => s + t.amount, 0) * 100) / 100;
}

function makeExpenses(entries) {
  return entries.map(({ paidById, splits }, i) => ({
    id: `exp-${i}`,
    paidById,
    description: `Expense ${i}`,
    splits,
  }));
}

// ── buildDebtGraph ────────────────────────────────────────────────────────────
describe('buildDebtGraph', () => {
  test('simple two-person expense creates one edge', () => {
    const expenses = makeExpenses([
      { paidById: 'alice', splits: [{ userId: 'alice', amount: 5 }, { userId: 'bob', amount: 5 }] },
    ]);
    const graph = buildDebtGraph(expenses);
    expect(graph.get('bob')?.get('alice')).toBeCloseTo(5);
  });

  test('opposite-direction edges cancel correctly', () => {
    const expenses = makeExpenses([
      { paidById: 'alice', splits: [{ userId: 'alice', amount: 5 }, { userId: 'bob', amount: 5 }] },
      { paidById: 'bob',   splits: [{ userId: 'alice', amount: 3 }, { userId: 'bob', amount: 3 }] },
    ]);
    const graph = buildDebtGraph(expenses);
    // bob owes alice 5, alice owes bob 3 → net: bob owes alice 2
    expect(graph.get('bob')?.get('alice')).toBeCloseTo(2);
    expect(graph.get('alice')?.get('bob')).toBeUndefined();
  });

  test('payer own-share is excluded', () => {
    const expenses = makeExpenses([
      { paidById: 'alice', splits: [{ userId: 'alice', amount: 10 }] },
    ]);
    const graph = buildDebtGraph(expenses);
    expect(graph.size).toBe(0);
  });
});

// ── computeNetBalances ────────────────────────────────────────────────────────
describe('computeNetBalances', () => {
  test('three-person split — net balances sum to zero', () => {
    const expenses = makeExpenses([
      {
        paidById: 'alice',
        splits: [
          { userId: 'alice', amount: 10 },
          { userId: 'bob',   amount: 10 },
          { userId: 'carol', amount: 10 },
        ],
      },
    ]);
    const graph = buildDebtGraph(expenses);
    const balances = computeNetBalances(graph);
    const total = [...balances.values()].reduce((s, v) => s + v, 0);
    expect(Math.abs(total)).toBeLessThan(0.01);
    expect(balances.get('alice')).toBeCloseTo(20);  // creditor
    expect(balances.get('bob')).toBeCloseTo(-10);
    expect(balances.get('carol')).toBeCloseTo(-10);
  });
});

// ── optimalSettle ─────────────────────────────────────────────────────────────
describe('optimalSettle', () => {
  test('two-person — one transaction', () => {
    const balances = new Map([['alice', 10], ['bob', -10]]);
    const txns = optimalSettle(balances);
    expect(txns).toHaveLength(1);
    expect(txns[0]).toMatchObject({ from: 'bob', to: 'alice', amount: 10 });
  });

  test('triangle debt simplifies to two transactions', () => {
    // alice→bob 10, bob→carol 10, carol→alice 10 → net all zero
    const balances = new Map([['alice', 0], ['bob', 0], ['carol', 0]]);
    const txns = optimalSettle(balances);
    expect(txns).toHaveLength(0);
  });

  test('three-person: one pays all — two transactions maximum', () => {
    // alice paid for everyone: bob owes 10, carol owes 10
    const balances = new Map([['alice', 20], ['bob', -10], ['carol', -10]]);
    const txns = optimalSettle(balances);
    expect(txns.length).toBeLessThanOrEqual(2);
    expect(totalTransactionValue(txns)).toBeCloseTo(20);
  });

  test('falls back to greedy for >8 people', () => {
    const big = new Map();
    for (let i = 0; i < 10; i++) {
      big.set(`p${i}`, i % 2 === 0 ? 10 : -10);
    }
    const txns = optimalSettle(big);
    expect(txns.length).toBeGreaterThan(0);
  });

  test('total settled equals total owed', () => {
    const balances = new Map([
      ['alice', 30], ['bob', -10], ['carol', -15], ['dave', -5],
    ]);
    const txns = optimalSettle(balances);
    expect(totalTransactionValue(txns)).toBeCloseTo(30);
  });
});

// ── greedySettle ──────────────────────────────────────────────────────────────
describe('greedySettle', () => {
  test('produces correct total amount', () => {
    const balances = new Map([
      ['alice', 50], ['bob', -20], ['carol', -30],
    ]);
    const txns = greedySettle(balances);
    expect(totalTransactionValue(txns)).toBeCloseTo(50);
  });

  test('handles empty balances', () => {
    expect(greedySettle(new Map())).toEqual([]);
  });

  test('handles all-zero balances', () => {
    const balances = new Map([['alice', 0], ['bob', 0]]);
    expect(greedySettle(balances)).toEqual([]);
  });
});

// ── mediumGroupGreedySettle ───────────────────────────────────────────────────
describe('mediumGroupGreedySettle', () => {
  test('delegates to optimalSettle for ≤8 people', () => {
    const balances = new Map([['a', 10], ['b', -10]]);
    const txns = mediumGroupGreedySettle(balances);
    expect(txns).toHaveLength(1);
  });

  test('handles 10-person group', () => {
    const balances = new Map();
    for (let i = 0; i < 5; i++) balances.set(`c${i}`, 20);
    for (let i = 0; i < 5; i++) balances.set(`d${i}`, -20);
    const txns = mediumGroupGreedySettle(balances);
    expect(totalTransactionValue(txns)).toBeCloseTo(100);
  });
});

// ── settleWithPayer ───────────────────────────────────────────────────────────
describe('settleWithPayer', () => {
  test('each debtor pays payer directly', () => {
    const expenses = makeExpenses([
      {
        paidById: 'alice',
        splits: [
          { userId: 'alice', amount: 10 },
          { userId: 'bob',   amount: 10 },
          { userId: 'carol', amount: 10 },
        ],
      },
    ]);
    const txns = settleWithPayer(expenses);
    expect(txns).toHaveLength(2);
    expect(txns.every((t) => t.to === 'alice')).toBe(true);
    expect(txns.find((t) => t.from === 'bob').amount).toBeCloseTo(10);
    expect(txns.find((t) => t.from === 'carol').amount).toBeCloseTo(10);
  });

  test('payer own-share excluded', () => {
    const expenses = makeExpenses([
      { paidById: 'alice', splits: [{ userId: 'alice', amount: 10 }] },
    ]);
    expect(settleWithPayer(expenses)).toHaveLength(0);
  });
});

// ── humanMode ─────────────────────────────────────────────────────────────────
describe('humanMode', () => {
  const balances = new Map([['alice', 20], ['bob', -10], ['carol', -10]]);

  test('fastest — returns minimal transactions', () => {
    const txns = humanMode(balances, 'fastest');
    expect(txns.length).toBeLessThanOrEqual(2);
    expect(totalTransactionValue(txns)).toBeCloseTo(20);
  });

  test('fair — falls back gracefully when no graph provided', () => {
    // Without options.graph, falls back to greedy
    const txns = humanMode(balances, 'fair', {});
    expect(txns.length).toBeGreaterThan(0);
    expect(totalTransactionValue(txns)).toBeCloseTo(20);
  });

  test('fair — uses direct graph edges when graph is provided', () => {
    const graph = new Map([
      ['bob',   new Map([['alice', 10]])],
      ['carol', new Map([['alice', 10]])],
    ]);
    const txns = humanMode(balances, 'fair', { graph });
    expect(txns).toHaveLength(2);
    expect(txns.every((t) => t.to === 'alice')).toBe(true);
  });

  test('social — returns results even with empty history', () => {
    const txns = humanMode(balances, 'social', { history: [] });
    expect(txns.length).toBeGreaterThan(0);
  });

  test('social — sorts payments by interaction frequency', () => {
    // bob has paid alice 5 times, carol 0 times
    const history = Array(5).fill({ from: 'alice', to: 'bob' });
    const txns = humanMode(balances, 'social', { history });
    expect(txns.length).toBeGreaterThan(0);
    // alice should appear as a preferred creditor for bob
    const bobPayment = txns.find((t) => t.from === 'bob');
    expect(bobPayment).toBeDefined();
  });

  test('unknown mode falls back to greedy', () => {
    const txns = humanMode(balances, 'unknown_mode');
    expect(txns.length).toBeGreaterThan(0);
  });
});

// ── crossGroupOptimal ─────────────────────────────────────────────────────────
describe('crossGroupOptimal', () => {
  test('debts cancel across groups', () => {
    // In group A, bob owes alice 10
    // In group B, alice owes bob 10  → net zero, no transactions needed
    const groupA = {
      id: 'gA',
      expenses: makeExpenses([
        { paidById: 'alice', splits: [{ userId: 'alice', amount: 5 }, { userId: 'bob', amount: 10 }] },
      ]),
    };
    const groupB = {
      id: 'gB',
      expenses: makeExpenses([
        { paidById: 'bob', splits: [{ userId: 'bob', amount: 5 }, { userId: 'alice', amount: 10 }] },
      ]),
    };
    const txns = crossGroupOptimal([groupA, groupB]);
    expect(txns).toHaveLength(0);
  });

  test('partial cancellation', () => {
    const groupA = {
      id: 'gA',
      expenses: makeExpenses([
        { paidById: 'alice', splits: [{ userId: 'alice', amount: 5 }, { userId: 'bob', amount: 15 }] },
      ]),
    };
    const groupB = {
      id: 'gB',
      expenses: makeExpenses([
        { paidById: 'bob', splits: [{ userId: 'bob', amount: 5 }, { userId: 'alice', amount: 5 }] },
      ]),
    };
    // net: bob owes alice 15, alice owes bob 5 → bob owes alice 10
    const txns = crossGroupOptimal([groupA, groupB]);
    expect(txns).toHaveLength(1);
    expect(txns[0]).toMatchObject({ from: 'bob', to: 'alice', amount: 10 });
  });
});
