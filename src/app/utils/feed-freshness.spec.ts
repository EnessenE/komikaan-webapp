import { Feed } from '../models/feed';
import { feedFreshness, parseIntervalSeconds, staleSchedule } from './feed-freshness';

describe('feed freshness', () => {
    const now = new Date('2026-12-20T18:00:00Z');

    const feed = (overrides: Partial<Feed> = {}): Feed =>
        ({
            name: 'OpenOV',
            interval: '12:00:00' as unknown as Date,
            lastImportSuccess: '2026-12-13T05:24:34Z' as unknown as Date,
            ...overrides,
        }) as Feed;

    it('parses TimeSpan intervals, including ones longer than a day', () => {
        expect(parseIntervalSeconds('12:00:00')).toBe(43200);
        expect(parseIntervalSeconds('24:00:00')).toBe(86400);
        expect(parseIntervalSeconds('00:30:00')).toBe(1800);
        // .NET writes a day component as "d.hh:mm:ss", so daily feeds are not "24:00:00"
        expect(parseIntervalSeconds('1.00:00:00')).toBe(86400);
        expect(parseIntervalSeconds('4.03:00:00')).toBe(356400); // 4 days + 3 hours
        expect(parseIntervalSeconds('00:06:00.1234567')).toBe(360);
        expect(parseIntervalSeconds(null)).toBeNull();
        expect(parseIntervalSeconds('00:00:00')).toBeNull();
        expect(parseIntervalSeconds('nonsense')).toBeNull();
    });

    it('marks a week-old feed as stale, measured in polling intervals', () => {
        const view = feedFreshness(feed(), now);

        expect(view.severity).toBe('stale');
        expect(Math.round(view.ratio!)).toBe(15);
        expect(view.ageLabel).toBe('7.5 d');
    });

    it('keeps a feed imported within its interval green', () => {
        const view = feedFreshness(
            feed({ lastImportSuccess: '2026-12-20T12:00:00Z' as unknown as Date }),
            now,
        );

        expect(view.severity).toBe('ok');
        expect(view.ratio!).toBeLessThan(1);
    });

    it('separates "never imported" from "imported long ago"', () => {
        const view = feedFreshness(feed({ lastImportSuccess: null as unknown as Date }), now);

        expect(view.severity).toBe('unknown');
        expect(view.ageLabel).toBe('—');
        expect(view.title).toContain('never');
    });

    it('flags a stop whose timetable is too old for realtime to line up', () => {
        expect(staleSchedule('2026-12-13T05:24:34Z', now).stale).toBe(true);
        expect(staleSchedule('2026-12-20T12:00:00Z', now).stale).toBe(false);
        expect(staleSchedule(null, now).stale).toBe(false);
    });
});
