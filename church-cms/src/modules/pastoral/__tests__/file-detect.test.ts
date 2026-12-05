import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  detectPastoralFile,
  titleFromFileName,
  probeImageSize,
} from '../file-detect.ts';

describe('titleFromFileName', () => {
  it('humanizes filenames', () => {
    assert.equal(titleFromFileName('morning-mercy_day-01.pdf'), 'Morning Mercy Day 01');
  });
});

describe('detectPastoralFile', () => {
  it('suggests sermon for mp3', () => {
    const detected = detectPastoralFile({
      fileName: 'sunday_message.mp3',
      bytes: Buffer.from('ID3fake'),
      declaredContentType: 'audio/mpeg',
    });
    assert.equal(detected.mediaClass, 'audio');
    assert.equal(detected.suggestedContentType, 'sermon');
    assert.equal(detected.suggestedKind, 'pastoral_audio');
    assert.equal(detected.sha256.length, 64);
  });

  it('suggests devotional for pdf', () => {
    const detected = detectPastoralFile({
      fileName: 'week-one.pdf',
      bytes: Buffer.from('%PDF-1.4'),
    });
    assert.equal(detected.mediaClass, 'document');
    assert.equal(detected.suggestedContentType, 'devotional');
  });

  it('reads PNG dimensions', () => {
    const png = Buffer.alloc(24);
    png[0] = 0x89;
    png.write('PNG', 1, 'ascii');
    png.writeUInt32BE(120, 16);
    png.writeUInt32BE(80, 20);
    const size = probeImageSize(png, 'image/png');
    assert.deepEqual(size, { width: 120, height: 80 });
  });
});
