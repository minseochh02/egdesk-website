import { LIBRARY_BODY_MAX_BYTES } from './library-script';
import { LibraryError } from './store';

/** Runs a route and turns refusals into plain JSON. */
export async function respond(work: () => Promise<unknown>): Promise<Response> {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    return Response.json({ success: true, ...((await work()) as object) }, { headers });
  } catch (error) {
    if (error instanceof LibraryError) {
      return Response.json(
        { success: false, error: error.message, details: error.details },
        { status: error.status, headers },
      );
    }
    console.error('[recorder-library]', error);
    return Response.json(
      { success: false, error: 'The library is not available right now.', details: [] },
      { status: 500, headers },
    );
  }
}

/** Reads a small JSON object and stops early when the upload is too large. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const limit = LIBRARY_BODY_MAX_BYTES + 16 * 1024;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new LibraryError(413, 'The script is too large.');
    }
    chunks.push(value);
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    /* refused below */
  }
  throw new LibraryError(400, 'The request could not be read.');
}
