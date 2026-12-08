export type SeoTaskStatus =
  | 'detected'
  | 'triaged'
  | 'planned'
  | 'in_progress'
  | 'fixed'
  | 'verified'
  | 'reopened';

const ALLOWED_MANUAL_TRANSITIONS: Record<SeoTaskStatus, SeoTaskStatus[]> = {
  detected: ['triaged', 'planned'],
  triaged: ['planned', 'in_progress'],
  planned: ['in_progress', 'triaged'],
  in_progress: ['fixed', 'planned'],
  fixed: ['in_progress'],
  verified: ['reopened'],
  reopened: ['triaged', 'planned', 'in_progress'],
};

export function isManualTaskTransitionAllowed(from: SeoTaskStatus, to: SeoTaskStatus): boolean {
  if (from === to) return true;
  if (to === 'verified') return false;
  return (ALLOWED_MANUAL_TRANSITIONS[from] || []).includes(to);
}

export function assertManualTaskTransition(from: SeoTaskStatus, to: SeoTaskStatus): void {
  if (!isManualTaskTransitionAllowed(from, to)) {
    throw new Error(`Invalid SEO task transition: ${from} -> ${to}`);
  }
}
