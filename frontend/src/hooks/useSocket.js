import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { useAppStore } from '../store/appStore.js';

const SOCKET_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001';

let socket = null;

export function useSocket(groupId) {
  const setSocketConnected = useAppStore((s) => s.setSocketConnected);
  const fetchBalance       = useAppStore((s) => s.fetchBalance);
  const addNotification    = useAppStore((s) => s.addNotification);
  const token              = useAppStore((s) => s.token);
  const joinedGroup        = useRef(null);

  useEffect(() => {
    if (!token) return;

    if (!socket) {
      socket = io(SOCKET_URL, { auth: { token }, transports: ['websocket'] });

      socket.on('connect',    () => setSocketConnected(true));
      socket.on('disconnect', () => setSocketConnected(false));

      socket.on('balance-update', ({ groupId: gid }) => {
        fetchBalance(gid);
      });

      socket.on('expense-added', ({ expense }) => {
        addNotification(`New expense: ${expense.description}`, 'info');
      });

      socket.on('settlement-updated', () => {
        addNotification('A settlement was recorded', 'success');
      });
    }

    // Join the active group room
    if (groupId && groupId !== joinedGroup.current) {
      if (joinedGroup.current) socket.emit('leave-group', { groupId: joinedGroup.current });
      socket.emit('join-group', { groupId });
      joinedGroup.current = groupId;
    }

    return () => {
      // Don't disconnect on every re-render — keep the singleton alive
    };
  }, [token, groupId]);

  return socket;
}
