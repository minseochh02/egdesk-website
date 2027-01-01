import {
  effectsKind,
  type FinalStepKind,
  type LibraryEffects,
  type LibraryKind,
} from '@/lib/recorder-library/library-script';

const FINAL_LABELS: Record<FinalStepKind, string> = {
  publish: '게시·등록',
  send: '전송·제출',
  delete: '삭제',
  pay: '결제·이체',
};

export const KIND_LABELS: Record<LibraryKind, string> = { browser: '브라우저', desktop: '데스크톱' };

/** Names the system when the script only runs on one of the two. */
export function kindLabel(effects: LibraryEffects): string {
  const kind = KIND_LABELS[effectsKind(effects)];
  const system = effects.desktop?.platform ?? (effects.certificate ? 'windows' : null);
  return system ? `${kind} · ${system === 'mac' ? 'Mac' : 'Windows'}` : kind;
}

export function finalStepLabel(kind: FinalStepKind): string {
  return FINAL_LABELS[kind];
}

export function effectLabels(effects: LibraryEffects): { text: string; final: boolean }[] {
  return [
    ...effects.finalSteps.map((kind) => ({ text: finalStepLabel(kind), final: true })),
    ...(effects.certificate ? [{ text: '인증서 로그인', final: false }] : []),
    ...(effects.uploads ? [{ text: '파일 올리기', final: false }] : []),
    ...(effects.downloads ? [{ text: '파일 다운로드', final: false }] : []),
  ];
}
