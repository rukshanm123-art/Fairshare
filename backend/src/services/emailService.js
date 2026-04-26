/**
 * Email Notification Service
 * Uses Nodemailer with SMTP (works with Gmail, SendGrid, Resend, Mailgun, etc.)
 *
 * Set these env vars:
 *   SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM
 *
 * If SMTP vars are missing the service logs but does NOT throw — email is
 * always best-effort and must never break a primary request.
 */

import nodemailer from 'nodemailer';

// ── Transport singleton ───────────────────────────────────────────────────────
let _transport = null;

function getTransport() {
  if (_transport) return _transport;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) {
    console.warn('[Email] SMTP not configured — notifications disabled');
    return null;
  }

  _transport = nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || '587'),
    secure: parseInt(SMTP_PORT || '587') === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });

  return _transport;
}

const FROM = process.env.SMTP_FROM || 'Fairshare <no-reply@fairshare.app>';
const APP_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// ── Core send helper ──────────────────────────────────────────────────────────
async function send({ to, subject, html }) {
  const transport = getTransport();
  if (!transport) return; // silent no-op when SMTP unconfigured

  try {
    await transport.sendMail({ from: FROM, to, subject, html });
    console.log(`[Email] Sent "${subject}" → ${to}`);
  } catch (err) {
    console.error(`[Email] Failed to send "${subject}" → ${to}:`, err.message);
    // Never re-throw — email failure must not break the HTTP response
  }
}

// ── Shared layout wrapper ─────────────────────────────────────────────────────
function layout(content) {
  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <style>
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
           background: #f3f4f6; color: #111827; }
    .wrapper { max-width: 560px; margin: 40px auto; background: #fff;
               border-radius: 12px; overflow: hidden;
               box-shadow: 0 4px 24px rgba(0,0,0,.08); }
    .header  { background: #1e40af; padding: 28px 32px; }
    .header h1 { margin: 0; font-size: 20px; color: #fff; font-weight: 800; }
    .header p  { margin: 4px 0 0; color: #bfdbfe; font-size: 13px; }
    .body    { padding: 28px 32px; }
    .card    { background: #f8fafc; border: 1px solid #e5e7eb; border-radius: 8px;
               padding: 16px 20px; margin: 16px 0; }
    .amount  { font-size: 24px; font-weight: 800; color: #1e40af; }
    .btn     { display: inline-block; margin-top: 20px; padding: 12px 28px;
               background: #2563eb; color: #fff; border-radius: 8px;
               font-weight: 700; font-size: 15px; text-decoration: none; }
    .footer  { padding: 20px 32px; border-top: 1px solid #e5e7eb;
               font-size: 12px; color: #9ca3af; text-align: center; }
    .green   { color: #16a34a; font-weight: 700; }
    .red     { color: #dc2626; font-weight: 700; }
    .muted   { color: #6b7280; font-size: 13px; }
  </style>
</head>
<body>
  <div class="wrapper">
    <div class="header">
      <h1>💰 Fairshare</h1>
      <p>Expense splitting made simple</p>
    </div>
    <div class="body">${content}</div>
    <div class="footer">
      You received this because you are a member of a Fairshare group.<br/>
      <a href="${APP_URL}" style="color:#2563eb">Open Fairshare</a>
    </div>
  </div>
</body>
</html>`;
}

// ── 1. Welcome email ──────────────────────────────────────────────────────────
export async function sendWelcomeEmail({ to, name }) {
  await send({
    to,
    subject: 'Welcome to Fairshare 💰',
    html: layout(`
      <h2 style="margin-top:0">Welcome, ${name}! 🎉</h2>
      <p>You're all set to start splitting expenses fairly with your friends and groups.</p>
      <div class="card">
        <strong>Get started in 3 steps:</strong>
        <ol style="margin:12px 0 0; padding-left:20px; line-height:2">
          <li>Create or join a group</li>
          <li>Add expenses as they happen</li>
          <li>Settle up with one click</li>
        </ol>
      </div>
      <a href="${APP_URL}" class="btn">Open Fairshare →</a>
    `),
  });
}

// ── 2. New expense notification ───────────────────────────────────────────────
export async function sendExpenseNotification({ to, recipientName, expense, paidByName, groupName, userShare }) {
  await send({
    to,
    subject: `New expense in ${groupName}: ${expense.description}`,
    html: layout(`
      <h2 style="margin-top:0">New expense added</h2>
      <p><strong>${paidByName}</strong> added an expense in <strong>${groupName}</strong>:</p>
      <div class="card">
        <div style="font-size:18px; font-weight:700; margin-bottom:8px">${expense.description}</div>
        <div class="muted">${expense.category} · ${expense.currency}</div>
        <div style="margin-top:12px; display:flex; justify-content:space-between">
          <span>Total amount</span>
          <span class="amount" style="font-size:18px">${expense.currency === 'JPY' ? '' : '$'}${parseFloat(expense.amount).toFixed(2)}</span>
        </div>
        ${userShare != null ? `
        <div style="margin-top:8px; display:flex; justify-content:space-between; padding-top:8px; border-top:1px solid #e5e7eb">
          <span>Your share</span>
          <span class="red">${expense.currency === 'JPY' ? '' : '$'}${parseFloat(userShare).toFixed(2)}</span>
        </div>` : ''}
      </div>
      <a href="${APP_URL}" class="btn">View in Fairshare →</a>
    `),
  });
}

// ── 3. Settlement notification ────────────────────────────────────────────────
export async function sendSettlementNotification({ to, recipientName, fromName, toName, amount, groupName, direction }) {
  const isReceiving = direction === 'received';
  await send({
    to,
    subject: `Payment ${isReceiving ? 'received' : 'recorded'} in ${groupName}`,
    html: layout(`
      <h2 style="margin-top:0">Payment ${isReceiving ? 'received ✅' : 'recorded'}</h2>
      <div class="card">
        <div style="text-align:center; padding:8px 0">
          <div class="muted" style="margin-bottom:8px">${fromName} paid ${toName}</div>
          <div class="amount">$${parseFloat(amount).toFixed(2)}</div>
          <div class="muted" style="margin-top:8px">in <strong>${groupName}</strong></div>
        </div>
      </div>
      ${isReceiving
        ? `<p class="green">Great news — ${fromName} has settled their debt with you!</p>`
        : `<p>Your payment to <strong>${toName}</strong> has been recorded.</p>`}
      <a href="${APP_URL}" class="btn">View balances →</a>
    `),
  });
}

// ── 4. Group invitation ───────────────────────────────────────────────────────
export async function sendGroupInviteNotification({ to, recipientName, inviterName, groupName, groupEmoji }) {
  await send({
    to,
    subject: `${inviterName} added you to ${groupEmoji} ${groupName}`,
    html: layout(`
      <h2 style="margin-top:0">You've been added to a group</h2>
      <div class="card">
        <div style="font-size:32px; text-align:center; margin-bottom:8px">${groupEmoji}</div>
        <div style="font-size:20px; font-weight:700; text-align:center">${groupName}</div>
        <div class="muted" style="text-align:center; margin-top:4px">Added by ${inviterName}</div>
      </div>
      <p>You can now view expenses, add your own, and settle up with group members.</p>
      <a href="${APP_URL}" class="btn">Open group →</a>
    `),
  });
}

// ── 5. Debt reminder ──────────────────────────────────────────────────────────
export async function sendDebtReminder({ to, recipientName, debts }) {
  const totalOwed = debts.reduce((s, d) => s + d.amount, 0);
  const rows = debts.map((d) => `
    <div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid #e5e7eb">
      <span>${d.groupName} · ${d.creditorName}</span>
      <span class="red">$${parseFloat(d.amount).toFixed(2)} <span class="muted">(${d.ageInDays}d old)</span></span>
    </div>`).join('');

  await send({
    to,
    subject: `Reminder: You have $${totalOwed.toFixed(2)} in outstanding debts`,
    html: layout(`
      <h2 style="margin-top:0">Friendly debt reminder 🔔</h2>
      <p>Hi ${recipientName}, you have the following unsettled expenses:</p>
      <div class="card">${rows}</div>
      <div style="margin-top:16px; display:flex; justify-content:space-between; font-weight:700">
        <span>Total outstanding</span>
        <span class="red">$${totalOwed.toFixed(2)}</span>
      </div>
      <a href="${APP_URL}" class="btn">Settle up now →</a>
    `),
  });
}

// ── 6. Password reset ─────────────────────────────────────────────────────────
export async function sendPasswordResetEmail({ to, name, resetToken }) {
  const resetUrl = `${APP_URL}/reset-password?token=${resetToken}`;
  await send({
    to,
    subject: 'Reset your Fairshare password',
    html: layout(`
      <h2 style="margin-top:0">Password reset request</h2>
      <p>Hi ${name}, we received a request to reset your password.</p>
      <p>Click the button below within <strong>1 hour</strong>. If you didn't request this, ignore this email.</p>
      <a href="${resetUrl}" class="btn">Reset password →</a>
      <p class="muted" style="margin-top:20px; word-break:break-all">
        Or copy this link: ${resetUrl}
      </p>
    `),
  });
}
