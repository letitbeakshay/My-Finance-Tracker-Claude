import { useCallback } from 'react'
import type { TextItem } from '@shared/lib/statementImport'
import { PDFJS_BASE, READER_JS } from '@/lib/pdfScript'

type Win = Window & { pdfjsLib?: unknown; readPdfPages?: (b64: string) => Promise<TextItem[][]> }
let loading: Promise<void> | null = null

function load(): Promise<void> {
  const w = window as Win
  if (w.readPdfPages) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = `${PDFJS_BASE}/pdf.min.js`
    s.onload = () => {
      // Defines window.readPdfPages next to the library.
      new Function(`${READER_JS}; window.readPdfPages = readPdfPages;`)()
      resolve()
    }
    s.onerror = () => {
      loading = null
      reject(new Error('Could not load the PDF reader. Check your internet.'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Web: reads a PDF's text in the page itself. `element` is nothing here (the phone version renders a hidden web view). */
export function usePdfReader() {
  const read = useCallback(async (base64: string) => {
    await load()
    return (window as Win).readPdfPages!(base64)
  }, [])
  return { element: null, read }
}
