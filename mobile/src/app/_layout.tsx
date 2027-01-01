import '@/lib/polyfills'
import { useEffect } from 'react'
import { View } from 'react-native'
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { Geist_400Regular } from '@expo-google-fonts/geist/400Regular'
import { Geist_500Medium } from '@expo-google-fonts/geist/500Medium'
import { Geist_600SemiBold } from '@expo-google-fonts/geist/600SemiBold'
import { Geist_700Bold } from '@expo-google-fonts/geist/700Bold'
import { useAccountLook } from '@shared/lib/look'
import { AuthProvider, useAuth } from '@/lib/auth'
import { InvitePrompt } from '@/components/InvitePrompt'
import { VaultGate } from '@/components/VaultGate'
import { SignInScreen } from '@/components/SignInScreen'
import { useTheme } from '@/theme'

SplashScreen.preventAutoHideAsync()

function Gate() {
  const t = useTheme()
  const { loading, user } = useAuth()
  const [fontsLoaded, fontError] = useFonts({ Geist_400Regular, Geist_500Medium, Geist_600SemiBold, Geist_700Bold })
  useAccountLook(user)
  const ready = (fontsLoaded || !!fontError) && !loading

  useEffect(() => {
    if (ready) SplashScreen.hideAsync()
  }, [ready])

  if (!ready) return <View style={{ flex: 1, backgroundColor: t.bg }} />
  return (
    <>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      {user ? (
        <VaultGate key={user.id} userId={user.id}>
        {/* Light or Dark changed: every screen is drawn again, where it was. */}
        <ThemeProvider value={{ ...(t.scheme === 'dark' ? DarkTheme : DefaultTheme), colors: { ...DefaultTheme.colors, primary: t.accentInk, background: t.bg, card: t.card, text: t.text, border: t.border, notification: t.danger } }}>
        <Stack key={t.scheme} screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        </Stack>
        </ThemeProvider>
        <InvitePrompt />
        </VaultGate>
      ) : (
        <SignInScreen />
      )}
    </>
  )
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <Gate />
      </AuthProvider>
    </SafeAreaProvider>
  )
}
