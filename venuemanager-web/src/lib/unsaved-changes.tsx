'use client';

import { useEffect } from 'react';
import { Save } from 'lucide-react';
import { Button } from '@/components/ui/button';

/*
  Unsaved changes guard for the pages with a Save button (hours, venue info,
  menu details). While a page has edits it hasn't saved:
  - closing the tab or reloading asks first (browser's own prompt)
  - in-app links that call confirmLeave() ask first (sidebar, back arrow, sign out)
  - UnsavedBar shows a Save button pinned to the bottom of the screen, so a
    long page on a phone doesn't need scrolling back to the top to save
*/

// Pages currently holding unsaved edits (normally 0 or 1)
let dirtyPages = 0;

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    dirtyPages++;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      dirtyPages--;
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty]);
}

// True when it's fine to leave: nothing unsaved, or the user agreed to lose it
export function confirmLeave(): boolean {
  return dirtyPages === 0 || window.confirm('You have unsaved changes. Leave without saving them?');
}

export function UnsavedBar({
  show,
  isSaving,
  onSave,
}: {
  show: boolean;
  isSaving: boolean;
  onSave: () => void;
}) {
  if (!show) return null;
  return (
    <div className="sticky bottom-0 z-10 -mx-4 md:-mx-6 border-t bg-background/95 backdrop-blur px-4 md:px-6 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">You have unsaved changes</p>
        <Button onClick={onSave} disabled={isSaving}>
          <Save className="h-4 w-4 mr-2" />
          {isSaving ? 'Saving...' : 'Save'}
        </Button>
      </div>
    </div>
  );
}
