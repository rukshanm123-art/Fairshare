import { prisma } from '../config/database.js';

/**
 * Express middleware — ensures the authenticated user is a member of the
 * group referenced by req.params.id or req.query.groupId.
 *
 * Usage:
 *   router.get('/:id', requireGroupMember, handler)
 *   router.get('/',    requireGroupMember, handler)  // reads req.query.groupId
 */
export async function requireGroupMember(req, res, next) {
  const groupId = req.params.id ?? req.query.groupId;
  if (!groupId) return next(); // no group context — let route handle validation

  const membership = await prisma.groupMember.findUnique({
    where: { userId_groupId: { userId: req.user.id, groupId } },
  }).catch(() => null);

  if (!membership) {
    return res.status(403).json({
      error: 'You are not a member of this group',
    });
  }

  req.groupId = groupId;
  next();
}
