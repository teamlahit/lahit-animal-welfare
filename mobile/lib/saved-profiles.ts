import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { apiBaseUrl } from './api';

export type SavedProfile = {
  authorId: string;
  authorName: string;
  authorRole: string;
  authorAvatarUrl?: string | null;
};

function key(accountId: string) {
  return 'lahit-saved-profiles-' + encodeURIComponent(apiBaseUrl ?? 'local') + '-' + encodeURIComponent(accountId);
}

export async function readSavedProfiles(accountId: string): Promise<SavedProfile[]> {
  try {
    const name = key(accountId);
    const raw = Platform.OS === 'web' ? localStorage.getItem(name)
      : await FileSystem.readAsStringAsync(FileSystem.documentDirectory + name);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

export async function writeSavedProfiles(accountId: string, profiles: SavedProfile[]) {
  const name = key(accountId);
  // Avatar links may expire and can carry access tokens. Persist only public profile fields.
  const raw = JSON.stringify(profiles.slice(0, 200).map(({ authorId, authorName, authorRole }) => ({ authorId, authorName, authorRole })));
  if (Platform.OS === 'web') localStorage.setItem(name, raw);
  else await FileSystem.writeAsStringAsync(FileSystem.documentDirectory + name, raw);
}
