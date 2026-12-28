'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { recordPageOpened } from '@/lib/api';

/** Tells the API which admin page was opened, so we can see which features are used. */
export function PageCounter() {
  // /admin is the dashboard; /admin/menus/12 counts as menus
  const page = usePathname().split('/')[2] || 'dashboard';

  useEffect(() => {
    recordPageOpened(page);
  }, [page]);

  return null;
}
