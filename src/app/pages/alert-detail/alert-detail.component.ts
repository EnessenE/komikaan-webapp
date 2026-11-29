import { ChangeDetectionStrategy, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import {
    canvas,
    circle,
    featureGroup,
    latLng,
    latLngBounds,
    Map as LeafletMap,
    polyline,
    tileLayer,
} from 'leaflet';
import { LeafletModule } from '@bluehalo/ngx-leaflet';

import { ApiService } from '../../services/api.service';
import { AlertDetails, AlertEntityInfo, AlertHistoryEntry } from '../../models/alert-details';
import { LoadingComponent } from '../../comps/loading/loading.component';
import { ErrorComponent } from '../../comps/error/error.component';
import { gtfsTypeLabel } from '../../utils/gtfs-type.utils';
import {
    effectClass,
    effectLabel,
    formatAlertTime,
    relativeHint,
    severityClass,
    severityLabel,
} from '../delays/delays-utils';

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
    selector: 'app-alert-detail',
    standalone: true,
    imports: [CommonModule, RouterLink, LeafletModule, LoadingComponent, ErrorComponent],
    templateUrl: './alert-detail.component.html',
    styleUrl: './alert-detail.component.scss',
})
export class AlertDetailComponent implements OnInit, OnDestroy {
    loading = false;
    error: HttpErrorResponse | undefined;
    notFound = false;

    feedId = '';
    alertId = '';
    details: AlertDetails | undefined;

    map: LeafletMap | undefined;
    private readonly shapeLayer = featureGroup();
    private readonly stopLayer = featureGroup();
    private readonly alertRenderer = canvas({ padding: 0.5 });
    mapOptions = {
        zoom: 10,
        minZoom: 3,
        maxZoom: 16,
        center: latLng(52.1326, 5.2913),
        zoomControl: true,
        attributionControl: false,
    };
    mapLayers = [tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'), this.shapeLayer, this.stopLayer];

    private sub: Subscription | undefined;

    constructor(
        private readonly apiService: ApiService,
        private readonly titleService: Title,
        private readonly route: ActivatedRoute,
    ) {}

    ngOnInit(): void {
        this.feedId = this.route.snapshot.paramMap.get('feedId') ?? '';
        this.alertId = this.route.snapshot.paramMap.get('alertId') ?? '';
        this.titleService.setTitle(`Alert ${this.alertId} · ${this.feedId}`);
        this.load();
    }

    ngOnDestroy(): void {
        this.sub?.unsubscribe();
    }

    private load(): void {
        this.loading = true;
        this.error = undefined;
        this.notFound = false;
        this.sub = this.apiService.GetAlertDetails(this.feedId, this.alertId).subscribe({
            next: (details) => {
                if (!details.alert) {
                    this.notFound = true;
                }
                this.details = details;
                this.loading = false;
                if (details.alert?.headerText) {
                    this.titleService.setTitle(`${details.alert.headerText.slice(0, 60)} · ${this.feedId}`);
                }
            },
            error: (err) => {
                if (err?.status === 404) {
                    this.notFound = true;
                } else {
                    this.error = err;
                }
                this.loading = false;
            },
        });
    }

    onMapReady(map: LeafletMap): void {
        this.map = map;
        setTimeout(() => this.renderMap(), 0);
    }

    private renderMap(): void {
        if (!this.map || !this.details) return;
        this.shapeLayer.clearLayers();
        this.stopLayer.clearLayers();

        const bounds = latLngBounds([]);
        let hasBounds = false;

        // route shapes, grouped per shape, colored by the route's GTFS color
        const byShape = new Map<string, { points: [number, number][]; color: string; label: string }>();
        for (const p of this.details.mapShapes) {
            const g = byShape.get(p.shapeId) ?? { points: [], color: '#dc2626', label: '' };
            g.points.push([p.latitude, p.longitude]);
            if (p.routeColor?.trim()) g.color = `#${p.routeColor.trim()}`;
            if (p.routeShortName) g.label = p.routeShortName;
            byShape.set(p.shapeId, g);
        }
        for (const g of byShape.values()) {
            if (g.points.length < 2) continue;
            g.points.sort((a, b) => 0); // already ordered by sequence from SQL; keep stable
            const line = polyline(g.points as any, {
                color: g.color,
                weight: 4,
                opacity: 0.8,
                renderer: this.alertRenderer,
            });
            if (g.label) line.bindTooltip(g.label, { sticky: true });
            this.shapeLayer.addLayer(line);
            for (const pt of g.points) { bounds.extend(pt as any); hasBounds = true; }
        }

        // affected stops
        const seenStops = new Set<string>();
        for (const e of this.details.entities) {
            if (!e.stopId || seenStops.has(e.stopId)) continue;
            if (e.stopLatitude == null || e.stopLongitude == null) continue;
            seenStops.add(e.stopId);
            const marker = circle([e.stopLatitude, e.stopLongitude], {
                radius: 80,
                color: '#0d6efd',
                fillColor: '#0d6efd',
                fillOpacity: 0.7,
                weight: 1,
                renderer: this.alertRenderer,
            });
            const stopUrl = `/stops/exact/${encodeURIComponent(this.feedId)}/${encodeURIComponent(e.stopId)}`;
            marker.bindPopup(`<strong>${e.stopName ?? e.stopId}</strong><br/><a href="${stopUrl}">View departures</a>`);
            this.stopLayer.addLayer(marker);
            bounds.extend([e.stopLatitude, e.stopLongitude]);
            hasBounds = true;
        }

        if (hasBounds) {
            this.map.fitBounds(bounds.pad(0.15));
        }
    }

    get routes(): AlertEntityInfo[] {
        const seen = new Set<string>();
        return (this.details?.entities ?? []).filter((e) => {
            if (!e.routeId || seen.has(e.routeId)) return false;
            seen.add(e.routeId);
            return true;
        });
    }

    get stops(): AlertEntityInfo[] {
        const seen = new Set<string>();
        return (this.details?.entities ?? []).filter((e) => {
            if (!e.stopId || seen.has(e.stopId)) return false;
            seen.add(e.stopId);
            return true;
        });
    }

    get agencies(): AlertEntityInfo[] {
        const seen = new Set<string>();
        return (this.details?.entities ?? []).filter((e) => {
            if (!e.agencyId || seen.has(e.agencyId)) return false;
            seen.add(e.agencyId);
            return true;
        });
    }

    historyLabel(h: AlertHistoryEntry): string {
        switch (h.changeType) {
            case 'created': return 'Alert first seen';
            case 'deleted': return 'Alert removed';
            case 'period_added': return 'Active period added';
            case 'period_removed': return 'Active period removed';
            case 'period_updated': return `Period ${h.field ?? ''} changed`;
            default: return `${h.field ?? 'alert'} changed`;
        }
    }

    historyValue(h: AlertHistoryEntry): string {
        const oldV = h.oldValue && h.oldValue.length > 160 ? h.oldValue.slice(0, 160) + '…' : (h.oldValue ?? '—');
        const newV = h.newValue && h.newValue.length > 160 ? h.newValue.slice(0, 160) + '…' : (h.newValue ?? '—');
        if (h.changeType === 'created' || h.changeType === 'deleted') return '';
        return `${oldV} → ${newV}`;
    }

    // template helpers
    severityLabel = severityLabel;
    severityClass = severityClass;
    effectLabel = effectLabel;
    effectClass = effectClass;
    formatAlertTime = formatAlertTime;
    relativeHint = relativeHint;
    getStopTypeName = gtfsTypeLabel;
}
