import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ApiService } from '../../services/api.service';
import { TopDelayedStop } from '../../models/top-delayed-stop';
import { LoadingComponent } from '../../comps/loading/loading.component';
import { ErrorComponent } from '../../comps/error/error.component';
import { gtfsTypeLabel } from '../../utils/gtfs-type.utils';
import { DelaysNavComponent } from './delays-nav.component';
import { aggregateStopsByStation, delayClass, formatDelaySeconds } from './delays-utils';

type StopSortBy = 'avgDelay' | 'maxDelay' | 'cancellations' | 'delayed' | 'name';

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-delays-stations',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, LoadingComponent, ErrorComponent, DelaysNavComponent],
    templateUrl: './delays-stations.component.html',
    styleUrl: './delays.component.scss',
})
export class DelaysStationsComponent implements OnInit, OnDestroy {
    loading = false;
    error: HttpErrorResponse | undefined;

    realtimeFeedNames: string[] = [];
    stops: TopDelayedStop[] = [];

    selectedFeed = 'all';
    search = '';
    sortBy: StopSortBy = 'avgDelay';

    private subs: Subscription[] = [];

    constructor(
        private readonly apiService: ApiService,
        private readonly titleService: Title,
        private readonly router: Router,
        private readonly route: ActivatedRoute,
    ) {
        this.titleService.setTitle('Delayed stations · Delays & Disruptions');
    }

    ngOnInit(): void {
        const p = this.route.snapshot.queryParamMap;
        this.selectedFeed = p.get('feed') ?? 'all';
        this.search = p.get('q') ?? '';
        this.sortBy = (p.get('sort') as StopSortBy) ?? 'avgDelay';
        this.load();
    }

    ngOnDestroy(): void {
        this.subs.forEach((s) => s.unsubscribe());
    }

    private load(): void {
        this.loading = true;
        this.error = undefined;
        const sub = this.apiService.GetRealtimeFeedNames().subscribe({
            next: (feeds) => {
                this.realtimeFeedNames = feeds ?? [];
                if (this.selectedFeed !== 'all' && !this.realtimeFeedNames.includes(this.selectedFeed)) {
                    this.selectedFeed = 'all';
                }
                const stopsSub = this.apiService.GetTopDelayedStops(100, this.selectedFeed === 'all' ? undefined : this.selectedFeed).subscribe({
                    next: (stops) => {
                        this.stops = aggregateStopsByStation(stops ?? []);
                        this.loading = false;
                    },
                    error: (err) => {
                        this.error = err;
                        this.loading = false;
                    },
                });
                this.subs.push(stopsSub);
            },
            error: (err) => {
                this.error = err;
                this.loading = false;
            },
        });
        this.subs.push(sub);
    }

    get filteredStops(): TopDelayedStop[] {
        const q = this.search.trim().toLowerCase();
        let list = q
            ? this.stops.filter((s) => (s.stopName + ' ' + s.dataOrigin).toLowerCase().includes(q))
            : [...this.stops];
        switch (this.sortBy) {
            case 'maxDelay':
                list.sort((a, b) => (b.maxDelay ?? -1) - (a.maxDelay ?? -1));
                break;
            case 'cancellations':
                list.sort((a, b) => b.cancellationCount - a.cancellationCount || (b.averageDelay ?? -1) - (a.averageDelay ?? -1));
                break;
            case 'delayed':
                list.sort((a, b) => b.delayCount - a.delayCount);
                break;
            case 'name':
                list.sort((a, b) => a.stopName.localeCompare(b.stopName));
                break;
            default:
                list.sort((a, b) => (b.averageDelay ?? -1) - (a.averageDelay ?? -1));
        }
        return list;
    }

    onFeedChange(): void {
        this.updateUrl();
        this.load();
    }

    onSearchChange(): void {
        this.updateUrl();
    }

    setSort(sort: StopSortBy): void {
        this.sortBy = sort;
        this.updateUrl();
    }

    clearSearch(): void {
        this.search = '';
        this.updateUrl();
    }

    clearFeed(): void {
        this.selectedFeed = 'all';
        this.updateUrl();
        this.load();
    }

    clearSort(): void {
        this.sortBy = 'avgDelay';
        this.updateUrl();
    }

    clearFilters(): void {
        this.selectedFeed = 'all';
        this.search = '';
        this.sortBy = 'avgDelay';
        this.updateUrl();
        this.load();
    }

    get hasActiveFilters(): boolean {
        return this.selectedFeed !== 'all' || !!this.search.trim() || this.sortBy !== 'avgDelay';
    }

    private updateUrl(): void {
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
                feed: this.selectedFeed !== 'all' ? this.selectedFeed : null,
                q: this.search.trim() || null,
                sort: this.sortBy !== 'avgDelay' ? this.sortBy : null,
            },
            queryParamsHandling: 'merge',
        }).catch(() => undefined);
    }

    /** Board link for a station; falls back to the exact-stop route when the
     *  stop_type is null (some physical stops have no type), which would
     *  otherwise produce /stops/:id/null and a 422. */
    stopLink(stop: TopDelayedStop): unknown[] {
        if (stop.stopType !== null && stop.stopType !== undefined && stop.stopType !== '') {
            return ['/stops', stop.primaryStopId, stop.stopType];
        }
        return ['/stops/exact', stop.dataOrigin, stop.stopId];
    }

    // template helpers
    formatDelaySeconds = formatDelaySeconds;
    delayClass = delayClass;
    getStopTypeName = gtfsTypeLabel;
}
