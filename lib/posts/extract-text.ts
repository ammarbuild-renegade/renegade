/**
 * Pulling readable text out of an uploaded file.
 *
 * Everything downstream reads `source_documents.content`. A row with only a
 * storage_path is invisible to the system: the Voice Card has no writing to
 * learn a voice from, and embedding refuses a document with no text. So every
 * format we accept has to end up as text here, or it should not be accepted.
 */

export type ExtractResult = { ok: true; text: string } | { ok: false; reason: string }

/** Formats whose bytes are already the text. */
const PLAIN = ['.txt', '.md']

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.')
  return dot === -1 ? '' : name.slice(dot).toLowerCase()
}

/** Every extension we can turn into text. Keep in step with the upload route. */
export const EXTRACTABLE = [...PLAIN, '.docx', '.pdf']

export async function extractText(file: File): Promise<ExtractResult> {
  const ext = extensionOf(file.name)

  try {
    if (PLAIN.includes(ext)) {
      return finish(await file.text())
    }

    if (ext === '.docx') {
      // Imported here rather than at module scope so the parser is only
      // loaded when a document of that kind actually arrives - it is a large
      // dependency and most uploads are not Word files.
      const mammoth = await import('mammoth')
      const buffer = Buffer.from(await file.arrayBuffer())
      const { value } = await mammoth.extractRawText({ buffer })
      return finish(value)
    }

    if (ext === '.pdf') {
      // unpdf rather than pdf.js directly: it is built to run in serverless
      // runtimes, which is where PDF parsing usually fails on Vercel.
      const { extractText: pdfText, getDocumentProxy } = await import('unpdf')
      const doc = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()))
      const { text } = await pdfText(doc, { mergePages: true })
      return finish(Array.isArray(text) ? text.join('\n') : String(text))
    }

    return { ok: false, reason: `No text extractor for ${ext || 'this file type'}.` }
  } catch (e) {
    // A corrupt or password-protected file lands here. The upload still
    // succeeds and keeps the file; only the text is missing, and the operator
    // can see that on the past-posts screen.
    return { ok: false, reason: e instanceof Error ? e.message : 'Could not read the file.' }
  }
}

function finish(raw: string): ExtractResult {
  const text = raw.replace(/\r\n/g, '\n').trim()
  if (!text) return { ok: false, reason: 'The file contains no readable text.' }
  return { ok: true, text }
}
