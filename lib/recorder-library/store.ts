/** Reads and writes the public library of Browser Recorder and Desktop Recorder scripts. Server only. */
import { createHash, randomBytes } from 'node:crypto';
import { createClient, type User } from '@supabase/supabase-js';
import {
  DESKTOP_SCRIPT_FORMAT,
  LIBRARY_SCRIPT_FORMAT,
  effectsKind,
  libraryEffects,
  parseLibraryBody,
  scriptKind,
  validateLibraryScript,
  type LibraryEffects,
  type LibraryKind,
  type LibraryScript,
} from './library-script';

const TABLE = 'recorder_library_scripts';
const SUMMARY_COLUMNS =
  'slug, version, title, description, sites, effects, official, author_name, created_at, body_sha256';
const PAGE_SIZE = 1000;
const UPLOADS_PER_DAY = 30;

export interface LibrarySummary {
  slug: string;
  version: number;
  title: string;
  description: string;
  sites: string[];
  effects: LibraryEffects;
  official: boolean;
  authorName: string;
  createdAt: string;
  sha256: string;
}

export interface LibraryEntry extends LibrarySummary {
  /** The exact script text. `sha256` is its checksum. */
  body: string;
  script: LibraryScript;
}

/** A refusal that is safe to show to the person. */
export class LibraryError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly details: string[] = [],
  ) {
    super(message);
  }
}

function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`[recorder-library] ${name} is not set`);
    throw new LibraryError(503, 'The library is not available right now.');
  }
  return value;
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };
const publicDb = () =>
  createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('NEXT_PUBLIC_SUPABASE_ANON_KEY'), noSession);
const serverDb = () =>
  createClient(env('NEXT_PUBLIC_SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), noSession);

function fail(action: string, error: { message: string }): never {
  console.error(`[recorder-library] ${action}: ${error.message}`);
  throw new LibraryError(503, 'The library is not available right now.');
}

function toSummary(row: Record<string, unknown>): LibrarySummary {
  return {
    slug: String(row.slug),
    version: Number(row.version),
    title: String(row.title),
    description: String(row.description),
    sites: row.sites as string[],
    effects: row.effects as LibraryEffects,
    official: row.official === true,
    authorName: String(row.author_name),
    createdAt: String(row.created_at),
    sha256: String(row.body_sha256),
  };
}

/** Newest published version of every script, official ones first. */
export async function listScripts(kind: LibraryKind | 'all' = 'all'): Promise<LibrarySummary[]> {
  const db = publicDb();
  const newest = new Map<string, LibrarySummary>();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await db
      .from(TABLE)
      .select(SUMMARY_COLUMNS)
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .order('slug')
      .range(from, from + PAGE_SIZE - 1);
    if (error) fail('list', error);
    for (const row of data) {
      const known = newest.get(row.slug);
      if (!known || known.version < row.version) newest.set(row.slug, toSummary(row));
    }
    if (data.length < PAGE_SIZE) break;
  }
  return [...newest.values()]
    .filter((entry) => kind === 'all' || effectsKind(entry.effects) === kind)
    .sort((a, b) => Number(b.official) - Number(a.official) || b.createdAt.localeCompare(a.createdAt));
}

export async function getScript(slug: string): Promise<LibraryEntry | null> {
  const { data, error } = await publicDb()
    .from(TABLE)
    .select(`${SUMMARY_COLUMNS}, body`)
    .eq('slug', slug)
    .eq('status', 'published')
    .order('version', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fail('read', error);
  if (!data) return null;
  const parsed = parseLibraryBody(data.body);
  if (!parsed.ok) {
    console.error(`[recorder-library] stored script ${slug} is not valid: ${parsed.errors.join(' ')}`);
    return null;
  }
  return { ...toSummary(data), body: data.body, script: parsed.script };
}

/** What EGDesk asks before it runs a copy: is this version switched off, and is there a newer one? */
export async function getVersionStatus(
  slug: string,
  version: number,
): Promise<{ status: 'published' | 'removed' | 'disabled' | 'unknown'; note: string; latestVersion: number | null }> {
  const { data, error } = await serverDb()
    .from(TABLE)
    .select('version, status, status_note')
    .eq('slug', slug)
    .order('version', { ascending: false });
  if (error) fail('status', error);
  const row = data.find((entry) => entry.version === version);
  const latest = data.find((entry) => entry.status === 'published');
  return {
    status: row?.status ?? 'unknown',
    note: row?.status === 'disabled' ? row.status_note : '',
    latestVersion: latest?.version ?? null,
  };
}

/* ---------------------------------------------------------------- accounts */

export async function requireUser(request: Request): Promise<User> {
  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  if (!token) throw new LibraryError(401, 'Sign in to EGDesk first.');
  const { data, error } = await publicDb().auth.getUser(token);
  if (error || !data.user || data.user.is_anonymous) throw new LibraryError(401, 'Sign in to EGDesk first.');
  return data.user;
}

/** EGDesk's own accounts, listed by email in RECORDER_LIBRARY_OFFICIAL_ACCOUNTS. */
export function isOfficialAccount(user: User): boolean {
  const accounts = (process.env.RECORDER_LIBRARY_OFFICIAL_ACCOUNTS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  return Boolean(user.email && user.email_confirmed_at && accounts.includes(user.email.toLowerCase()));
}

/* ------------------------------------------------------------------ writes */

function newSlug(title: string): string {
  const words = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/, '');
  return `${words || 'script'}-${randomBytes(3).toString('hex')}`;
}

async function versionsOf(slug: string) {
  const { data, error } = await serverDb()
    .from(TABLE)
    .select('version, status, uploaded_by, official, effects')
    .eq('slug', slug)
    .order('version', { ascending: false });
  if (error) fail('versions', error);
  return data;
}

export async function publishScript(
  user: User,
  input: { script?: unknown; slug?: unknown; authorName?: unknown },
): Promise<{ slug: string; version: number }> {
  if (!input.script || typeof input.script !== 'object' || Array.isArray(input.script)) {
    throw new LibraryError(400, 'The script is missing.');
  }
  const official = isOfficialAccount(user);
  const authorName = official ? 'EGDesk' : String(input.authorName ?? '').replace(/\s+/g, ' ').trim();
  if (!authorName || authorName.length > 40) {
    throw new LibraryError(400, 'Enter the name to show with the script, at most 40 characters.');
  }
  if (!official && /egdesk|이지데스크|official|공식/i.test(authorName.replace(/[\s._-]/g, ''))) {
    throw new LibraryError(400, 'That name is kept for EGDesk. Choose another one.');
  }

  const { format: sentFormat, title: sentTitle } = input.script as { format?: unknown; title?: unknown };
  const format = sentFormat === DESKTOP_SCRIPT_FORMAT ? DESKTOP_SCRIPT_FORMAT : LIBRARY_SCRIPT_FORMAT;
  let slug = typeof input.slug === 'string' ? input.slug.trim() : '';
  let version = 1;
  if (slug) {
    const versions = await versionsOf(slug);
    const mine = versions[0] && (versions[0].uploaded_by === user.id || (official && versions[0].official));
    if (!mine) throw new LibraryError(403, 'Only the person who added this script can update it.');
    if (effectsKind(versions[0].effects as LibraryEffects) !== scriptKind({ format })) {
      throw new LibraryError(400, 'A browser script and a desktop script cannot replace each other. Share it as a new script.');
    }
    version = versions[0].version + 1;
  } else {
    slug = newSlug(String(sentTitle ?? ''));
  }

  const script = { ...input.script, format, slug, version } as LibraryScript;
  const errors = validateLibraryScript(script);
  if (errors.length > 0) throw new LibraryError(400, 'The script cannot be shared yet.', errors);
  const body = JSON.stringify(script);
  const parsed = parseLibraryBody(body);
  if (!parsed.ok) throw new LibraryError(400, 'The script cannot be shared yet.', parsed.errors);

  const db = serverDb();
  if (!official) {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { count, error } = await db
      .from(TABLE)
      .select('id', { count: 'exact', head: true })
      .eq('uploaded_by', user.id)
      .gte('created_at', since);
    if (error) fail('limit', error);
    if ((count ?? 0) >= UPLOADS_PER_DAY) {
      throw new LibraryError(429, 'You have shared a lot of scripts today. Try again tomorrow.');
    }
  }

  const { error } = await db.from(TABLE).insert({
    slug,
    version,
    title: script.title.trim(),
    description: script.description.trim(),
    sites: script.sites,
    effects: libraryEffects(script),
    body,
    body_sha256: createHash('sha256').update(body, 'utf8').digest('hex'),
    official,
    author_name: authorName,
    uploaded_by: user.id,
  });
  if (error?.code === '23505') throw new LibraryError(409, 'This script was just updated. Try again.');
  if (error) fail('publish', error);
  return { slug, version };
}

/** An uploader takes a script down. EGDesk's own account switches it off for everyone. */
export async function takeDownScript(
  user: User,
  slug: string,
  input: { disable?: unknown; note?: unknown },
): Promise<{ status: 'removed' | 'disabled' }> {
  const versions = await versionsOf(slug);
  if (versions.length === 0) throw new LibraryError(404, 'This script is not in the library.');
  const disable = input.disable === true;
  if (disable ? !isOfficialAccount(user) : versions[0].uploaded_by !== user.id) {
    throw new LibraryError(403, 'You can only remove scripts that you added.');
  }
  const status = disable ? 'disabled' : 'removed';
  let change = serverDb()
    .from(TABLE)
    .update({ status, status_note: String(input.note ?? '').trim().slice(0, 300) })
    .eq('slug', slug);
  // Taking a script down must not switch a disabled one back to "removed".
  if (!disable) change = change.eq('status', 'published');
  const { error } = await change;
  if (error) fail('take down', error);
  return { status };
}

/** Published scripts of this account, so that the app can offer to update or remove them. */
export async function listOwnSlugs(user: User): Promise<string[]> {
  const { data, error } = await serverDb()
    .from(TABLE)
    .select('slug')
    .eq('uploaded_by', user.id)
    .eq('status', 'published')
    .limit(PAGE_SIZE);
  if (error) fail('own scripts', error);
  return [...new Set(data.map((row) => String(row.slug)))];
}
