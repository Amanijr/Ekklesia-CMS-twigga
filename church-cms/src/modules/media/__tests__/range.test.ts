import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseRangeHeader } from '../range.ts';

describe('parseRangeHeader', () => {
  it('parses a closed range', () => {
    assert.deepEqual(parseRangeHeader('bytes=0-99', 1000), {
      start: 0,
      end: 99,
    });
  });

  it('parses open-ended ranges', () => {
    assert.deepEqual(parseRangeHeader('bytes=100-', 500), {
      start: 100,
      end: 499,
    });
  });

  it('parses suffix ranges', () => {
    assert.deepEqual(parseRangeHeader('bytes=-500', 1000), {
      start: 500,
      end: 999,
    });
  });

  it('clamps end to file size', () => {
    assert.deepEqual(parseRangeHeader('bytes=0-9999', 100), {
      start: 0,
      end: 99,
    });
  });

  it('returns unsatisfiable when start is past EOF', () => {
    assert.equal(parseRangeHeader('bytes=100-', 100), 'unsatisfiable');
    assert.equal(parseRangeHeader('bytes=200-300', 100), 'unsatisfiable');
  });

  it('returns null for multi-range and garbage', () => {
    assert.equal(parseRangeHeader('bytes=0-1,2-3', 100), null);
    assert.equal(parseRangeHeader('bytes=abc', 100), null);
    assert.equal(parseRangeHeader(null, 100), null);
    assert.equal(parseRangeHeader('bytes=5-1', 100), null);
  });
});
