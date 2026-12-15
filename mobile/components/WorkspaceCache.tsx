import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useSession } from '../lib/session';
import { publicReadCache } from '../lib/read-cache';
import { loadStories } from '../lib/stories';
import { caseFreshMs, reportsPath, threadsFreshMs, threadsPath } from '../lib/workspace-reads';

export default function WorkspaceCache() {
  const { status, user, apiFetch, readCache } = useSession();
  useEffect(() => {
    let disposed = false;
    const warm = async () => {
      readCache.prune();
      publicReadCache.prune();
      void loadStories(false).catch(() => {});
      if (status !== 'signedIn' || !user) return;
      const paths = user.role === 'volunteer'
        ? [reportsPath('open', 'open'), reportsPath('all', 'submitted')]
        : [reportsPath('open'), reportsPath('closed'), reportsPath('all')];
      const warmCases = async () => {
        for (const path of paths) {
          if (disposed || AppState.currentState === 'background') break;
          await readCache.load(path, caseFreshMs, () => apiFetch(path)).catch(() => {});
        }
      };
      void warmCases();
      void readCache.load(threadsPath, threadsFreshMs, () => apiFetch(threadsPath)).catch(() => {});
    };
    const timer = setTimeout(() => void warm(), 350);
    const foreground = AppState.addEventListener('change', state => {
      if (state === 'active') void warm();
      else readCache.prune();
    });
    const cleanup = setInterval(() => { readCache.prune(); publicReadCache.prune(); }, 60_000);
    return () => { disposed = true; clearTimeout(timer); clearInterval(cleanup); foreground.remove(); };
  }, [apiFetch, readCache, status, user]);
  return null;
}
