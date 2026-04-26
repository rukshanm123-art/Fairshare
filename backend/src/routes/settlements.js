import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { requireGroupMember } from '../middleware/requireGroupMember.js';
import { getGroupBalance, invalidateBalance } from '../services/balanceService.js';
import { analyzePaymentPatterns } from '../services/predictionService.js';
import { getDebtTimeline } from '../services/timelineService.js';
import { sendSettlementNotification } from '../services/emailService.js';
import {
  buildDebtGraph,
  crossGroupOptimal,
  settleWithPayer,
  humanMode,
} from '../algorithms/graphEngine.js';

const router = Router();
router.use(authenticate);

// GET /api/settlements?groupId=&mode=optimal|cross|payer|fastest|fair|social
router.get('/', requireGroupMember, async (req, res, next) => {
  try {
    const { groupId, mode = 'optimal' } = req.query;
    if (!groupId) return res.status(400).json({ error: 'groupId is required' });

    const balance = await getGroupBalance(groupId);

    if (mode === 'cross') {
      // ⚠️  ADVANCED / EXPERIMENTAL MODE
      // Cross-group optimization merges all balances across every group the user
      // belongs to and solves globally. This minimises total payments across groups
      // but can produce socially unintuitive results — e.g. someone in a "flatmates"
      // group settling a debt that originated in a separate "trip" group.
      // Caller must pass ?advanced=true to opt in; otherwise return an explanation.
      if (req.query.advanced !== 'true') {
        return res.status(400).json({
          error: 'Cross-group optimisation is an advanced feature that merges all your group debts. ' +
                 'Pass ?advanced=true to confirm you understand settlements may span multiple groups.',
          mode: 'cross',
          requiresConfirmation: true,
        });
      }

      const memberships = await prisma.groupMember.findMany({
        where: { userId: req.user.id },
        include: {
          group: {
            include: { expenses: { include: { splits: true } } },
          },
        },
      });
      const groups = memberships.map((m) => ({
        id: m.group.id,
        expenses: m.group.expenses,
      }));
      const settlements = crossGroupOptimal(groups);
      return res.json({
        settlements,
        mode: 'cross',
        warning: 'These settlements span multiple groups. Make sure all parties agree before paying.',
      });
    }

    if (mode === 'payer') {
      const expenses = await prisma.expense.findMany({
        where: { groupId },
        include: { splits: true },
      });
      const settlements = settleWithPayer(expenses);
      return res.json({ settlements, mode: 'payer' });
    }

    // Human modes: fastest | fair | social
    if (['fastest', 'fair', 'social'].includes(mode)) {
      const balanceMap = new Map(balance.balances.map((b) => [b.userId, b.balance]));
      const userMap = Object.fromEntries(balance.balances.map((b) => [b.userId, b.name]));

      // 'fair' needs the actual debt graph (direct creditor edges)
      // 'social' needs past settlement history (interaction frequency)
      let modeOptions = {};

      if (mode === 'fair') {
        const expenses = await prisma.expense.findMany({
          where: { groupId },
          include: { splits: true },
        });
        modeOptions.graph = buildDebtGraph(expenses);
      }

      if (mode === 'social') {
        const history = await prisma.settlement.findMany({
          where: { groupId, settled: true },
          select: { fromUserId: true, toUserId: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
          take: 200,
        });
        // Normalize to { from, to } shape expected by humanMode
        modeOptions.history = history.map((h) => ({ from: h.fromUserId, to: h.toUserId }));
      }

      const settlements = humanMode(balanceMap, mode, modeOptions);
      const enriched = settlements.map((s) => ({
        ...s,
        fromName: userMap[s.from] ?? s.from,
        toName: userMap[s.to] ?? s.to,
      }));
      return res.json({ settlements: enriched, mode });
    }

    // Default: optimal (already computed in balance)
    res.json({ settlements: balance.settlements, balances: balance.balances, mode: 'optimal' });
  } catch (err) {
    next(err);
  }
});

// POST /api/settlements/:id/settle — mark a settlement as paid
//
// Authorization enforced:
//   1. Caller must be a member of the target group.
//   2. Caller must be one of the two parties (fromUserId or toUserId).
//   3. For existing settlements, the record must belong to a group the caller is in.
router.post('/:id/settle', async (req, res, next) => {
  try {
    const callerId = req.user.id;

    // ── Branch A: create a new settlement record and mark it settled immediately ──
    if (req.params.id === 'new') {
      const { fromUserId, toUserId, amount, groupId } = req.body;

      if (!fromUserId || !toUserId || !amount || !groupId) {
        return res.status(400).json({ error: 'fromUserId, toUserId, amount, groupId are required' });
      }

      // 1. Caller must be in the group
      const callerMembership = await prisma.groupMember.findUnique({
        where: { userId_groupId: { userId: callerId, groupId } },
      });
      if (!callerMembership) {
        return res.status(403).json({ error: 'You are not a member of this group' });
      }

      // 2. Caller must be one of the two parties
      if (callerId !== fromUserId && callerId !== toUserId) {
        return res.status(403).json({
          error: 'You can only record settlements that involve you as a party',
        });
      }

      // 3. Both parties must actually be in the group
      const [fromMember, toMember] = await Promise.all([
        prisma.groupMember.findUnique({
          where: { userId_groupId: { userId: fromUserId, groupId } },
        }),
        prisma.groupMember.findUnique({
          where: { userId_groupId: { userId: toUserId, groupId } },
        }),
      ]);
      if (!fromMember || !toMember) {
        return res.status(400).json({ error: 'Both parties must be members of the group' });
      }

      const settlement = await prisma.settlement.create({
        data: {
          fromUserId,
          toUserId,
          amount: parseFloat(amount),
          groupId,
          settled: true,
          settledAt: new Date(),
        },
      });

      await invalidateBalance(groupId);

      // Non-blocking email to both parties
      notifySettlement(settlement, callerId).catch(() => {});

      return res.status(201).json(settlement);
    }

    // ── Branch B: mark an existing settlement record as settled ──────────────
    const existing = await prisma.settlement.findUnique({
      where: { id: req.params.id },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Settlement not found' });
    }

    // 1. Caller must be in the group this settlement belongs to
    const callerMembership = await prisma.groupMember.findUnique({
      where: { userId_groupId: { userId: callerId, groupId: existing.groupId } },
    });
    if (!callerMembership) {
      return res.status(403).json({ error: 'You do not have access to this settlement' });
    }

    // 2. Caller must be one of the two parties
    if (callerId !== existing.fromUserId && callerId !== existing.toUserId) {
      return res.status(403).json({
        error: 'You can only mark settlements that involve you as a party',
      });
    }

    // 3. Prevent double-settling
    if (existing.settled) {
      return res.status(409).json({ error: 'Settlement is already marked as paid' });
    }

    const settlement = await prisma.settlement.update({
      where: { id: req.params.id },
      data: { settled: true, settledAt: new Date() },
    });

    await invalidateBalance(existing.groupId);

    // Non-blocking email to both parties
    notifySettlement(settlement, callerId).catch(() => {});

    return res.json(settlement);
  } catch (err) {
    next(err);
  }
});

// ── Email helper (used in both branches above) ────────────────────────────────
async function notifySettlement(settlement, callerId) {
  const [fromUser, toUser, group] = await Promise.all([
    prisma.user.findUnique({ where: { id: settlement.fromUserId }, select: { name: true, email: true } }),
    prisma.user.findUnique({ where: { id: settlement.toUserId },   select: { name: true, email: true } }),
    prisma.group.findUnique({ where: { id: settlement.groupId },   select: { name: true } }),
  ]);
  if (!fromUser || !toUser || !group) return;

  const shared = { fromName: fromUser.name, toName: toUser.name, amount: settlement.amount, groupName: group.name };

  // Notify the receiver (toUser)
  sendSettlementNotification({ to: toUser.email, recipientName: toUser.name, ...shared, direction: 'received' }).catch(() => {});
  // Notify the payer (fromUser) only if they didn't initiate the record
  if (settlement.fromUserId !== callerId) {
    sendSettlementNotification({ to: fromUser.email, recipientName: fromUser.name, ...shared, direction: 'paid' }).catch(() => {});
  }
}

// GET /api/settlements/suggestions
router.get('/suggestions', async (req, res, next) => {
  try {
    const { groupId } = req.query;
    if (!groupId) return res.status(400).json({ error: 'groupId is required' });
    const suggestions = await analyzePaymentPatterns(req.user.id, groupId);
    res.json(suggestions);
  } catch (err) {
    next(err);
  }
});

// GET /api/settlements/timeline?groupId=   (groupId is optional)
// Returns the logged-in user's outstanding debts sorted oldest-first.
// If groupId is provided it is used as a filter — only debts in that group.
router.get('/timeline', async (req, res, next) => {
  try {
    const { groupId } = req.query; // optional
    const timeline = await getDebtTimeline(req.user.id);

    const result = groupId
      ? timeline.filter((item) => item.groupId === groupId)
      : timeline;

    res.json(result);
  } catch (err) {
    next(err);
  }
});

// GET /api/settlements/history
router.get('/history', async (req, res, next) => {
  try {
    const { groupId } = req.query;
    const where = { settled: true };
    if (groupId) where.groupId = groupId;

    const history = await prisma.settlement.findMany({
      where,
      include: {
        fromUser: { select: { id: true, name: true } },
        toUser: { select: { id: true, name: true } },
        group: { select: { id: true, name: true } },
      },
      orderBy: { settledAt: 'desc' },
      take: 50,
    });
    res.json(history);
  } catch (err) {
    next(err);
  }
});

export default router;
