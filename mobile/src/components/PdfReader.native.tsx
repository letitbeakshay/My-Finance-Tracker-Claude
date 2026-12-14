import { useCallback, useMemo, useRef, type ComponentType, type Ref } from 'react'
import { View } from 'react-native'
import { WebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview'
import type { TextItem } from '@shared/lib/statementImport'
import { PDFJS_BASE, READER_JS } from '@/lib/pdfScript'

// The library's class types do not line up with React 19's; this is the same component, typed plainly.
const WV = WebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebView> }>

const HTML = `<!doctype html><html><head><meta charset="utf-8"><script src="${PDFJS_BASE}/pdf.min.js"></script></head><body><script>
${READER_JS}
function handle(e) {
  var msg; try { msg = JSON.parse(e.data); } catch (_) { return; }
  readPdfPages(msg.base64)
    .then(function (pages) { window.ReactNativeWebView.postMessage(JSON.stringify({ id: msg.id, pages: pages })); })
    .catch(function (err) { window.ReactNativeWebView.postMessage(JSON.stringify({ id: msg.id, error: String(err && err.message || err) })); });
}
window.addEventListener('message', handle);
document.addEventListener('message', handle);
</script></body></html>`

/**
 * Phones: a hidden web view runs the PDF reader on the device and passes back each page's text.
 * Render `element` somewhere on the screen, then call `read(base64)`.
 */
export function usePdfReader() {
  const ref = useRef<WebView>(null)
  const pending = useRef(new Map<number, { resolve: (p: TextItem[][]) => void; reject: (e: Error) => void }>())
  const seq = useRef(0)

  const onMessage = useCallback((e: WebViewMessageEvent) => {
    const msg = JSON.parse(e.nativeEvent.data) as { id: number; pages?: TextItem[][]; error?: string }
    const p = pending.current.get(msg.id)
    if (!p) return
    pending.current.delete(msg.id)
    if (msg.pages) p.resolve(msg.pages)
    else p.reject(new Error(msg.error ?? 'Could not read the PDF.'))
  }, [])

  const read = useCallback(
    (base64: string) =>
      new Promise<TextItem[][]>((resolve, reject) => {
        const id = ++seq.current
        pending.current.set(id, { resolve, reject })
        ref.current?.postMessage(JSON.stringify({ id, base64 }))
        setTimeout(() => {
          if (pending.current.delete(id)) reject(new Error('Reading the PDF took too long.'))
        }, 60_000)
      }),
    [],
  )

  const element = useMemo(
    () => (
      <View style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }} pointerEvents="none">
        <WV ref={ref} originWhitelist={['*']} source={{ html: HTML, baseUrl: 'https://cdn.jsdelivr.net/' }} onMessage={onMessage} javaScriptEnabled />
      </View>
    ),
    [onMessage],
  )
  return { element, read }
}
