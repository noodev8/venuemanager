'use client';

import { useState } from 'react';
import { CircleAlert, Download, Eye, Film, ImageIcon, Loader2, Play, RefreshCw } from 'lucide-react';
import { Video, videoFileUrl } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const formatDate = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Date(date).toLocaleString('en-GB', { ...options, timeZone: 'Europe/London' });

/** The venue's recent videos and images: watch or download the finished ones, and see how the rest are doing. */
export function VideoList({
  videos,
  isRefreshing,
  onRefresh,
}: {
  videos: Video[];
  isRefreshing: boolean;
  onRefresh: () => void;
}) {
  const [watching, setWatching] = useState<Video | null>(null);
  const inProgress = videos.find((v) => v.status === 'queued' || v.status === 'rendering')?.kind;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <CardTitle>Your videos and images</CardTitle>
          <Button type="button" variant="outline" className="h-10" onClick={onRefresh} disabled={isRefreshing}>
            <RefreshCw className={cn('h-4 w-4 mr-2', isRefreshing && 'animate-spin')} />
            Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {inProgress && (
          <p className="rounded-lg bg-muted p-4 text-sm" role="status">
            {inProgress === 'image'
              ? "Thank you. We're making your image, which usually takes less than a minute."
              : "Thank you. We're making your video, which usually takes a few minutes. You're welcome to leave this page and come back: it will be waiting for you here."}
          </p>
        )}
        {videos.length === 0 ? (
          <p className="text-muted-foreground">Your finished videos and images will appear here.</p>
        ) : (
          <ul className="divide-y">
            {videos.map((video) => {
              const isMaking = video.status === 'queued' || video.status === 'rendering';
              const Icon = isMaking ? Loader2 : video.status === 'failed' ? CircleAlert : video.kind === 'image' ? ImageIcon : Film;
              return (
                <li key={video.id} className="flex flex-wrap items-center gap-3 py-3">
                  <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted">
                    <Icon
                      className={cn(
                        'h-5 w-5',
                        isMaking && 'animate-spin',
                        video.status === 'failed' ? 'text-destructive' : 'text-muted-foreground'
                      )}
                    />
                  </div>
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="font-medium">
                      {video.template} {video.kind}
                      {isMaking && (
                        <span className="font-normal text-muted-foreground">
                          {video.status === 'queued' ? ' is waiting its turn' : ' is being made'}
                        </span>
                      )}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {video.status === 'failed'
                        ? `Sorry, this one didn't work. It hasn't used up one of your ${video.kind}s, so please try again.`
                        : `${formatDate(video.createdAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}${
                            video.expiresAt
                              ? `. Available until ${formatDate(video.expiresAt, { weekday: 'long', day: 'numeric', month: 'long' })}`
                              : ''
                          }`}
                    </p>
                  </div>
                  {video.downloadUrl && (
                    <div className="flex w-full gap-2 sm:w-auto">
                      <Button type="button" variant="outline" className="h-10 flex-1" onClick={() => setWatching(video)}>
                        {video.kind === 'image' ? <Eye className="h-4 w-4 mr-2" /> : <Play className="h-4 w-4 mr-2" />}
                        {video.kind === 'image' ? 'View' : 'Watch'}
                      </Button>
                      <Button className="h-10 flex-1" asChild>
                        <a href={videoFileUrl(video.downloadUrl)}>
                          <Download className="h-4 w-4 mr-2" />
                          Download
                        </a>
                      </Button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>

      <Dialog open={watching !== null} onOpenChange={(open) => !open && setWatching(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {watching?.template} {watching?.kind}
            </DialogTitle>
            <DialogDescription>
              {watching && formatDate(watching.createdAt, { weekday: 'long', day: 'numeric', month: 'long' })}
            </DialogDescription>
          </DialogHeader>
          {watching?.downloadUrl && watching.kind === 'image' && (
            <div
              role="img"
              aria-label={`${watching.template} image`}
              className="mx-auto max-h-[70dvh] w-full rounded-md bg-muted bg-contain bg-center bg-no-repeat"
              style={{
                aspectRatio: '4 / 5',
                backgroundImage: `url(${videoFileUrl(watching.downloadUrl)}?view=1)`,
              }}
            />
          )}
          {watching?.downloadUrl && watching.kind === 'video' && (
            <video
              src={`${videoFileUrl(watching.downloadUrl)}?view=1`}
              controls
              autoPlay
              playsInline
              className="max-h-[70dvh] w-full rounded-md bg-muted"
              style={{ aspectRatio: '4 / 5' }}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
