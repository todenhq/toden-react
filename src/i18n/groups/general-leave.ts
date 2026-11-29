import type { TextEntry } from '../types';

/**
 * Asked before the flow closes mid-verification (components/LeaveConfirm.tsx):
 * a bottom sheet on a phone, a dialog on a desktop. The description says what
 * happens to their progress: kept when the attempt saves it (a session), so
 * they can come back to finish; otherwise lost.
 *
 * Not customisable: the editor's list stays at its 300 cap (user decision
 * 2026-11-29). Mirrored by the React Native SDK (src/i18n/leave.ts) and the
 * Flutter SDK (lib/src/i18n/defaults_leave.dart): the same keys, the same
 * wording, pinned by their parity tests.
 */
export const GENERAL_LEAVE_TEXTS: TextEntry[] = [
  { key: 'general.leave.title', label: 'Leave verification: title', default: 'Leave verification?' },
  {
    key: 'general.leave.description',
    label: 'Leave verification: progress kept',
    default: 'Your progress is saved, so you can come back and finish later.',
  },
  {
    key: 'general.leave.description.unsaved',
    label: 'Leave verification: progress lost',
    default: "Your progress won't be saved, so you'll need to start again.",
  },
  { key: 'general.leave.stay', label: 'Leave verification: keep going', default: 'Keep going' },
  { key: 'general.leave.confirm', label: 'Leave verification: leave', default: 'Leave' },
];
