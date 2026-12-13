import Constants from 'expo-constants';
import { usePathname } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef } from 'react';
import { Alert, AppState, Linking, Platform } from 'react-native';
import { publicSiteUrl, requestApi, responseData } from '../lib/api';

const CHECK_INTERVAL = 6 * 60 * 60 * 1000;
const REMINDER_INTERVAL = 24 * 60 * 60 * 1000;
const REMINDER_KEY = 'lahit.mobile.update-reminder';
const enabled = Platform.OS === 'android' && Constants.expoConfig?.extra?.updateChecks === true;
const installedBuild = Constants.platform?.android?.versionCode ?? Constants.expoConfig?.android?.versionCode;

export default function AndroidUpdatePrompt() {
  const pathname = usePathname();
  const safeScreen = pathname === '/' || pathname === '/cases' || pathname === '/profile';
  const lastCheck = useRef(0);

  useEffect(() => {
    if (!enabled || !safeScreen || !installedBuild) return;
    let active = true;
    let inFlight: AbortController | undefined;
    const check = async () => {
      const now = Date.now();
      if (!active || AppState.currentState !== 'active' || inFlight || now - lastCheck.current < CHECK_INTERVAL) return;
      const controller = new AbortController();
      inFlight = controller;
      const timeout = setTimeout(() => controller.abort(), 5000);
      try {
        const release = await responseData<{ build: number; version: string }>(
          await requestApi('release', { signal: controller.signal }),
        );
        lastCheck.current = now;
        if (!Number.isSafeInteger(release?.build) || release.build <= installedBuild ||
            !/^\d+\.\d+\.\d+$/.test(release.version)) return;
        const reminder = await SecureStore.getItemAsync(REMINDER_KEY).catch(() => null);
        const [build, time] = (reminder || '').split(':').map(Number);
        if (build === release.build && now - time < REMINDER_INTERVAL) return;
        const download = publicSiteUrl('/download/');
        if (!download || !active || AppState.currentState !== 'active') return;

        void SecureStore.setItemAsync(REMINDER_KEY, `${release.build}:${now}`).catch(() => {});
        Alert.alert('Update available', `LAHIT Connect ${release.version} is ready to download.`, [
          { text: 'Later', style: 'cancel' },
          { text: 'Get update', onPress: () => void Linking.openURL(download).catch(() => {}) },
        ]);
      } catch {
        // The update check should never interrupt use of the app.
      } finally {
        clearTimeout(timeout);
        inFlight = undefined;
      }
    };
    const start = setTimeout(() => void check(), 2000);
    const foreground = AppState.addEventListener('change', (state) => { if (state === 'active') void check(); });
    return () => {
      active = false;
      clearTimeout(start);
      inFlight?.abort();
      foreground.remove();
    };
  }, [safeScreen]);

  return null;
}
