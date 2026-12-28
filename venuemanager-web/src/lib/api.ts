/*
  API Client for Venue Manager
  All API calls go through this module.
*/

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3017';

interface ApiResponse<T = unknown> {
  return_code: string;
  message?: string;
  [key: string]: T | string | undefined;
}

// Endpoints that don't represent content mutations
const READ_ONLY_PATTERNS = ['/get_', '/login', '/sign_upload', '/api/videos/', '/api/activity/'];

async function apiCall<T>(endpoint: string, data?: object): Promise<ApiResponse<T>> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(data || {}),
    });

    const result = await response.json();

    // Tell the save notice when a change succeeds
    if (
      typeof window !== 'undefined' &&
      result.return_code === 'SUCCESS' &&
      !READ_ONLY_PATTERNS.some((p) => endpoint.includes(p))
    ) {
      window.dispatchEvent(new Event('content-saved'));
    }

    return result;
  } catch (error) {
    console.error('API call failed:', error);
    return {
      return_code: 'NETWORK_ERROR',
      message: 'Network error - please check your connection',
    };
  }
}

// Auth
export async function login(email: string, password: string) {
  return apiCall<{ token: string; user: User }>('/api/auth/login', { email, password });
}

// Venue
export async function getVenue(venueId: number) {
  return apiCall<{ venue: Venue }>('/api/venue/get_venue', { venue_id: venueId });
}

export async function updateVenue(venueId: number, data: Partial<Venue>) {
  return apiCall('/api/venue/update_venue', { venue_id: venueId, ...data });
}

// Hours
export async function getHours(venueId: number) {
  return apiCall<{ hours: OpeningHours }>('/api/hours/get_hours', { venue_id: venueId });
}

export async function updateHours(venueId: number, data: Partial<OpeningHours>) {
  return apiCall('/api/hours/update_hours', { venue_id: venueId, ...data });
}

// Menus
export async function getMenus(venueId: number) {
  return apiCall<{ menus: Menu[] }>('/api/menus/get_menus', { venue_id: venueId });
}

export async function getMenu(menuId: number) {
  return apiCall<{ menu: Menu }>('/api/menus/get_menu', { menu_id: menuId });
}

export async function createMenu(venueId: number, data: Partial<Menu>) {
  return apiCall<{ menu_id: number }>('/api/menus/create_menu', { venue_id: venueId, ...data });
}

export async function updateMenu(menuId: number, data: Partial<Menu>) {
  return apiCall('/api/menus/update_menu', { menu_id: menuId, ...data });
}

export async function deleteMenu(menuId: number) {
  return apiCall('/api/menus/delete_menu', { menu_id: menuId });
}

// Sections
export async function createSection(menuId: number, data: Partial<MenuSection>) {
  return apiCall<{ section_id: number }>('/api/sections/create_section', { menu_id: menuId, ...data });
}

export async function updateSection(sectionId: number, data: Partial<MenuSection>) {
  return apiCall('/api/sections/update_section', { section_id: sectionId, ...data });
}

export async function deleteSection(sectionId: number) {
  return apiCall('/api/sections/delete_section', { section_id: sectionId });
}

// Items
export async function createItem(sectionId: number, data: Partial<MenuItem>) {
  return apiCall<{ item_id: number }>('/api/items/create_item', { section_id: sectionId, ...data });
}

export async function updateItem(itemId: number, data: Partial<MenuItem>) {
  return apiCall('/api/items/update_item', { item_id: itemId, ...data });
}

export async function deleteItem(itemId: number) {
  return apiCall('/api/items/delete_item', { item_id: itemId });
}

export async function toggleItemAvailability(itemId: number) {
  return apiCall<{ isAvailable: boolean }>('/api/items/toggle_availability', { item_id: itemId });
}

// Accommodation
export async function getAccommodation(venueId: number) {
  return apiCall<{ accommodation: Accommodation }>('/api/accommodation/get_accommodation', { venue_id: venueId });
}

export async function updateAccommodation(venueId: number, data: Partial<Accommodation>) {
  return apiCall('/api/accommodation/update_accommodation', { venue_id: venueId, ...data });
}

// Rooms
export async function createRoom(venueId: number, data: Partial<Room>) {
  return apiCall<{ room_id: number }>('/api/rooms/create_room', { venue_id: venueId, ...data });
}

export async function updateRoom(roomId: number, data: Partial<Room>) {
  return apiCall('/api/rooms/update_room', { room_id: roomId, ...data });
}

export async function deleteRoom(roomId: number) {
  return apiCall('/api/rooms/delete_room', { room_id: roomId });
}

// Attractions
export async function getAttractions(venueId: number) {
  return apiCall<{ attractions: Attraction[] }>('/api/attractions/get_attractions', { venue_id: venueId });
}

export async function createAttraction(venueId: number, data: Partial<Attraction>) {
  return apiCall<{ attraction_id: number }>('/api/attractions/create_attraction', { venue_id: venueId, ...data });
}

export async function updateAttraction(attractionId: number, data: Partial<Attraction>) {
  return apiCall('/api/attractions/update_attraction', { attraction_id: attractionId, ...data });
}

export async function deleteAttraction(attractionId: number) {
  return apiCall('/api/attractions/delete_attraction', { attraction_id: attractionId });
}

// Pages
export async function getPage(venueId: number, page: string) {
  return apiCall<{ pageContent: PageContent }>('/api/pages/get_page', { venue_id: venueId, page });
}

export async function updatePage(venueId: number, page: string, data: Partial<PageContent>) {
  return apiCall('/api/pages/update_page', { venue_id: venueId, page, ...data });
}

// Media: images are stored on our own server (see docs/MEDIA.md)
export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024;

export interface MediaUploadResult {
  return_code: string;
  message?: string;
  storage_path?: string;
  url?: string;
}

/**
 * Upload an image file to our server. Returns its storage_path, which is
 * then passed to the gallery, menu-image or specials route that records it.
 * Sent as a form upload, so it doesn't go through apiCall (which sends JSON).
 */
export async function uploadMediaImage(
  file: File,
  kind: 'gallery' | 'menus' | 'specials'
): Promise<MediaUploadResult> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const formData = new FormData();
  formData.append('kind', kind);
  formData.append('file', file);

  try {
    const response = await fetch(`${API_URL}/api/media/upload_image`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    return await response.json();
  } catch (error) {
    console.error('Media upload failed:', error);
    return {
      return_code: 'NETWORK_ERROR',
      message: 'Network error - please check your connection',
    };
  }
}

// Activity
/** Count a page of the admin being opened. Nothing depends on the answer. */
export async function recordPageOpened(page: string) {
  return apiCall('/api/activity/open_page', { page });
}

// Videos
export async function getVideos() {
  return apiCall('/api/videos/get_videos') as Promise<unknown> as Promise<VideosResult>;
}

/** The video as a web page, for the live preview. */
export async function previewVideo(
  request: VideoRequest
): Promise<{ return_code: string; message?: string; field?: string; html?: string }> {
  const res = await apiCall<string>('/api/videos/preview_video', request);
  return { ...res, html: res.html?.replaceAll('{{API}}', API_URL) };
}

export async function createVideo(request: VideoRequest, kind: VideoKind) {
  return apiCall<number>('/api/videos/create_video', { ...request, kind });
}

/** Set the venue's one video photo, replacing the last. */
export async function uploadVideoPhoto(
  file: File
): Promise<{ return_code: string; message?: string; photo?: VideoPhoto }> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  const formData = new FormData();
  formData.append('file', file);
  try {
    const response = await fetch(`${API_URL}/api/videos/upload_photo`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    return await response.json();
  } catch (error) {
    console.error('Video photo upload failed:', error);
    return { return_code: 'NETWORK_ERROR', message: 'Network error - please check your connection' };
  }
}

/** Full address of a video photo or download, from the path the API gives. */
export function videoFileUrl(path: string) {
  return `${API_URL}${path}`;
}

// Gallery
export async function getGallery(venueId: number) {
  return apiCall<{ images: GalleryImage[] }>('/api/gallery/get_gallery', { venue_id: venueId });
}

export async function uploadGalleryImage(venueId: number, storagePath: string, caption?: string) {
  return apiCall<{ image_id: number; sortOrder: number }>('/api/gallery/upload_image', {
    venue_id: venueId,
    storage_path: storagePath,
    caption,
  });
}

export async function updateGalleryImage(imageId: number, caption: string) {
  return apiCall('/api/gallery/update_image', { image_id: imageId, caption });
}

export async function deleteGalleryImage(imageId: number) {
  return apiCall('/api/gallery/delete_image', { image_id: imageId });
}

export async function replaceGalleryImage(imageId: number, storagePath: string) {
  return apiCall('/api/gallery/replace_image', {
    image_id: imageId,
    storage_path: storagePath,
  });
}

export async function reorderGallery(
  venueId: number,
  order: Array<{ id: string; sortOrder: number }>
) {
  return apiCall('/api/gallery/reorder_gallery', { venue_id: venueId, order });
}

// Menu Images
export async function uploadMenuImage(menuId: number, storagePath: string) {
  return apiCall<{ image_id: number; sortOrder: number }>('/api/menu-images/upload_image', {
    menu_id: menuId,
    storage_path: storagePath,
  });
}

export async function deleteMenuImage(imageId: number) {
  return apiCall('/api/menu-images/delete_image', { image_id: imageId });
}

export async function replaceMenuImage(imageId: number, storagePath: string) {
  return apiCall('/api/menu-images/replace_image', {
    image_id: imageId,
    storage_path: storagePath,
  });
}

export async function reorderMenuImages(
  menuId: number,
  order: Array<{ id: string; sortOrder: number }>
) {
  return apiCall('/api/menu-images/reorder_images', { menu_id: menuId, order });
}

// Specials (logged in, this includes the ones hidden from the website)
export async function getSpecials(venueId: number) {
  return apiCall<{ specials: Special[] }>('/api/specials/get_specials', { venue_id: venueId });
}

export async function createSpecial(
  venueId: number,
  data: Pick<Special, 'title' | 'description' | 'availability'>
) {
  return apiCall<{ special_id: number }>('/api/specials/create_special', { venue_id: venueId, ...data });
}

export async function updateSpecial(specialId: number, data: Partial<Omit<Special, 'id' | 'images'>>) {
  return apiCall('/api/specials/update_special', { special_id: specialId, ...data });
}

export async function deleteSpecial(specialId: number) {
  return apiCall('/api/specials/delete_special', { special_id: specialId });
}

export async function uploadSpecialImage(specialId: number, storagePath: string) {
  return apiCall<{ image_id: number }>('/api/specials/upload_image', {
    special_id: specialId,
    storage_path: storagePath,
  });
}

export async function deleteSpecialImage(imageId: number) {
  return apiCall('/api/specials/delete_image', { image_id: imageId });
}

// Types
export interface User {
  id: number;
  name: string;
  email: string;
  venue_id: number;
  venue_name: string;
}

export interface Venue {
  id: string;
  name: string;
  tagline?: string;
  description: string;
  address: {
    line1: string;
    line2?: string;
    town: string;
    county?: string;
    postcode: string;
    country: string;
  };
  contact: {
    phone: string;
    email: string;
    bookingEmail?: string;
  };
  social: {
    facebook?: string;
    instagram?: string;
    twitter?: string;
    tripadvisor?: string;
  };
  awards?: Award[];
  adminFeatures?: string[];
}

export interface Award {
  name: string;
  body: string;
  rating?: string;
  year?: number;
}

export interface OpeningHours {
  regular: DayHours[];
  specialClosures?: SpecialClosure[];
  specialNotice?: string;
}

export interface DayHours {
  day: 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';
  isClosed: boolean;
  periods?: { open: string; close: string }[];
}

export interface SpecialClosure {
  date: string;
  reason?: string;
  isClosed: boolean;
  periods?: { open: string; close: string }[];
}

export interface MenuImage {
  id: string;
  imageUrl: string;
  cloudinaryPublicId: string | null; // null for images stored on our server
  sortOrder: number;
}

export interface Menu {
  id: string;
  name: string;
  slug: string;
  description?: string;
  type: 'regular' | 'event' | 'drinks';
  isActive: boolean;
  sortOrder: number;
  sections: MenuSection[];
  images: MenuImage[];
  imageUrl?: string;
  eventDateRange?: {
    start: string;
    end: string;
  };
}

export interface MenuSection {
  id: string;
  name: string;
  description?: string;
  sortOrder: number;
  items: MenuItem[];
}

export interface MenuItem {
  id: string;
  name: string;
  description?: string;
  price?: number;
  priceNote?: string;
  dietaryTags?: DietaryTag[];
  isAvailable: boolean;
  sortOrder: number;
  variants?: MenuItemVariant[];
}

export interface MenuItemVariant {
  id?: string;
  label: string;
  price: number;
  isDefault?: boolean;
  isAvailable?: boolean;
  sortOrder?: number;
}

export type DietaryTag =
  | 'vegetarian'
  | 'vegan'
  | 'gluten-free'
  | 'dairy-free'
  | 'nut-free'
  | 'contains-nuts'
  | 'spicy';

export interface Accommodation {
  id: string;
  description: string;
  features: string[];
  bookingUrl?: string;
  bookingEmail?: string;
  awards?: Award[];
  rooms: Room[];
}

export interface Room {
  id: string;
  name: string;
  slug: string;
  description: string;
  type: 'single' | 'double' | 'twin' | 'suite' | 'family';
  sleeps: number;
  features: string[];
  images?: string[];
  price?: {
    from: number;
    currency: string;
  };
  isAvailable: boolean;
  sortOrder: number;
}

export interface Attraction {
  id: string;
  name: string;
  description: string;
  category: 'heritage' | 'nature' | 'activities' | 'dining' | 'shopping' | 'transport';
  distance?: string;
  websiteUrl?: string;
  image?: string;
}

export interface PageContent {
  id: string;
  page: string;
  title?: string;
  subtitle?: string;
  sections: PageSection[];
}

export interface PageSection {
  id: string;
  title?: string;
  content: string;
  image?: string;
  layout?: 'text-only' | 'image-left' | 'image-right';
  sortOrder: number;
}

export interface SpecialImage {
  id: string;
  imageUrl: string;
  sortOrder: number;
}

export interface Special {
  id: string;
  title: string;
  description?: string;
  availability?: string; // how long it runs, typed by the venue
  isActive: boolean;
  sortOrder: number;
  images: SpecialImage[];
}

export interface GalleryImage {
  id: string;
  imageUrl: string;
  cloudinaryPublicId: string | null; // null for images stored on our server
  caption: string;
  sortOrder: number;
}

export interface VideoTemplate {
  id: string;
  name: string;
  description: string;
  duration: number; // seconds
  restAt: number; // moment the preview waits on, in seconds
  minPhoto: number; // shortest side the photo needs, in pixels
  maxZoom: number; // 1 when it has no zoom
  spots: string[]; // a label for each point to mark on the photo
  fields: { key: string; label: string; max: number; kind?: 'phone'; value: string }[];
  options: { key: string; label: string; choices: VideoChoice[]; value: string }[];
}

export interface VideoChoice {
  id: string;
  label: string;
  audio?: string; // address of a music track
  swatch?: [string, string]; // background and text colour
}

export interface VideoPhoto {
  url: string;
  width: number;
  height: number;
}

export interface VideoSpot {
  x: number; // 0 to 1 across the photo
  y: number; // 0 to 1 down the photo
}

export interface VideoRequest {
  template: string;
  text: Record<string, string>;
  options: Record<string, string>;
  spots: VideoSpot[];
  zoom: number;
}

// An image is a still of the finished design
export type VideoKind = 'video' | 'image';

export interface Video {
  id: number;
  kind: VideoKind;
  template: string;
  status: 'queued' | 'rendering' | 'ready' | 'failed';
  createdAt: string;
  expiresAt: string | null;
  downloadUrl: string | null;
}

export interface VideoAllowance {
  limit: number;
  used: number;
  left: number;
  resetsAt: string;
}

export interface VideosResult {
  return_code: string;
  message?: string;
  templates: VideoTemplate[];
  photo: VideoPhoto | null;
  allowance: VideoAllowance;
  imageAllowance: VideoAllowance;
  videos: Video[];
}
