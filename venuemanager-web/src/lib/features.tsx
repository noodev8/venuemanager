'use client';

import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { useAuth } from './auth-context';
import { getVenue, Venue } from './api';

/*
 * Optional admin options, switched on per venue (venues.admin_features).
 * Only switch one on once that venue's website shows it (or, for videos, once
 * the venue has a look in venuemanager-server/videos/brands.js).
 * Always on, not listed here: weekly opening hours, and venue name,
 * address, phone and email.
 */
export const FEATURES = [
  'menus',
  'gallery',
  'specials',
  'videos',
  'hours_notice',
  'booking_email',
  'facebook',
  'instagram',
  'tripadvisor',
] as const;

export type Feature = (typeof FEATURES)[number];

// Show a NEW badge in the menu and on the dashboard, for every venue that has them.
// Added January 2027. To remove the badges, empty this list.
const NEW_FEATURES: Feature[] = ['specials', 'videos'];

export const isNewFeature = (feature?: Feature) => !!feature && NEW_FEATURES.includes(feature);

interface FeaturesContextType {
  isLoading: boolean;
  has: (feature: Feature) => boolean;
  // Venue name for the admin top bar (loaded with the features)
  venueName: string;
}

const FeaturesContext = createContext<FeaturesContextType | undefined>(undefined);

export function FeaturesProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [features, setFeatures] = useState<string[] | null>(null);
  const [venueName, setVenueName] = useState('');

  // Fetch on each admin load, so a feature switched on shows without signing in again
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getVenue(user.venue_id).then((res) => {
      if (cancelled) return;
      const venue = res.return_code === 'SUCCESS' ? (res.venue as unknown as Venue | undefined) : undefined;
      // An API without admin_features yet (not deployed) shows everything, as before
      setFeatures(venue && !venue.adminFeatures ? [...FEATURES] : venue?.adminFeatures ?? []);
      setVenueName(venue?.name ?? '');
    });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const value: FeaturesContextType = {
    isLoading: features === null,
    has: (feature) => !!features?.includes(feature),
    venueName,
  };

  return <FeaturesContext.Provider value={value}>{children}</FeaturesContext.Provider>;
}

export function useFeatures() {
  const context = useContext(FeaturesContext);
  if (context === undefined) {
    throw new Error('useFeatures must be used within a FeaturesProvider');
  }
  return context;
}

/** Wraps an admin page that belongs to an optional feature. */
export function FeatureGate({ feature, children }: { feature: Feature; children: ReactNode }) {
  const { isLoading, has } = useFeatures();
  if (isLoading) {
    return <div className="text-muted-foreground">Loading...</div>;
  }
  if (!has(feature)) {
    return (
      <div className="text-muted-foreground">
        This section isn&apos;t part of your website. Get in touch if you&apos;d like it added.
      </div>
    );
  }
  return <>{children}</>;
}
