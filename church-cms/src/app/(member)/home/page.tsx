import type { Metadata } from 'next';
import { HomeClient } from './home-client';

/** Auth-gated client home; skip instant-nav validation while session loads. */
export const instant = false;

export const metadata: Metadata = {
  title: 'Home',
  description:
    'Your church home — next service, shortcuts, and church feed.',
};

/**
 * Member Home Dashboard (Feature 03).
 * Greeting → featured next service → four shortcuts → unified feed.
 */
export default function MemberHomePage(): React.ReactElement {
  return <HomeClient />;
}
