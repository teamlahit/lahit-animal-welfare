import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import AndroidUpdatePrompt from '../components/AndroidUpdatePrompt';
import MobileNotifications from '../components/MobileNotifications';
import NotificationSettingsProvider from '../components/NotificationSettingsProvider';
import { SessionProvider } from '../lib/session';
import { ValleyThemeProvider, useValley } from '../components/theme';
import { WorkspaceTabs } from '../components/WorkspaceTabs';
import WorkspaceCache from '../components/WorkspaceCache';
import ChatUnreadProvider from '../components/ChatUnreadProvider';
import { StatusBar } from 'react-native';

export default function RootLayout() {
  const [ready, error] = useFonts({ ValleyDisplay: require('../assets/valley/Display.ttf'), DM: require('../assets/valley/Body.ttf'), DMBold: require('../assets/valley/Bold.ttf') });
  if (!ready && !error) return null;
  return (
    <ValleyThemeProvider><SessionProvider>
      <NotificationSettingsProvider><ChatUnreadProvider>
        <ValleyStack />
        <MobileNotifications />
        <AndroidUpdatePrompt />
      </ChatUnreadProvider></NotificationSettingsProvider>
    </SessionProvider></ValleyThemeProvider>
  );
}

function ValleyStack() {
  const { colors, night } = useValley();
  return <>
    <StatusBar barStyle={night ? 'light-content' : 'dark-content'} />
    <WorkspaceTabs>
      <Stack screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: colors.canvas } }}>
        <Stack.Screen name="index" options={{ animation: 'none' }} />
        <Stack.Screen name="cases/index" options={{ animation: 'none' }} />
        <Stack.Screen name="chat/index" options={{ animation: 'none' }} />
        <Stack.Screen name="volunteers" options={{ animation: 'none' }} />
        <Stack.Screen name="profile" options={{ animation: 'none' }} />
      </Stack>
    </WorkspaceTabs>
    <WorkspaceCache />
  </>;
}
