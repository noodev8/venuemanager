'use client';

import { FeatureGate } from '@/lib/features';
import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { getMenus, createMenu, updateMenu, deleteMenu, Menu } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { toast } from 'sonner';
import Link from 'next/link';
import { Plus, Trash2, Edit, UtensilsCrossed, ChevronUp, ChevronDown } from 'lucide-react';

export default function MenusPage() {
  return (
    <FeatureGate feature="menus">
      <MenusPageContent />
    </FeatureGate>
  );
}

function MenusPageContent() {
  const { user } = useAuth();
  const [menus, setMenus] = useState<Menu[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [newMenu, setNewMenu] = useState({
    name: '',
    description: '',
  });

  const applyMenus = useCallback((res: Awaited<ReturnType<typeof getMenus>>) => {
    if (res.return_code === 'SUCCESS' && res.menus) {
      setMenus(res.menus as unknown as Menu[]);
    }
    setIsLoading(false);
  }, []);

  // Reload after a create, delete or reorder
  const loadMenus = async () => {
    if (!user) return;
    applyMenus(await getMenus(user.venue_id));
  };

  // Load on open; ignore the answer if the user changed meanwhile
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    getMenus(user.venue_id).then((res) => {
      if (!cancelled) applyMenus(res);
    });
    return () => {
      cancelled = true;
    };
  }, [user, applyMenus]);

  const handleCreateMenu = async () => {
    if (!user || !newMenu.name.trim()) {
      toast.error('Please give the menu a name');
      return;
    }

    // The slug (the menu's web address) comes from the name, made unique
    // among this venue's menus. Venues never see or type it.
    const base = generateSlug(newMenu.name) || 'menu';
    const taken = new Set(menus.map((m) => m.slug));
    let slug = base;
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

    const res = await createMenu(user.venue_id, { ...newMenu, name: newMenu.name.trim(), slug });
    if (res.return_code === 'SUCCESS') {
      toast.success('Menu created');
      setIsCreateOpen(false);
      setNewMenu({ name: '', description: '' });
      loadMenus();
    } else {
      toast.error(res.message || 'Failed to create menu');
    }
  };

  const handleDeleteMenu = async (menuId: string) => {
    if (!confirm('Are you sure you want to delete this menu?')) return;

    const res = await deleteMenu(parseInt(menuId));
    if (res.return_code === 'SUCCESS') {
      toast.success('Menu deleted');
      loadMenus();
    } else {
      toast.error(res.message || 'Failed to delete menu');
    }
  };

  const handleMoveMenu = async (menuId: string, direction: 'up' | 'down') => {
    const sortedMenus = [...menus].sort((a, b) => a.sortOrder - b.sortOrder);
    const currentIndex = sortedMenus.findIndex(m => m.id === menuId);
    const targetIndex = direction === 'up' ? currentIndex - 1 : currentIndex + 1;

    if (targetIndex < 0 || targetIndex >= sortedMenus.length) return;

    const currentMenu = sortedMenus[currentIndex];
    const targetMenu = sortedMenus[targetIndex];

    // Assign new sequential sort orders to ensure they're different
    const newCurrentSortOrder = targetIndex;
    const newTargetSortOrder = currentIndex;

    await updateMenu(parseInt(currentMenu.id), { sortOrder: newCurrentSortOrder });
    await updateMenu(parseInt(targetMenu.id), { sortOrder: newTargetSortOrder });
    loadMenus();
  };

  const generateSlug = (name: string) => {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-bold">Menus</h1>
        <div className="text-muted-foreground">Loading...</div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Menus</h1>
          <p className="text-sm md:text-base text-muted-foreground">
            Manage your food and drink menus
          </p>
        </div>
        <Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
          <DialogTrigger asChild>
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              New Menu
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Create New Menu</DialogTitle>
              <DialogDescription>
                Add a new menu to your venue
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  placeholder="e.g. Lunch Menu"
                  value={newMenu.name}
                  onChange={(e) => setNewMenu({ ...newMenu, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="description">Description (optional)</Label>
                <Textarea
                  id="description"
                  placeholder="e.g. Available 12pm - 3pm"
                  value={newMenu.description}
                  onChange={(e) =>
                    setNewMenu({ ...newMenu, description: e.target.value })
                  }
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setIsCreateOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateMenu}>Create Menu</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      {menus.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-12">
            <UtensilsCrossed className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-medium">No menus yet</h3>
            <p className="text-muted-foreground mb-4">
              Create your first menu to get started
            </p>
            <Button onClick={() => setIsCreateOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Create Menu
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[...menus].sort((a, b) => a.sortOrder - b.sortOrder).map((menu, index, arr) => (
            <Card key={menu.id} className="relative">
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  {menu.name}
                  <Badge variant={menu.isActive ? 'default' : 'secondary'}>
                    {menu.isActive ? 'Active' : 'Inactive'}
                  </Badge>
                </CardTitle>
                {menu.description && <CardDescription>{menu.description}</CardDescription>}
              </CardHeader>
              <CardContent>
                {/* Hidden while using image-based menus
                <div className="text-sm text-muted-foreground mb-4">
                  {menu.sections.length} sections,{' '}
                  {menu.sections.reduce((a, s) => a + s.items.length, 0)} items
                </div>
                */}
                <div className="flex gap-2">
                  <Button variant="outline" className="h-10 flex-1" asChild>
                    <Link href={`/admin/menus/${menu.id}`}>
                      <Edit className="h-4 w-4 mr-2" />
                      Edit
                    </Link>
                  </Button>
                  {arr.length > 1 && (
                    <>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-10"
                        onClick={() => handleMoveMenu(menu.id, 'up')}
                        disabled={index === 0}
                        aria-label="Move up"
                        title="Move up"
                      >
                        <ChevronUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="icon"
                        className="size-10"
                        onClick={() => handleMoveMenu(menu.id, 'down')}
                        disabled={index === arr.length - 1}
                        aria-label="Move down"
                        title="Move down"
                      >
                        <ChevronDown className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  <Button
                    variant="outline"
                    size="icon"
                    className="size-10"
                    onClick={() => handleDeleteMenu(menu.id)}
                    aria-label="Delete menu"
                    title="Delete menu"
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
