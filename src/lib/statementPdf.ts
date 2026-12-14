/**
 * Reading a bank statement PDF in the browser (web app only: it uses Vite to bundle the PDF reader).
 * The phone app reads PDFs its own way and shares the parsing in statementImport.ts.
 */
import { parsePages, type TextItem } from './statementImport'

/** Reads the PDF in the browser and returns its transactions. Throws if it does not look like a statement. */
export async function readStatementPdf(file: File) {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const pages: TextItem[][] = []
  for (let n = 1; n <= pdf.numPages; n++) {
    const content = await (await pdf.getPage(n)).getTextContent()
    pages.push(
      content.items
        .filter((i): i is typeof i & { str: string; transform: number[] } => 'str' in i)
        .map((i) => ({ str: i.str, x: i.transform[4], y: i.transform[5] })),
    )
  }
  return parsePages(pages)
}
