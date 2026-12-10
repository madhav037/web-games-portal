'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { adminApi } from '../../lib/admin';
import { AdminSkeleton } from './admin-states';
import { useAdminRefusal } from './admin-shell';

export function AdminHome() {
  const router = useRouter();
  const refused = useAdminRefusal();

  useEffect(() => {
    const controller = new AbortController();
    adminApi(controller.signal)
      .listAdminReports({ limit: 1 })
      .then(({ data }) => router.replace(data.length > 0 ? '/admin/reports' : '/admin/games'))
      .catch((error: unknown) => {
        if (!controller.signal.aborted && !refused(error)) router.replace('/admin/games');
      });
    return () => controller.abort();
  }, [router, refused]);

  return <AdminSkeleton />;
}
