import { Alert } from '../../models/gtfsalert';
import { TopDelayedStop } from '../../models/top-delayed-stop';

export interface AlertWithFeed extends Alert {
    feedId: string;
    feedName: string;
}

/**
 * The API returns one row per stop (platform/direction). Stations usually have
 * several stops, so aggregate to one row per primary station: counts are summed,
 * the average delay is delay-weighted, and the most active stop provides the
 * display name/type and the board link.
 */
export function aggregateStopsByStation(stops: TopDelayedStop[]): TopDelayedStop[] {
    interface Group {
        rep: TopDelayedStop;
        delayCount: number;
        cancellationCount: number;
        maxDelay: number | null;
        minDelay: number | null;
        weightedDelay: number;
    }
    const byStation = new Map<string, Group>();
    for (const s of stops) {
        const key = s.primaryStopId || s.stopId;
        let g = byStation.get(key);
        if (!g) {
            g = { rep: s, delayCount: 0, cancellationCount: 0, maxDelay: null, minDelay: null, weightedDelay: 0 };
            byStation.set(key, g);
        }
        if (s.delayCount + s.cancellationCount > g.rep.delayCount + g.rep.cancellationCount) {
            g.rep = s;
        }
        g.delayCount += s.delayCount;
        g.cancellationCount += s.cancellationCount;
        if (s.maxDelay != null) g.maxDelay = g.maxDelay == null ? s.maxDelay : Math.max(g.maxDelay, s.maxDelay);
        if (s.minDelay != null) g.minDelay = g.minDelay == null ? s.minDelay : Math.min(g.minDelay, s.minDelay);
        g.weightedDelay += (s.averageDelay ?? 0) * s.delayCount;
    }
    return [...byStation.values()].map((g) => ({
        ...g.rep,
        delayCount: g.delayCount,
        cancellationCount: g.cancellationCount,
        maxDelay: g.maxDelay,
        minDelay: g.minDelay,
        averageDelay: g.delayCount > 0 ? Math.round(g.weightedDelay / g.delayCount) : null,
    }));
}

export type AlertStatus = 'active' | 'upcoming' | 'past';

const SEVERITY_ORDER: Record<string, number> = {
    severe: 0,
    warning: 1,
    info: 2,
};

export function severityRank(severity: string | undefined | null): number {
    const key = (severity ?? '').toLowerCase();
    return SEVERITY_ORDER[key] ?? 99;
}

export function severityLabel(severity: string | undefined | null): string {
    const key = (severity ?? '').toLowerCase();
    if (key === 'severe') return 'Severe';
    if (key === 'warning') return 'Warning';
    if (key === 'info') return 'Info';
    return 'Unknown';
}

export function severityClass(severity: string | undefined | null): string {
    const key = (severity ?? '').toLowerCase();
    if (key === 'severe') return 'tag-danger';
    if (key === 'warning') return 'tag-warning';
    if (key === 'info') return 'tag-info';
    return 'tag-muted';
}

export function effectLabel(effect: string | undefined | null): string {
    if (!effect) return 'Unknown';
    return effect
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .replace(/_/g, ' ')
        .toLowerCase()
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function effectClass(effect: string | undefined | null): string {
    switch ((effect ?? '').toLowerCase()) {
        case 'no_service':
            return 'tag-danger';
        case 'reduced_service':
        case 'significant_delays':
            return 'tag-warning';
        case 'minor_delay':
        case 'detour':
            return 'tag-info';
        default:
            return 'tag-muted';
    }
}

export function alertStatusLabel(status: AlertStatus): string {
    return status.charAt(0).toUpperCase() + status.slice(1);
}

export function alertStatus(alert: Alert, now = new Date()): AlertStatus {
    const start = new Date(alert.startTime);
    const end = new Date(alert.endTime);
    if (!isNaN(+start) && start > now) return 'upcoming';
    if (!isNaN(+end) && end < now) return 'past';
    return 'active';
}

/** "today 18:00", "30 Nov 09:15"; feeds use year-3000 sentinels for "indefinite". */
export function formatAlertTime(value: string | Date | undefined | null): string {
    if (!value) return '—';
    const d = new Date(value);
    if (isNaN(+d)) return '—';
    if (d.getFullYear() >= 2900) return 'indefinite';
    const now = new Date();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return `today ${time}`;
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 1);
    if (d.toDateString() === tomorrow.toDateString()) return `tomorrow ${time}`;
    return `${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${time}`;
}

/** Short relative hint like "in 2 h" / "3 h ago", for sorting badges. */
export function relativeHint(value: string | Date | undefined | null): string {
    if (!value) return '';
    const d = new Date(value);
    if (isNaN(+d)) return '';
    if (d.getFullYear() >= 2900) return 'indefinite';
    const diffMin = Math.round((+d - Date.now()) / 60000);
    if (diffMin === 0) return 'now';
    if (diffMin > 0) {
        if (diffMin < 60) return `in ${diffMin} min`;
        if (diffMin < 2880) return `in ${Math.round(diffMin / 60)} h`;
        return `in ${Math.round(diffMin / 1440)} d`;
    }
    const ago = -diffMin;
    if (ago < 60) return `${ago} min ago`;
    if (ago < 2880) return `${Math.round(ago / 60)} h ago`;
    return `${Math.round(ago / 1440)} d ago`;
}

export function formatDelaySeconds(seconds: number | null | undefined): string {
    if (seconds === null || seconds === undefined) return '—';
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return '<1 min';
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
}

export function delayClass(seconds: number | null | undefined): string {
    if (seconds === null || seconds === undefined) return '';
    if (seconds >= 900) return 'text-danger fw-bold';
    if (seconds >= 300) return 'text-warning-emphasis fw-semibold';
    return '';
}
