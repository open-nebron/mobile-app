import { describe, expect, it } from 'vitest';
import {
  computeCallDurationSeconds,
  formatCallDuration,
  normalizeCallRecord,
} from '../voice-api';
import { formatCompactViewerCount } from '../live-api';
import { parseContactsCsvPreview } from '../contacts-api';

describe('voice-api helpers', () => {
  it('normalizes missing startedAt from createdAt', () => {
    const rec = normalizeCallRecord({
      id: 'c1',
      callerId: 'u1',
      calleeId: 'u2',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    expect(rec.startedAt).toBe('2026-12-01T10:00:00.000Z');
  });

  it('computes and formats call durations', () => {
    const duration = computeCallDurationSeconds({
      id: 'c1',
      callerId: 'u1',
      calleeId: 'u2',
      roomName: 'r1',
      state: 'ended',
      startedAt: '2026-12-01T10:00:00.000Z',
      acceptedAt: '2026-12-01T10:00:05.000Z',
      endedAt: '2026-12-01T10:02:10.000Z',
    });
    expect(duration).toBe(125);
    expect(formatCallDuration(duration)).toBe('2m 5s');
    expect(formatCallDuration(0)).toBe('0s');
  });
});

describe('live-api helpers', () => {
  it('formats compact viewer counts across ranges', () => {
    expect(formatCompactViewerCount(0)).toBe('0');
    expect(formatCompactViewerCount(842)).toBe('842');
    expect(formatCompactViewerCount(1250)).toBe('1.3K');
    expect(formatCompactViewerCount(25_400)).toBe('25K');
    expect(formatCompactViewerCount(1_500_000)).toBe('1.5M');
  });
});

describe('contacts-api CSV preview parser', () => {
  it('parses standard and quoted CSV rows', () => {
    const csv = `Name,Email,Phone
"Alice, Jr.",alice@example.com,+15550101
Bob Chen,bob@example.com,+15550102`;
    const parsed = parseContactsCsvPreview(csv);
    expect(parsed.totalRows).toBe(2);
    expect(parsed.previewRows[0]).toEqual({
      name: 'Alice, Jr.',
      email: 'alice@example.com',
      phone: '+15550101',
    });
  });

  it('throws when CSV has no recognizable contact columns', () => {
    expect(() => parseContactsCsvPreview('foo,bar\n1,2')).toThrow(
      'CSV must include columns like name, email, or phone.'
    );
  });
});
