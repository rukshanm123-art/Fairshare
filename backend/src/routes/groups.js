import { Router } from 'express';
import { prisma } from '../config/database.js';
import { authenticate } from '../middleware/auth.js';
import { requireGroupMember } from '../middleware/requireGroupMember.js';
import { getGroupBalance, invalidateBalance } from '../services/balanceService.js';
import { sendGroupInviteNotification } from '../services/emailService.js';

const router = Router();
router.use(authenticate);

// GET /api/groups
router.get('/', async (req, res, next) => {
  try {
    const memberships = await prisma.groupMember.findMany({
      where: { userId: req.user.id },
      include: {
        group: {
          include: {
            members: { include: { user: { select: { id: true, name: true, email: true } } } },
            _count: { select: { expenses: true } },
          },
        },
      },
    });
    const groups = memberships.map((m) => m.group);
    res.json(groups);
  } catch (err) {
    next(err);
  }
});

// POST /api/groups
router.post('/', async (req, res, next) => {
  try {
    const { name, emoji = '💰' } = req.body;
    if (!name) return res.status(400).json({ error: 'name is required' });

    const group = await prisma.group.create({
      data: {
        name,
        emoji,
        members: { create: { userId: req.user.id } },
      },
      include: {
        members: { include: { user: { select: { id: true, name: true, email: true } } } },
      },
    });
    res.status(201).json(group);
  } catch (err) {
    next(err);
  }
});

// GET /api/groups/:id  — membership required
router.get('/:id', requireGroupMember, async (req, res, next) => {
  try {
    const group = await prisma.group.findUnique({
      where: { id: req.params.id },
      include: {
        members: { include: { user: { select: { id: true, name: true, email: true } } } },
        expenses: {
          include: {
            paidBy: { select: { id: true, name: true } },
            splits: { include: { user: { select: { id: true, name: true } } } },
          },
          orderBy: { date: 'desc' },
        },
      },
    });
    if (!group) return res.status(404).json({ error: 'Group not found' });

    const balance = await getGroupBalance(req.params.id);
    res.json({ ...group, balance });
  } catch (err) {
    next(err);
  }
});

// POST /api/groups/:id/members
router.post('/:id/members', async (req, res, next) => {
  try {
    const { email } = req.body;
    if (!email) return res.status(400).json({ error: 'email is required' });

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    const existing = await prisma.groupMember.findUnique({
      where: { userId_groupId: { userId: user.id, groupId: req.params.id } },
    });
    if (existing) return res.status(409).json({ error: 'User already in group' });

    await prisma.groupMember.create({ data: { userId: user.id, groupId: req.params.id } });
    await invalidateBalance(req.params.id);

    // Non-blocking invite email
    prisma.group.findUnique({ where: { id: req.params.id } }).then((group) => {
      if (group) {
        sendGroupInviteNotification({
          to: user.email,
          recipientName: user.name,
          inviterName: req.user.name,
          groupName: group.name,
          groupEmoji: group.emoji,
        }).catch(() => {});
      }
    }).catch(() => {});

    res.status(201).json({ message: 'Member added', userId: user.id });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/groups/:id/members/:userId
router.delete('/:id/members/:userId', async (req, res, next) => {
  try {
    await prisma.groupMember.delete({
      where: { userId_groupId: { userId: req.params.userId, groupId: req.params.id } },
    });
    await invalidateBalance(req.params.id);
    res.json({ message: 'Member removed' });
  } catch (err) {
    next(err);
  }
});

export default router;
