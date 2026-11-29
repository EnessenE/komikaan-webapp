import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

import { ApiService } from '../../services/api.service';
import { TopDelayedStop } from '../../models/top-delayed-stop';
import { LoadingComponent } from '../../comps/loading/loading.component';
import { ErrorComponent } from '../../comps/error/error.component';
import { gtfsTypeLabel } from '../../utils/gtfs-type.utils';
import { DelaysNavComponent } from './delays-nav.component';
import {
    AlertWithFeed,
    aggregateStopsByStation,
    alertStatus,
    delayClass,
    effectClass,
    effectLabel,
    formatAlertTime,
    formatDelaySeconds,
    severityClass,
    severityLabel,
    severityRank,
} from './delays-utils';

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-delays',
    standalone: true,
    imports: [CommonModule, RouterLink, LoadingComponent, ErrorComponent, DelaysNavComponent],
    templateUrl: './delays.component.html',
    styleUrl: './delays.component.scss',
})
export class DelaysComponent implements OnInit, OnDestroy {
    loading = false;
    error: HttpErrorResponse | undefined;

    realtimeFeedNames: string[] = [];
    alerts: AlertWithFeed[] = [];
    topStops: TopDelayedStop[] = [];

    private subs: Subscription[] = [];

    constructor(
        private readonly apiService: ApiService,
        private readonly titleService: Title,
    ) {
        this.titleService.setTitle('Delays & Disruptions');
    }

    ngOnInit(): void {
        this.loading = true;
        const loadSub = forkJoin({
            realtime: this.apiService.GetRealtimeFeedNames(),
            feeds: this.apiService.GetFeedNames(),
            topStops: this.apiService.GetTopDelayedStops(100),
        }).subscribe({
            next: ({ realtime, feeds, topStops }) => {
                this.realtimeFeedNames = realtime ?? [];
                this.topStops = aggregateStopsByStation(topStops ?? []);
                const feedList = (feeds ?? []).filter((f) => (realtime ?? []).includes(f));
                const alertsSub = forkJoin(
                    feedList.map((feed) =>
                        this.apiService.GetFeedAlerts(feed).pipe(
                            map((alerts) =>
                                (alerts ?? []).map((alert) => ({ ...alert, feedId: feed, feedName: feed })),
                            ),
                        ),
                    ),
                ).subscribe({
                    next: (all) => {
                        this.alerts = all.flat();
                        this.loading = false;
                    },
                    error: (err) => {
                        this.error = err;
                        this.loading = false;
                    },
                });
                this.subs.push(alertsSub);
            },
            error: (err) => {
                this.error = err;
                this.loading = false;
            },
        });
        this.subs.push(loadSub);
    }

    ngOnDestroy(): void {
        this.subs.forEach((s) => s.unsubscribe());
    }

    get activeAlerts(): AlertWithFeed[] {
        return this.alerts.filter((a) => alertStatus(a) === 'active');
    }

    get upcomingAlerts(): AlertWithFeed[] {
        return this.alerts.filter((a) => alertStatus(a) === 'upcoming');
    }

    get severeActiveAlerts(): AlertWithFeed[] {
        return this.activeAlerts
            .filter((a) => severityRank(a.severityLevel) <= 1)
            .sort((a, b) => severityRank(a.severityLevel) - severityRank(b.severityLevel) || +new Date(b.startTime) - +new Date(a.startTime))
            .slice(0, 6);
    }

    /** Feeds ranked by number of active disruptions. */
    get topDisruptedFeeds(): { feed: string; active: number; total: number }[] {
        const byFeed = new Map<string, { active: number; total: number }>();
        for (const a of this.alerts) {
            const e = byFeed.get(a.feedId) ?? { active: 0, total: 0 };
            e.total++;
            if (alertStatus(a) === 'active') e.active++;
            byFeed.set(a.feedId, e);
        }
        return [...byFeed.entries()]
            .map(([feed, v]) => ({ feed, ...v }))
            .sort((a, b) => b.active - a.active || b.total - a.total)
            .slice(0, 8);
    }

    get worstDelayedStops(): TopDelayedStop[] {
        return [...this.topStops]
            .filter((s) => (s.averageDelay ?? 0) > 0 || s.delayCount > 0)
            .sort((a, b) => (b.averageDelay ?? -1) - (a.averageDelay ?? -1))
            .slice(0, 8);
    }

    get mostCanceledStops(): TopDelayedStop[] {
        return [...this.topStops]
            .filter((s) => s.cancellationCount > 0)
            .sort((a, b) => b.cancellationCount - a.cancellationCount || (b.averageDelay ?? -1) - (a.averageDelay ?? -1))
            .slice(0, 8);
    }

    get totalCancellations(): number {
        return this.topStops.reduce((sum, s) => sum + s.cancellationCount, 0);
    }

    get totalDelayedUpdates(): number {
        return this.topStops.reduce((sum, s) => sum + s.delayCount, 0);
    }

    /** Board link for a station; falls back to the exact-stop route when the
     *  stop_type is null (would otherwise produce /stops/:id/null and a 422). */
    stopLink(stop: TopDelayedStop): unknown[] {
        if (stop.stopType !== null && stop.stopType !== undefined && stop.stopType !== '') {
            return ['/stops', stop.primaryStopId, stop.stopType];
        }
        return ['/stops/exact', stop.dataOrigin, stop.stopId];
    }

    // template helpers
    severityLabel = severityLabel;
    severityClass = severityClass;
    effectLabel = effectLabel;
    effectClass = effectClass;
    formatAlertTime = formatAlertTime;
    formatDelaySeconds = formatDelaySeconds;
    delayClass = delayClass;
    getStopTypeName = gtfsTypeLabel;
}
