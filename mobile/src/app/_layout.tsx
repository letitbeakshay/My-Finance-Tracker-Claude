import '@/lib/polyfills'
import { useEffect } from 'react'
import { View } from 'react-native'
import { Stack } from 'expo-router'
import * as SplashScreen from 'expo-splash-screen'
import { StatusBar } from 'expo-status-bar'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { useFonts } from 'expo-font'
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular'
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium'
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold'
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold'
import { DMMono_500Medium } from '@expo-google-fonts/dm-mono/500Medium'
import { AuthProvider, useAuth } from '@/lib/auth'
import { VaultGate } from '@/components/VaultGate'
import { SignInScreen } from '@/components/SignInScreen'
import { useTheme } from '@/theme'

SplashScreen.preventAutoHideAsync()

function Gate() {
  const t = useTheme()
  const { loading, user } = useAuth()
  const [fontsLoaded, fontError] = useFonts({ InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold, InstrumentSans_700Bold, DMMono_500Medium })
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
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.bg } }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="add" options={{ presentation: 'modal' }} />
        </Stack>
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
