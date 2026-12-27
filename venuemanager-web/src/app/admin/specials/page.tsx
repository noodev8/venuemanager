'use client';

import { FeatureGate } from '@/lib/features';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import { getSpecials, createSpecial, updateSpecial, deleteSpecial, Special } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { SpecialFields } from '@/components/admin/special-fields';
import { toast } from 'sonner';
import Link from 'next/link';
import Image from 'next/image';
import { Plus, Trash2, Edit, Star, ChevronUp, ChevronDown } from 'lucide-react';

const EMPTY = { title: '', availability: '', description: '' };

export default function SpecialsPage() {
  return (
    <FeatureGate feature="specials">
      <SpecialsPageContent />
    </FeatureGate>
  );
}

function SpecialsPageContent() {
  const { user } = useAuth();
  const router = useRouter();
  const [specials, setSpecials] = useState<Special[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newSpecial, setNewSpecial] = useState(EMPTY);
  // True while a create, delete or move is on its way, so a second tap can't repeat it
  const [isBusy, setIsBusy] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Special | null>(null);

  // The API returns specials already in display order
  const applySpecials = useCallback((res: Awaited<ReturnType<typeof getSpecials>>) => {
    if (res.return_code === 'SUCCESS' && res.specials) {
      setSpecials(res.specials as unknown as Special[]);
    } else {
      toast.error(res.message || 'Failed to load specials');
    }
    setIsLoading(false);
  }, []);

  // Reload after a delete or move
  const loadSpecials = async () => {
    if (!user) return;
    applySpecials(await getSpecials(user.venue_id));
  };

  // Load on open; ignore the answer if the user changed meanwhile
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getSpecials(user.venue_id).then((res) => {
      if (!cancelled) applySpecials(res);
    });
    return () => {
      cancelled = true;
    };
  }, [user, applySpecials]);

  const handleCreate = async () => {
    if (!user || !newSpecial.title.trim()) {
      toast.error('Please give the special a title');
      return;
    }
    setIsBusy(true);
    const res = await createSpecial(user.venue_id, newSpecial);
    if (res.return_code === 'SUCCESS') {
      // Straight on to the special's own page, where the pictures are added
      toast.success('Special created. Now add its pictures.');
      router.push(`/admin/specials/${res.special_id}`);
    } else {
      toast.error(res.message || 'Failed to create special');
      setIsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!pendingDelete) return;
    setIsBusy(true);
    const res = await deleteSpecial(parseInt(pendingDelete.id));
    setIsBusy(false);
    setPendingDelete(null);
    if (res.return_code === 'SUCCESS') {
      toast.success('Special deleted');
      loadSpecials();
    } else {
      toast.error(res.message || 'Failed to delete special');
    }
  };

  // Swap places with the special above or below
  const handleMove = async (index: number, step: -1 | 1) => {
    const current = specials[index];
    const other = specials[index + step];
    setIsBusy(true);
    const results = await Promise.all([
      updateSpecial(parseInt(current.id), { sortOrder: other.sortOrder }),
      updateSpecial(parseInt(other.id), { sortOrder: current.sortOrder }),
    ]);
    if (results.some((res) => res.return_code !== 'SUCCESS')) {
      toast.error('Failed to move special');
    }
    await loadSpecials();
    setIsBusy(false);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Specials</h1>
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Specials</h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Shown on your website in this order
          </p>
        </div>
        <Button onClick={() => setIsCreateOpen(true)}>
          <Plus className="h-4 w-4 mr-2" />
          New Special
        </Button>
      </div>

      {specials.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Star className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium">No specials yet</h3>
            <p className="text-muted-foreground text-center">
              Add your first one with the New Special button
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {specials.map((special, index) => (
            <Card key={special.id}>
              <CardHeader>
                {special.images.length > 0 && (
                  <div className="relative aspect-[4/3] mb-2 overflow-hidden rounded-lg bg-muted">
                    <Image
                      src={special.images[0].imageUrl}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw"
                    />
                  </div>
                )}
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <span className="min-w-0 break-words">{special.title}</span>
                  <Badge variant={special.isActive ? 'default' : 'secondary'}>
                    {special.isActive ? 'On website' : 'Hidden'}
                  </Badge>
                </CardTitle>
                {special.availability && <CardDescription>{special.availability}</CardDescription>}
              </CardHeader>
              <CardContent className="mt-auto">
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" className="h-10 flex-1" asChild>
                    <Link href={`/admin/specials/${special.id}`}>
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Link>
                  </Button>
                  {specials.length > 1 && (
                    <>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-10"
                        onClick={() => handleMove(index, -1)}
                        disabled={isBusy || index === 0}
                        aria-label={`Move ${special.title} up`}
                        title="Move up"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-10"
                        onClick={() => handleMove(index, 1)}
                        disabled={isBusy || index === specials.length - 1}
                        aria-label={`Move ${special.title} down`}
                        title="Move down"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10"
                    onClick={() => setPendingDelete(special)}
                    aria-label={`Delete ${special.title}`}
                    title="Delete special"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* New special */}
      <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New Special</DialogTitle>
            <DialogDescription>You can add up to 3 pictures on the next page.</DialogDescription>
          </DialogHeader>
          <SpecialFields
            value={newSpecial}
            onChange={(changes) => setNewSpecial({ ...newSpecial, ...changes })}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} disabled={isBusy}>
              {isBusy ? 'Creating...' : 'Create Special'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete confirmation */}
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && !isBusy && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete {pendingDelete?.title}?</DialogTitle>
            <DialogDescription>
              This removes the special and its pictures. It cannot be undone. To take it off the
              website for now, open it and switch it off instead.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)} disabled={isBusy}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete} disabled={isBusy}>
              {isBusy ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
