/**
 * Pieces that browser and desktop scripts in the public library share.
 *
 * SAME FILE in egdesk-website/lib/recorder-library and egdesk/src/shared/recorder-library.
 */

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

/* ---------------------------------------------------------------- fields */

export type FieldCheck = (value: unknown) => boolean;

export const hasOwn = (record: object, key: string): boolean => Object.prototype.hasOwnProperty.call(record, key);

export const text: FieldCheck = (v) => typeof v === 'string' && v.length <= 2000;
export const bool: FieldCheck = (v) => typeof v === 'boolean';
export const count =
  (max: number): FieldCheck =>
  (v) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max;
export const oneOf =
  (...allowed: string[]): FieldCheck =>
  (v) =>
    typeof v === 'string' && allowed.includes(v);
export const shape =
  (fields: Record<string, FieldCheck>, required: string[] = []): FieldCheck =>
  (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
    const record = v as Record<string, unknown>;
    return (
      required.every((key) => record[key] !== undefined) &&
      Object.entries(record).every(([key, value]) => hasOwn(fields, key) && fields[key](value))
    );
  };
export const listOf =
  (check: FieldCheck, max: number): FieldCheck =>
  (v) =>
    Array.isArray(v) && v.length <= max && v.every(check);

export const NAMED_KEYS = [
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

/* ----------------------------------------------------------- final steps */

const NOT_FINAL = /내역|조회|목록|현황|취소|history|cancel/i;
export const FINAL_PATTERNS: Array<[FinalStepKind, RegExp]> = [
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
