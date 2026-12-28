import { readJson, respond } from '@/lib/recorder-library/http';
import { listScripts, publishScript, requireUser } from '@/lib/recorder-library/store';

export const dynamic = 'force-dynamic';

/** The scripts anyone can add. */
export async function GET() {
  return respond(async () => ({ scripts: await listScripts() }));
}

/** Adds a script, or a new version of one. Needs an EGDesk sign-in. */
export async function POST(request: Request) {
  return respond(async () => {
    const user = await requireUser(request);
    return publishScript(user, await readJson(request));
  });
}
