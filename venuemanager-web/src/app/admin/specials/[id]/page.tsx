'use client';

import { FeatureGate } from '@/lib/features';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth-context';
import {
  getSpecials,
  updateSpecial,
  uploadSpecialImage,
  deleteSpecialImage,
  uploadMediaImage,
  MAX_IMAGE_UPLOAD_BYTES,
  Special,
  SpecialImage,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
import { ArrowLeft, Save, Plus, Loader2, Trash2 } from 'lucide-react';
import { useUnsavedChanges, confirmLeave, UnsavedBar } from '@/lib/unsaved-changes';
import Link from 'next/link';
import Image from 'next/image';

const MAX_SPECIAL_IMAGES = 3;

const detailsJson = (s: Special) =>
  JSON.stringify([s.title, s.description || '', s.availability || '', s.isActive]);

export default function SpecialEditPage() {
  return (
    <FeatureGate feature="specials">
      <SpecialEditPageContent />
    </FeatureGate>
  );
}

function SpecialEditPageContent() {
  const params = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const specialId = params.id as string;

  const [special, setSpecial] = useState<Special | null>(null);
  const [images, setImages] = useState<SpecialImage[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  // Picture waiting for the user to confirm its delete, and whether it's going
  const [pendingDelete, setPendingDelete] = useState<SpecialImage | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  // Details as last loaded or saved, to tell when there are unsaved edits
  const [savedDetails, setSavedDetails] = useState('');
  const isDirty = special !== null && detailsJson(special) !== savedDetails;
  useUnsavedChanges(isDirty);

  const fetchSpecial = useCallback(async (): Promise<Special | undefined> => {
    if (!user) return undefined;
    const res = await getSpecials(user.venue_id);
    if (res.return_code !== 'SUCCESS') return undefined;
    return (res.specials as unknown as Special[]).find((s) => s.id === specialId);
  }, [user, specialId]);

  // Load on open; ignore the answer if the user moved to another special meanwhile
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    fetchSpecial().then((found) => {
      if (cancelled) return;
      if (!found) {
        toast.error('Failed to load special');
        router.push('/admin/specials');
        return;
      }
      setSpecial(found);
      setSavedDetails(detailsJson(found));
      setImages(found.images);
    });
    return () => {
      cancelled = true;
    };
  }, [user, fetchSpecial, router]);

  // Reload the pictures only, so unsaved text edits survive
  const reloadImages = async () => {
    const found = await fetchSpecial();
    if (found) setImages(found.images);
  };

  const handleSave = async () => {
    if (!special) return;
    if (!special.title.trim()) {
      toast.error('Please give the special a title');
      return;
    }
    setIsSaving(true);
    const res = await updateSpecial(parseInt(specialId), {
      title: special.title,
      description: special.description || '',
      availability: special.availability || '',
      isActive: special.isActive,
    });
    if (res.return_code === 'SUCCESS') {
      setSavedDetails(detailsJson(special));
      toast.success('Saved!');
    } else {
      toast.error(res.message || 'Failed to save special');
    }
    setIsSaving(false);
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).filter((file) => {
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast.error(`${file.name}: must be JPG, PNG, or WebP`);
        return false;
      }
      if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        toast.error(`${file.name}: must be 10MB or smaller`);
        return false;
      }
      return true;
    });

    const remaining = MAX_SPECIAL_IMAGES - images.length;
    if (files.length > remaining) {
      toast.error(`Can only add ${remaining} more (max ${MAX_SPECIAL_IMAGES} pictures)`);
      files.splice(remaining);
    }

    if (files.length > 0) {
      setIsUploading(true);
      let uploaded = 0;
      for (const file of files) {
        // Store the file on our server, then record it on this special
        const stored = await uploadMediaImage(file, 'specials');
        if (stored.return_code !== 'SUCCESS' || !stored.storage_path) {
          toast.error(`${file.name}: ${stored.message || 'upload failed'}`);
          continue;
        }
        const res = await uploadSpecialImage(parseInt(specialId), stored.storage_path);
        if (res.return_code === 'SUCCESS') {
          uploaded++;
        } else {
          toast.error(`${file.name}: ${res.message || 'upload failed'}`);
        }
      }
      await reloadImages();
      if (uploaded > 0) toast.success(`${uploaded} picture${uploaded === 1 ? '' : 's'} added!`);
      setIsUploading(false);
    }

    // Let the same file be picked again
    if (uploadInputRef.current) uploadInputRef.current.value = '';
  };

  const handleDeleteImage = async () => {
    if (!pendingDelete) return;
    setIsDeleting(true);
    const res = await deleteSpecialImage(parseInt(pendingDelete.id));
    setIsDeleting(false);
    setPendingDelete(null);
    if (res.return_code === 'SUCCESS') {
      toast.success('Picture deleted');
      await reloadImages();
    } else {
      toast.error(res.message || 'Failed to delete picture');
    }
  };

  if (!special) {
    return <div className="text-muted-foreground">Loading...</div>;
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="size-10 shrink-0" asChild>
          <Link
            href="/admin/specials"
            aria-label="Back to specials"
            onNavigate={(e) => {
              if (!confirmLeave()) e.preventDefault();
            }}
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
        </Button>
        <h1 className="min-w-0 flex-1 text-xl md:text-3xl font-bold truncate">
          {special.title || 'Special'}
        </h1>
      </div>
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <Switch
            id="special-active"
            checked={special.isActive}
            onCheckedChange={(checked) => setSpecial({ ...special, isActive: checked })}
          />
          <Label htmlFor="special-active">Show on website</Label>
        </div>
        <Button onClick={handleSave} disabled={isSaving}>
          <Save className="h-4 w-4 mr-2" />
          {isSaving ? 'Saving...' : 'Save'}
        </Button>
      </div>

      {/* Text */}
      <Card>
        <CardHeader>
          <CardTitle>Details</CardTitle>
        </CardHeader>
        <CardContent>
          <SpecialFields
            value={special}
            onChange={(changes) => setSpecial({ ...special, ...changes })}
          />
        </CardContent>
      </Card>

      {/* Pictures */}
      <Card>
        <CardHeader>
          <CardTitle>Pictures</CardTitle>
          <p className="text-sm text-muted-foreground">
            Up to {MAX_SPECIAL_IMAGES}. The first one is the main picture. Pictures save straight away.
          </p>
        </CardHeader>
        <CardContent>
          <input
            ref={uploadInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleFileSelect}
            className="hidden"
            aria-label="Add pictures"
            disabled={isUploading}
          />
          <div className="grid gap-4 grid-cols-2 sm:grid-cols-3">
            {images.map((image, index) => (
              <div key={image.id} className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
                <Image
                  src={image.imageUrl}
                  alt={`Picture ${index + 1}`}
                  fill
                  className="object-cover"
                  sizes="(max-width: 640px) 50vw, 33vw"
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="absolute top-2 right-2 size-10"
                  onClick={() => setPendingDelete(image)}
                  aria-label={`Delete picture ${index + 1}`}
                  title="Delete"
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ))}
            {images.length < MAX_SPECIAL_IMAGES && (
              <button
                type="button"
                onClick={() => uploadInputRef.current?.click()}
                disabled={isUploading}
                className="flex aspect-[4/3] flex-col items-center justify-center rounded-lg border-2 border-dashed text-sm text-muted-foreground hover:bg-muted/50 transition-colors"
              >
                {isUploading ? (
                  <Loader2 className="h-8 w-8 mb-2 animate-spin" />
                ) : (
                  <Plus className="h-8 w-8 mb-2" />
                )}
                {isUploading ? 'Uploading...' : 'Add picture'}
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      <UnsavedBar show={isDirty} isSaving={isSaving} onSave={handleSave} />

      {/* Delete confirmation */}
      <Dialog open={pendingDelete !== null} onOpenChange={(open) => !open && !isDeleting && setPendingDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this picture?</DialogTitle>
            <DialogDescription>
              This removes it from the special and your website. It cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPendingDelete(null)} disabled={isDeleting}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteImage} disabled={isDeleting}>
              {isDeleting ? 'Deleting...' : 'Delete'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
