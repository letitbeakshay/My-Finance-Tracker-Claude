/**
 * The PDF library (pdf.js) is loaded from a public CDN only when a statement is opened; the statement itself
 * is read on this device and never uploaded. The worker is started from a small blob so it works on any page.
 */
export const PDFJS_BASE = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build'

/** Script that, given `pdfjsLib` on the page, defines `readPdfPages(base64)` returning text items per page. */
export const READER_JS = `
function fpWorker() {
  var src = "importScripts('${PDFJS_BASE}/pdf.worker.min.js')";
  return new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
}
async function readPdfPages(base64) {
  if (!pdfjsLib.GlobalWorkerOptions.workerPort) pdfjsLib.GlobalWorkerOptions.workerPort = fpWorker();
  var bin = atob(base64);
  var bytes = new Uint8Array(bin.length);
  for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  var pdf = await pdfjsLib.getDocument({ data: bytes }).promise;
  var pages = [];
  for (var n = 1; n <= pdf.numPages; n++) {
    var content = await (await pdf.getPage(n)).getTextContent();
    pages.push(content.items.filter(function (it) { return 'str' in it; }).map(function (it) { return { str: it.str, x: it.transform[4], y: it.transform[5] }; }));
  }
  return pages;
}
`
