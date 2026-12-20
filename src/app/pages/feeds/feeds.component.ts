import { ChangeDetectionStrategy, AfterViewInit, Component, inject, OnInit, ViewChild  } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../services/api.service';
import { Feed } from '../../models/feed';
import { DatePipe } from '@angular/common';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { MatSort, MatSortModule, MatSortable, Sort } from '@angular/material/sort';
import { MatPaginator, MatPaginatorModule } from '@angular/material/paginator';
import { LoadingComponent } from "../../comps/loading/loading.component";
import { StripHtmlPipe } from "../../pipes/strip-html.pipe";
import { feedFreshness, FeedFreshnessView } from '../../utils/feed-freshness';

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-feeds',
    imports: [RouterLink, DatePipe, MatTableModule, MatSortModule, MatPaginatorModule, LoadingComponent, StripHtmlPipe],
    templateUrl: './feeds.component.html',
    styleUrl: './feeds.component.scss',
})
export class FeedsComponent implements OnInit, AfterViewInit {
    feeds: Feed[] | undefined;
    loading: boolean = false;
    error: any;
    /** Frozen once so every row is measured against the same instant. */
    readonly now = new Date();
    dataSource: MatTableDataSource<Feed, MatPaginator> = new MatTableDataSource();
    displayedColumns: string[] = [
        'name',
        'freshness',
        'credits',
        'realTime',
        'downloadPending',
        'interval',
        'lastChecked',
        'state',
        'lastImportStart',
        'lastImportSuccess',
        'lastImportFailure',
        'lastCheckFailure',
        'agencies',
        'routes',
        'stops',
        'alerts',
        'vehicles',
        'trips'
    ];

    @ViewChild(MatSort) sort!: MatSort;
    @ViewChild(MatPaginator) paginator!: MatPaginator;

    constructor(
        private apiService: ApiService,
        private route: ActivatedRoute,
        private titleService: Title,
    ) {
        this.titleService.setTitle('All feeds');
    }

    ngAfterViewInit() {
        this.dataSource.paginator = this.paginator;
        this.dataSource.sort = this.sort;
        this.sort.sort({ id: 'freshness', start: 'desc', disableClear: true } as MatSortable);
    }

    /**
     * Freshness of one row, plus the sortable value derived from it: sorting the stale feeds to
     * the top is the whole point, and `ratio` is what makes two suppliers polled at different
     * rates comparable.
     */
    freshness(feed: Feed): FeedFreshnessView {
        return feedFreshness(feed, this.now);
    }

    /**
     * Stale feeds, worst first, so the banner names the feed that is actually furthest behind
     * rather than whichever one the API happened to list first.
     */
    get staleFeeds(): Feed[] {
        return (this.feeds ?? [])
            .filter((feed) => this.freshness(feed).severity === 'stale')
            .sort((a, b) => (this.freshness(b).ratio ?? 0) - (this.freshness(a).ratio ?? 0));
    }

    ngOnInit(): void {
        this.loading = true;
        this.apiService.GetFeeds().subscribe({
            next: (data) => {
                this.loading = false;
                this.feeds = data;
                this.dataSource = new MatTableDataSource(this.feeds);
                this.dataSource.sort = this.sort!;
                this.dataSource.sortingDataAccessor = (feed, column) =>
                    column === 'freshness'
                        ? this.freshness(feed).ratio ?? -1
                        : (feed as unknown as Record<string, string | number>)[column];
                this.dataSource.paginator = this.paginator;
            },
            error: (error) => {
                this.loading = false;
                this.error = error;
            },
        });
    }
}
