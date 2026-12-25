import { AppState, AppStateStatus } from 'react-native';
import { BASE_URL } from './apiConfig';
import { getAuthTokens } from './tokenStorage';
import { showGlobalToast } from '../components/Toast/ToastContext';

export interface OrderRealtimeEvent {
  type: string;
  orderId: number;
  orderNumber: string;
  status: number;
  statusText: string;
  storeName?: string;
  riderName?: string;
  riderPhone?: string;
  title?: string;
  message: string;
}

type OrderListener = (evt: OrderRealtimeEvent) => void;

const listeners = new Set<OrderListener>();
let ws: WebSocket | null = null;
let started = false;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnectAttempt = 0;
let appStateSub: { remove: () => void } | null = null;

function buildWsUrl(token: string): string {
  const root = BASE_URL.replace(/\/api\/?$/i, '');
  const wsRoot = root.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
  return `${wsRoot}/ws/orders?access_token=${encodeURIComponent(token)}`;
}

function clearReconnectTimer() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
}

function scheduleReconnect() {
  clearReconnectTimer();
  if (!started || AppState.currentState !== 'active') return;
  const delays = [2000, 5000, 12000, 30000];
  const delay = delays[Math.min(reconnectAttempt, delays.length - 1)];
  reconnectAttempt += 1;
  reconnectTimer = setTimeout(() => {
    connectSocket();
  }, delay);
}

async function connectSocket() {
  if (!started || AppState.currentState !== 'active') return;
  if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
    return;
  }

  try {
    const tokens = await getAuthTokens();
    if (!tokens?.accessToken) {
      return;
    }

    const url = buildWsUrl(tokens.accessToken);
    const socket = new WebSocket(url);
    ws = socket;

    socket.onopen = () => {
      reconnectAttempt = 0;
      clearReconnectTimer();
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data || '{}')) as OrderRealtimeEvent;
        if (data && data.type === 'order.status') {
          if (data.message) {
            showGlobalToast(data.message, 'info', 4200);
          }
          listeners.forEach((cb) => {
            try {
              cb(data);
            } catch {
              // Keep other listeners healthy
            }
          });
        }
      } catch {
        // Ignore non-JSON frames
      }
    };

    socket.onerror = () => {
      // Handled via onclose reconnect
    };

    socket.onclose = () => {
      if (ws === socket) {
        ws = null;
      }
      scheduleReconnect();
    };
  } catch {
    scheduleReconnect();
  }
}

function handleAppStateChange(nextState: AppStateStatus) {
  if (!started) return;
  if (nextState === 'active') {
    reconnectAttempt = 0;
    connectSocket();
  } else {
    clearReconnectTimer();
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore
      }
      ws = null;
    }
  }
}

/**
 * Starts the single lightweight WebSocket channel for authenticated users.
 * Sends zero polling requests while idle and disconnects automatically in background.
 */
export function startOrderRealtime() {
  if (!appStateSub) {
    appStateSub = AppState.addEventListener('change', handleAppStateChange);
  }
  started = true;
  reconnectAttempt = 0;
  connectSocket();
}

export function stopOrderRealtime() {
  started = false;
  clearReconnectTimer();
  if (ws) {
    try {
      ws.close();
    } catch {
      // ignore
    }
    ws = null;
  }
}

export function subscribeOrderRealtime(listener: OrderListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
