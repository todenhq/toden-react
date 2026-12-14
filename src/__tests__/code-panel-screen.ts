import type { ComponentProps } from 'react';
import type { ContactCodePanel } from '../steps/ContactCodePanel';

/** The code panel's screen words, for tests that mount the panel on its own. */
export const CODE_PANEL_SCREEN: Pick<ComponentProps<typeof ContactCodePanel>, 'title' | 'hint' | 'route' | 'card'> = {
  title: 'Enter the 6-digit code',
  hint: 'Check your messages for your code.',
  route: 'sms',
  card: {
    destination: '+234 803 123 4567',
    sentBy: 'Sent by SMS',
    change: { label: 'Change', name: 'Change phone number', onClick: () => undefined },
    privacy: 'Don’t share it with anyone.',
  },
};
