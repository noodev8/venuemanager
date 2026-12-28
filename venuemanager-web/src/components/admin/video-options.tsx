'use client';

import { useEffect, useRef, useState } from 'react';
import { Pause, Volume2 } from 'lucide-react';
import { VideoChoice, VideoTemplate, videoFileUrl } from '@/lib/api';
import { cn } from '@/lib/utils';

/**
 * The template's extra choices: colours, movement, music. Colours show what
 * they look like, and each music track can be heard before it is chosen.
 */
export function VideoOptions({
  options,
  chosen,
  onChange,
}: {
  options: VideoTemplate['options'];
  chosen: Record<string, string>;
  onChange: (key: string, choice: string) => void;
}) {
  const audioRef = useRef<HTMLAudioElement>(null);
  // Address of the track being listened to
  const [playing, setPlaying] = useState('');

  // Only one sound at a time on the page: starting one stops the others
  useEffect(() => {
    const stopOthers = (e: Event) => {
      document.querySelectorAll<HTMLMediaElement>('audio, video').forEach((media) => {
        if (media !== e.target) media.pause();
      });
    };
    document.addEventListener('play', stopOthers, true);
    return () => document.removeEventListener('play', stopOthers, true);
  }, []);

  const listen = (choice: VideoChoice) => {
    const audio = audioRef.current;
    if (!audio || !choice.audio) return;
    if (playing === choice.audio) {
      audio.pause();
      return;
    }
    audio.src = videoFileUrl(choice.audio);
    setPlaying(choice.audio);
    audio.play().catch(() => setPlaying(''));
  };

  return (
    <div className="space-y-5">
      <audio ref={audioRef} onPause={() => setPlaying('')} onEnded={() => setPlaying('')} />
      {options.map((option) => (
        <div key={option.key} className="space-y-2" role="radiogroup" aria-label={option.label}>
          <p className="text-sm font-medium">{option.label}</p>
          <div className="flex flex-wrap gap-2">
            {option.choices.map((choice) => {
              const isChosen = chosen[option.key] === choice.id;
              const isPlaying = playing !== '' && playing === choice.audio;
              return (
                <div
                  key={choice.id}
                  className={cn(
                    'flex h-10 items-stretch overflow-hidden rounded-md border text-sm transition-colors',
                    isChosen ? 'border-primary bg-primary text-primary-foreground' : 'hover:bg-muted/50'
                  )}
                >
                  {choice.audio && (
                    <button
                      type="button"
                      onClick={() => listen(choice)}
                      aria-label={isPlaying ? `Stop ${choice.label}` : `Listen to ${choice.label}`}
                      title={isPlaying ? 'Stop' : 'Listen'}
                      className={cn(
                        'flex w-10 items-center justify-center border-r focus-visible:outline-2 focus-visible:-outline-offset-2',
                        isChosen && 'border-primary-foreground/25'
                      )}
                    >
                      {isPlaying ? <Pause className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                    </button>
                  )}
                  <button
                    type="button"
                    role="radio"
                    aria-checked={isChosen}
                    onClick={() => onChange(option.key, choice.id)}
                    className="flex items-center gap-2 px-3 font-medium focus-visible:outline-2 focus-visible:-outline-offset-2"
                  >
                    {choice.swatch && (
                      <span
                        aria-hidden="true"
                        className="flex size-6 items-center justify-center rounded-full border text-[11px] font-bold"
                        style={{ background: choice.swatch[0], color: choice.swatch[1] }}
                      >
                        A
                      </span>
                    )}
                    {choice.label}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
