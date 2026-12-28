/**
 * Format of a script in the public Browser Recorder library: steps only, never code.
 *
 * Everything not listed here is refused, so a new recorder field stays out of the library until
 * someone decides that it is safe to share.
 *
 * SAME FILE in egdesk-website/lib/recorder-library and egdesk/src/shared/recorder-library.
 */

export const LIBRARY_SCRIPT_FORMAT = 'egdesk.recorder-script/1';
export const LIBRARY_BODY_MAX_BYTES = 256 * 1024;
export const LIBRARY_MAX_STEPS = 500;
export const LIBRARY_TITLE_MAX = 80;
export const LIBRARY_DESCRIPTION_MAX = 600;
const MAX_LOOP_DEPTH = 2;
const MAX_TEXT = 2000;

export type FinalStepKind = 'publish' | 'send' | 'delete' | 'pay';
export const FINAL_STEP_KINDS: FinalStepKind[] = ['publish', 'send', 'delete', 'pay'];

export type LibraryBlankKind = 'text' | 'password' | 'file';

/** Something the person who adds the script fills in. */
export interface LibraryBlank {
  id: string;
  label: string;
  kind: LibraryBlankKind;
}

export interface LibraryStep {
  type: string;
  /** Id of the blank that supplies the typed text or the file. */
  blank?: string;
  /** EGDesk asks the user before it runs this step. */
  confirm?: FinalStepKind;
  steps?: LibraryStep[];
  [key: string]: unknown;
}

export interface LibraryScript {
  format: typeof LIBRARY_SCRIPT_FORMAT;
  slug: string;
  version: number;
  title: string;
  description: string;
  /** Hosts the script may act on. A host also covers its subdomains. */
  sites: string[];
  blanks: LibraryBlank[];
  steps: LibraryStep[];
}

export interface LibraryEffects {
  uploads: boolean;
  downloads: boolean;
  finalSteps: FinalStepKind[];
}

/* ---------------------------------------------------------------- fields */

type FieldCheck = (value: unknown) => boolean;

const text: FieldCheck = (v) => typeof v === 'string' && v.length <= MAX_TEXT;
const bool: FieldCheck = (v) => typeof v === 'boolean';
const count =
  (max: number): FieldCheck =>
  (v) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
const oneOf =
  (...allowed: string[]): FieldCheck =>
  (v) =>
    typeof v === 'string' && allowed.includes(v);
const shape =
  (fields: Record<string, FieldCheck>, required: string[] = []): FieldCheck =>
  (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    const record = v as Record<string, unknown>;
    return (
      required.every((key) => record[key] !== undefined) &&
      Object.entries(record).every(([key, value]) => Boolean(fields[key]?.(value)))
    );
  };
const listOf =
  (check: FieldCheck, max: number): FieldCheck =>
  (v) =>
    Array.isArray(v) && v.length <= max && v.every(check);

const NAMED_KEYS = [
  'Enter',
  'Tab',
  'Escape',
  'Backspace',
  'Delete',
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Home',
  'End',
  'PageUp',
  'PageDown',
];

const datePart = shape(
  {
    selector: text,
    xpath: text,
    dropdownSelector: text,
    elementType: oneOf('select', 'button', 'input'),
  },
  ['selector', 'elementType'],
);

const COMMON: Record<string, FieldCheck> = {
  type: text,
  timestamp: count(24 * 60 * 60 * 1000),
  timeout: count(10 * 60 * 1000),
  optional: bool,
  disabled: bool,
  recordedPageUrl: text,
};
const TARGET: Record<string, FieldCheck> = {
  selector: text,
  xpath: text,
  frameSelector: text,
  role: text,
  ariaLabel: text,
  innerText: text,
  inputType: text,
  dialogScoped: bool,
};
const CONFIRM: Record<string, FieldCheck> = { confirm: oneOf(...FINAL_STEP_KINDS) };

const STEP_FIELDS: Record<string, Record<string, FieldCheck>> = {
  navigate: { url: text },
  click: {
    ...TARGET,
    ...CONFIRM,
    coordinates: shape({ x: count(1e6), y: count(1e6) }, ['x', 'y']),
    clickCount: count(3),
    checked: bool,
  },
  fill: {
    ...TARGET,
    value: text,
    blank: text,
    isFilter: bool,
    filterReasons: listOf(text, 20),
    usesCredential: bool,
  },
  keypress: { key: oneOf(...NAMED_KEYS), ...CONFIRM },
  screenshot: {},
  waitForElement: {
    ...TARGET,
    waitCondition: oneOf('visible', 'hidden', 'enabled', 'disabled'),
    urlIncludes: text,
    waitText: text,
    sleepMs: count(10 * 60 * 1000),
  },
  download: { selector: text, xpath: text },
  datePickerGroup: {
    dateComponents: shape({ year: datePart, month: datePart, day: datePart }),
    dateOffset: count(36500),
  },
  newTab: { newTabUrl: text },
  closeTab: {},
  clickUntilGone: {
    ...TARGET,
    ...CONFIRM,
    maxIterations: count(100),
    checkCondition: oneOf('gone', 'hidden', 'disabled'),
    waitBetweenClicks: count(60_000),
  },
  fileUpload: { ...TARGET, ...CONFIRM, blank: text },
  savePageHtml: {},
  forEachRow: {
    ...CONFIRM,
    query: text,
    skipExisting: bool,
    maxRows: count(1000),
    nextPage: shape({ selector: text, maxPages: count(200) }, ['selector']),
    item_selector: text,
    click_target: text,
    row_key: shape({ from: oneOf('href', 'text'), pattern: text }, ['from']),
    steps: Array.isArray,
  },
};
/** Offsets may point to the past, so this one is checked apart from `count`. */
STEP_FIELDS.datePickerGroup.dateOffset = (v) =>
  typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= 36500;

export const LIBRARY_STEP_TYPES = Object.keys(STEP_FIELDS);

/** Fields a step of this type may carry in the library, or null when the type is not allowed. */
export function allowedStepFields(type: string): string[] | null {
  const fields = Object.prototype.hasOwnProperty.call(STEP_FIELDS, type) ? STEP_FIELDS[type] : null;
  return fields ? [...Object.keys(COMMON), ...Object.keys(fields)] : null;
}

export function isNamedKey(key: unknown): boolean {
  return typeof key === 'string' && NAMED_KEYS.includes(key);
}

/* ----------------------------------------------------------------- sites */

export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/\.$/, '').replace(/^www\./, '');
}

/** Host of a web address, or null for anything that is not http(s). */
export function hostOfUrl(url: unknown): string | null {
  try {
    const parsed = new URL(String(url ?? ''));
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return normalizeHost(parsed.hostname) || null;
  } catch {
    return null;
  }
}

/** A public site name: not an IP address, not this PC, not an office-only name. */
export function isPublicHost(host: string): boolean {
  if (!/^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(host)) return false;
  return !/\.(local|localhost|internal|lan|home|corp|test|example|invalid)$/.test(host);
}

/** Endings that many unrelated sites share, so listing one would allow all of them. */
const SHARED_SUFFIX =
  /^(co|or|go|ne|re|pe|ac|com|net|org|gov|edu)\.[a-z]{2}$|^(github\.io|vercel\.app|netlify\.app|pages\.dev|web\.app|herokuapp\.com|blogspot\.com|cafe24\.com|egdesk\.cloud)$/;

export function isAllowedHost(host: string, sites: string[]): boolean {
  const h = normalizeHost(host);
  return sites.some((site) => h === site || h.endsWith(`.${site}`));
}

export function isAllowedUrl(url: string, sites: string[]): boolean {
  const host = hostOfUrl(url);
  return Boolean(host && isAllowedHost(host, sites));
}

/** Banks, cards, tax and payment sites. People get a stronger warning before they add these. */
const MONEY_SITE =
  /(^|\.)(hometax\.go\.kr|wetax\.go\.kr|giro\.or\.kr|[a-z0-9-]*bank[a-z0-9-]*\.(com|co\.kr|kr)|ibk\.co\.kr|kbstar\.com|shinhan\.com|wooribank\.com|kebhana\.com|hanabank\.com|nonghyup\.com|epostbank\.go\.kr|suhyup-bank\.com|[a-z0-9-]*card\.(com|co\.kr)|[a-z0-9-]*pay\.(com|co\.kr|kr)|paypal\.com|stripe\.com|toss\.im|upbit\.com|bithumb\.com)$/;

export function isMoneySite(host: string): boolean {
  return MONEY_SITE.test(normalizeHost(host));
}

/* ----------------------------------------------------------- final steps */

const NOT_FINAL = /내역|조회|목록|현황|취소|history|cancel/i;
const FINAL_PATTERNS: Array<[FinalStepKind, RegExp]> = [
  ['pay', /결제|송금|이체|구매하기|주문하기|구독하기|\b(pay|pay now|checkout|purchase|buy|place order|transfer|subscribe)\b/i],
  ['delete', /삭제|탈퇴|해지|비우기|\b(delete|remove|erase|empty trash|deactivate)\b/i],
  ['send', /보내기|전송|발송|답장|제출|신청|지원하기|\b(send|reply|submit|apply)\b/i],
  ['publish', /게시(?!판|물|글)|발행|공유|등록(?!일|번호|된)|올리기|업로드|\b(publish|share|tweet|upload)\b|^\s*post\s*$/i],
];

/** What a button with this text would do, when that is hard to undo. */
export function finalStepKindForText(raw: unknown): FinalStepKind | null {
  const label = String(raw ?? '').replace(/\s+/g, ' ').trim();
  // Longer text is content, such as an email subject, not a button.
  if (!label || label.length > 60 || NOT_FINAL.test(label)) return null;
  return FINAL_PATTERNS.find(([, pattern]) => pattern.test(label))?.[0] ?? null;
}

function textsInSelector(selector: unknown): string[] {
  const found: string[] = [];
  const pattern =
    /(?:has-text\(|text=|text\(\)\s*[,=]\s*|aria-label[*^$~|]?=|title[*^$~|]?=|value[*^$~|]?=|alt[*^$~|]?=)\s*(["'])(.*?)\1/gi;
  for (const match of String(selector ?? '').matchAll(pattern)) found.push(match[2]);
  return found;
}

/** Row query that matches every row. */
export const ANY_ROW = '/.+/';

/** Visible words a step carries, including words inside its selectors. */
export function stepTexts(step: LibraryStep): string[] {
  const texts = [
    step.innerText,
    step.ariaLabel,
    ...textsInSelector(step.selector),
    ...textsInSelector(step.xpath),
    ...textsInSelector(step.click_target),
    ...textsInSelector((step.nextPage as { selector?: string } | undefined)?.selector),
    ...(step.type === 'forEachRow' && step.query && step.query !== ANY_ROW ? [step.query] : []),
  ];
  return [...new Set(texts.map((t) => String(t ?? '').trim()).filter(Boolean))];
}

const CAN_BE_FINAL = new Set(['click', 'clickUntilGone', 'forEachRow']);

export function detectFinalStep(step: LibraryStep): FinalStepKind | null {
  if (!CAN_BE_FINAL.has(step.type)) return null;
  // A payment must win over a milder word on the same button.
  const kinds = stepTexts(step).map(finalStepKindForText);
  return FINAL_PATTERNS.map(([kind]) => kind).find((kind) => kinds.includes(kind)) ?? null;
}

/* ------------------------------------------------------------- validation */

export function walkSteps(steps: LibraryStep[], visit: (step: LibraryStep, path: number[]) => void, base: number[] = []): void {
  steps.forEach((step, index) => {
    const path = [...base, index];
    visit(step, path);
    if (Array.isArray(step.steps)) walkSteps(step.steps, visit, path);
  });
}

const SLUG = /^[a-z0-9](?:[a-z0-9-]{1,58}[a-z0-9])$/;
const BLANK_ID = /^[a-z][a-z0-9_]{0,40}$/;
/** Markers and comment ends would let text break out of the saved script file. */
const UNSAFE_TEXT = /\*\/|RECORDED_ACTIONS:|USER_INIT_SCRIPTS|CHROME_EXTENSIONS:|LIBRARY_SCRIPT:|\u0000/;

function validateStep(
  step: unknown,
  where: string,
  depth: number,
  script: LibraryScript,
  errors: string[],
): number {
  if (!step || typeof step !== 'object' || Array.isArray(step)) {
    errors.push(`${where} is not a step.`);
    return 1;
  }
  const record = step as LibraryStep;
  const fields = Object.prototype.hasOwnProperty.call(STEP_FIELDS, String(record.type))
    ? STEP_FIELDS[record.type]
    : null;
  if (!fields) {
    errors.push(`${where}: steps of type "${String(record.type).slice(0, 40)}" cannot be shared.`);
    return 1;
  }
  for (const [key, value] of Object.entries(record)) {
    const check = Object.prototype.hasOwnProperty.call(fields, key)
      ? fields[key]
      : Object.prototype.hasOwnProperty.call(COMMON, key)
        ? COMMON[key]
        : null;
    if (!check) errors.push(`${where}: "${key.slice(0, 40)}" is not allowed.`);
    else if (!check(value)) errors.push(`${where}: "${key}" has a value that is not allowed.`);
  }

  if (record.type === 'navigate' && !hostOfUrl(record.url)) {
    errors.push(`${where} must open a web address.`);
  }
  for (const key of ['url', 'recordedPageUrl', 'newTabUrl']) {
    const url = record[key];
    if (url && !isAllowedUrl(String(url), script.sites)) {
      errors.push(`${where} uses ${hostOfUrl(url) ?? 'an address'}, which is not in the list of sites.`);
    }
  }

  const blank = record.blank ? script.blanks.find((b) => b.id === record.blank) : undefined;
  if (record.blank && !blank) errors.push(`${where} needs a blank that is not listed.`);
  if (record.type === 'fileUpload' && blank?.kind !== 'file') {
    errors.push(`${where} must ask the user for the file.`);
  }
  if (record.type === 'fill') {
    if (blank?.kind === 'file') errors.push(`${where} cannot type a file.`);
    if (!blank && typeof record.value !== 'string') errors.push(`${where} has nothing to type.`);
    if (blank && record.value) errors.push(`${where} has both a blank and typed text.`);
    if (String(record.inputType ?? '').toLowerCase() === 'password' && blank?.kind !== 'password') {
      errors.push(`${where} types a password, so it must be a password blank.`);
    }
  }

  const detected = detectFinalStep(record);
  if (detected && !record.confirm) errors.push(`${where} must ask before it runs (${detected}).`);
  if (detected === 'pay' && record.confirm && record.confirm !== 'pay') {
    errors.push(`${where} looks like a payment and must be marked as one.`);
  }

  let total = 1;
  if (record.type === 'forEachRow') {
    if (!record.query && !record.item_selector) errors.push(`${where} does not say which rows to use.`);
    if (depth >= MAX_LOOP_DEPTH) errors.push(`${where}: loops are nested too deeply.`);
    else if (Array.isArray(record.steps)) {
      record.steps.forEach((inner, i) => {
        total += validateStep(inner, `${where}.${i + 1}`, depth + 1, script, errors);
      });
    }
  }
  return total;
}

/** Problems with a script, in plain words. Empty when the script may be in the library. */
export function validateLibraryScript(input: unknown): string[] {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return ['This is not a library script.'];
  const script = input as LibraryScript;
  const errors: string[] = [];
  const known = ['format', 'slug', 'version', 'title', 'description', 'sites', 'blanks', 'steps'];
  for (const key of Object.keys(script)) {
    if (!known.includes(key)) errors.push(`"${key.slice(0, 40)}" is not allowed.`);
  }
  if (script.format !== LIBRARY_SCRIPT_FORMAT) errors.push('This script format is not supported.');
  if (typeof script.slug !== 'string' || !SLUG.test(script.slug)) errors.push('The script address is not valid.');
  if (!Number.isInteger(script.version) || script.version < 1 || script.version > 100_000) {
    errors.push('The version number is not valid.');
  }
  if (typeof script.title !== 'string' || !script.title.trim() || script.title.length > LIBRARY_TITLE_MAX) {
    errors.push(`Give the script a name of at most ${LIBRARY_TITLE_MAX} characters.`);
  }
  if (
    typeof script.description !== 'string' ||
    !script.description.trim() ||
    script.description.length > LIBRARY_DESCRIPTION_MAX
  ) {
    errors.push(`Describe what the script does in at most ${LIBRARY_DESCRIPTION_MAX} characters.`);
  }

  if (!Array.isArray(script.sites) || !Array.isArray(script.blanks) || !Array.isArray(script.steps)) {
    return [...errors, 'The script has no sites, blanks or steps.'];
  }
  if (script.sites.length === 0 || script.sites.length > 20) errors.push('A script must use 1 to 20 sites.');
  for (const site of script.sites) {
    if (typeof site !== 'string' || normalizeHost(site) !== site || !isPublicHost(site)) {
      errors.push(`"${String(site).slice(0, 80)}" is not a public site.`);
    } else if (SHARED_SUFFIX.test(site)) {
      errors.push(`"${site}" covers many unrelated sites. List the exact site.`);
    }
  }

  const ids = new Set<string>();
  if (script.blanks.length > 50) errors.push('The script has too many blanks.');
  for (const blank of script.blanks) {
    const valid =
      blank &&
      typeof blank === 'object' &&
      Object.keys(blank).every((key) => ['id', 'label', 'kind'].includes(key)) &&
      typeof blank.id === 'string' &&
      BLANK_ID.test(blank.id) &&
      typeof blank.label === 'string' &&
      Boolean(blank.label.trim()) &&
      blank.label.length <= 80 &&
      ['text', 'password', 'file'].includes(blank.kind);
    if (!valid) errors.push('A blank is not valid.');
    else if (ids.has(blank.id)) errors.push(`The blank "${blank.label}" is listed twice.`);
    else ids.add(blank.id);
  }

  if (script.steps.length === 0) errors.push('The script has no steps.');
  let total = 0;
  script.steps.forEach((step, i) => {
    total += validateStep(step, `Step ${i + 1}`, 0, script, errors);
  });
  if (total > LIBRARY_MAX_STEPS) errors.push(`The script has more than ${LIBRARY_MAX_STEPS} steps.`);
  const first = script.steps.find((step) => step?.disabled !== true);
  if (first && first.type !== 'navigate') errors.push('The first step must open a site.');

  const raw = JSON.stringify(script);
  if (UNSAFE_TEXT.test(raw)) errors.push('The script contains text that is not allowed.');
  return [...new Set(errors)];
}

/** Reads the exact text that was uploaded. */
export function parseLibraryBody(
  body: unknown,
): { ok: true; script: LibraryScript } | { ok: false; errors: string[] } {
  if (typeof body !== 'string' || new TextEncoder().encode(body).length > LIBRARY_BODY_MAX_BYTES) {
    return { ok: false, errors: ['The script is missing or too large.'] };
  }
  try {
    const script = JSON.parse(body);
    const errors = validateLibraryScript(script);
    return errors.length > 0 ? { ok: false, errors } : { ok: true, script };
  } catch {
    return { ok: false, errors: ['The script could not be read.'] };
  }
}

export function libraryEffects(script: Pick<LibraryScript, 'steps'>): LibraryEffects {
  const finals = new Set<FinalStepKind>();
  let uploads = false;
  let downloads = false;
  walkSteps(script.steps, (step) => {
    if (step.disabled === true) return;
    if (step.confirm) finals.add(step.confirm);
    if (step.type === 'fileUpload') uploads = true;
    if (step.type === 'download' || step.type === 'savePageHtml') downloads = true;
  });
  return { uploads, downloads, finalSteps: FINAL_STEP_KINDS.filter((kind) => finals.has(kind)) };
}

/** True when `next` can do something that `previous` could not, so the user must agree again. */
export function needsNewConsent(previous: LibraryScript, next: LibraryScript): boolean {
  const before = libraryEffects(previous);
  const after = libraryEffects(next);
  return (
    next.sites.some((site) => !isAllowedHost(site, previous.sites)) ||
    (after.uploads && !before.uploads) ||
    after.finalSteps.some((kind) => !before.finalSteps.includes(kind))
  );
}

/* ------------------------------------------------------------ description */

type Lang = 'ko' | 'en';

const WORDS: Record<string, [ko: string, en: string]> = {
  open: ['열기', 'Open'],
  click: ['클릭', 'Click'],
  doubleClick: ['더블클릭', 'Double-click'],
  position: ['화면 위치', 'a position on the page'],
  item: ['화면 요소', 'an item'],
  type: ['입력', 'Type'],
  press: ['키 누르기', 'Press'],
  wait: ['화면이 준비될 때까지 기다리기', 'Wait for the page'],
  screenshot: ['화면 캡처', 'Take a screenshot'],
  download: ['파일 다운로드', 'Download the file'],
  date: ['날짜 선택', 'Pick a date'],
  newTab: ['새 탭으로 이동', 'Go to the new tab'],
  closeTab: ['탭 닫기', 'Close the tab'],
  untilGone: ['사라질 때까지 클릭', 'Click until gone'],
  upload: ['사용자가 고른 파일 올리기', 'Upload a file you choose'],
  save: ['페이지를 내 PC에 저장', 'Save the page on your PC'],
  loop: ['목록의 각 행마다 반복', 'Repeat for each row'],
};

export function describeStep(step: LibraryStep, blanks: LibraryBlank[], lang: Lang): string {
  const w = (key: string) => WORDS[key][lang === 'ko' ? 0 : 1];
  const quote = (value: unknown) => `“${String(value).replace(/\s+/g, ' ').trim().slice(0, 60)}”`;
  const target = step.innerText || step.ariaLabel || stepTexts(step)[0];
  const name = target ? quote(target) : step.coordinates ? w('position') : w('item');
  const blank = blanks.find((b) => b.id === step.blank);
  const phrase = (verb: string, object: string) => (lang === 'ko' ? `${object} ${verb}` : `${verb} ${object}`);
  switch (step.type) {
    case 'navigate':
      return phrase(w('open'), String(step.url).replace(/^https?:\/\//, '').slice(0, 80));
    case 'click':
      return phrase(w(Number(step.clickCount) > 1 ? 'doubleClick' : 'click'), name);
    case 'fill':
      return phrase(w('type'), blank ? `[${blank.label}]` : quote(step.value ?? ''));
    case 'keypress':
      return phrase(w('press'), String(step.key));
    case 'waitForElement':
      return w('wait');
    case 'datePickerGroup':
      return w('date');
    case 'clickUntilGone':
      return phrase(w('untilGone'), name);
    case 'fileUpload':
      return w('upload');
    case 'savePageHtml':
      return w('save');
    case 'forEachRow':
      return w('loop');
    default:
      return WORDS[step.type] ? w(step.type) : step.type;
  }
}
