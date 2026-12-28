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
  VideoRequest,
  VideoSpot,
  VideosResult,
  VideoTemplate,
} from '@/lib/api';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PhotoSpots } from '@/components/admin/photo-spots';
import { VideoPreview } from '@/components/admin/video-preview';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { Clapperboard, Download, ImagePlus, Loader2, RefreshCw } from 'lucide-react';

// Wait for a pause in typing before updating the preview
const PREVIEW_DELAY_MS = 500;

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

const formatTime = (date: string) =>
  new Date(date).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/London',
  });

const isInProgress = (video: Video) => video.status === 'queued' || video.status === 'rendering';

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
  const [preview, setPreview] = useState({ html: '', duration: 0, restAt: 0 });
  const [problem, setProblem] = useState<{ message: string; field?: string } | null>(null);
  // The request the preview or problem on screen belongs to
  const [previewedKey, setPreviewedKey] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement>(null);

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
    if (!requestKey || !template) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const res = await previewVideo(JSON.parse(requestKey)[0]);
      if (cancelled) return;
      if (res.return_code === 'SUCCESS' && res.html) {
        setPreview({ html: res.html, duration: template.duration, restAt: template.restAt });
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
    // template only changes with requestKey, apart from refreshes that return the same one
    // and would otherwise make the preview start again
  }, [requestKey, template]);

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

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Let the same file be picked again
    e.target.value = '';
    if (!file) return;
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

  const handleCreate = async () => {
    setIsCreating(true);
    const res = await createVideo(request);
    if (res.return_code === 'SUCCESS') {
      toast.success("Thank you. We're making your video now.");
    } else {
      toast.error(res.message || 'Failed to start your video');
    }
    applyVideos(await getVideos());
    setIsCreating(false);
  };

  const { allowance } = data;
  const inProgress = data.videos.some(isInProgress);
  const isPhotoTooSmall = photo !== null && Math.min(photo.width, photo.height) < template.minPhoto;
  const isUpdating = previewedKey !== requestKey;
  const track = template.options
    .flatMap((o) => o.choices.filter((c) => c.id === draft.options[o.key]))
    .find((c) => c.audio)?.audio;

  // Why Create can't be pressed yet, in the order the venue would sort them out
  const waitingFor = inProgress
    ? "We're making your last video. You can start another when it's ready."
    : allowance.left === 0
      ? `You've made all ${allowance.limit} videos for this week. You can make more from ${formatDay(allowance.resetsAt)}.`
      : !photo
        ? 'Add a picture to make your video.'
        : isPhotoTooSmall
          ? `${template.name} needs a larger picture, at least ${template.minPhoto} x ${template.minPhoto}. Yours is ${photo.width} x ${photo.height}.`
          : !isUpdating && problem
            ? problem.message
            : '';

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Videos</h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Make a short video to share on Facebook or Instagram
          </p>
        </div>
        <div className="rounded-lg border px-4 py-2 text-sm">
          <p className="font-medium">
            {allowance.left} of {allowance.limit} videos left this week
          </p>
          <p className="text-muted-foreground">Resets {formatDay(allowance.resetsAt)}</p>
        </div>
      </div>

      <div className="grid gap-4 md:gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)]">
        <div className="space-y-4 md:space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>1. Choose a style</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="radiogroup" aria-label="Video style">
                {data.templates.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={t.id === template.id}
                    onClick={() => setTemplateId(t.id)}
                    className={cn(
                      'rounded-lg border p-3 text-left transition-colors hover:bg-muted/50',
                      t.id === template.id && 'border-primary ring-1 ring-primary'
                    )}
                  >
                    <span className="block font-medium">{t.name}</span>
                    <span className="block text-sm text-muted-foreground">
                      {t.description}, {Math.round(t.duration)} seconds
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>2. Add a picture</CardTitle>
              <p className="text-sm text-muted-foreground">
                JPG, PNG or WebP, up to 10MB and at least {template.minPhoto} x {template.minPhoto}. A new
                picture replaces the last one.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <input
                ref={uploadInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileSelect}
                className="hidden"
                aria-label="Add a picture"
                disabled={isUploading}
              />
              {photo && (
                <PhotoSpots
                  photo={photo}
                  labels={template.spots}
                  spots={draft.spots}
                  onChange={(spots) => changeDraft({ spots })}
                />
              )}
              {photo && template.maxZoom > 1 && (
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
              <Button
                type="button"
                variant="outline"
                className="h-10 w-full sm:w-auto"
                onClick={() => uploadInputRef.current?.click()}
                disabled={isUploading}
              >
                {isUploading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <ImagePlus className="h-4 w-4 mr-2" />}
                {isUploading ? 'Uploading...' : photo ? 'Replace picture' : 'Add picture'}
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>3. Add your words</CardTitle>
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
              <CardTitle>4. Make it yours</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {template.options.map((option) => (
                <div key={option.key} className="space-y-2" role="radiogroup" aria-label={option.label}>
                  <p className="text-sm font-medium">{option.label}</p>
                  <div className="flex flex-wrap gap-2">
                    {option.choices.map((choice) => {
                      const isChosen = draft.options[option.key] === choice.id;
                      return (
                        <Button
                          key={choice.id}
                          type="button"
                          role="radio"
                          aria-checked={isChosen}
                          variant={isChosen ? 'default' : 'outline'}
                          className="h-10"
                          onClick={() => changeDraft({ options: { ...draft.options, [option.key]: choice.id } })}
                        >
                          {choice.label}
                        </Button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Beside the form on a computer, after it on a phone */}
        <div>
          <Card className="lg:sticky lg:top-4">
            <CardHeader>
              <CardTitle>5. Check and create</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <VideoPreview
                html={preview.html}
                duration={preview.duration}
                restAt={preview.restAt}
                isUpdating={isUpdating}
                musicUrl={track && videoFileUrl(track)}
              />
              <Button
                type="button"
                className="h-11 w-full"
                onClick={handleCreate}
                disabled={isCreating || isUploading || isUpdating || waitingFor !== ''}
              >
                {isCreating ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Clapperboard className="h-4 w-4 mr-2" />}
                Create video
              </Button>
              {waitingFor && <p className="text-sm text-muted-foreground">{waitingFor}</p>}
            </CardContent>
          </Card>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-4">
            <CardTitle>Your videos</CardTitle>
            <Button type="button" variant="outline" className="h-10" onClick={refresh} disabled={isRefreshing}>
              <RefreshCw className={cn('h-4 w-4 mr-2', isRefreshing && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {inProgress && (
            <p className="rounded-lg bg-muted p-4 text-sm">
              Thank you. We&apos;re making your video, which usually takes a few minutes. You can leave this
              page: please come back shortly and press Refresh to see if it&apos;s ready.
            </p>
          )}
          {data.videos.length === 0 ? (
            <p className="text-muted-foreground">Your finished videos will appear here.</p>
          ) : (
            <ul className="divide-y">
              {data.videos.map((video) => (
                <li key={video.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="font-medium">{video.template}</p>
                    <p className="text-sm text-muted-foreground">
                      {formatTime(video.createdAt)}
                      {video.expiresAt && `, available until ${formatDay(video.expiresAt)}`}
                      {video.status === 'failed' && ". Sorry, this one didn't work. It hasn't used up one of your videos, so please try again."}
                    </p>
                  </div>
                  {video.downloadUrl ? (
                    <Button className="h-10" asChild>
                      <a href={videoFileUrl(video.downloadUrl)}>
                        <Download className="h-4 w-4 mr-2" />
                        Download
                      </a>
                    </Button>
                  ) : (
                    <Badge variant={video.status === 'failed' ? 'destructive' : 'secondary'}>
                      {{ queued: 'Waiting', rendering: 'Making', failed: 'Failed', ready: 'Ready' }[video.status]}
                    </Badge>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
