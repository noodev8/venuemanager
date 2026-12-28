'use client';

import { useEffect, useRef, useState } from 'react';
import { previewVideo, VideoRequest, VideoTemplate } from '@/lib/api';

// Size the videos are designed at
const WIDTH = 1080;
const HEIGHT = 1350;

/** Small still of a template with the venue's own look and photo, for the style picker. */
export function VideoThumb({
  template,
  request,
  photoUrl,
}: {
  template: VideoTemplate;
  request: VideoRequest;
  photoUrl?: string;
}) {
  const boxRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  const [html, setHtml] = useState('');
  // Fetched again only when the still would look different
  const key = JSON.stringify([request, photoUrl]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / WIDTH));
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let cancelled = false;
    previewVideo(JSON.parse(key)[0]).then((res) => {
      if (!cancelled && res.html) setHtml(res.html);
    });
    return () => {
      cancelled = true;
    };
  }, [key]);

  const holdStill = () => {
    for (const animation of frameRef.current?.contentDocument?.getAnimations() ?? []) {
      animation.pause();
      animation.currentTime = template.restAt * 1000;
    }
  };

  return (
    <span
      ref={boxRef}
      aria-hidden="true"
      className="relative block w-full overflow-hidden rounded-md bg-muted"
      style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}
    >
      {html && (
        <iframe
          ref={frameRef}
          srcDoc={html}
          sandbox="allow-same-origin"
          title=""
          tabIndex={-1}
          onLoad={holdStill}
          className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
          style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }}
        />
      )}
    </span>
  );
}
