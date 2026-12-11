import { io } from 'socket.io-client';
import { tokenStore } from '../api.js';

// In development Vite proxies /socket.io to the Node server. In production set VITE_SOCKET_URL if the API is on another domain.
export const connectSocket = () =>
  io(import.meta.env.VITE_SOCKET_URL || undefined, { auth: { token: tokenStore.get() }, transports: ['websocket', 'polling'] });
