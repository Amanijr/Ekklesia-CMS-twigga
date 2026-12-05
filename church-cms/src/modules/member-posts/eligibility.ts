import type { ResolvedChurchSettings } from '@/modules/churches/settings-schema';
import { isAdult } from '@/modules/people/adulthood';

const URL_RE = /\bhttps?:\/\/|\bwww\.|\b[\w.-]+\.(com|org|net|tz|ke|uk|io)\b/i;

export type MemberPostEligibility =
  | { ok: true }
  | {
      ok: false;
      code:
        | 'disabled'
        | 'not_member'
        | 'missing_dob'
        | 'underage'
        | 'daily_limit';
      message: string;
    };

export function evaluateMemberPostEligibility(input: {
  settings: ResolvedChurchSettings['memberPosts'];
  membershipStatus: string | null | undefined;
  dateOfBirth: Date | string | null | undefined;
  postsCreatedToday: number;
}): MemberPostEligibility {
  if (!input.settings.enabled) {
    return {
      ok: false,
      code: 'disabled',
      message: 'Member posts are turned off for this church.',
    };
  }
  if (input.membershipStatus !== 'active') {
    return {
      ok: false,
      code: 'not_member',
      message: 'Only active members can create posts.',
    };
  }
  if (input.dateOfBirth == null || input.dateOfBirth === '') {
    return {
      ok: false,
      code: 'missing_dob',
      message: 'Ask the church office to confirm your details.',
    };
  }
  if (!isAdult(input.dateOfBirth)) {
    return {
      ok: false,
      code: 'underage',
      message: 'Member posts are only available for adults (18+).',
    };
  }
  if (input.postsCreatedToday >= input.settings.dailyLimit) {
    return {
      ok: false,
      code: 'daily_limit',
      message: `You can post up to ${input.settings.dailyLimit} times per day.`,
    };
  }
  return { ok: true };
}

/** Detect hold reasons without storing PII. Returns codes for staff review. */
export function detectMemberPostHolds(input: {
  body: string;
  holdLinks: boolean;
  keywords: string[];
}): string[] {
  const holds: string[] = [];
  if (input.holdLinks && URL_RE.test(input.body)) {
    holds.push('links');
  }
  const lower = input.body.toLowerCase();
  for (const raw of input.keywords) {
    const kw = raw.trim().toLowerCase();
    if (kw && lower.includes(kw)) {
      holds.push('keyword');
      break;
    }
  }
  return holds;
}

export function bodyContainsLinks(body: string): boolean {
  return URL_RE.test(body);
}
