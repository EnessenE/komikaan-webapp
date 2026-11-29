import { Alert } from '../../models/gtfsalert';

export interface AlertWithFeed extends Alert {
    feedId: string;
    feedName: string;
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
        return `in ${Math.round(diffMin / 60)} h`;
    }
    const ago = -diffMin;
    if (ago < 60) return `${ago} min ago`;
    return `${Math.round(ago / 60)} h ago`;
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
