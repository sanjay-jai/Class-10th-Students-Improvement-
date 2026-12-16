/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import type { PortalMeta, PortalSession } from './types/portal';
import { PortalLogin } from './components/PortalLogin';
import { StudentDashboard } from './components/StudentDashboard';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [metaError, setMetaError] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [session, setSession] = useState<PortalSession | null>(null);

  const fetchMeta = useCallback(async () => {
    setMetaError(null);
    try {
      const res = await fetch('/api/portal-meta');
      const body = (await res.json()) as PortalMeta & { error?: string };
      if (!res.ok) {
        setMetaError(body.error ?? 'Unable to load sheet summary.');
      }
    } catch {
      setMetaError('Unable to reach portal server.');
    }
  }, []);

  useEffect(() => {
    void fetchMeta();
  }, [fetchMeta]);

  const handleSync = async () => {
    setIsSyncing(true);
    setMetaError(null);
    try {
      const headers: Record<string, string> = {};
      if (session?.token) {
        headers.Authorization = `Bearer ${session.token}`;
      }
      const res = await fetch('/api/sync', { method: 'POST', headers });
      const body = (await res.json()) as {
        meta?: PortalMeta;
        session?: PortalSession;
        error?: string;
      };
      if (!res.ok) {
        setMetaError(body.error ?? 'Sync failed.');
        return;
      }
      if (body.session) {
        setSession(body.session);
      } else {
        await fetchMeta();
      }
    } catch {
      setMetaError('Sync failed.');
    } finally {
      setIsSyncing(false);
    }
  };

  if (session?.kind === 'student') {
    return (
      <StudentDashboard
        session={session}
        onLogout={() => setSession(null)}
      />
    );
  }

  if (session?.kind === 'admin') {
    return (
      <AdminDashboard
        session={session}
        isSyncing={isSyncing}
        onSync={handleSync}
        onLogout={() => setSession(null)}
      />
    );
  }

  return (
    <PortalLogin
      metaError={metaError}
      onLoginSuccess={setSession}
    />
  );
}
