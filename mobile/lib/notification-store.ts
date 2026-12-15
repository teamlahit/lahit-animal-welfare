export type NotificationCategory = 'newRescue' | 'caseUpdate' | 'chat';
export type NotificationPreferences = Record<NotificationCategory, boolean>;
export type NotificationState = {
  configured: boolean;
  registered: boolean;
  preferences: NotificationPreferences;
};

type Actions = {
  read: () => Promise<NotificationState>;
  savePreferences: (preferences: NotificationPreferences) => Promise<NotificationState>;
  saveRegistration: (token: string | null) => Promise<NotificationState>;
  getRegistration: (askPermission: boolean, rotatedToken?: string) => Promise<{ token: string | null; blocked: boolean }>;
};

type Snapshot = {
  state: NotificationState | null;
  saving: boolean;
  error: string;
  registration: 'idle' | 'connecting' | 'blocked' | 'failed';
};
const initialSnapshot: Snapshot = { state: null, saving: false, error: '', registration: 'idle' };

export function createNotificationStore(actions: Actions) {
  let snapshot = initialSnapshot;
  let confirmed: NotificationState | null = null;
  let draft: NotificationPreferences | undefined;
  let queued: NotificationPreferences | undefined;
  let failed: NotificationPreferences | undefined;
  let reading: Promise<void> | undefined;
  let saving = false;
  let registering = false;
  let askPermission = false;
  let refreshQueued = false;
  let nextToken: string | undefined;
  let registeredToken: string | null = null;
  let active = false;
  let writes: Promise<unknown> = Promise.resolve();
  const listeners = new Set<() => void>();

  function publish(update: Partial<Snapshot> = {}) {
    if (!active) return;
    snapshot = {
      ...snapshot, ...update,
      state: confirmed && { ...confirmed, preferences: draft ?? confirmed.preferences },
    };
    listeners.forEach((listener) => listener());
  }

  function write(work: () => Promise<NotificationState>) {
    const next = writes.then(async () => {
      if (!active) return;
      confirmed = await work();
      if (!confirmed.registered) registeredToken = null;
    });
    writes = next.catch(() => {});
    return next;
  }

  function hasEnabled() {
    return !!confirmed?.configured && Object.values(draft ?? confirmed.preferences).some(Boolean);
  }

  function load(reload = false) {
    if (!active || (confirmed && !reload)) return Promise.resolve();
    if (reading) return reading;
    const request = write(actions.read).then(() => {
      if (!saving && failed && confirmed && Object.keys(failed).every(name => failed?.[name as NotificationCategory] === confirmed?.preferences[name as NotificationCategory])) {
        failed = undefined;
        draft = undefined;
      }
      publish(failed ? {} : { error: '' });
    }).catch(() => publish({ error: 'Couldn’t check your alert settings. Check your connection and try again.' }));
    reading = request.finally(() => { reading = undefined; });
    return reading;
  }

  async function refreshRegistration(prompt = false, rotatedToken?: string) {
    askPermission ||= prompt;
    nextToken = rotatedToken ?? nextToken;
    if (!active) return;
    if (registering) {
      refreshQueued = true;
      return;
    }
    registering = true;
    refreshQueued = false;
    try {
      await load();
      if (!active || !hasEnabled()) return;
      if (!confirmed?.registered) publish({ registration: 'connecting' });
      const promptNow = askPermission;
      const rotated = nextToken;
      askPermission = false;
      nextToken = undefined;
      const result = await actions.getRegistration(promptNow, rotated);
      if (!active || !hasEnabled()) return;
      if (result.token || confirmed?.registered) {
        await write(async () => {
          if (!hasEnabled() || (!result.token && !confirmed?.registered) ||
              (confirmed?.registered && registeredToken === result.token)) return confirmed!;
          const state = await actions.saveRegistration(result.token);
          if (state.registered) registeredToken = result.token;
          return state;
        });
      }
      publish({ registration: result.blocked ? 'blocked' : 'idle' });
    } catch {
      if (hasEnabled()) publish({ registration: 'failed' });
    } finally {
      registering = false;
      if (active && hasEnabled() && (refreshQueued || askPermission || nextToken)) void refreshRegistration();
    }
  }

  async function flush() {
    if (saving) return;
    saving = true;
    while (active && queued) {
      const preferences = queued;
      queued = undefined;
      const enabling = Object.keys(preferences).some((key) => {
        const category = key as NotificationCategory;
        return preferences[category] && !confirmed?.preferences[category];
      });
      try {
        await write(() => actions.savePreferences(preferences));
        if (!queued) draft = undefined;
        publish({ error: '' });
        if (hasEnabled()) {
          if (enabling || !confirmed?.registered) void refreshRegistration(enabling);
        } else {
          askPermission = false;
          publish({ registration: 'idle' });
        }
      } catch {
        if (!queued) {
          failed = preferences;
          publish({ error: 'Your alert choices haven’t reached Lahit yet. Check your connection or tap Retry.' });
        }
      }
    }
    saving = false;
    publish({ saving: false });
  }

  function save(preferences: NotificationPreferences) {
    if (!active || !confirmed?.configured) return;
    failed = undefined;
    draft = queued = preferences;
    publish({ saving: true, error: '' });
    void flush();
  }

  return {
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initialSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    start() {
      active = true;
      void refreshRegistration();
    },
    stop() { active = false; },
    enableAll() {
      save({ newRescue: true, caseUpdate: true, chat: true });
    },
    setPreference(category: NotificationCategory, enabled: boolean) {
      if (!snapshot.state) return;
      save({ ...snapshot.state.preferences, [category]: enabled });
    },
    retry() {
      if (failed) save(failed);
      else void refreshRegistration();
    },
    refreshRegistration(rotatedToken?: string) {
      void load(true).then(() => refreshRegistration(false, rotatedToken));
    },
  };
}

export type NotificationStore = ReturnType<typeof createNotificationStore>;
