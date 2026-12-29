import { readJson, respond } from '@/lib/recorder-library/http';
import { listScripts, publishScript, requireUser } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

/**
 * The scripts anyone can add. EGDesk 1.4.310 and older ask without a kind and cannot run desktop
 * scripts, so they only get browser scripts.
 */
export async function GET(request: Request) {
  const all = new URL(request.url).searchParams.get('kind') === 'all';
  return respond(async () => ({ scripts: await listScripts(all ? 'all' : 'browser') }));
}

/** Adds a script, or a new version of one. Needs an EGDesk sign-in. */
export async function POST(request: Request) {
  return respond(async () => {
    const user = await requireUser(request);
    return publishScript(user, await readJson(request));
  });
}
