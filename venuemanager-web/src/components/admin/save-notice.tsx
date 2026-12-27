'use client';

import { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import { useHasUnsavedChanges } from '@/lib/unsaved-changes';

/**
 * Quiet note shown after the first save of a visit. There is no Publish step:
 * the websites refresh their data from the API every few minutes, so saved
 * changes appear on their own. This tells the venue that, without a pop-up
 * on every save. Hidden while the page has edits that are not saved yet.
 */
export function SaveNotice() {
  const [hasSaved, setHasSaved] = useState(false);
  const hasUnsavedChanges = useHasUnsavedChanges();

  // api.ts fires 'content-saved' after any successful change
  useEffect(() => {
    const handler = () => setHasSaved(true);
    window.addEventListener('content-saved', handler);
    return () => window.removeEventListener('content-saved', handler);
  }, []);

  if (!hasSaved || hasUnsavedChanges) return null;

  return (
    <div className="border-b bg-muted/50 px-4 py-2">
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Check className="h-4 w-4 shrink-0" />
        Saved. Changes show on your website within about 5 minutes.
      </p>
    </div>
  );
}
