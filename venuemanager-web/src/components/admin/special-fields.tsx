'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';

interface SpecialText {
  title: string;
  availability?: string;
  description?: string;
}

/** The text of a special: used when creating one and when editing it. */
export function SpecialFields({
  value,
  onChange,
}: {
  value: SpecialText;
  onChange: (changes: Partial<SpecialText>) => void;
}) {
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="special-title">Title</Label>
        <Input
          id="special-title"
          placeholder="e.g. Winter warmer"
          maxLength={255}
          value={value.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="special-availability">How long is it on? (optional)</Label>
        <Input
          id="special-availability"
          placeholder="e.g. Until the end of January"
          maxLength={255}
          value={value.availability || ''}
          onChange={(e) => onChange({ availability: e.target.value })}
        />
        <p className="text-sm text-muted-foreground">
          Only text for your customers: the special stays on the website until you switch it off.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="special-description">Description (optional)</Label>
        <Textarea
          id="special-description"
          placeholder="What it is, what comes with it, the price"
          rows={5}
          value={value.description || ''}
          onChange={(e) => onChange({ description: e.target.value })}
        />
      </div>
    </div>
  );
}
