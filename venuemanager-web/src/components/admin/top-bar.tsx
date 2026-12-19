'use client';

import Link from 'next/link';
import { Home } from 'lucide-react';
import { SidebarTrigger } from '@/components/ui/sidebar';
import { Separator } from '@/components/ui/separator';
import { useFeatures } from '@/lib/features';
import { confirmLeave } from '@/lib/unsaved-changes';

/** Admin top bar: sidebar button, and the venue's name as a link to the dashboard. */
export function TopBar() {
  const { venueName } = useFeatures();

  return (
    <header className="flex h-12 md:h-16 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="-ml-2 size-10" />
      <Separator orientation="vertical" className="h-4" />
      <Link
        href="/admin"
        onNavigate={(e) => {
          if (!confirmLeave()) e.preventDefault();
        }}
        className="flex h-10 min-w-0 items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-accent"
      >
        <Home className="h-4 w-4 shrink-0" />
        <span className="truncate">{venueName || 'Venue Manager'}</span>
      </Link>
    </header>
  );
}
