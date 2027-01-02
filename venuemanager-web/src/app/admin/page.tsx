'use client';

import { useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useFeatures, isNewFeature, Feature } from '@/lib/features';
import { NewBadge } from '@/components/admin/new-badge';
import { getVenue, getMenus, getGallery, Venue, Menu, GalleryImage } from '@/lib/api';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Link from 'next/link';
import { UtensilsCrossed, Clock, Building2, Images, Star, Clapperboard, ArrowRight } from 'lucide-react';

export default function DashboardPage() {
  const { user } = useAuth();
  const { isLoading: featuresLoading, has } = useFeatures();
  const [venue, setVenue] = useState<Venue | null>(null);
  const [menus, setMenus] = useState<Menu[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function loadData() {
      if (!user) return;

      const [venueRes, menusRes, galleryRes] = await Promise.all([
        getVenue(user.venue_id),
        getMenus(user.venue_id),
        getGallery(user.venue_id),
      ]);

      if (venueRes.return_code === 'SUCCESS' && venueRes.venue) {
        setVenue(venueRes.venue as unknown as Venue);
      }
      if (menusRes.return_code === 'SUCCESS' && menusRes.menus) {
        setMenus(menusRes.menus as unknown as Menu[]);
      }
      if (galleryRes.return_code === 'SUCCESS' && galleryRes.images) {
        setGalleryImages(galleryRes.images as unknown as GalleryImage[]);
      }
      setIsLoading(false);
    }

    loadData();
  }, [user]);

  if (isLoading || featuresLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Dashboard</h1>
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  const activeMenus = menus.filter((m) => m.isActive).length;
  // Hidden while using image-based menus
  // const totalItems = menus.reduce(
  //   (acc, menu) => acc + menu.sections.reduce((a, s) => a + s.items.length, 0),
  //   0
  // );

  const quickLinks: {
    title: string;
    description: string;
    icon: typeof Clock;
    href: string;
    color: string;
    feature?: Feature;
  }[] = [
    {
      title: 'Menus',
      description: `${activeMenus} active menu${activeMenus !== 1 ? 's' : ''}`,
      icon: UtensilsCrossed,
      href: '/admin/menus',
      color: 'bg-orange-500',
      feature: 'menus',
    },
    {
      title: 'Specials',
      description: 'Add and update your specials',
      icon: Star,
      href: '/admin/specials',
      color: 'bg-pink-500',
      feature: 'specials',
    },
    {
      title: 'Gallery',
      description: `${galleryImages.length} image${galleryImages.length !== 1 ? 's' : ''}`,
      icon: Images,
      href: '/admin/gallery',
      color: 'bg-purple-500',
      feature: 'gallery',
    },
    {
      title: 'Videos',
      description: 'Make a short video or image to share',
      icon: Clapperboard,
      href: '/admin/videos',
      color: 'bg-red-500',
      feature: 'videos',
    },
    {
      title: 'Opening Hours',
      description: 'Manage your opening hours',
      icon: Clock,
      href: '/admin/hours',
      color: 'bg-blue-500',
    },
    {
      title: 'Venue Info',
      description: 'Update your address and contact details',
      icon: Building2,
      href: '/admin/venue',
      color: 'bg-green-500',
    },
  ];

  return (
    <div className="space-y-4 md:space-y-6">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold">{venue?.name || 'Dashboard'}</h1>
        {venue?.tagline && (
          <p className="text-sm md:text-base text-muted-foreground mt-1">{venue.tagline}</p>
        )}
      </div>

      <div className="grid gap-3 md:gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {quickLinks.filter((link) => !link.feature || has(link.feature)).map((link) => (
          <Link key={link.title} href={link.href}>
            <Card className="hover:shadow-md transition-shadow cursor-pointer h-full">
              <CardHeader className="flex flex-row items-center gap-4">
                <div className={`p-2 rounded-lg ${link.color}`}>
                  <link.icon className="h-5 w-5 text-white" />
                </div>
                <div className="flex-1">
                  <CardTitle className="flex items-center gap-2 text-lg">
                    {link.title}
                    {isNewFeature(link.feature) && <NewBadge />}
                  </CardTitle>
                  <CardDescription>{link.description}</CardDescription>
                </div>
                <ArrowRight className="h-5 w-5 text-muted-foreground" />
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>

    </div>
  );
}
