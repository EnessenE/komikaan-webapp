import { Feed } from '../models/feed';

/**
 * How far behind a supplier's static timetable is, in a form the table can colour.
 *
 * The API hands over raw timestamps, and a timestamp on its own says nothing: "last import
 * 13 December" is healthy for a feed polled once a week and alarming for one polled every twelve
 * hours. Normalising by the polling interval makes those comparable, and `ratio > 2` means the
 * supplier has missed at least one import — which is the definition of wedged that we actually
 * care about.
 */
export type FeedFreshnessSeverity = 'unknown' | 'ok' | 'warn' | 'stale';

export interface FeedFreshnessView {
    /** Seconds since the last successful import, null when the supplier never imported. */
    ageSeconds: number | null;
    /** Age divided by the polling interval. */
    ratio: number | null;
    severity: FeedFreshnessSeverity;
    /** Compact, human readable age, e.g. "7.5 d". */
    ageLabel: string;
    /** Compact ratio, e.g. "30×". */
    ratioLabel: string;
    /** One line explaining the row, used as a tooltip. */
    title: string;
}

/**
 * `.NET` serialises a TimeSpan as "[-][d.]hh:mm:ss[.fffffff]". The day component matters here:
 * daily feeds come back as "1.00:00:00", not "24:00:00", and parsing that as one hour would
 * overstate their staleness by a factor of 24.
 */
const TIMESPAN_PATTERN = /^(?:(\d+)\.)?(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;

/** Above this many polling intervals an import was missed at least once. */
const STALE_RATIO = 2;
/** Above one interval the supplier is late but the pipeline may still be catching up. */
const LATE_RATIO = 1;

/**
 * Parses the polling interval as the API serialises it.
 *
 * `Feed.interval` is a .NET TimeSpan, so it arrives as "12:00:00" — and not always a time of day,
 * since some suppliers poll every 24 or 48 hours.
 */
export function parseIntervalSeconds(interval: unknown): number | null {
    if (interval == null) {
        return null;
    }

    if (interval instanceof Date) {
        return interval.getTime() / 1000 || null;
    }

    if (typeof interval === 'number') {
        return interval > 0 ? interval : null;
    }

    if (typeof interval !== 'string') {
        return null;
    }

    const match = TIMESPAN_PATTERN.exec(interval.trim());
    if (!match) {
        return null;
    }

    const days = match[1] ? Number.parseInt(match[1], 10) : 0;
    const hours = Number.parseInt(match[2], 10);
    const minutes = Number.parseInt(match[3], 10);
    const seconds = match[4] ? Number.parseInt(match[4], 10) : 0;

    const total =
        days * SECONDS_PER_DAY +
        hours * SECONDS_PER_HOUR +
        minutes * SECONDS_PER_MINUTE +
        seconds;

    return total > 0 ? total : null;
}

export function formatAge(seconds: number): string {
    if (seconds < SECONDS_PER_MINUTE) {
        return `${Math.round(seconds)} s`;
    }

    if (seconds < SECONDS_PER_HOUR) {
        return `${Math.round(seconds / SECONDS_PER_MINUTE)} min`;
    }

    if (seconds < SECONDS_PER_DAY) {
        return `${(seconds / SECONDS_PER_HOUR).toFixed(1)} h`;
    }

    return `${(seconds / SECONDS_PER_DAY).toFixed(1)} d`;
}

function severityFor(ratio: number | null): FeedFreshnessSeverity {
    if (ratio == null) {
        return 'unknown';
    }

    if (ratio >= STALE_RATIO) {
        return 'stale';
    }

    return ratio >= LATE_RATIO ? 'warn' : 'ok';
}

function titleFor(feed: Feed, ageSeconds: number | null, intervalSeconds: number | null): string {
    if (ageSeconds == null) {
        return 'This supplier has never completed an import.';
    }

    const age = formatAge(ageSeconds);
    if (intervalSeconds == null) {
        return `Last successful import ${age} ago.`;
    }

    const interval = formatAge(intervalSeconds);
    return `Last successful import ${age} ago, polled every ${interval}.`;
}

/**
 * Freshness of one supplier, relative to `now`.
 */
export function feedFreshness(feed: Feed, now: Date = new Date()): FeedFreshnessView {
    const intervalSeconds = parseIntervalSeconds(feed.interval);
    const last = feed.lastImportSuccess ? new Date(feed.lastImportSuccess) : null;
    const ageSeconds =
        last && !Number.isNaN(last.getTime())
            ? Math.max(0, (now.getTime() - last.getTime()) / 1000)
            : null;

    const ratio =
        ageSeconds != null && intervalSeconds != null ? ageSeconds / intervalSeconds : null;

    return {
        ageSeconds,
        ratio,
        severity: severityFor(ratio),
        ageLabel: ageSeconds == null ? '—' : formatAge(ageSeconds),
        ratioLabel: ratio == null ? '—' : `${ratio >= 10 ? Math.round(ratio) : ratio.toFixed(1)}×`,
        title: titleFor(feed, ageSeconds, intervalSeconds),
    };
}

/**
 * Whether the timetable behind a stop page is old enough that the realtime feed may not line up
 * with it any more. A week-old schedule is how a train that does not run keeps appearing as a
 * planned departure: nothing cancels a trip the realtime feed has never heard of.
 */
export const STALE_SCHEDULE_HOURS = 48;

export interface StaleScheduleView {
    stale: boolean;
    ageSeconds: number | null;
    label: string;
}

export function staleSchedule(
    lastUpdated: Date | string | null | undefined,
    now: Date = new Date(),
): StaleScheduleView {
    const updated = lastUpdated ? new Date(lastUpdated) : null;
    if (!updated || Number.isNaN(updated.getTime())) {
        return { stale: false, ageSeconds: null, label: '' };
    }

    const ageSeconds = Math.max(0, (now.getTime() - updated.getTime()) / 1000);

    return {
        stale: ageSeconds > STALE_SCHEDULE_HOURS * SECONDS_PER_HOUR,
        ageSeconds,
        label: formatAge(ageSeconds),
    };
}
