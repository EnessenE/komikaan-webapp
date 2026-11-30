import { ChangeDetectionStrategy, ChangeDetectorRef, Component, HostListener, NgZone, OnInit, OnDestroy  } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { Subscription } from 'rxjs';
import {
    canvas,
    circle,
    featureGroup,
    latLng,
    Layer,
    Map as LeafletMap,
    tileLayer,
    FeatureGroup,
    Renderer,
} from 'leaflet';
import { LeafletModule, LeafletControlLayersConfig } from '@bluehalo/ngx-leaflet';

import { ApiService } from '../../services/api.service';
import { TrainStationPerformance } from '../../models/train-station-performance';
import { LoadingComponent } from '../../comps/loading/loading.component';
import { ErrorComponent } from '../../comps/error/error.component';
import { gtfsTypeLabel } from '../../utils/gtfs-type.utils';

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-train-stations',
    standalone: true,
    imports: [CommonModule, LeafletModule, LoadingComponent, ErrorComponent],
    templateUrl: './train-stations.component.html',
    styleUrl: './train-stations.component.scss',
})
export class TrainStationsComponent implements OnInit, OnDestroy {
    loading = false;
    error: HttpErrorResponse | undefined;
    lastUpdated: Date | undefined;

    map: LeafletMap | undefined;
    stationMarkerLayer: FeatureGroup = featureGroup();
    // One shared canvas renderer: 1000+ SVG circle markers is slow, canvas is not.
    private readonly markerRenderer: Renderer = canvas({ padding: 0.5 });
    
    options = {
        zoom: 8,
        minZoom: 8,
        maxZoom: 16,
        center: latLng(52.1326, 5.2913),
        zoomControl: true,
        attributionControl: false,
    };

    private initialLat: number | undefined;
    private initialLon: number | undefined;
    private initialZoom: number | undefined;

    baseLayer = tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png');
    layers: Layer[] = [this.baseLayer, this.stationMarkerLayer];
    layersControl: LeafletControlLayersConfig = {
        baseLayers: {},
        overlays: {
            'Train Stations': this.stationMarkerLayer,
        },
    };

    stationsList: TrainStationPerformance[] = [];

    private stationsSub: Subscription | undefined;
    private loadTimeout: ReturnType<typeof setTimeout> | undefined;
    private loadSeq = 0;

    constructor(
        private readonly apiService: ApiService,
        private readonly titleService: Title,
        private readonly route: ActivatedRoute,
        private readonly location: Location,
        private readonly zone: NgZone,
        private readonly cdr: ChangeDetectorRef,
    ) {
        this.titleService.setTitle('Train Stations Map · On-Time Performance');
    }

    ngOnInit(): void {
        const p = this.route.snapshot.queryParamMap;
        const lat = parseFloat(p.get('lat') ?? '');
        const lon = parseFloat(p.get('lon') ?? '');
        const zoom = parseInt(p.get('zoom') ?? '', 10);
        if (isFinite(lat) && isFinite(lon)) {
            this.initialLat = lat;
            this.initialLon = lon;
            this.options = { ...this.options, center: latLng(lat, lon) };
        }
        if (isFinite(zoom) && zoom >= 8) {
            this.initialZoom = zoom;
            this.options = { ...this.options, zoom };
        }
    }

    ngOnDestroy(): void {
        this.stationsSub?.unsubscribe();
        if (this.loadTimeout) {
            clearTimeout(this.loadTimeout);
        }
    }

    onMapReady(map: LeafletMap): void {
        this.map = map;
        this.refreshMapSize();
        this.scheduleViewportLoad(0);
        // Leaflet's own event system is not zone-patched: without this, viewport loads
        // triggered by pan/zoom run outside Angular and the view never updates
        // (stuck "Loading..." overlay).
        map.on('move', () => this.zone.run(() => {
            // Follow the area while panning: longer debounce so it doesn't fire
            // constantly mid-drag, moveend below does the final load.
            this.scheduleViewportLoad(400);
        }));
        map.on('moveend', () => this.zone.run(() => {
            this.updateUrl();
            this.scheduleViewportLoad(220);
        }));
        map.on('zoomend', () => this.zone.run(() => {
            this.updateUrl();
            this.displayStations();
            this.scheduleViewportLoad(220);
        }));
    }

    @HostListener('window:resize')
    onWindowResize(): void {
        this.refreshMapSize();
    }

    private scheduleViewportLoad(delayMs: number): void {
        if (!this.map) return;

        if (this.loadTimeout) {
            clearTimeout(this.loadTimeout);
        }

        this.loadTimeout = setTimeout(() => this.loadStationsForViewport(), delayMs);
    }

    private loadStationsForViewport(): void {
        if (!this.map) return;

        const bounds = this.map.getBounds();
        const zoom = this.map.getZoom();
        const limit = zoom <= 5 ? 2200 : zoom <= 7 ? 1500 : zoom <= 9 ? 1000 : 700;

        this.loading = true;
        this.stationsSub?.unsubscribe();
        const seq = ++this.loadSeq;
        this.stationsSub = this.apiService.GetTrainStationPerformance(
            bounds.getSouth(),
            bounds.getNorth(),
            bounds.getWest(),
            bounds.getEast(),
            limit,
        ).subscribe({
            next: (stations) => {
                if (seq !== this.loadSeq) return; // superseded by a newer viewport load
                this.stationsList = stations ?? [];
                this.displayStations();
                this.loading = false;
                this.lastUpdated = new Date();
                this.cdr.detectChanges();
            },
            error: (err) => {
                if (seq !== this.loadSeq) return;
                this.error = err;
                this.loading = false;
                this.cdr.detectChanges();
            },
        });
    }

    private displayStations(): void {
        if (!this.map) return;

        this.stationMarkerLayer.clearLayers();
        const radius = this.getMarkerRadius(this.map.getZoom());

        for (const stationData of this.stationsList) {
            if (!isFinite(stationData.latitude) || !isFinite(stationData.longitude)) continue;
            const stationLatLng = latLng(stationData.latitude, stationData.longitude);
            
            // Traffic-light palette; grey = no live data
            const color = this.getPerformanceColor(stationData.onTimePercentage, stationData.totalTripsCount > 0);

            const marker = circle(stationLatLng, {
                radius,
                color,
                fillColor: color,
                fillOpacity: 0.75,
                weight: 1.5,
                renderer: this.markerRenderer,
            });

            const onTimeLabel = stationData.totalTripsCount > 0
                ? `On-time ${stationData.onTimePercentage.toFixed(1)}%`
                : 'No live data';
            const onTimeColor = this.getPerformanceColor(stationData.onTimePercentage, stationData.totalTripsCount > 0);
            const stopUrl = `/stops/${encodeURIComponent(stationData.primaryStopId)}/${stationData.stopType}`;
            const performanceText = `
                <strong>${stationData.stopName}</strong><br/>
                <small class="text-muted">Type ${stationData.stopType}</small><br/>
                <div class="mt-2">
                    <div class="mb-2">
                        <span class="badge" style="background-color:${onTimeColor};color:#fff">${onTimeLabel}</span>
                    </div>
                    <div class="mb-2 small text-muted">
                        Delayed: <strong>${stationData.delayCount}</strong>
                        &middot; Canceled: <strong>${stationData.cancellationCount}</strong>
                        &middot; Total: <strong>${stationData.totalTripsCount}</strong>
                    </div>
                    <a href="${stopUrl}" style="display:inline-block;margin-top:8px;padding:4px 10px;background:#0d6efd;color:#fff;border-radius:4px;text-decoration:none;font-size:0.85rem">View Departures</a>
                </div>
            `;
            marker.bindPopup(performanceText);
            
            this.stationMarkerLayer.addLayer(marker);
        }
    }

    private updateUrl(): void {
        if (!this.map) return;
        const c = this.map.getCenter();
        const z = this.map.getZoom();
        const url = this.location.prepareExternalUrl(
            `/train-stations?lat=${c.lat.toFixed(5)}&lon=${c.lng.toFixed(5)}&zoom=${z}`,
        );
        this.location.replaceState(url);
    }

    private refreshMapSize(): void {
        if (!this.map) {
            return;
        }

        this.map.invalidateSize();
        setTimeout(() => this.map?.invalidateSize(), 0);
        setTimeout(() => this.map?.invalidateSize(), 200);
    }

    private getMarkerRadius(zoom: number): number {
        if (zoom <= 5) return 3200;
        if (zoom <= 6) return 2400;
        if (zoom <= 7) return 1600;
        if (zoom <= 8) return 1000;
        if (zoom <= 9) return 700;
        if (zoom <= 10) return 420;
        if (zoom <= 12) return 250;
        return 150;
    }

    getPerformanceColor(percentage: number, hasData: boolean): string {
        if (!hasData) return '#9ca3af';      // grey — no live data
        if (percentage >= 90) return '#16a34a'; // green — great
        if (percentage >= 80) return '#65a30d'; // lime — good
        if (percentage >= 60) return '#f59e0b'; // amber — warning
        return '#dc2626';                       // red — poor
    }

    getStopTypeLabel(stopType: number | string): string {
        return gtfsTypeLabel(stopType);
    }
}
