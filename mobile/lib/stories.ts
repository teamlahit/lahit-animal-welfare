import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { apiBaseUrl, requestPublicApi } from './api';
import { publicReadCache } from './read-cache';

export type Story = {
  _id: string;
  title: string;
  content: string;
  category: string;
  coverImage?: string;
  slug?: string;
  featured?: boolean;
  createdAt: string;
};

const prefix = 'lahit-' + encodeURIComponent(apiBaseUrl || 'local');
const key = prefix + '-stories';
const readKey = prefix + '-read';

async function read(name: string) {
  try {
    const raw = Platform.OS === 'web' ? localStorage.getItem(name)
      : await FileSystem.readAsStringAsync((name.endsWith('-bookmarks') ? FileSystem.documentDirectory : FileSystem.cacheDirectory) + name);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function write(name: string, value: unknown) {
  try {
    const raw = JSON.stringify(value);
    if (Platform.OS === 'web') localStorage.setItem(name, raw);
    else await FileSystem.writeAsStringAsync((name.endsWith('-bookmarks') ? FileSystem.documentDirectory : FileSystem.cacheDirectory) + name, raw);
  } catch {
    // Reading online still works when storage is full.
  }
}

export async function savedStories(): Promise<Story[]> {
  const saved = await read(key);
  if (saved?.expires > Date.now() && Array.isArray(saved.posts)) return saved.posts;
  if (saved) {
    try {
      if (Platform.OS === 'web') localStorage.removeItem(key);
      else await FileSystem.deleteAsync(FileSystem.cacheDirectory + key, { idempotent: true });
    } catch { /* Storage may already have been cleared by the OS. */ }
  }
  return [];
}

export async function readIds(): Promise<string[]> {
  const ids = await read(readKey);
  return Array.isArray(ids) ? ids : [];
}

export const saveReadIds = (ids: string[]) => write(readKey, ids.slice(0, 200));
export const recentStories = () => publicReadCache.peek<Story[]>(key);

export function loadStories(force: boolean) {
  return publicReadCache.load(key, force ? 0 : 120000, async () => {
    const { data } = await requestPublicApi<{ data: (Story & { published: boolean })[] }>('blogs');
    const posts = data.filter(post => post.published === true && post.title && post.content)
      .map(({ _id, title, content, category, slug, featured, coverImage, createdAt }) =>
        ({ _id, title, content, category, slug, featured, coverImage, createdAt }));
    void write(key, { posts, expires: Date.now() + 7 * 86400000 });
    return posts;
  });
}

export async function bookmarkIds(): Promise<string[]> {
  const ids = await read(prefix + '-bookmarks');
  return Array.isArray(ids) ? ids : [];
}

export const saveBookmarks = (ids: string[]) => write(prefix + '-bookmarks', ids);
