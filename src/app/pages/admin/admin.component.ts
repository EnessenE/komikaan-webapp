import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Title } from '@angular/platform-browser';
import { DatePipe, DecimalPipe } from '@angular/common';

type QueueState = 'Importing' | 'Pending' | 'Retrying';
type FeedState = 'Import pending' | 'Idle' | 'Importing' | 'Failed';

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

interface FlapRow {
    feed: string;
    alertId: string;
    title: string;
    toggles: number;
    lastChange: Date;
    current: 'active' | 'inactive';
    timeline: string[];
}

/**
 * MOCKUP ONLY. Every number below is static sample data written by hand so the
 * layout can be reviewed without an API or database. Nothing here calls a
 * service, and no action button does anything.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-admin',
    imports: [DatePipe, DecimalPipe],
    templateUrl: './admin.component.html',
    styleUrl: './admin.component.scss',
})
export class AdminComponent {
    /** Frozen so every relative label is measured against the same instant. */
    readonly now = new Date('2026-12-20T18:40:00Z');

    private readonly route = inject(ActivatedRoute);

    /** Deep-linkable so a panel can be shared or screenshotted: /admin?panel=flaps */
    readonly activePanel = signal<'queue' | 'freshness' | 'flaps'>(
        (['queue', 'freshness', 'flaps'] as const).includes(this.route.snapshot.queryParamMap.get('panel') as any)
            ? (this.route.snapshot.queryParamMap.get('panel') as 'queue' | 'freshness' | 'flaps')
            : 'queue',
    );

    readonly panels = [
        { id: 'queue' as const, label: 'Import queue', icon: 'bi-list-task' },
        { id: 'freshness' as const, label: 'Feed freshness', icon: 'bi-hourglass-split' },
        { id: 'flaps' as const, label: 'Alert flaps', icon: 'bi-arrow-repeat' },
    ];

    readonly totals = {
        feeds: 57,
        stale: 41,
        queued: 3,
        oldestPending: '2h 14m',
        flapping: 12,
        failed: 1,
    };

    readonly queue: QueueEntry[] = [
        { feed: 'bus-data-gov-uk', requestId: '9f2c1a4e', state: 'Importing', submitted: new Date('2026-12-20T16:08:00Z'), waiting: '2h 32m' },
        { feed: 'RailDeliveryGroup', requestId: '4ab77d10', state: 'Retrying', submitted: new Date('2026-12-20T17:52:00Z'), waiting: '48m' },
        { feed: 'cts-rioedejan', requestId: 'e01b93cc', state: 'Pending', submitted: new Date('2026-12-20T18:10:00Z'), waiting: '30m' },
    ];

    readonly freshness: FreshnessRow[] = [
        { feed: 'sncf-intercity', dataOrigin: 'SNCF', lastImport: new Date('2026-03-25T04:12:00Z'), ageLabel: '270.7 d', intervalHours: 6, ratio: 1083, state: 'Import pending' },
        { feed: 'BayBus', dataOrigin: 'BayArea', lastImport: new Date('2026-09-28T02:41:00Z'), ageLabel: '84.4 d', intervalHours: 12, ratio: 169, state: 'Idle' },
        { feed: 'tfl-journey-planner', dataOrigin: 'TfL', lastImport: new Date('2026-12-08T09:03:00Z'), ageLabel: '12.3 d', intervalHours: 24, ratio: 12.3, state: 'Idle' },
        { feed: 'OpenOV', dataOrigin: 'OpenOV', lastImport: new Date('2026-12-20T12:00:00Z'), ageLabel: '6.7 h', intervalHours: 6, ratio: 1.1, state: 'Idle' },
        { feed: 'iledefrance', dataOrigin: 'IDFM', lastImport: new Date('2026-12-20T17:58:00Z'), ageLabel: '42 m', intervalHours: 24, ratio: 0.03, state: 'Importing' },
        { feed: 'cts-rioedejan', dataOrigin: 'CTS', lastImport: new Date('2026-12-20T18:11:00Z'), ageLabel: '29 m', intervalHours: 24, ratio: 0.02, state: 'Import pending' },
    ];

    readonly flaps: FlapRow[] = [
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

    constructor(private titleService: Title) {
        this.titleService.setTitle('Admin (mockup)');
    }

    selectPanel(panel: 'queue' | 'freshness' | 'flaps') {
        this.activePanel.set(panel);
    }

    /** Percentage of feeds inside their own polling interval. */
    get freshShare(): number {
        return Math.round(((this.totals.feeds - this.totals.stale) / this.totals.feeds) * 100);
    }

    severity(ratio: number): 'danger' | 'warning' | 'ok' {
        if (ratio >= 2) return 'danger';
        if (ratio > 1) return 'warning';
        return 'ok';
    }
}
