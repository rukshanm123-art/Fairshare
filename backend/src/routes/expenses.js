import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { invalidateBalance } from '../services/balanceService.js';
import { runAllChecks as checkFraud } from '../services/fraudService.js';
import { sendExpenseNotification } from '../services/emailService.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const router = Router();
router.use(authenticate);

// ── File upload (receipts) ────────────────────────────────────────────────────
const storage = multer.diskStorage({
  destination: path.join(__dirname, '../../../uploads'),
  filename: (_, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}${path.extname(file.originalname)}`);
  },
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

// ── helpers ───────────────────────────────────────────────────────────────────
function toCents(n) { return Math.round(n * 100); }
function fromCents(c) { return c / 100; }

function computeSplits(splitType, amount, participants, customSplits = {}) {
  const ids = participants;
  const total = toCents(amount);

  if (splitType === 'equal') {
    const base = Math.floor(total / ids.length);
    const remainder = total - base * ids.length;
    return ids.map((uid, i) => ({
      userId: uid,
      amount: fromCents(base + (i < remainder ? 1 : 0)),
    }));
  }

  if (splitType === 'exact') {
    return ids.map((uid) => ({ userId: uid, amount: customSplits[uid] ?? 0 }));
  }

  if (splitType === 'percentage') {
    return ids.map((uid) => ({
      userId: uid,
      amount: fromCents(Math.round((customSplits[uid] ?? 0) / 100 * total)),
    }));
  }

  if (splitType === 'shares') {
    const totalShares = ids.reduce((s, uid) => s + (customSplits[uid] ?? 1), 0);
    return ids.map((uid, i) => {
      const share = customSplits[uid] ?? 1;
      const cents = i === ids.length - 1
        ? total - ids.slice(0, -1).reduce((s, u) => {
            const sh = customSplits[u] ?? 1;
            return s + Math.round(sh / totalShares * total);
          }, 0)
        : Math.round(share / totalShares * total);
      return { userId: uid, amount: fromCents(cents) };
    });
  }

  if (splitType === 'payer_only') {
    return [{ userId: ids[0], amount }];
  }

  return [];
}

// ── GET /api/expenses ─────────────────────────────────────────────────────────
router.get('/', async (req, res, next) => {
  try {
    const { groupId, category, currency, limit = 50, offset = 0 } = req.query;
    const where = {};
    if (groupId) where.groupId = groupId;
    if (category) where.category = category;
    if (currency) where.currency = currency;

    // Only return expenses from groups the user belongs to
    where.group = {
      members: { some: { userId: req.user.id } },
    };

    const expenses = await prisma.expense.findMany({
      where,
      include: {
        paidBy: { select: { id: true, name: true } },
        splits: { include: { user: { select: { id: true, name: true } } } },
        group: { select: { id: true, name: true, emoji: true } },
      },
      orderBy: { date: 'desc' },
      take: parseInt(limit),
      skip: parseInt(offset),
    });
    res.json(expenses);
  } catch (err) {
    next(err);
  }
});

// ── POST /api/expenses ────────────────────────────────────────────────────────
router.post('/', upload.single('attachment'), async (req, res, next) => {
  try {
    const {
      groupId, description, amount, currency = 'USD',
      category = 'general', paidById, date,
      splitType = 'equal', participants, customSplits,
    } = req.body;

    if (!groupId || !description || !amount || !paidById) {
      return res.status(400).json({ error: 'groupId, description, amount, paidById required' });
    }

    const parsedAmount = parseFloat(amount);
    const parsedParticipants = typeof participants === 'string'
      ? JSON.parse(participants) : (participants || []);
    const parsedCustom = typeof customSplits === 'string'
      ? JSON.parse(customSplits) : (customSplits || {});

    // Compute splits first so rounding check can run inside fraud detection
    const splits = computeSplits(splitType, parsedAmount, parsedParticipants, parsedCustom);

    // Fraud check — pass correct context shape that runAllChecks() expects
    const existingExpenses = await prisma.expense.findMany({ where: { groupId } });
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const fraudWarnings = checkFraud(
      { description, amount: parsedAmount, paidById, date: date ? new Date(date) : new Date() },
      {
        recentExpenses:  existingExpenses.filter((e) => new Date(e.date) >= oneDayAgo),
        groupExpenses:   existingExpenses,
        paymentHistory:  existingExpenses,
        splits,
      }
    );
    const attachmentUrl = req.file ? `/uploads/${req.file.filename}` : null;

    const expense = await prisma.expense.create({
      data: {
        groupId,
        description,
        amount: parsedAmount,
        currency,
        category,
        paidById,
        date: date ? new Date(date) : new Date(),
        splitType,
        attachment: attachmentUrl,
        splits: { create: splits },
      },
      include: {
        paidBy: { select: { id: true, name: true } },
        splits: { include: { user: { select: { id: true, name: true } } } },
      },
    });

    await invalidateBalance(groupId);

    // Non-blocking email notifications to all group members except the payer
    prisma.groupMember.findMany({
      where: { groupId },
      include: { user: { select: { id: true, name: true, email: true } } },
    }).then((members) => {
      const paidByName = expense.paidBy?.name ?? 'Someone';
      for (const { user } of members) {
        if (user.id === paidById) continue; // don't notify the payer themselves
        const userSplit = splits.find((s) => s.userId === user.id);
        sendExpenseNotification({
          to: user.email,
          recipientName: user.name,
          expense,
          paidByName,
          groupName: groupId, // will be replaced below if group name found
          userShare: userSplit?.amount ?? null,
        }).catch(() => {});
      }
    }).catch(() => {});

    res.status(201).json({ expense, fraudWarnings });
  } catch (err) {
    next(err);
  }
});

// ── PUT /api/expenses/:id ─────────────────────────────────────────────────────
router.put('/:id', upload.single('attachment'), async (req, res, next) => {
  try {
    const existing = await prisma.expense.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Expense not found' });

    const {
      description, amount, currency, category, paidById, date,
      splitType, participants, customSplits,
    } = req.body;

    const parsedAmount = amount ? parseFloat(amount) : existing.amount;
    const parsedParticipants = typeof participants === 'string'
      ? JSON.parse(participants) : (participants || []);
    const parsedCustom = typeof customSplits === 'string'
      ? JSON.parse(customSplits) : (customSplits || {});

    // Recompute splits if needed
    if (participants) {
      await prisma.expenseSplit.deleteMany({ where: { expenseId: req.params.id } });
      const splits = computeSplits(
        splitType || existing.splitType, parsedAmount, parsedParticipants, parsedCustom
      );
      await prisma.expenseSplit.createMany({
        data: splits.map((s) => ({ ...s, expenseId: req.params.id })),
      });
    }

    const updated = await prisma.expense.update({
      where: { id: req.params.id },
      data: {
        ...(description && { description }),
        ...(amount && { amount: parsedAmount }),
        ...(currency && { currency }),
        ...(category && { category }),
        ...(paidById && { paidById }),
        ...(date && { date: new Date(date) }),
        ...(splitType && { splitType }),
        ...(req.file && { attachment: `/uploads/${req.file.filename}` }),
      },
      include: {
        paidBy: { select: { id: true, name: true } },
        splits: { include: { user: { select: { id: true, name: true } } } },
      },
    });

    await invalidateBalance(existing.groupId);
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/expenses/:id ──────────────────────────────────────────────────
router.delete('/:id', async (req, res, next) => {
  try {
    const expense = await prisma.expense.findUnique({ where: { id: req.params.id } });
    if (!expense) return res.status(404).json({ error: 'Expense not found' });

    await prisma.expense.delete({ where: { id: req.params.id } });
    await invalidateBalance(expense.groupId);
    res.json({ message: 'Expense deleted' });
  } catch (err) {
    next(err);
  }
});

export default router;
