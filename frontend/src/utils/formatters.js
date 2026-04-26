export const CURRENCIES = {
  USD: { symbol: '$',  label: 'USD – US Dollar' },
  EUR: { symbol: '€',  label: 'EUR – Euro' },
  GBP: { symbol: '£',  label: 'GBP – British Pound' },
  AUD: { symbol: 'A$', label: 'AUD – Australian Dollar' },
  CAD: { symbol: 'C$', label: 'CAD – Canadian Dollar' },
  JPY: { symbol: '¥',  label: 'JPY – Japanese Yen' },
  SGD: { symbol: 'S$', label: 'SGD – Singapore Dollar' },
  INR: { symbol: '₹',  label: 'INR – Indian Rupee' },
  LKR: { symbol: 'Rs', label: 'LKR – Sri Lankan Rupee' },
};

export const CATEGORIES = [
  { key: 'food',        label: '🍔 Food & Drink' },
  { key: 'transport',   label: '🚗 Transport' },
  { key: 'accommodation', label: '🏠 Accommodation' },
  { key: 'entertainment', label: '🎬 Entertainment' },
  { key: 'shopping',    label: '🛍️ Shopping' },
  { key: 'utilities',   label: '💡 Utilities' },
  { key: 'health',      label: '🏥 Health' },
  { key: 'travel',      label: '✈️ Travel' },
  { key: 'general',     label: '📦 General' },
];

export function formatCurrency(amount, currency = 'USD') {
  const sym = CURRENCIES[currency]?.symbol ?? '$';
  const abs = Math.abs(amount);
  const formatted = currency === 'JPY'
    ? Math.round(abs).toLocaleString()
    : abs.toFixed(2);
  return `${amount < 0 ? '-' : ''}${sym}${formatted}`;
}

export function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
}

export function ageDays(dateStr) {
  const diff = Date.now() - new Date(dateStr).getTime();
  return Math.floor(diff / 86_400_000);
}

export function ageBadgeProps(days) {
  if (days < 7)  return { color: '#16a34a', bg: '#dcfce7', label: `${days}d` };
  if (days < 30) return { color: '#d97706', bg: '#fef3c7', label: `${days}d` };
  return             { color: '#dc2626', bg: '#fee2e2', label: `${days}d ⚠️` };
}

export function initials(name = '') {
  return name.split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();
}

export const GROUP_EMOJIS = ['💰','🏖️','🏕️','🍕','✈️','🎉','🏠','🚗','⚽','🎮'];
