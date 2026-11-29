import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { forkJoin, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';

import { ApiService } from '../../services/api.service';
import { LoadingComponent } from '../../comps/loading/loading.component';
import { ErrorComponent } from '../../comps/error/error.component';
import { DelaysNavComponent } from './delays-nav.component';
import {
    AlertWithFeed,
    alertStatus,
    alertStatusLabel,
    AlertStatus,
    effectClass,
    effectLabel,
    formatAlertTime,
    relativeHint,
    severityClass,
    severityLabel,
    severityRank,
} from './delays-utils';

type SortBy = 'severity' | 'recent';

const PAGE_SIZE = 25;

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-delays-alerts',
    standalone: true,
    imports: [CommonModule, FormsModule, RouterLink, LoadingComponent, ErrorComponent, DelaysNavComponent],
    templateUrl: './delays-alerts.component.html',
    styleUrl: './delays.component.scss',
})
export class DelaysAlertsComponent implements OnInit, OnDestroy {
    loading = false;
    error: HttpErrorResponse | undefined;

    realtimeFeedNames: string[] = [];
    alerts: AlertWithFeed[] = [];

    selectedFeed = 'all';
    status: 'all' | AlertStatus = 'all';
    severityFilter: string | undefined;
    effectFilter: string | undefined;
    search = '';
    sortBy: SortBy = 'severity';
    page = 0;

    expandedId: string | undefined;

    private subs: Subscription[] = [];

    constructor(
        private readonly apiService: ApiService,
        private readonly titleService: Title,
        private readonly router: Router,
        private readonly route: ActivatedRoute,
    ) {
        this.titleService.setTitle('Alerts · Delays & Disruptions');
    }

    ngOnInit(): void {
        const p = this.route.snapshot.queryParamMap;
        this.selectedFeed = p.get('feed') ?? 'all';
        this.status = (p.get('status') as 'all' | AlertStatus) ?? 'all';
        this.severityFilter = p.get('severity') ?? undefined;
        this.effectFilter = p.get('effect') ?? undefined;
        this.search = p.get('q') ?? '';
        this.sortBy = (p.get('sort') as SortBy) ?? 'severity';
        this.page = Math.max(0, parseInt(p.get('page') ?? '0', 10) || 0);
        this.load();
    }

    ngOnDestroy(): void {
        this.subs.forEach((s) => s.unsubscribe());
    }

    private load(): void {
        this.loading = true;
        this.error = undefined;
        const sub = forkJoin({
            realtime: this.apiService.GetRealtimeFeedNames(),
            feeds: this.apiService.GetFeedNames(),
        }).subscribe({
            next: ({ realtime, feeds }) => {
                this.realtimeFeedNames = realtime ?? [];
                const feedList = (feeds ?? []).filter((f) => this.realtimeFeedNames.includes(f));
                if (this.selectedFeed !== 'all' && !feedList.includes(this.selectedFeed)) {
                    this.selectedFeed = 'all';
                }
                const alertsSub = forkJoin(
                    (this.selectedFeed === 'all' ? feedList : [this.selectedFeed]).map((feed) =>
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
        this.subs.push(sub);
    }

    get filteredAlerts(): AlertWithFeed[] {
        const q = this.search.trim().toLowerCase();
        let list = this.alerts.filter((a) => {
            if (this.status !== 'all' && alertStatus(a) !== this.status) return false;
            if (this.severityFilter && (a.severityLevel ?? '').toLowerCase() !== this.severityFilter.toLowerCase()) return false;
            if (this.effectFilter && (a.effect ?? '').toLowerCase() !== this.effectFilter.toLowerCase()) return false;
            if (q && !((a.headerText ?? '') + ' ' + (a.descriptionText ?? '') + ' ' + a.feedName).toLowerCase().includes(q)) return false;
            return true;
        });
        list = [...list].sort((a, b) => {
            if (this.sortBy === 'recent') {
                return +new Date(b.startTime) - +new Date(a.startTime);
            }
            const sr = severityRank(a.severityLevel) - severityRank(b.severityLevel);
            if (sr !== 0) return sr;
            return +new Date(b.startTime) - +new Date(a.startTime);
        });
        return list;
    }

    get pagedAlerts(): AlertWithFeed[] {
        const start = this.page * PAGE_SIZE;
        return this.filteredAlerts.slice(start, start + PAGE_SIZE);
    }

    get pageCount(): number {
        return Math.max(1, Math.ceil(this.filteredAlerts.length / PAGE_SIZE));
    }

    get uniqueSeverities(): string[] {
        return Array.from(new Set(this.alerts.map((a) => a.severityLevel).filter(Boolean) as string[])).sort();
    }

    get uniqueEffects(): string[] {
        return Array.from(new Set(this.alerts.map((a) => a.effect).filter(Boolean) as string[])).sort();
    }

    onFilterChange(): void {
        this.page = 0;
        this.updateUrl();
    }

    onSearchChange(): void {
        this.page = 0;
        this.updateUrl();
    }

    setPage(p: number): void {
        this.page = Math.min(Math.max(0, p), this.pageCount - 1);
        this.updateUrl();
    }

    toggleExpand(alert: AlertWithFeed): void {
        const key = alert.feedId + '-' + alert.id;
        this.expandedId = this.expandedId === key ? undefined : key;
    }

    clearFilters(): void {
        this.selectedFeed = 'all';
        this.status = 'all';
        this.severityFilter = undefined;
        this.effectFilter = undefined;
        this.search = '';
        this.sortBy = 'severity';
        this.page = 0;
        this.updateUrl();
    }

    clearSearch(): void {
        this.search = '';
        this.page = 0;
        this.updateUrl();
    }

    clearFeed(): void {
        this.selectedFeed = 'all';
        this.page = 0;
        this.updateUrl();
        this.load();
    }

    clearStatus(): void {
        this.status = 'all';
        this.page = 0;
        this.updateUrl();
    }

    clearSeverity(): void {
        this.severityFilter = undefined;
        this.page = 0;
        this.updateUrl();
    }

    clearEffect(): void {
        this.effectFilter = undefined;
        this.page = 0;
        this.updateUrl();
    }

    clearSort(): void {
        this.sortBy = 'severity';
        this.page = 0;
        this.updateUrl();
    }

    get hasActiveFilters(): boolean {
        return this.selectedFeed !== 'all' || this.status !== 'all' || !!this.severityFilter || !!this.effectFilter || !!this.search.trim() || this.sortBy !== 'severity';
    }

    private updateUrl(): void {
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: {
                feed: this.selectedFeed !== 'all' ? this.selectedFeed : null,
                status: this.status !== 'all' ? this.status : null,
                severity: this.severityFilter || null,
                effect: this.effectFilter || null,
                q: this.search.trim() || null,
                sort: this.sortBy !== 'severity' ? this.sortBy : null,
                page: this.page > 0 ? this.page : null,
            },
            queryParamsHandling: 'merge',
        }).catch(() => undefined);
    }

    // template helpers
    severityLabel = severityLabel;
    severityClass = severityClass;
    effectLabel = effectLabel;
    effectClass = effectClass;
    formatAlertTime = formatAlertTime;
    relativeHint = relativeHint;
    alertStatusOf = alertStatus;
    alertStatusLabel = alertStatusLabel;
    pageSize = PAGE_SIZE;
}
