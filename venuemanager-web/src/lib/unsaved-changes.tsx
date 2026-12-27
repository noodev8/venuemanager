'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { Check, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';

/*
  Unsaved changes guard for the pages with a Save button (hours, venue info,
  menu and special details). SaveButton shows whether there is anything to save.
  While a page has edits it hasn't saved:
  - closing the tab or reloading asks first (browser's own prompt)
  - in-app links that call confirmLeave() ask first (sidebar, back arrow, sign out)
  - UnsavedBar shows a Save button pinned to the bottom of the screen, so a
    long page on a phone doesn't need scrolling back to the top to save
  - the "Saved" notice at the top is hidden (see save-notice.tsx)
*/

// Pages currently holding unsaved edits (normally 0 or 1)
let dirtyPages = 0;

// Told whenever dirtyPages changes
const listeners = new Set<() => void>();

function changeDirtyPages(by: 1 | -1) {
  dirtyPages += by;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True while any page holds unsaved edits. */
export function useHasUnsavedChanges() {
  return useSyncExternalStore(subscribe, () => dirtyPages > 0, () => false);
}

export function useUnsavedChanges(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    changeDirtyPages(1);
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => {
      changeDirtyPages(-1);
      window.removeEventListener('beforeunload', onBeforeUnload);
    };
  }, [dirty]);
}

// True when it's fine to leave: nothing unsaved, or the user agreed to lose it
export function confirmLeave(): boolean {
  return dirtyPages === 0 || window.confirm('You have unsaved changes. Leave without saving them?');
}

/** The Save button at the top of a page: greyed out as "Saved" until there is something to save. */
export function SaveButton({
  isDirty,
  isSaving,
  onSave,
}: {
  isDirty: boolean;
  isSaving: boolean;
  onSave: () => void;
}) {
  const Icon = isDirty || isSaving ? Save : Check;
  return (
    <Button
      onClick={onSave}
      disabled={!isDirty || isSaving}
      variant={isDirty || isSaving ? 'default' : 'secondary'}
    >
      <Icon className="h-4 w-4 mr-2" />
      {isSaving ? 'Saving...' : isDirty ? 'Save changes' : 'Saved'}
    </Button>
  );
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
          {isSaving ? 'Saving...' : 'Save changes'}
        </Button>
      </div>
    </div>
  );
}
