/**
 * Steps of a Desktop Recorder script in the public library, and the apps that it may act on.
 *
 * SAME FILE in egdesk-website/lib/recorder-library and egdesk/src/shared/recorder-library.
 */
import {
  FINAL_STEP_KINDS,
  bool,
  count,
  finalStepKindForText,
  listOf,
  oneOf,
  shape,
  text,
  type FieldCheck,
  type FinalStepKind,
  type LibraryBlank,
  type LibraryStep,
} from './script-parts';

export type DesktopPlatform = 'windows' | 'mac';

/* ---------------------------------------------------------------- fields */

/**
 * Names end up in the system commands that find a window or a button. Quotes, "$" and backticks
 * could turn a name into a command, so a name never holds them.
 */
const COMMAND_CHARACTERS = /["'`$\u2018-\u201f\u0000-\u001f\u007f]/;

export function isSafeName(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 300 && !COMMAND_CHARACTERS.test(value);
}

export function isSafeAppName(value: unknown): value is string {
  return typeof value === 'string' && /^[\p{L}\p{N}][\p{L}\p{M}\p{N} .,_+&()®™-]{0,79}$/u.test(value);
}

const name: FieldCheck = isSafeName;
const position: FieldCheck = (v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 100_000;
const point = shape({ x: position, y: position }, ['x', 'y']);
const box = shape({ x: position, y: position, width: count(100_000), height: count(100_000) }, [
  'x',
  'y',
  'width',
  'height',
]);

const COMMON: Record<string, FieldCheck> = {
  type: text,
  timestamp: count(24 * 60 * 60 * 1000),
  appName: isSafeAppName,
};
const CONFIRM: Record<string, FieldCheck> = { confirm: oneOf(...FINAL_STEP_KINDS) };

const POINTER: Record<string, FieldCheck> = {
  ...CONFIRM,
  coordinates: point,
  button: oneOf('left', 'right', 'middle'),
  windowTitle: name,
  windowBounds: box,
  dpi: count(2000),
  contentLeft: position,
  contentLeftInset: position,
  uiaElement: shape({
    automationId: name,
    name,
    controlType: name,
    className: name,
    boundingRect: box,
    relativeOffset: point,
    dpi: count(2000),
    ancestorChain: listOf(shape({ controlType: name, className: name, automationId: name, name }), 40),
  }),
};

const TYPING: Record<string, FieldCheck> = {
  value: text,
  blank: text,
  windowTitle: name,
  typeSelector: shape({ placeholder: name, name, role: name }),
};

const MODIFIERS = ['Shift', 'Ctrl', 'Control', 'Alt', 'Meta', 'Command'];
const DESKTOP_KEYS = [
  ...['Enter', 'Tab', 'Escape', 'Backspace', 'Delete', 'Space', 'Up', 'Down', 'Left', 'Right'],
  ...Array.from({ length: 12 }, (_, i) => `F${i + 1}`),
];

export function isDesktopKey(key: unknown): boolean {
  return typeof key === 'string' && DESKTOP_KEYS.includes(key);
}

/** The keys without their modifiers, or null for a shortcut that EGDesk does not know. */
function plainKey(keys: unknown): string | null {
  if (!Array.isArray(keys) || keys.length < 2 || keys.length > 4) return null;
  const last = keys[keys.length - 1];
  const modifiers = keys.slice(0, -1);
  if (!modifiers.every((key) => MODIFIERS.includes(key))) return null;
  return isDesktopKey(last) || /^[A-Z]$/.test(String(last)) ? String(last) : null;
}

/** Shortcuts that belong to the computer, not to the app in front, or that open a macro editor. */
export function isSystemShortcut(keys: unknown, platform: DesktopPlatform): boolean {
  const last = plainKey(keys);
  if (!last) return true;
  const held = new Set((keys as string[]).slice(0, -1).map((key) => ({ Control: 'Ctrl', Command: 'Meta' })[key] ?? key));
  if (platform === 'windows' && held.has('Meta')) return true;
  if (platform === 'mac' && held.has('Meta') && (last === 'Space' || last === 'Tab')) return true;
  if (platform === 'mac' && held.has('Ctrl') && (last === 'Space' || /^F\d+$|^(Up|Down|Left|Right)$/.test(last))) return true;
  if (held.has('Alt') && ['Tab', 'Escape', 'Space', 'F8', 'F11'].includes(last)) return true;
  return held.has('Ctrl') && (last === 'Escape' || (held.has('Alt') && last === 'Delete'));
}

const STEP_FIELDS: Record<string, Record<string, FieldCheck>> = {
  catalogLaunch: {},
  appSwitch: {},
  mouseClick: POINTER,
  mouseDoubleClick: POINTER,
  mouseRightClick: POINTER,
  uiaInvoke: POINTER,
  keyType: TYPING,
  clipboardPaste: TYPING,
  keyPress: { ...CONFIRM, key: isDesktopKey, windowTitle: name },
  keyCombo: { ...CONFIRM, keys: (v) => plainKey(v) !== null, windowTitle: name },
  windowClose: { windowTitle: name },
  fileDownload: { downloadPattern: name, downloadCount: count(100), downloadTimeoutMs: count(10 * 60 * 1000) },
  saveDialog: { suggestedFilename: name },
  // Steps that an AI agent recorded in one go.
  cuaRunSteps: {
    ...CONFIRM,
    windowTitle: name,
    settleMs: count(60_000),
    cuaDelayMs: count(60_000),
    cuaForegroundFallback: bool,
    steps: Array.isArray,
  },
};

const BATCH_POINTER: Record<string, FieldCheck> = {
  x: position,
  y: position,
  role: name,
  name,
  nth: count(10_000),
  delivery_mode: oneOf('foreground', 'background'),
};
const BATCH_FIELDS: Record<string, Record<string, FieldCheck>> = {
  click: BATCH_POINTER,
  double_click: BATCH_POINTER,
  right_click: BATCH_POINTER,
  type_text: { ...BATCH_POINTER, value: text, blank: text, placeholder: name },
  press_key: { key: (v) => typeof v === 'string' && isDesktopKey(batchKeyName(v)), delivery_mode: BATCH_POINTER.delivery_mode },
  hotkey: { keys: (v) => Array.isArray(v) && plainKey(v.map(batchKeyName)) !== null, delivery_mode: BATCH_POINTER.delivery_mode },
  wait_for: { text: name, role: name, name, timeout_ms: count(120_000) },
};

/** The agent's driver writes keys in lower case and with other names. */
export function batchKeyName(key: unknown): string {
  const raw = String(key ?? '').toLowerCase();
  const known: Record<string, string> = {
    return: 'Enter',
    esc: 'Escape',
    cmd: 'Meta',
    command: 'Meta',
    win: 'Meta',
    super: 'Meta',
    control: 'Ctrl',
    option: 'Alt',
  };
  return known[raw] ?? (raw.length === 1 ? raw.toUpperCase() : raw.charAt(0).toUpperCase() + raw.slice(1));
}

const fieldsOf = (table: Record<string, Record<string, FieldCheck>>, type: string) =>
  Object.prototype.hasOwnProperty.call(table, type) ? table[type] : null;

export function allowedDesktopFields(type: string): string[] | null {
  const fields = fieldsOf(STEP_FIELDS, type);
  return fields ? [...Object.keys(COMMON), ...Object.keys(fields)] : null;
}

export function allowedBatchFields(type: string): string[] | null {
  const fields = fieldsOf(BATCH_FIELDS, type);
  return fields ? Object.keys(fields) : null;
}

/* ------------------------------------------------------------------ apps */

export function normalizeAppName(app: string): string {
  return app
    .normalize('NFC')
    .toLowerCase()
    .replace(/\.(exe|app)$/, '')
    .replace(/[®™]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isListedApp(app: unknown, apps: string[]): boolean {
  const wanted = normalizeAppName(String(app ?? ''));
  return Boolean(wanted) && apps.some((entry) => normalizeAppName(entry) === wanted);
}

const BROWSERS =
  /^((google )?chrome( canary| beta)?|chromium|(mozilla )?firefox|safari|(microsoft ?)?edge|msedge|brave( browser)?|opera( gx)?|(naver )?whale|네이버 웨일|웨일|vivaldi|arc|internet explorer|iexplore)$/;

/** Apps that can start any program, change the computer or show saved passwords. */
const SYSTEM_APPS = new RegExp(
  `^(${[
    'cmd|command prompt|명령 프롬프트|windows command processor|powershell.*|windows powershell.*|pwsh.*|conhost|console window host',
    'terminal|터미널|windows ?terminal.*|wt|iterm ?2?|warp|alacritty|kitty|hyper|git bash|mintty|wsl.*|ubuntu.*|putty',
    'script editor|스크립트 편집기|automator|shortcuts|단축어|osascript|[wc]script|python.*|node|java',
    'windows script host|microsoft windows based script host',
    'explorer|(windows|file) explorer|windows 탐색기|파일 탐색기|finder|spotlight|raycast|alfred.*|search(host|app|ui)?|startmenuexperiencehost|shellexperiencehost',
    'regedit|registry editor|레지스트리 편집기|mmc|microsoft management console|taskmgr|task manager|작업 관리자|activity monitor|활성 상태 보기|services',
    'system (settings|preferences)|시스템 (설정|환경설정)|systemsettings|settings|설정|control panel|제어판|applicationframehost',
    'keychain access|키체인 접근|passwords|암호|1password.*|bitwarden|lastpass|keepass.*|dashlane|nordpass|enpass',
    'windows security|windows 보안|consent|credential manager|loginwindow|securityagent|coreautha',
    'installer|설치 프로그램|msiexec|windows installer|disk utility|디스크 유틸리티',
    'egdesk.*|electron|cursor|(visual studio )?code|visual studio.*|xcode|android studio',
    'teamviewer.*|anydesk|remote desktop.*|microsoft remote desktop|windows app|mstsc|원격 데스크톱 연결|chrome remote desktop',
  ].join('|')})$`,
);

/** Why a script may not use this app, or null when it may. */
export function appRefusal(app: string): 'browser' | 'system' | null {
  const wanted = normalizeAppName(app);
  if (BROWSERS.test(wanted)) return 'browser';
  return SYSTEM_APPS.test(wanted) ? 'system' : null;
}

/** Bank, stock, tax and accounting apps. People get a stronger warning before they add these. */
export function isMoneyApp(app: string): boolean {
  return /은행|뱅킹|뱅크|증권|카드|세무|회계|홈택스|페이|bank|\b(hts|invest\w*|trading|tax|accounting|erp|quickbooks|wallet)\b/i.test(app);
}

const MESSAGING =
  /kakao|카카오톡|메시지|네이트온|nateon|잔디|\b(line|slack|teams|discord|telegram|whatsapp|messages|messenger|wechat|zalo|signal|jandi|works)\b/i;
const MAIL = /outlook|^mail$|^메일$|thunderbird|foxmail|spark/i;

/* ----------------------------------------------------------- final steps */

const POINTER_TYPES = ['mouseClick', 'mouseDoubleClick', 'uiaInvoke', 'click', 'double_click'];

export function elementName(step: LibraryStep): string {
  const element = step.uiaElement as { name?: unknown } | undefined;
  return String(element?.name || (typeof step.name === 'string' ? step.name : '') || '').trim();
}

/** A click that carries no name, so nobody can tell from the script which button it presses. */
export function isPositionOnly(step: LibraryStep): boolean {
  return POINTER_TYPES.includes(step.type) && !elementName(step);
}

/** Keys that send or delete something in the app that is in front. */
export function finalKindOfKeys(keys: string[], app: string): FinalStepKind | null {
  const last = keys[keys.length - 1];
  const held = keys.slice(0, -1);
  const command = held.some((key) => ['Ctrl', 'Control', 'Meta', 'Command'].includes(key));
  if (last === 'Enter' && command) return 'send';
  if (last === 'Enter' && held.length === 0 && MESSAGING.test(app)) return 'send';
  if ((last === 'Delete' || (last === 'Backspace' && command)) && MAIL.test(app)) return 'delete';
  return null;
}

export function detectDesktopFinal(step: LibraryStep, app = String(step.appName ?? '')): FinalStepKind | null {
  if (POINTER_TYPES.includes(step.type)) return finalStepKindForText(elementName(step));
  if (step.type === 'keyPress' || step.type === 'press_key') return finalKindOfKeys([batchKeyName(step.key)], app);
  if (step.type === 'keyCombo' || step.type === 'hotkey') {
    return Array.isArray(step.keys) ? finalKindOfKeys(step.keys.map(batchKeyName), app) : null;
  }
  if (step.type === 'cuaRunSteps' && Array.isArray(step.steps)) {
    const kinds = step.steps.map((inner) => detectDesktopFinal(inner, app));
    return (['pay', 'delete', 'send', 'publish'] as const).find((kind) => kinds.includes(kind)) ?? null;
  }
  return null;
}

/** Words that a desktop step shows to everyone. */
export function desktopStepTexts(step: LibraryStep): string[] {
  const selector = step.typeSelector as { placeholder?: string; name?: string } | undefined;
  return [
    elementName(step),
    step.windowTitle,
    step.suggestedFilename,
    step.downloadPattern,
    step.placeholder,
    step.type === 'wait_for' ? step.text : '',
    selector?.placeholder,
    selector?.name,
  ]
    .map((value) => String(value ?? '').trim())
    .filter(Boolean);
}

/* ------------------------------------------------------------- validation */

const TYPING_TYPES = ['keyType', 'clipboardPaste', 'type_text'];

export function isTypingStep(step: LibraryStep): boolean {
  return step.type === 'fill' || TYPING_TYPES.includes(step.type);
}

/** Fixed text may not name a file on someone's computer or start something from a spreadsheet cell. */
const UNSAFE_TYPED_TEXT = /^\s*([a-z]:[\\/]|\\\\|~?\/|\.\.?[\\/])|^\s*[=+@-].*(\||\b(cmd|call|exec|register|hyperlink|webservice|dde)\b)/i;

export function isUnsafeTypedText(value: string): boolean {
  return UNSAFE_TYPED_TEXT.test(value) || /[\n\r\t]/.test(value);
}

export function validateDesktopStep(
  step: LibraryStep,
  where: string,
  script: { apps: string[]; platform: DesktopPlatform; blanks: LibraryBlank[] },
  errors: string[],
  batchApp?: string,
): number {
  const inBatch = batchApp !== undefined;
  const fields = fieldsOf(inBatch ? BATCH_FIELDS : STEP_FIELDS, String(step.type));
  if (!fields) {
    errors.push(`${where}: steps of type "${String(step.type).slice(0, 40)}" cannot be shared.`);
    return 1;
  }
  const checks: Record<string, FieldCheck> = inBatch ? { type: text, ...fields } : { ...COMMON, ...fields };
  for (const [key, value] of Object.entries(step)) {
    if (!Object.prototype.hasOwnProperty.call(checks, key)) errors.push(`${where}: "${key.slice(0, 40)}" is not allowed.`);
    else if (!checks[key](value)) errors.push(`${where}: "${key}" has a value that is not allowed.`);
  }

  const app = inBatch ? batchApp : String(step.appName ?? '');
  if (!inBatch && !isListedApp(app, script.apps)) {
    errors.push(`${where} does not use one of the listed apps.`);
  }
  if (isTypingStep(step)) {
    const blank = step.blank ? script.blanks.find((entry) => entry.id === step.blank) : undefined;
    if (step.blank && (!blank || blank.kind === 'file')) errors.push(`${where} needs a blank that is not listed.`);
    if (!step.blank && !step.value) errors.push(`${where} has nothing to type.`);
    if (step.blank && step.value) errors.push(`${where} has both a blank and typed text.`);
    if (typeof step.value === 'string' && isUnsafeTypedText(step.value)) {
      errors.push(`${where} types text that is not allowed. Leave it as a blank.`);
    }
  }
  const keys = step.type === 'keyCombo' ? step.keys : step.type === 'hotkey' && Array.isArray(step.keys) ? step.keys.map(batchKeyName) : null;
  if (keys && isSystemShortcut(keys, script.platform)) {
    errors.push(`${where} uses a shortcut that belongs to the computer, not to the app.`);
  }
  if (step.type === 'windowClose' && !step.windowTitle) errors.push(`${where} does not say which window to close.`);
  if (POINTER_TYPES.includes(step.type) || step.type === 'mouseRightClick' || step.type === 'right_click') {
    const hasPoint = inBatch ? step.x !== undefined && step.y !== undefined : step.coordinates !== undefined;
    if (!hasPoint && !elementName(step) && !step.role && !step.uiaElement) errors.push(`${where} does not say where to click.`);
  }

  if (!inBatch) {
    const detected = detectDesktopFinal(step);
    if (detected && !step.confirm) errors.push(`${where} must ask before it runs (${detected}).`);
    if (detected === 'pay' && step.confirm && step.confirm !== 'pay') {
      errors.push(`${where} looks like a payment and must be marked as one.`);
    }
  }

  let total = 1;
  if (step.type === 'cuaRunSteps' && Array.isArray(step.steps)) {
    if (step.steps.length === 0) errors.push(`${where} has no steps.`);
    step.steps.forEach((inner, i) => {
      if (!inner || typeof inner !== 'object' || Array.isArray(inner)) errors.push(`${where}.${i + 1} is not a step.`);
      else total += validateDesktopStep(inner, `${where}.${i + 1}`, script, errors, app);
    });
  }
  return total;
}

/* ------------------------------------------------------------ description */

const WORDS: Record<string, [ko: string, en: string]> = {
  open: ['열기', 'Open'],
  switch: ['앱으로 이동', 'Go to'],
  click: ['클릭', 'Click'],
  doubleClick: ['더블클릭', 'Double-click'],
  rightClick: ['오른쪽 클릭', 'Right-click'],
  position: ['화면의 한 지점', 'a spot in the window'],
  type: ['입력', 'Type'],
  press: ['키 누르기', 'Press'],
  close: ['창 닫기', 'Close the window'],
  download: ['파일 저장을 기다리기', 'Wait for the file'],
  save: ['파일 저장', 'Save the file'],
  wait: ['기다리기', 'Wait for'],
  batch: ['여러 단계 실행', 'Several steps'],
};

export function describeDesktopStep(step: LibraryStep, blanks: LibraryBlank[], lang: 'ko' | 'en'): string {
  const w = (key: string) => WORDS[key][lang === 'ko' ? 0 : 1];
  const quote = (value: unknown) => `“${String(value).replace(/\s+/g, ' ').trim().slice(0, 60)}”`;
  const phrase = (verb: string, object: string) => (lang === 'ko' ? `${object} ${verb}` : `${verb} ${object}`);
  const inApp = (sentence: string) => (step.appName ? `${step.appName}: ${sentence}` : sentence);
  const element = elementName(step);
  const target = element ? quote(element) : w('position');
  switch (step.type) {
    case 'catalogLaunch':
      return phrase(w('open'), String(step.appName));
    case 'appSwitch':
      return phrase(w('switch'), String(step.appName));
    case 'mouseClick':
    case 'uiaInvoke':
    case 'click':
      return inApp(phrase(w('click'), target));
    case 'mouseDoubleClick':
    case 'double_click':
      return inApp(phrase(w('doubleClick'), target));
    case 'mouseRightClick':
    case 'right_click':
      return inApp(phrase(w('rightClick'), target));
    case 'keyType':
    case 'clipboardPaste':
    case 'type_text': {
      const blank = blanks.find((entry) => entry.id === step.blank);
      return inApp(phrase(w('type'), blank ? `[${blank.label}]` : quote(step.value ?? '')));
    }
    case 'keyPress':
    case 'press_key':
      return inApp(phrase(w('press'), batchKeyName(step.key)));
    case 'keyCombo':
    case 'hotkey':
      return inApp(phrase(w('press'), (Array.isArray(step.keys) ? step.keys.map(batchKeyName) : []).join('+')));
    case 'windowClose':
      return inApp(phrase(w('close'), quote(step.windowTitle ?? '')));
    case 'fileDownload':
      return inApp(w('download'));
    case 'saveDialog':
      return inApp(w('save'));
    case 'wait_for':
      return phrase(w('wait'), quote(step.text || step.name || ''));
    case 'cuaRunSteps':
      return inApp(w('batch'));
    default:
      return String(step.type);
  }
}
