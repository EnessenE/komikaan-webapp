import { ChangeDetectionStrategy, Component, OnInit, OnDestroy  } from '@angular/core';
import { CommonModule } from '@angular/common'; // Import CommonModule for pipes/directives
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, Subscription, of } from 'rxjs';
import { debounceTime, distinctUntilChanged, switchMap, catchError } from 'rxjs/operators';

// Leaflet
import {
  circle,
  featureGroup,
  icon,
  latLng,
  marker,
  tileLayer,
  FeatureGroup,
  Icon,
  LatLngBounds,
  Layer,
  Map,
  Popup,
  LeafletMouseEvent
} from 'leaflet';
import { LeafletModule, LeafletControlLayersConfig } from '@bluehalo/ngx-leaflet';
import { NgbAccordionModule, NgbTooltipModule } from '@ng-bootstrap/ng-bootstrap';

// Project Imports
import { ApiService } from '../../services/api.service';
import { ErrorComponent } from '../../comps/error/error.component';
import { GTFSStop } from '../../models/gtfsstop';
import { GTFSSearchStop } from '../../models/gtfssearchstop';
import { NearbyData } from '../../models/nearby-data';
import { Title } from '@angular/platform-browser';
import { flagEmoji, placeLabel } from '../../utils/place.utils';

export interface StopTypeInfo {
  icon: string;      // bootstrap-icons class (bi-...) or emoji
  label: string;
  cssClass: string;
}

export interface NamePart {
  text: string;
  match: boolean;
}

@Component({
    changeDetection: ChangeDetectionStrategy.Default,
  selector: 'app-main',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    LeafletModule,
    NgbTooltipModule,
    NgbAccordionModule,
    ErrorComponent
  ],
  templateUrl: './main.component.html',
  styleUrls: ['./main.component.scss'],
})
export class MainComponent implements OnInit, OnDestroy {
  // State
  originStop: GTFSStop | undefined;
  foundStops: GTFSSearchStop[] | undefined;
  loading = false;
  gettingLocation = false;
  error: HttpErrorResponse | undefined;
  location: { lat: number; lng: number } | undefined;

  // Search UI state
  searchText = '';          // last submitted query (for highlighting / empty states)
  hasSearched = false;
  selectedIndex = -1;       // keyboard-highlighted result
  readonly initialVisibleCount = 12;
  showAll = false;          // show the full result list instead of the first page

  get visibleStops(): GTFSSearchStop[] {
    if (!this.foundStops) return [];
    return this.showAll ? this.foundStops : this.foundStops.slice(0, this.initialVisibleCount);
  }

  // Search
  private searchInputSubject = new Subject<string>();
  private searchSubscription!: Subscription;

  // Map Configuration
  map!: Map;
  markerLayers: FeatureGroup = featureGroup();
  mapFitToBounds!: LatLngBounds;

  layersControl: LeafletControlLayersConfig = {
    baseLayers: {},
    overlays: {},
  };

  options = {
    zoom: 13,
    center: latLng(52.0907, 5.1214), // Utrecht Center
    zoomControl: false // We can add this manually for better positioning if needed
  };

  baseLayer = tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors'
  });

  layers: Layer[] = [this.baseLayer, this.markerLayers];

  constructor(private apiService: ApiService, private titleService: Title, private router: Router) {}

  ngOnInit(): void {
    this.titleService.setTitle("komikaan.nl - Search")
    // Search Debounce Logic — switchMap cancels stale in-flight requests so
    // results always match the latest input, no matter how fast responses return
    this.searchSubscription = this.searchInputSubject
      .pipe(
        debounceTime(250),
        distinctUntilChanged(),
        switchMap((text) => {
          const query = text.trim();
          this.searchText = query;
          this.hasSearched = true;
          this.selectedIndex = -1;
          this.showAll = false;
          if (!query) {
            this.loading = false;
            return of([] as GTFSSearchStop[]);
          }
          this.loading = true;
          return this.apiService.GetStops(query).pipe(
            catchError((err) => {
              this.handleError(err);
              return of([] as GTFSSearchStop[]);
            })
          );
        })
      )
      .subscribe((data) => {
        this.loading = false;
        this.foundStops = data;
        this.updateMapMarkers(data, []); // Clear vehicles on manual search
      });

    // Fix map rendering issues on init
    setTimeout(() => this.invalidateMap(), 100);
  }

  ngOnDestroy(): void {
    if (this.searchSubscription) {
      this.searchSubscription.unsubscribe();
    }
  }

  // --- Map Events ---

  onMapReady(map: Map): void {
    this.map = map;
    this.invalidateMap();
  }

  invalidateMap(): void {
    this.map?.invalidateSize();
  }

  onResize(): void {
    this.invalidateMap();
  }

  // --- Search Logic ---

  onSearchInputChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.searchInputSubject.next(input.value);
  }

  onSearchKeydown(event: KeyboardEvent, input: HTMLInputElement): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.clearSearch(input);
      return;
    }
    const stops = this.visibleStops;
    if (stops.length === 0) return;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.selectedIndex = Math.min(this.selectedIndex + 1, stops.length - 1);
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.selectedIndex = Math.max(this.selectedIndex - 1, -1);
        break;
      case 'Enter': {
        event.preventDefault();
        const idx = this.selectedIndex >= 0 ? this.selectedIndex : 0;
        const stop = stops[idx];
        if (stop) this.router.navigate(['/stops', stop.id, stop.stopType]);
        break;
      }
    }
  }

  clearSearch(input: HTMLInputElement): void {
    input.value = '';
    this.searchInputSubject.next('');
  }

  /** Split a result name into parts so the matched query text can be highlighted. */
  highlightParts(name: string): NamePart[] {
    const q = this.searchText.toLowerCase();
    if (!q) return [{ text: name, match: false }];
    const lower = name.toLowerCase();
    const parts: NamePart[] = [];
    let i = 0;
    while (i < name.length) {
      const idx = lower.indexOf(q, i);
      if (idx === -1) {
        parts.push({ text: name.slice(i), match: false });
        break;
      }
      if (idx > i) parts.push({ text: name.slice(i, idx), match: false });
      parts.push({ text: name.slice(idx, idx + q.length), match: true });
      i = idx + q.length;
    }
    return parts;
  }

  flagOf(country: string | null | undefined): string {
    return flagEmoji(country);
  }

  placeText(place: string | null | undefined, province: string | null | undefined): string {
    return placeLabel(place, province);
  }

  /** Map an ExtendedRouteType name (e.g. "RailwayService") to an icon + label + badge class. */
  typeInfo(stopType: string | number): StopTypeInfo {
    const t = String(stopType);
    if (/rail|train/i.test(t))   return { icon: 'bi-train-front',        label: 'Train', cssClass: 'badge-train' };
    if (/metro|underground|urbanrailway/i.test(t)) return { icon: 'bi-train-lightrail-front', label: 'Metro', cssClass: 'badge-metro' };
    if (/tram/i.test(t))          return { icon: '🚊', label: 'Tram',  cssClass: 'badge-tram' };
    if (/bus/i.test(t))           return { icon: 'bi-bus-front',          label: 'Bus',   cssClass: 'badge-bus' };
    if (/coach/i.test(t))         return { icon: '🚌', label: 'Coach', cssClass: 'badge-coach' };
    if (/ferry/i.test(t))         return { icon: '⛴️', label: 'Ferry', cssClass: 'badge-ferry' };
    return { icon: '🚏', label: t || 'Stop', cssClass: 'badge-other' };
  }

  // --- Geolocation Logic ---

  getNearbyStops(): void {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by this browser.');
      return;
    }

    this.gettingLocation = true;

    navigator.geolocation.getCurrentPosition(
      (position) => {
        this.gettingLocation = false;
        this.location = {
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        };
        this.fetchNearbyData(this.location);
      },
      (err) => {
        this.gettingLocation = false;
        console.error(err);
        // Optional: Set a user-friendly error message here
      }
    );
  }

  private fetchNearbyData(location: { lat: number; lng: number }): void {
    this.loading = true;
    this.apiService.NearbyStops(location).subscribe({
      next: (data) => {
        this.loading = false;
        this.foundStops = data.stops;
        this.updateMapMarkers(data.stops, data.vehicles);
      },
      error: (err) => this.handleError(err),
    });
  }

  // --- Map Marker Logic ---

  /**
   * Centralized method to clear old markers and add new ones (stops and vehicles)
   */
  private updateMapMarkers(stops: GTFSSearchStop[], vehicles: any[] = []): void {
    this.markerLayers.clearLayers();

    // 1. Add Stops
    stops.forEach((stop) => {
      (stop.adjustedCoordinates ?? []).forEach((coord) => {
        if (coord.latitude == null || coord.longitude == null) return;
        const stopCircle = circle([coord.latitude, coord.longitude], {
          radius: 80,
          color: '#3b82f6', // Modern blue
          fillColor: '#3b82f6',
          fillOpacity: 0.2
        });

        const popupContent = `<div class="map-popup">
            <strong>${stop.name}</strong><br>
          <a href="/stops/${encodeURIComponent(stop.id)}/${encodeURIComponent(stop.stopType)}" class="btn-link">View Departures</a>
        </div>`;

        stopCircle.bindPopup(popupContent);
        this.markerLayers.addLayer(stopCircle);
      });
    });

    // 2. Add Vehicles (if any)
    vehicles.forEach((vehicle) => {
      const vehicleCircle = circle([vehicle.latitude, vehicle.longitude], {
        radius: 50,
        color: '#10b981', // Emerald green
        fillColor: '#10b981',
        fillOpacity: 0.4
      });

      let popupText = `<strong>Vehicle: ${vehicle.id}</strong><br>Seen: ${vehicle.measurementTime}<br>`;
      popupText += vehicle.tripId
        ? `<a href="/trip/${encodeURIComponent(vehicle.tripId)}">View Trip ${vehicle.tripId}</a>`
        : `<span>No trip configured</span>`;

      vehicleCircle.bindPopup(popupText);
      this.markerLayers.addLayer(vehicleCircle);
    });

    // 3. Add Current Location Marker
    if (this.location) {
      const locMarker = marker([this.location.lat, this.location.lng], {
        icon: icon({
          ...Icon.Default.prototype.options,
          iconUrl: 'assets/marker-icon.png',
          iconRetinaUrl: 'assets/marker-icon-2x.png',
          shadowUrl: 'assets/marker-shadow.png',
        }),
      });
      locMarker.bindPopup('You are near here according to your device location.');
      this.markerLayers.addLayer(locMarker);
    }

    // 4. Fit Bounds
    if (this.markerLayers.getLayers().length > 0) {
      setTimeout(() => {
        this.map.fitBounds(this.markerLayers.getBounds(), { padding: [50, 50] });
      }, 100);
    }
  }

  private handleError(error: HttpErrorResponse): void {
    this.loading = false;
    this.error = error;
    console.error(error);
  }
}
