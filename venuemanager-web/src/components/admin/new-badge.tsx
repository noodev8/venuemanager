import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

/** Marks a recently released feature. Which ones: NEW_FEATURES in lib/features.tsx. */
export function NewBadge({ className }: { className?: string }) {
  return <Badge className={cn('bg-green-700 px-1.5 text-[11px] text-white', className)}>NEW</Badge>;
}
