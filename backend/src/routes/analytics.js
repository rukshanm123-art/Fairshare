import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { analyzePaymentPatterns } from '../services/predictionService.js';
import { getNetBalance } from '../services/balanceService.js';

const router = Router();
router.use(authenticate);

// GET /api/analytics/summary
router.get('/summary', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const net = await getNetBalance(userId);

    const memberships = await prisma.groupMember.findMany({ where: { userId } });
    const groupIds = memberships.map((m) => m.groupId);

    const [totalExpenses, expenseCount, settlementCount] = await Promise.all([
      prisma.expense.aggregate({
        where: { groupId: { in: groupIds } },
        _sum: { amount: true },
        _count: true,
      }),
      prisma.expense.count({ where: { groupId: { in: groupIds } } }),
      prisma.settlement.count({ where: { groupId: { in: groupIds }, settled: true } }),
    ]);

    res.json({
      totalExpenses: totalExpenses._sum.amount ?? 0,
      expenseCount,
      settlementCount,
      groupCount: groupIds.length,
      netBalance: net,
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/monthly?groupId=
router.get('/monthly', async (req, res, next) => {
  try {
    const { groupId } = req.query;
    const userId = req.user.id;

    let groupIds;
    if (groupId) {
      groupIds = [groupId];
    } else {
      const m = await prisma.groupMember.findMany({ where: { userId } });
      groupIds = m.map((x) => x.groupId);
    }

    const expenses = await prisma.expense.findMany({
      where: { groupId: { in: groupIds } },
      select: { amount: true, date: true, currency: true },
      orderBy: { date: 'asc' },
    });

    // Group by year-month
    const monthly = {};
    for (const e of expenses) {
      const key = `${e.date.getFullYear()}-${String(e.date.getMonth() + 1).padStart(2, '0')}`;
      monthly[key] = (monthly[key] ?? 0) + e.amount;
    }

    res.json(
      Object.entries(monthly).map(([month, total]) => ({ month, total: Math.round(total * 100) / 100 }))
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/categories?groupId=
router.get('/categories', async (req, res, next) => {
  try {
    const { groupId } = req.query;
    const userId = req.user.id;

    let groupIds;
    if (groupId) {
      groupIds = [groupId];
    } else {
      const m = await prisma.groupMember.findMany({ where: { userId } });
      groupIds = m.map((x) => x.groupId);
    }

    const expenses = await prisma.expense.findMany({
      where: { groupId: { in: groupIds } },
      select: { amount: true, category: true },
    });

    const cats = {};
    for (const e of expenses) {
      cats[e.category] = (cats[e.category] ?? 0) + e.amount;
    }

    res.json(
      Object.entries(cats)
        .sort((a, b) => b[1] - a[1])
        .map(([category, total]) => ({ category, total: Math.round(total * 100) / 100 }))
    );
  } catch (err) {
    next(err);
  }
});

// GET /api/analytics/predictions?groupId=
router.get('/predictions', async (req, res, next) => {
  try {
    const { groupId } = req.query;
    if (!groupId) return res.status(400).json({ error: 'groupId required' });
    const predictions = await analyzePaymentPatterns(req.user.id, groupId);
    res.json(predictions);
  } catch (err) {
    next(err);
  }
});

export default router;
