/**
 * Client-side predictive helpers.
 */

/** Return the member who pays most often in a category. */
export function suggestPayer(expenses, members, category) {
  const counts = {};
  for (const e of expenses) {
    if (e.category === category) {
      counts[e.paidById] = (counts[e.paidById] ?? 0) + 1;
    }
  }
  const [topId] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? [];
  return members.find((m) => m.userId === topId || m.id === topId) ?? null;
}

/** Return the most common split type used in the group. */
export function suggestSplitType(expenses) {
  const counts = {};
  for (const e of expenses) counts[e.splitType] = (counts[e.splitType] ?? 0) + 1;
  const [type] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] ?? ['equal'];
  return type;
}

/** Simple duplicate-check on client side. */
export function checkDuplicate(newExp, expenses, windowMs = 86_400_000) {
  return expenses.some(
    (e) =>
      e.description?.toLowerCase() === newExp.description?.toLowerCase() &&
      Math.abs(e.amount - newExp.amount) < 0.01 &&
      Math.abs(new Date(e.date) - new Date(newExp.date)) < windowMs
  );
}

/** Confidence label. */
export function confidenceLabel(ratio) {
  if (ratio >= 0.75) return { label: 'High', color: '#16a34a' };
  if (ratio >= 0.4)  return { label: 'Medium', color: '#d97706' };
  return                    { label: 'Low',    color: '#6b7280' };
}
