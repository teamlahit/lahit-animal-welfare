import { Stack } from 'expo-router';
import MobileNotifications from '../components/MobileNotifications';
import { SessionProvider } from '../lib/session';

export default function RootLayout() {
  return (
    <SessionProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
      <MobileNotifications />
    </SessionProvider>
  );
}
