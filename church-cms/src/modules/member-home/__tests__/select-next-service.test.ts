import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  selectNextService,
  type NextServiceCandidate,
} from '../select-next-service';

function candidate(
  partial: Partial<NextServiceCandidate> &
    Pick<NextServiceCandidate, 'id' | 'title' | 'serviceDate'>,
): NextServiceCandidate {
  return {
    startsAt: null,
    endsAt: null,
    status: 'scheduled',
    eventTypeCode: null,
    eventTypeName: null,
    posterMediaId: null,
    posterUrl: null,
    description: null,
    location: null,
    organisationalUnitId: null,
    ...partial,
  };
}

describe('selectNextService', () => {
  const now = Date.parse('2026-11-16T08:00:00.000Z');

  it('returns null when empty', () => {
    assert.equal(selectNextService([], now), null);
  });

  it('prefers sunday_service over a general gathering', () => {
    const picked = selectNextService(
      [
        candidate({
          id: 'meetup',
          title: 'Youth Meetup',
          serviceDate: '2026-11-16',
          startsAt: '2026-11-16T10:00:00.000Z',
          eventTypeCode: 'youth',
        }),
        candidate({
          id: 'sunday',
          title: 'Sunday Worship',
          serviceDate: '2026-11-16',
          startsAt: '2026-11-16T12:00:00.000Z',
          eventTypeCode: 'sunday_service',
        }),
      ],
      now,
    );
    assert.equal(picked?.id, 'sunday');
  });

  it('falls back to soonest upcoming when no service-like event', () => {
    const picked = selectNextService(
      [
        candidate({
          id: 'later',
          title: 'Concert',
          serviceDate: '2026-11-20',
          startsAt: '2026-11-20T18:00:00.000Z',
        }),
        candidate({
          id: 'sooner',
          title: 'Potluck',
          serviceDate: '2026-11-17',
          startsAt: '2026-11-17T15:00:00.000Z',
        }),
      ],
      now,
    );
    assert.equal(picked?.id, 'sooner');
  });

  it('skips cancelled events', () => {
    const picked = selectNextService(
      [
        candidate({
          id: 'gone',
          title: 'Sunday Worship',
          serviceDate: '2026-11-16',
          startsAt: '2026-11-16T12:00:00.000Z',
          eventTypeCode: 'sunday_service',
          status: 'cancelled',
        }),
        candidate({
          id: 'ok',
          title: 'Midweek Prayer',
          serviceDate: '2026-11-18',
          startsAt: '2026-11-18T17:00:00.000Z',
          eventTypeCode: 'prayer',
        }),
      ],
      now,
    );
    assert.equal(picked?.id, 'ok');
  });
});
