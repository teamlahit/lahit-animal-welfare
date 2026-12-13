import { Stack } from 'expo-router';
import AndroidUpdatePrompt from '../components/AndroidUpdatePrompt';
import MobileNotifications from '../components/MobileNotifications';
import NotificationSettingsProvider from '../components/NotificationSettingsProvider';
import { SessionProvider } from '../lib/session';

export default function RootLayout() {
  return (
    <SessionProvider>
      <NotificationSettingsProvider>
        <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
        <MobileNotifications />
        <AndroidUpdatePrompt />
      </NotificationSettingsProvider>
    </SessionProvider>
  );
}
