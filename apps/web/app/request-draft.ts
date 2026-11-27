import { currencies, emptyDraft, feeTypes, type RequestDraft } from '@nps/shared';

export type DraftStep = 0 | 1 | 2;

export interface StoredDraft {
  draft: RequestDraft;
  submissionKey: string;
  step: DraftStep;
}

const keyFor = (userId: string) => `surepay.request-draft.v1:${userId}`;

export function readDraft(userId: string): StoredDraft | null {
  try {
    const value = JSON.parse(localStorage.getItem(keyFor(userId)) ?? 'null');
    const draft = value?.draft;
    if (!draft || !currencies.includes(draft.currency) || !feeTypes.includes(draft.fee_type)) return null;
    if (!Object.keys(emptyDraft).every(key => typeof draft[key] === 'string')) return null;
    const step: DraftStep = value.step === 1 || value.step === 2 ? value.step : 0;
    return { draft, step, submissionKey: typeof value.submissionKey === 'string' ? value.submissionKey : '' };
  } catch {
    return null;
  }
}

export function saveDraft(userId: string, value: StoredDraft | null): boolean {
  try {
    if (value) localStorage.setItem(keyFor(userId), JSON.stringify(value));
    else localStorage.removeItem(keyFor(userId));
    return true;
  } catch {
    return false;
  }
}
