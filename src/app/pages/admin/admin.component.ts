import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { DatePipe, DecimalPipe } from '@angular/common';

type QueueState = 'Importing' | 'Pending' | 'Retrying';
type FeedState = 'Import pending' | 'Idle' | 'Importing' | 'Failed';
type PanelId = 'queue' | 'freshness' | 'suppliers' | 'realtime' | 'flaps' | 'failures';

interface QueueEntry {
    feed: string;
    requestId: string;
    state: QueueState;
    submitted: Date;
    waiting: string;
}

interface FreshnessRow {
    feed: string;
    dataOrigin: string;
    lastImport: Date;
    ageLabel: string;
    intervalHours: number;
    ratio: number;
    state: FeedState;
}

interface SupplierRow {
    name: string;
    retrieval: string;
    dataType: string;
    polling: string;
    enabled: boolean;
    state: FeedState | "Couldn't find a file";
    lastCheck: Date;
    lastImport: Date | null;
    duration: string;
    etag: string;
}

interface RealtimeRow {
    origin: string;
    enabled: boolean;
    polling: string;
    lastAttempt: Date;
    tripUpdates: number;
    positions: number;
    lagLabel: string;
    stale: boolean;
}

interface FlapRow {
    feed: string;
    alertId: string;
    title: string;
    toggles: number;
    lastChange: Date;
    current: 'active' | 'inactive';
    timeline: string[];
}

interface FailureRow {
    feed: string;
    state: string;
    lastCheckFailure: Date;
    lastImportFailure: Date | null;
    detail: string;
}

/**
 * MOCKUP ONLY. Every number below is static sample data shaped like the real
 * tables it would come from, so the layout can be reviewed without an API or
 * database. Nothing here calls a service, and no action button does anything.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-admin',
    imports: [DatePipe, DecimalPipe],
    templateUrl: './admin.component.html',
    styleUrl: './admin.component.scss',
})
export class AdminComponent {
    private readonly route = inject(ActivatedRoute);

    /** Frozen so every relative label is measured against the same instant. */
    readonly now = new Date('2026-12-20T18:43:00Z');

    private static readonly PANEL_IDS: PanelId[] = ['queue', 'freshness', 'suppliers', 'realtime', 'flaps', 'failures'];

    /** Deep-linkable so a panel can be shared or screenshotted: /admin?panel=flaps */
    readonly activePanel = signal<PanelId>(
        AdminComponent.PANEL_IDS.includes(this.route.snapshot.queryParamMap.get('panel') as PanelId)
            ? (this.route.snapshot.queryParamMap.get('panel') as PanelId)
            : 'queue',
    );

    readonly panels = [
        { id: 'queue' as const, label: 'Import queue', icon: 'bi-list-task' },
        { id: 'freshness' as const, label: 'Feed freshness', icon: 'bi-hourglass-split' },
        { id: 'suppliers' as const, label: 'Suppliers', icon: 'bi-sliders' },
        { id: 'realtime' as const, label: 'Realtime', icon: 'bi-broadcast' },
        { id: 'flaps' as const, label: 'Alert flaps', icon: 'bi-arrow-repeat' },
        { id: 'failures' as const, label: 'Failures', icon: 'bi-exclamation-triangle' },
    ];

    readonly totals = {
        feeds: 57,
        stale: 41,
        queued: 3,
        oldestPending: '2h 35m',
        flapping: 12,
        broken: 4,
        realtimeEnabled: 22,
        realtimeConfigs: 24,
        realtimeStale: 1,
        disabled: 2,
    };

    readonly queue: QueueEntry[] = [
        { feed: 'bus-data-gov-uk', requestId: '9f2c1a4e', state: 'Importing', submitted: new Date('2026-12-20T16:08:00Z'), waiting: '2h 35m' },
        { feed: 'RailDeliveryGroup', requestId: '4ab77d10', state: 'Retrying', submitted: new Date('2026-12-20T17:52:00Z'), waiting: '51m' },
        { feed: 'cts-rioedejan', requestId: 'e01b93cc', state: 'Pending', submitted: new Date('2026-12-20T18:10:00Z'), waiting: '33m' },
    ];

    readonly freshness: FreshnessRow[] = [
        { feed: 'sncf-intercity', dataOrigin: 'SNCF', lastImport: new Date('2026-03-25T04:12:00Z'), ageLabel: '270.7 d', intervalHours: 6, ratio: 1083, state: 'Import pending' },
        { feed: 'BayBus', dataOrigin: 'BayArea', lastImport: new Date('2026-09-28T02:41:00Z'), ageLabel: '84.4 d', intervalHours: 12, ratio: 169, state: 'Idle' },
        { feed: 'tfl-journey-planner', dataOrigin: 'TfL', lastImport: new Date('2026-12-08T09:03:00Z'), ageLabel: '12.3 d', intervalHours: 24, ratio: 12.3, state: 'Idle' },
        { feed: 'OpenOV', dataOrigin: 'OpenOV', lastImport: new Date('2026-12-20T12:00:00Z'), ageLabel: '6.7 h', intervalHours: 6, ratio: 1.1, state: 'Idle' },
        { feed: 'iledefrance', dataOrigin: 'IDFM', lastImport: new Date('2026-12-20T17:58:00Z'), ageLabel: '45 m', intervalHours: 24, ratio: 0.03, state: 'Importing' },
        { feed: 'cts-rioedejan', dataOrigin: 'CTS', lastImport: new Date('2026-12-20T18:11:00Z'), ageLabel: '32 m', intervalHours: 24, ratio: 0.02, state: 'Import pending' },
    ];

    readonly suppliers: SupplierRow[] = [
        { name: 'OpenOV', retrieval: 'GTFS + RT', dataType: 'NeTEx→GTFS', polling: '6 h', enabled: true, state: 'Import pending', lastCheck: new Date('2026-12-20T18:30:00Z'), lastImport: new Date('2026-12-13T04:08:00Z'), duration: '4m 12s', etag: '6b1edc7e=e65ba36' },
        { name: 'iledefrance', retrieval: 'GTFS + RT', dataType: 'GTFS', polling: '24 h', enabled: true, state: 'Importing', lastCheck: new Date('2026-12-20T18:29:00Z'), lastImport: new Date('2026-12-20T17:58:00Z'), duration: '2m 41s', etag: 'W/"8fa1-c3"' },
        { name: 'bus-data-gov-uk', retrieval: 'GTFS', dataType: 'GTFS', polling: '12 h', enabled: true, state: 'Import pending', lastCheck: new Date('2026-12-20T16:05:00Z'), lastImport: new Date('2026-12-19T22:10:00Z'), duration: '9m 03s', etag: '—' },
        { name: 'sncf-intercity', retrieval: 'GTFS', dataType: 'GTFS', polling: '6 h', enabled: true, state: 'Import pending', lastCheck: new Date('2026-12-20T18:31:00Z'), lastImport: null, duration: '—', etag: '—' },
        { name: 'De Lijn', retrieval: 'GTFS + RT', dataType: 'GTFS', polling: '6 h', enabled: true, state: "Couldn't find a file", lastCheck: new Date('2026-12-20T12:34:00Z'), lastImport: new Date('2026-07-19T16:15:00Z'), duration: '—', etag: '—' },
        { name: 'MVIB', retrieval: 'GTFS', dataType: 'GTFS', polling: '24 h', enabled: true, state: "Couldn't find a file", lastCheck: new Date('2026-12-20T12:34:00Z'), lastImport: new Date('2026-05-25T03:59:00Z'), duration: '—', etag: '—' },
        { name: 'TEC', retrieval: 'GTFS + RT', dataType: 'GTFS', polling: '12 h', enabled: true, state: "Couldn't find a file", lastCheck: new Date('2026-12-20T12:34:00Z'), lastImport: new Date('2025-07-19T18:33:00Z'), duration: '—', etag: '—' },
        { name: 'cts-riodejan', retrieval: 'GTFS', dataType: 'GTFS', polling: '24 h', enabled: true, state: "Couldn't find a file", lastCheck: new Date('2026-12-19T18:34:00Z'), lastImport: null, duration: '—', etag: '—' },
        { name: 'CroatianRailways', retrieval: 'GTFS', dataType: 'GTFS', polling: '7 d', enabled: false, state: 'Idle', lastCheck: new Date('2026-11-02T09:00:00Z'), lastImport: new Date('2026-11-02T09:01:00Z'), duration: '38s', etag: '"x9f2"' },
    ];

    readonly realtime: RealtimeRow[] = [
        { origin: 'iledefrance', enabled: true, polling: '15 s', lastAttempt: new Date('2026-12-20T18:42:03Z'), tripUpdates: 11297, positions: 0, lagLabel: '57 s', stale: false },
        { origin: 'OpenOV', enabled: true, polling: '15 s', lastAttempt: new Date('2026-12-20T18:41:57Z'), tripUpdates: 10372, positions: 10418, lagLabel: '1m 03s', stale: false },
        { origin: 'geops.ch', enabled: true, polling: '15 s', lastAttempt: new Date('2026-12-20T18:41:57Z'), tripUpdates: 8159, positions: 0, lagLabel: '1m 03s', stale: false },
        { origin: '511.org', enabled: true, polling: '30 s', lastAttempt: new Date('2026-12-20T18:41:54Z'), tripUpdates: 2720, positions: 2651, lagLabel: '1m 06s', stale: false },
        { origin: 'eurostar', enabled: true, polling: '60 s', lastAttempt: new Date('2026-12-20T18:41:55Z'), tripUpdates: 1274, positions: 0, lagLabel: '1m 05s', stale: false },
        { origin: 'NYC Ferry', enabled: true, polling: '30 s', lastAttempt: new Date('2026-12-20T18:41:49Z'), tripUpdates: 23, positions: 21, lagLabel: '1m 11s', stale: false },
        { origin: 'De Lijn', enabled: true, polling: '15 s', lastAttempt: new Date('2026-12-20T15:07:53Z'), tripUpdates: 0, positions: 0, lagLabel: '3h 35m', stale: true },
        { origin: 'VBB', enabled: true, polling: '30 s', lastAttempt: new Date('2026-12-20T18:42:00Z'), tripUpdates: 4021, positions: 3890, lagLabel: '1m 00s', stale: false },
    ];

    readonly flaps: FlapRow[] = [
        {
            feed: 'De Lijn',
            alertId: 'cancellation:2026-12-20_4363_3_72_…',
            title: 'Trip cancellation surfaced as an alert entity',
            toggles: 28,
            lastChange: new Date('2026-12-20T15:53:00Z'),
            current: 'inactive',
            timeline: ['15:53 created', '15:47 deleted', '15:41 created', '15:34 deleted', '15:28 created', '15:21 deleted'],
        },
        {
            feed: 'De Lijn',
            alertId: 'vehicle:2805',
            title: 'Vehicle entity re-created on every poll',
            toggles: 22,
            lastChange: new Date('2026-12-20T15:27:00Z'),
            current: 'inactive',
            timeline: ['15:27 created', '15:12 deleted', '14:58 created', '14:43 deleted', '14:19 created'],
        },
        {
            feed: 'OpenOV',
            alertId: '8047534',
            title: 'Werkzaamheden Dordrecht Zuid — busvervoer vervangt trein',
            toggles: 7,
            lastChange: new Date('2026-12-20T18:22:00Z'),
            current: 'active',
            timeline: ['18:22 added', '18:19 removed', '18:16 added', '18:09 removed', '18:02 added', '17:55 removed'],
        },
        {
            feed: 'RailDeliveryGroup',
            alertId: 'e77a01b2',
            title: 'Engineering works between London and Gatwick',
            toggles: 5,
            lastChange: new Date('2026-12-20T17:41:00Z'),
            current: 'active',
            timeline: ['17:41 added', '17:33 removed', '17:26 added', '17:04 removed', '16:58 added'],
        },
        {
            feed: 'iledefrance',
            alertId: '9dd272dc',
            title: 'Travaux ligne C — service adapté',
            toggles: 0,
            lastChange: new Date('2026-12-20T16:12:00Z'),
            current: 'active',
            timeline: ['16:12 added'],
        },
    ];

    readonly failures: FailureRow[] = [
        { feed: 'De Lijn', state: "Couldn't find a file", lastCheckFailure: new Date('2026-12-20T12:34:56Z'), lastImportFailure: new Date('2025-07-19T16:15:00Z'), detail: 'Download page contained no .zip matching the GTFS pattern' },
        { feed: 'MVIB', state: "Couldn't find a file", lastCheckFailure: new Date('2026-12-20T12:34:56Z'), lastImportFailure: new Date('2026-05-25T03:59:00Z'), detail: 'Download page contained no .zip matching the GTFS pattern' },
        { feed: 'TEC', state: "Couldn't find a file", lastCheckFailure: new Date('2026-12-20T12:34:56Z'), lastImportFailure: new Date('2025-07-19T18:33:00Z'), detail: 'Download page contained no .zip matching the GTFS pattern' },
        { feed: 'cts-riodejan', state: "Couldn't find a file", lastCheckFailure: new Date('2026-12-19T18:34:53Z'), lastImportFailure: null, detail: 'HTTP 404 on the configured URL' },
    ];

    constructor(private titleService: Title) {
        this.titleService.setTitle('Admin (mockup)');
    }

    selectPanel(panel: PanelId) {
        this.activePanel.set(panel);
    }

    /** Percentage of feeds inside their own polling interval. */
    get freshShare(): number {
        return Math.round(((this.totals.feeds - this.totals.stale) / this.totals.feeds) * 100);
    }

    /** "Couldn't find a file" is the state worth shouting about. */
    isBroken(state: string): boolean {
        return state.startsWith("Couldn't");
    }

    severity(ratio: number): 'danger' | 'warning' | 'ok' {
        if (ratio >= 2) return 'danger';
        if (ratio > 1) return 'warning';
        return 'ok';
    }
}
