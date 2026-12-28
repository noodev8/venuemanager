'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Play, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Size the videos are designed at
const WIDTH = 1080;
const HEIGHT = 1350;

/**
 * Live preview: the same page the finished video is filmed from, shrunk to fit.
 * It rests where all the wording shows while the venue types, and Play runs it
 * from the start. The page has no scripts and isn't allowed any; its movement
 * is all CSS, which is stepped from here. Music plays alongside it.
 */
export function VideoPreview({
  html,
  duration,
  restAt,
  isUpdating,
  musicUrl,
}: {
  html: string;
  duration: number;
  restAt: number;
  isUpdating: boolean;
  musicUrl?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const musicRef = useRef<HTMLAudioElement>(null);
  const endTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [scale, setScale] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Fit the full-size page to whatever width the box has
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / WIDTH));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => () => clearTimeout(endTimer.current), []);

  const animations = () => frameRef.current?.contentDocument?.getAnimations() ?? [];

  // Rest where all the wording shows. Also runs each time a new version loads.
  const showRest = () => {
    clearTimeout(endTimer.current);
    setIsPlaying(false);
    musicRef.current?.pause();
    for (const animation of animations()) {
      animation.pause();
      animation.currentTime = restAt * 1000;
    }
  };

  const play = () => {
    clearTimeout(endTimer.current);
    setIsPlaying(true);
    for (const animation of animations()) {
      animation.currentTime = 0;
      animation.play();
    }
    if (musicRef.current) {
      musicRef.current.currentTime = 0;
      // A phone may refuse to play sound; the picture carries on without it
      musicRef.current.play().catch(() => {});
    }
    endTimer.current = setTimeout(showRest, duration * 1000);
  };

  return (
    <div className="space-y-3">
      <div
        ref={boxRef}
        className="relative w-full overflow-hidden rounded-lg border bg-muted"
        style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
      >
        {html && (
          <iframe
            ref={frameRef}
            srcDoc={html}
            sandbox="allow-same-origin"
            title="Video preview"
            tabIndex={-1}
            onLoad={showRest}
            className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
            style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}
          />
        )}
        {isUpdating && (
          <Loader2 className="absolute right-3 top-3 h-5 w-5 animate-spin text-muted-foreground" aria-label="Updating preview" />
        )}
      </div>
      {musicUrl && <audio key={musicUrl} ref={musicRef} src={musicUrl} preload="none" />}
      <Button
        type="button"
        variant="outline"
        className="h-10 w-full"
        onClick={isPlaying ? showRest : play}
        disabled={!html}
      >
        {isPlaying ? <Square className="h-4 w-4 mr-2" /> : <Play className="h-4 w-4 mr-2" />}
        {isPlaying ? 'Stop' : `Play preview (${Math.round(duration)} seconds)`}
      </Button>
    </div>
  );
}
