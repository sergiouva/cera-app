import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

import { SettingsProvider } from '@/settings/settings';

export default function RootLayout() {
  return (
    <SettingsProvider>
      <StatusBar style="dark" />
      <Stack>
        <Stack.Screen name="index" options={{ title: 'cera' }} />
        <Stack.Screen name="web/[site]" options={{ title: '' }} />
      </Stack>
    </SettingsProvider>
  );
}
