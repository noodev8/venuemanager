'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useFeatures } from '@/lib/features';
import { getHours, updateHours, OpeningHours, DayHours } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import { Plus, Trash2, Copy } from 'lucide-react';
import { useUnsavedChanges, SaveButton, UnsavedBar } from '@/lib/unsaved-changes';

const DAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

const DAY_LABELS: Record<string, string> = {
  monday: 'Monday',
  tuesday: 'Tuesday',
  wednesday: 'Wednesday',
  thursday: 'Thursday',
  friday: 'Friday',
  saturday: 'Saturday',
  sunday: 'Sunday',
};

export default function HoursPage() {
  const { user } = useAuth();
  const { has } = useFeatures();
  const [hours, setHours] = useState<OpeningHours | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  // Hours as last loaded or saved, to tell when there are unsaved edits
  const [savedJson, setSavedJson] = useState('');
  const isDirty = hours !== null && JSON.stringify(hours) !== savedJson;
  useUnsavedChanges(isDirty);

  // Load on open; ignore the answer if the user changed meanwhile
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getHours(user.venue_id).then((res) => {
      if (cancelled) return;
      const defaultHours: OpeningHours = {
        regular: DAYS.map((day) => ({
          day,
          isClosed: false,
          periods: [{ open: '12:00', close: '23:00' }],
        })),
        specialNotice: '',
      };

      const loaded =
        res.return_code === 'SUCCESS' && res.hours && (res.hours as unknown as OpeningHours).regular?.length > 0
          ? (res.hours as unknown as OpeningHours)
          : defaultHours;
      setHours(loaded);
      // A new venue has no hours stored yet: the defaults shown still need saving
      const nothingStored = res.return_code === 'SUCCESS' && loaded === defaultHours;
      setSavedJson(nothingStored ? '' : JSON.stringify(loaded));
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleSave = async () => {
    if (!user || !hours) return;
    setIsSaving(true);

    const res = await updateHours(user.venue_id, hours);
    if (res.return_code === 'SUCCESS') {
      setSavedJson(JSON.stringify(hours));
      toast.success('Saved!');
    } else {
      toast.error(res.message || 'Failed to save hours');
    }
    setIsSaving(false);
  };

  const updateDay = (dayIndex: number, updates: Partial<DayHours>) => {
    if (!hours) return;
    const newRegular = [...hours.regular];
    newRegular[dayIndex] = { ...newRegular[dayIndex], ...updates };
    setHours({ ...hours, regular: newRegular });
  };

  const addPeriod = (dayIndex: number) => {
    if (!hours) return;
    const day = hours.regular[dayIndex];
    const periods = day.periods || [];
    updateDay(dayIndex, {
      periods: [...periods, { open: '18:00', close: '23:00' }],
    });
  };

  const updatePeriod = (
    dayIndex: number,
    periodIndex: number,
    field: 'open' | 'close',
    value: string
  ) => {
    if (!hours) return;
    const day = hours.regular[dayIndex];
    const periods = [...(day.periods || [])];
    periods[periodIndex] = { ...periods[periodIndex], [field]: value };
    updateDay(dayIndex, { periods });
  };

  const removePeriod = (dayIndex: number, periodIndex: number) => {
    if (!hours) return;
    const day = hours.regular[dayIndex];
    const periods = (day.periods || []).filter((_, i) => i !== periodIndex);
    updateDay(dayIndex, { periods: periods.length > 0 ? periods : undefined });
  };

  const copyToAllDays = (fromIndex: number) => {
    if (!hours) return;
    const sourceDay = hours.regular[fromIndex];
    const newRegular = hours.regular.map((day, i) =>
      i === fromIndex
        ? day
        : {
            ...day,
            isClosed: sourceDay.isClosed,
            periods: sourceDay.periods ? [...sourceDay.periods] : undefined,
          }
    );
    setHours({ ...hours, regular: newRegular });
    toast.success(`${DAY_LABELS[sourceDay.day]}'s hours copied to every day. Save to keep them.`);
  };

  if (isLoading || !hours) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Opening Hours</h1>
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Opening Hours</h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Set your regular opening hours
          </p>
        </div>
        <SaveButton isDirty={isDirty} isSaving={isSaving} onSave={handleSave} />
      </div>

      {has('hours_notice') && (
        <Card>
          <CardHeader>
            <CardTitle>Special Notice</CardTitle>
            <CardDescription>
              Optional message displayed on the website (e.g. &quot;Closed Mondays &amp; Tuesdays in January&quot;)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Textarea
              placeholder="e.g. Closed Mondays & Tuesdays during January and February"
              value={hours.specialNotice || ''}
              onChange={(e) => setHours({ ...hours, specialNotice: e.target.value })}
              className="max-w-xl"
              rows={2}
            />
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Regular Hours</CardTitle>
          <CardDescription>
            Set the hours for each day of the week
          </CardDescription>
        </CardHeader>
        <CardContent className="px-4 md:px-6">
          <div className="divide-y">
          {hours.regular.map((day, dayIndex) => (
            <div key={day.day} className="space-y-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 md:gap-4">
                  <div className="w-24 font-medium text-sm md:text-base">{DAY_LABELS[day.day]}</div>
                  <div className="flex items-center gap-2">
                    <Switch
                      id={`open-${day.day}`}
                      checked={!day.isClosed}
                      onCheckedChange={(open) =>
                        updateDay(dayIndex, { isClosed: !open })
                      }
                    />
                    <Label htmlFor={`open-${day.day}`} className="text-sm">
                      {day.isClosed ? 'Closed' : 'Open'}
                    </Label>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-10 shrink-0 text-muted-foreground"
                  onClick={() => copyToAllDays(dayIndex)}
                  title={`Copy ${DAY_LABELS[day.day]}'s hours to every day`}
                >
                  <Copy className="h-4 w-4 mr-1" />
                  Copy to all
                </Button>
              </div>

              {!day.isClosed && (
                <div className="sm:pl-28 space-y-2">
                  {(day.periods || []).map((period, periodIndex) => (
                    <div key={periodIndex} className="flex items-center gap-1.5 sm:gap-2">
                      <Input
                        type="time"
                        aria-label={`${DAY_LABELS[day.day]} opens`}
                        value={period.open}
                        onChange={(e) =>
                          updatePeriod(dayIndex, periodIndex, 'open', e.target.value)
                        }
                        className="h-11 min-w-0 flex-1 px-2 sm:flex-none sm:w-36 sm:px-3"
                      />
                      <span className="text-muted-foreground text-sm">to</span>
                      <Input
                        type="time"
                        aria-label={`${DAY_LABELS[day.day]} closes`}
                        value={period.close}
                        onChange={(e) =>
                          updatePeriod(dayIndex, periodIndex, 'close', e.target.value)
                        }
                        className="h-11 min-w-0 flex-1 px-2 sm:flex-none sm:w-36 sm:px-3"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-10 shrink-0"
                        onClick={() => removePeriod(dayIndex, periodIndex)}
                        aria-label="Remove these hours"
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-10"
                    onClick={() => addPeriod(dayIndex)}
                  >
                    <Plus className="h-4 w-4 mr-1" />
                    Add period
                  </Button>
                </div>
              )}
            </div>
          ))}
          </div>
        </CardContent>
      </Card>

      <UnsavedBar show={isDirty} isSaving={isSaving} onSave={handleSave} />
    </div>
  );
}
