import type { FinalStepKind, LibraryEffects } from '@/lib/recorder-library/library-script';

const FINAL_LABELS: Record<FinalStepKind, string> = {
  publish: '게시·등록',
  send: '전송·제출',
  delete: '삭제',
  pay: '결제·이체',
};

export function finalStepLabel(kind: FinalStepKind): string {
  return FINAL_LABELS[kind];
}

export function effectLabels(effects: LibraryEffects): { text: string; final: boolean }[] {
  return [
    ...effects.finalSteps.map((kind) => ({ text: finalStepLabel(kind), final: true })),
    ...(effects.uploads ? [{ text: '파일 올리기', final: false }] : []),
    ...(effects.downloads ? [{ text: '파일 다운로드', final: false }] : []),
  ];
}
