'use client';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { confirmLeave } from '@/lib/unsaved-changes';
import { useAuth } from '@/lib/auth-context';
import { useFeatures, isNewFeature, Feature } from '@/lib/features';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Clock,
  Building2,
  Images,
  LogOut,
  Star,
  Clapperboard,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { NewBadge } from '@/components/admin/new-badge';

const menuItems: { title: string; url: string; icon: typeof LayoutDashboard; feature?: Feature }[] = [
  {
    title: 'Dashboard',
    url: '/admin',
    icon: LayoutDashboard,
  },
  {
    title: 'Menus',
    url: '/admin/menus',
    icon: UtensilsCrossed,
    feature: 'menus',
  },
  {
    title: 'Specials',
    url: '/admin/specials',
    icon: Star,
    feature: 'specials',
  },
  {
    title: 'Gallery',
    url: '/admin/gallery',
    icon: Images,
    feature: 'gallery',
  },
  {
    title: 'Videos',
    url: '/admin/videos',
    icon: Clapperboard,
    feature: 'videos',
  },
  {
    title: 'Opening Hours',
    url: '/admin/hours',
    icon: Clock,
  },
  {
    title: 'Venue Info',
    url: '/admin/venue',
    icon: Building2,
  },
];

export function AppSidebar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const { has } = useFeatures();
  const { setOpenMobile } = useSidebar();

  return (
    <Sidebar>
      <SidebarHeader className="border-b p-4">
        <div className="font-semibold text-lg">Venue Manager</div>
        {user && (
          <div className="text-sm text-muted-foreground truncate">
            {user.email}
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Navigation</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.filter((item) => !item.feature || has(item.feature)).map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={pathname === item.url} className="h-11 md:h-8">
                    <Link
                      href={item.url}
                      onNavigate={(e) => {
                        if (!confirmLeave()) {
                          e.preventDefault();
                          return;
                        }
                        // On phones the sidebar is a drawer over the page: shut it
                        setOpenMobile(false);
                      }}
                      onClick={() => {
                        // Tapping the page already open doesn't navigate; still shut the drawer
                        if (pathname === item.url) setOpenMobile(false);
                      }}
                    >
                      <item.icon className="h-4 w-4" />
                      <span>{item.title}</span>
                      {isNewFeature(item.feature) && <NewBadge className="ml-auto" />}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter className="border-t p-4">
        <Button variant="ghost" className="w-full justify-start" onClick={() => confirmLeave() && logout()}>
          <LogOut className="h-4 w-4 mr-2" />
          Sign out
        </Button>
      </SidebarFooter>
    </Sidebar>
  );
}
