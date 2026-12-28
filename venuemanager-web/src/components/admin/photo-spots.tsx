'use client';

import { useState } from 'react';
import { VideoPhoto, VideoSpot, videoFileUrl } from '@/lib/api';
import { cn } from '@/lib/utils';

const STEP = 0.02; // one arrow-key press

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * The venue's photo with a marker for each spot its template asks for. Tap the
 * picture to move the chosen marker, or use the arrow keys on a marker.
 */
export function PhotoSpots({
  photo,
  labels,
  spots,
  onChange,
}: {
  photo: VideoPhoto;
  labels: string[];
  spots: VideoSpot[];
  onChange: (spots: VideoSpot[]) => void;
}) {
  const [chosen, setChosen] = useState(0);
  const active = Math.min(chosen, spots.length - 1);

  const move = (index: number, spot: VideoSpot) =>
    onChange(spots.map((s, i) => (i === index ? { x: clamp(spot.x), y: clamp(spot.y) } : s)));

  const handleTap = (e: React.MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    move(active, { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height });
  };

  const handleKey = (index: number) => (e: React.KeyboardEvent) => {
    const by = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, -STEP], ArrowDown: [0, STEP] }[e.key];
    if (!by) return;
    e.preventDefault();
    move(index, { x: spots[index].x + by[0], y: spots[index].y + by[1] });
  };

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">
        {labels.length === 1
          ? 'Tap the most important part of the picture to keep it in view.'
          : 'Choose a number, then tap the picture where that close-up should be.'}
      </p>
      <div
        onClick={handleTap}
        className="relative mx-auto max-h-80 max-w-full cursor-crosshair overflow-hidden rounded-lg border bg-muted bg-cover"
        style={{
          aspectRatio: `${photo.width} / ${photo.height}`,
          width: `min(100%, calc(20rem * ${photo.width / photo.height}))`,
          backgroundImage: `url(${videoFileUrl(photo.url)})`,
        }}
      >
        {spots.map((spot, i) => (
          <button
            key={labels[i]}
            type="button"
            onClick={(e) => {
              // With one marker there is nothing to choose, so let the tap move it
              if (spots.length === 1) return;
              e.stopPropagation();
              setChosen(i);
            }}
            onKeyDown={handleKey(i)}
            aria-label={`${labels[i]}. Use the arrow keys to move it`}
            aria-pressed={i === active}
            className={cn(
              'absolute flex size-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-sm font-semibold text-white shadow-md',
              // See-through when there is only one, so it doesn't hide what it marks
              spots.length === 1
                ? 'bg-black/10 ring-2 ring-black/60'
                : i === active
                  ? 'bg-primary ring-2 ring-primary'
                  : 'bg-black/60'
            )}
            style={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
          >
            {spots.length > 1 ? i + 1 : ''}
          </button>
        ))}
      </div>
    </div>
  );
}
