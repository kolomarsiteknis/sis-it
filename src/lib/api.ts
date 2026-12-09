import { useEffect, useRef, useState } from 'react';
import { isStaticDemo, staticApiRequest } from './staticDemo';

export { isStaticDemo, resetStaticDemo, PROTOTYPE_BUILD_LABEL } from './staticDemo';
import type {
  Announcement,
  FacilityItem,
  GalleryItem,
  PpdbWave,
  RealtimeMessage,
  SchoolIdentity,
  SisitDatabase,
  UnitCode,
  UserAccount,
  WebSectionConfig,
} from '../shared/types';

export interface PublicWebPayload {
  identity: SchoolIdentity;
  webSections: WebSectionConfig[];
  ppdbWaves: PpdbWave[];
  announcements: Announcement[];
  facilities: FacilityItem[];
  gallery: GalleryItem[];
  alumniSummary: {
    total: number;
    byPathway: Record<'KULIAH' | 'BEKERJA' | 'MONDOK' | 'LANJUT_JENJANG', number>;
    featured: Array<{ id: string; name: string; unit: UnitCode; graduationYear: string; institutionName: string; pathway: string }>;
  };
  unitStats: Record<UnitCode, number>;
}

// Session token held in JS memory (never localStorage) for security
let memoryAuthToken: string | null = null;

export function setAuthToken(token: string | null): void {
  memoryAuthToken = token;
}

export function getAuthToken(): string | null {
  return memoryAuthToken;
}

export async function apiRequest<T>(url: string, options: RequestInit = {}): Promise<T> {
  if (isStaticDemo) return staticApiRequest<T>(url, options);
  const headers = new Headers(options.headers || {});
  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryAuthToken) {
    headers.set('Authorization', `Bearer ${memoryAuthToken}`);
  }
  const res = await fetch(url, { ...options, headers });
  const rawText = await res.text();
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      if (res.ok) {
        throw new Error('Respons server tidak valid (bukan JSON). Silakan muat ulang halaman.');
      }
    }
  }
  if (!res.ok) {
    const errMsg = typeof data.error === 'string' && data.error ? data.error : `Permintaan gagal (${res.status})`;
    throw new Error(errMsg);
  }
  return data as T;
}

export function fetchPublicWeb(): Promise<PublicWebPayload> {
  return apiRequest<PublicWebPayload>('/api/public');
}

export async function loginAccount(email: string, password: string): Promise<{ token: string; user: UserAccount }> {
  const res = await apiRequest<{ token?: string; user?: UserAccount }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
  if (!res?.token || !res?.user || !res.user.role) {
    throw new Error('Respons login tidak lengkap dari server. Silakan coba masuk kembali.');
  }
  return { token: res.token, user: res.user };
}

export function fetchWorkspace(): Promise<{ user: UserAccount; data: SisitDatabase }> {
  return apiRequest<{ user: UserAccount; data: SisitDatabase }>('/api/workspace');
}

export function useRealtimeSync(onEvent: (msg: RealtimeMessage) => void) {
  const [connected, setConnected] = useState(false);
  const handlerRef = useRef(onEvent);
  handlerRef.current = onEvent;

  useEffect(() => {
    if (isStaticDemo) return;
    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let unmounted = false;

    const connect = () => {
      if (unmounted) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!unmounted) setConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as RealtimeMessage;
          handlerRef.current(parsed);
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!unmounted) {
          setConnected(false);
          reconnectTimer = setTimeout(connect, 2500);
        }
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      unmounted = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  return { connected };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const ROLE_LABELS: Record<UserAccount['role'], string> = {
  YAYASAN: 'Yayasan',
  KEPALA_UNIT: 'Kepala Unit',
  TU: 'TU / Admin Unit',
  GURU: 'Guru',
  WALI_KELAS: 'Wali Kelas',
  SISWA: 'Siswa',
  ORANG_TUA: 'Orang Tua',
};
