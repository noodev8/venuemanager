'use client';

import { FeatureGate } from '@/lib/features';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getVideos,
  previewVideo,
  createVideo,
  uploadVideoPhoto,
  videoFileUrl,
  MAX_IMAGE_UPLOAD_BYTES,
  Video,
  VideoAllowance,
  VideoKind,
  VideoRequest,
  VideoSpot,
  VideosResult,
  VideoTemplate,
} from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhotoSpots } from '@/components/admin/photo-spots';
import { VideoList } from '@/components/admin/video-list';
import { VideoOptions } from '@/components/admin/video-options';
import { VideoPreview } from '@/components/admin/video-preview';
import { VideoThumb } from '@/components/admin/video-thumb';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Clapperboard, ImageIcon, ImagePlus, Loader2 } from 'lucide-react';

// Wait for a pause in typing before updating the preview
const PREVIEW_DELAY_MS = 400;
// How often to look for a finished one while it is being made. An image takes seconds.
const CHECK_EVERY_MS = { video: 10000, image: 3000 };
// At the bottom, where messages normally go, these would cover the new one's buttons
const AT_TOP = { position: 'top-center' } as const;

type Draft = Omit<VideoRequest, 'template'>;

const defaultSpots = (template: VideoTemplate): VideoSpot[] =>
  template.spots.length === 1 ? [{ x: 0.5, y: 0.5 }] : [{ x: 0.35, y: 0.45 }, { x: 0.65, y: 0.55 }];

const newDraft = (template: VideoTemplate): Draft => ({
  text: Object.fromEntries(template.fields.map((f) => [f.key, f.value.slice(0, f.max)])),
  options: Object.fromEntries(template.options.map((o) => [o.key, o.value])),
  spots: defaultSpots(template),
  zoom: 1,
});

const formatDay = (date: string) =>
  new Date(date).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/London',
  });

const isInProgress = (video: Video) => video.status === 'queued' || video.status === 'rendering';

/** How many videos or images are left this week, in words and as a row of dashes. */
function AllowanceBar({ name, allowance }: { name: string; allowance: VideoAllowance }) {
  return (
    <div className="space-y-1.5">
      <p className="font-medium">
        {allowance.left} of {allowance.limit} {name} left this week
      </p>
      <div className="flex gap-1" aria-hidden="true">
        {Array.from({ length: Math.min(allowance.limit, 20) }, (_, i) => (
          <span
            key={i}
            className={cn('h-1.5 flex-1 rounded-full', i < allowance.left ? 'bg-primary' : 'bg-muted-foreground/25')}
          />
        ))}
      </div>
    </div>
  );
}

export default function VideosPage() {
  return (
    <FeatureGate feature="videos">
      <VideosPageContent />
    </FeatureGate>
  );
}

function VideosPageContent() {
  const [data, setData] = useState<VideosResult | null>(null);
  const [loadError, setLoadError] = useState('');
  const [templateId, setTemplateId] = useState('');
  // What has been typed for each template, so switching between them loses nothing
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [preview, setPreview] = useState({ html: '', templateId: '' });
  const [problem, setProblem] = useState<{ message: string; field?: string } | null>(null);
  // The request the preview or problem on screen belongs to
  const [previewedKey, setPreviewedKey] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [creating, setCreating] = useState<VideoKind | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const applyVideos = useCallback((res: VideosResult) => {
    if (res.return_code === 'SUCCESS') {
      setData(res);
      setLoadError('');
    } else {
      setLoadError(res.message || 'Failed to load videos');
    }
  }, []);

  // Load on open, and again when the venue comes back to this tab
  useEffect(() => {
    let cancelled = false;
    const load = () =>
      getVideos().then((res) => {
        if (!cancelled) applyVideos(res);
      });
    load();
    window.addEventListener('focus', load);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', load);
    };
  }, [applyVideos]);

  const template = data?.templates.find((t) => t.id === templateId) ?? data?.templates[0];
  const draft = template && (drafts[template.id] ?? newDraft(template));
  const photo = data?.photo ?? null;

  const request: VideoRequest | null = template && draft ? { template: template.id, ...draft } : null;
  // Changes whenever the preview would: the wording, position, template or photo
  const requestKey = request ? JSON.stringify([request, photo?.url]) : '';

  useEffect(() => {
    if (!requestKey) return;
    const [sent]: [VideoRequest] = JSON.parse(requestKey);
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await previewVideo(sent);
      if (cancelled) return;
      if (res.return_code === 'SUCCESS' && res.html) {
        setPreview({ html: res.html, templateId: sent.template });
        setProblem(null);
      } else {
        setProblem({ message: res.message || 'The preview could not be made', field: res.field });
      }
      setPreviewedKey(requestKey);
    }, PREVIEW_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [requestKey]);

  // While one is being made, look for it now and then, so it appears by itself
  const inProgress = data?.videos.find(isInProgress)?.kind;
  useEffect(() => {
    if (!inProgress) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (document.hidden) return;
      const res = await getVideos();
      if (cancelled || res.return_code !== 'SUCCESS') return;
      applyVideos(res);
      if (!res.videos.some(isInProgress)) {
        if (res.videos[0]?.status === 'ready') toast.success(`Your ${inProgress} is ready`, AT_TOP);
        else toast.error(`Sorry, your ${inProgress} didn't work. Please try again.`, AT_TOP);
      }
    }, CHECK_EVERY_MS[inProgress]);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [inProgress, applyVideos]);

  if (loadError && !data) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl md:text-3xl font-bold">Videos</h1>
        <p className="text-muted-foreground">{loadError}</p>
      </div>
    );
  }
  if (!data || !template || !draft || !request) {
    return <div className="text-muted-foreground">Loading...</div>;
  }

  const changeDraft = (changes: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [template.id]: { ...(all[template.id] ?? newDraft(template)), ...changes } }));

  const refresh = async () => {
    setIsRefreshing(true);
    const res = await getVideos();
    applyVideos(res);
    if (res.return_code !== 'SUCCESS') toast.error(res.message || 'Failed to refresh');
    setIsRefreshing(false);
  };

  const handleFile = async (file: File | undefined) => {
    if (!file || isUploading) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('The picture must be JPG, PNG or WebP');
      return;
    }
    if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
      toast.error('The picture must be 10MB or smaller');
      return;
    }
    setIsUploading(true);
    const res = await uploadVideoPhoto(file);
    if (res.return_code === 'SUCCESS' && res.photo) {
      const newPhoto = res.photo;
      setData((current) => current && { ...current, photo: newPhoto });
      // Markers and zoom belonged to the last picture; keep the wording
      setDrafts((all) =>
        Object.fromEntries(
          data.templates
            .filter((t) => all[t.id])
            .map((t) => [t.id, { ...all[t.id], spots: defaultSpots(t), zoom: 1 }])
        )
      );
      toast.success('Picture added');
    } else {
      toast.error(res.message || 'Failed to upload picture');
    }
    setIsUploading(false);
  };

  const handleCreate = async (kind: VideoKind) => {
    setCreating(kind);
    const res = await createVideo(request, kind);
    if (res.return_code === 'SUCCESS') {
      toast.success(`Thank you. We're making your ${kind} now.`, AT_TOP);
    } else {
      toast.error(res.message || `Failed to start your ${kind}`);
    }
    applyVideos(await getVideos());
    if (res.return_code === 'SUCCESS') listRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setCreating(null);
  };

  const allowances = { video: data.allowance, image: data.imageAllowance };
  const resetDay = formatDay(data.allowance.resetsAt);
  const isPhotoTooSmall = photo !== null && Math.min(photo.width, photo.height) < template.minPhoto;
  const tooSmall = photo
    ? `${template.name} needs a larger picture, at least ${template.minPhoto} x ${template.minPhoto}. Yours is ${photo.width} x ${photo.height}.`
    : '';
  // Any style will do at first, so ask for the least that one of them takes
  const smallestPhoto = Math.min(...data.templates.map((t) => t.minPhoto));
  // Positioning is step 3, once there is a picture to position
  const step = photo ? 4 : 3;
  const isUpdating = previewedKey !== requestKey;
  // The preview on screen can briefly belong to the template chosen before
  const shown = data.templates.find((t) => t.id === preview.templateId) ?? template;
  const track = template.options
    .flatMap((o) => o.choices.filter((c) => c.id === draft.options[o.key]))
    .find((c) => c.audio)?.audio;

  // Why nothing can be created yet, in the order the venue would sort them out
  const waitingFor = inProgress
    ? `We're making your ${inProgress}. You can start another when it's ready.`
    : !photo
      ? 'Add a picture to make your video or image.'
      : isPhotoTooSmall
        ? tooSmall
        : !isUpdating && problem
          ? problem.message
          : '';
  const usedUp = (['video', 'image'] as const).filter((kind) => allowances[kind].left === 0);
  const canCreate = !creating && !isUploading && !isUpdating && !waitingFor;

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Videos</h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Make a short video or image to share on Facebook or Instagram
          </p>
        </div>
        <div className="space-y-2 rounded-lg border px-4 py-3 text-sm">
          <AllowanceBar name="videos" allowance={allowances.video} />
          <AllowanceBar name="images" allowance={allowances.image} />
          <p className="text-muted-foreground">Resets {resetDay}</p>
        </div>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-4 md:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Add your picture</CardTitle>
              <p className="text-sm text-muted-foreground">
                JPG, PNG or WebP, up to 10MB and at least {smallestPhoto} x {smallestPhoto}.
              </p>
            </CardHeader>
            <CardContent>
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  // Let the same file be picked again
                  e.target.value = '';
                }}
                className="hidden"
                aria-label="Add a picture"
                disabled={isUploading}
              />
              {/* Files can be dropped anywhere in here, with or without a picture already */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFile(e.dataTransfer.files[0]);
                }}
                className={cn(
                  'flex items-center gap-4 rounded-lg border-2 border-dashed p-3',
                  !photo && 'min-h-40 flex-col justify-center',
                  isDragging && 'border-primary bg-muted/50'
                )}
              >
                {photo ? (
                  <div
                    role="img"
                    aria-label="Your current picture"
                    className="size-24 shrink-0 rounded-md border bg-muted bg-cover bg-center sm:size-28"
                    style={{ backgroundImage: `url(${videoFileUrl(photo.url)})` }}
                  />
                ) : (
                  <ImagePlus className="h-8 w-8 text-muted-foreground" />
                )}
                <div className={cn('min-w-0 space-y-2', !photo && 'text-center')}>
                  <Button
                    type="button"
                    className="h-11"
                    onClick={() => uploadInputRef.current?.click()}
                    disabled={isUploading}
                  >
                    {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />}
                    {isUploading ? 'Uploading...' : photo ? 'Change picture' : 'Choose a picture'}
                  </Button>
                  <p className="text-sm text-muted-foreground">
                    {photo ? 'The new one replaces this one.' : 'Or drop one here.'}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Choose a style</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-3 gap-2 sm:gap-4" role="radiogroup" aria-label="Video style">
                {data.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={t.id === template.id}
                    onClick={() => setTemplateId(t.id)}
                    className={cn(
                      'flex flex-col gap-2 rounded-lg border p-1.5 text-left transition-colors hover:bg-muted/50 sm:p-2',
                      t.id === template.id && 'border-primary ring-2 ring-primary'
                    )}
                  >
                    <VideoThumb template={t} request={{ template: t.id, ...newDraft(t) }} photoUrl={photo?.url} />
                    <span className="block px-1 pb-1">
                      <span className="block text-sm font-medium leading-tight sm:text-base">{t.name}</span>
                      <span className="mt-1 hidden text-sm text-muted-foreground sm:block">
                        {t.description}. {Math.round(t.duration)} seconds
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              {isPhotoTooSmall && <p className="mt-3 text-sm text-destructive">{tooSmall}</p>}
            </CardContent>
          </Card>

          {photo && (
            <Card>
              <CardHeader>
                <CardTitle>3. Position your picture</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <PhotoSpots
                  photo={photo}
                  labels={template.spots}
                  spots={draft.spots}
                  onChange={(spots) => changeDraft({ spots })}
                />
                {template.maxZoom > 1 && (
                  <div className="space-y-2">
                    <Label htmlFor="video-zoom">Zoom</Label>
                    <input
                      id="video-zoom"
                      type="range"
                      min={1}
                      max={template.maxZoom}
                      step={0.05}
                      value={draft.zoom}
                      onChange={(e) => changeDraft({ zoom: Number(e.target.value) })}
                      className="h-10 w-full accent-primary"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>{step}. Add your words</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {template.fields.map((field) => {
                const value = draft.text[field.key] ?? '';
                const hasProblem = !isUpdating && problem?.field === field.key;
                return (
                  <div key={field.key} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor={`video-${field.key}`}>{field.label}</Label>
                      <span className="text-xs text-muted-foreground">
                        {value.length} / {field.max}
                      </span>
                    </div>
                    <Input
                      id={`video-${field.key}`}
                      type={field.kind === 'phone' ? 'tel' : 'text'}
                      maxLength={field.max}
                      value={value}
                      aria-invalid={hasProblem}
                      aria-describedby={hasProblem ? `video-${field.key}-problem` : undefined}
                      onChange={(e) => changeDraft({ text: { ...draft.text, [field.key]: e.target.value } })}
                    />
                    {hasProblem && (
                      <p id={`video-${field.key}-problem`} className="text-sm text-destructive">
                        {problem.message}
                      </p>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{step + 1}. Make it yours</CardTitle>
            </CardHeader>
            <CardContent>
              <VideoOptions
                options={template.options}
                chosen={draft.options}
                onChange={(key, choice) => changeDraft({ options: { ...draft.options, [key]: choice } })}
              />
            </CardContent>
          </Card>
        </div>

        {/* Beside the form on a computer, after it on a phone */}
        <div>
          <Card className="lg:sticky lg:top-4">
            <CardHeader>
              <CardTitle>{step + 2}. Check and create</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <VideoPreview
                html={preview.html}
                duration={shown.duration}
                restAt={shown.restAt}
                isUpdating={isUpdating}
                musicUrl={track && videoFileUrl(track)}
              />
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  className="h-11"
                  onClick={() => handleCreate('video')}
                  disabled={!canCreate || allowances.video.left === 0}
                >
                  {creating === 'video' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Clapperboard className="h-4 w-4" />}
                  Create video
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-11"
                  onClick={() => handleCreate('image')}
                  disabled={!canCreate || allowances.image.left === 0}
                >
                  {creating === 'image' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageIcon className="h-4 w-4" />}
                  Create image
                </Button>
              </div>
              {waitingFor ? (
                <p className="text-sm text-muted-foreground">{waitingFor}</p>
              ) : (
                usedUp.map((kind) => (
                  <p key={kind} className="text-sm text-muted-foreground">
                    You&apos;ve made all {allowances[kind].limit} {kind}s for this week. You can make more from {resetDay}.
                  </p>
                ))
              )}
              <p className="text-sm text-muted-foreground">
                The image is the picture shown above, without the movement or music.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>

      <div ref={listRef} className="scroll-mt-4">
        <VideoList videos={data.videos} isRefreshing={isRefreshing} onRefresh={refresh} />
      </div>
    </div>
  );
}
