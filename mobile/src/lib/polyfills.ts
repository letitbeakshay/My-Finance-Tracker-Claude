// Loaded first by the root layout. The shared data code makes ids with crypto.randomUUID(), which some
// phone JavaScript engines lack; Expo's crypto module supplies it.
import * as ExpoCrypto from 'expo-crypto'

const g = globalThis as unknown as { crypto?: { randomUUID?: () => string; getRandomValues?: (a: Uint8Array) => Uint8Array } }
if (!g.crypto) g.crypto = {}
if (typeof g.crypto.randomUUID !== 'function') g.crypto.randomUUID = () => ExpoCrypto.randomUUID()
// Encryption keys need secure random numbers.
if (typeof g.crypto.getRandomValues !== 'function') g.crypto.getRandomValues = (a) => ExpoCrypto.getRandomValues(a)
