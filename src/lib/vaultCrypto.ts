/**
 * Locks and opens private fields (XChaCha20-Poly1305). The same on the web and on phones. Each person has one
 * random key; the database tables only ever hold the locked text. See vault.ts for where the key comes from.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js'

const utf8 = (s: string) => new TextEncoder().encode(s)
const VERSION = 'v1.'
const NONCE = 24

function toBase64(bytes: Uint8Array) {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

export function fromBase64(text: string) {
  const s = atob(text.replace(/\s/g, ''))
  const out = new Uint8Array(s.length)
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i)
  return out
}

/** Locks a value. `context` ties the result to its row, so it cannot be moved to another one unnoticed. */
export function lockJson(key: Uint8Array, value: unknown, context: string) {
  const nonce = crypto.getRandomValues(new Uint8Array(NONCE))
  const locked = xchacha20poly1305(key, nonce, utf8(context)).encrypt(utf8(JSON.stringify(value)))
  const out = new Uint8Array(NONCE + locked.length)
  out.set(nonce)
  out.set(locked, NONCE)
  return VERSION + toBase64(out)
}

/** Opens what lockJson made. Throws if the key is wrong or anything was changed. */
export function openJson<T>(key: Uint8Array, text: string, context: string): T {
  if (!text.startsWith(VERSION)) throw new Error('Unknown encryption version.')
  const raw = fromBase64(text.slice(VERSION.length))
  return JSON.parse(new TextDecoder().decode(xchacha20poly1305(key, raw.subarray(0, NONCE), utf8(context)).decrypt(raw.subarray(NONCE)))) as T
}

/**
 * A short text that is always the same for this key and label, and says nothing about the key. Used for ids that
 * must come out the same on every device. (The all-zero nonce is used for nothing else.)
 */
export function fingerprint(key: Uint8Array, label: string) {
  const tag = xchacha20poly1305(key, new Uint8Array(NONCE), utf8('fingerprint')).encrypt(utf8(label)).slice(-12)
  return Array.from(tag, (b) => b.toString(16).padStart(2, '0')).join('')
}
