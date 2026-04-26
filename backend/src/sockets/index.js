import { invalidateBalance } from '../services/balanceService.js';
import { getGroupBalance } from '../services/balanceService.js';

/**
 * Attaches all Socket.io event handlers.
 * @param {import('socket.io').Server} io
 */
export function registerSockets(io) {
  io.on('connection', (socket) => {
    console.log(`[Socket] Client connected: ${socket.id}`);

    // ── Join a group room ───────────────────────────────────────────────────
    socket.on('join-group', ({ groupId }) => {
      if (!groupId) return;
      socket.join(`group:${groupId}`);
      console.log(`[Socket] ${socket.id} joined group:${groupId}`);
    });

    // ── Leave a group room ──────────────────────────────────────────────────
    socket.on('leave-group', ({ groupId }) => {
      if (!groupId) return;
      socket.leave(`group:${groupId}`);
    });

    // ── Expense added (emitted by REST route after DB write) ────────────────
    socket.on('expense-added', async ({ expense, groupId }) => {
      try {
        await invalidateBalance(groupId);
        const balance = await getGroupBalance(groupId);
        io.to(`group:${groupId}`).emit('expense-added', { expense, groupId });
        io.to(`group:${groupId}`).emit('balance-update', { groupId, balances: balance.balances });
      } catch (err) {
        console.error('[Socket] expense-added error:', err.message);
      }
    });

    // ── Expense deleted ─────────────────────────────────────────────────────
    socket.on('expense-deleted', async ({ expenseId, groupId }) => {
      try {
        await invalidateBalance(groupId);
        const balance = await getGroupBalance(groupId);
        io.to(`group:${groupId}`).emit('expense-deleted', { expenseId, groupId });
        io.to(`group:${groupId}`).emit('balance-update', { groupId, balances: balance.balances });
      } catch (err) {
        console.error('[Socket] expense-deleted error:', err.message);
      }
    });

    // ── Settlement recorded ─────────────────────────────────────────────────
    socket.on('settlement-updated', async ({ settlement }) => {
      try {
        if (settlement?.groupId) {
          await invalidateBalance(settlement.groupId);
          const balance = await getGroupBalance(settlement.groupId);
          io.to(`group:${settlement.groupId}`).emit('settlement-updated', { settlement });
          io.to(`group:${settlement.groupId}`).emit('balance-update', {
            groupId: settlement.groupId,
            balances: balance.balances,
          });
        }
      } catch (err) {
        console.error('[Socket] settlement-updated error:', err.message);
      }
    });

    socket.on('disconnect', (reason) => {
      console.log(`[Socket] ${socket.id} disconnected: ${reason}`);
    });
  });
}
