import { Routes } from '@angular/router';
import { MainComponent } from './pages/main/main.component';
import { DeparturesComponent } from './pages/departures/departures.component';
import { TripComponent } from './pages/trip/trip.component';
import { FeedsComponent } from './pages/feeds/feeds.component';
import { NotFoundComponent } from './pages/not-found/not-found.component';
import { FeedDetailsComponent } from './pages/feed-details/feed-details.component';
import { AgenciesComponent } from './pages/agencies/agencies.component';
import { CoverageComponent } from './pages/coverage/coverage.component';
import { FeedAlertsComponent } from './app/pages/feed-alerts/feed-alerts.component';
import { AlertDetailComponent } from './pages/alert-detail/alert-detail.component';
import { RouteDetailsComponent } from './pages/route-details/route-details.component';
import { RouteTimetableComponent } from './pages/route-timetable/route-timetable.component';
import { MapComponent } from './pages/map/map.component';
import { TrainStationsComponent } from './pages/train-stations/train-stations.component';
import { DelaysComponent } from './pages/delays/delays.component';
import { DelaysAlertsComponent } from './pages/delays/delays-alerts.component';
import { DelaysStationsComponent } from './pages/delays/delays-stations.component';
import { MorealphaComponent } from './app/pages/morealpha/morealpha.component';
import { AdminComponent } from './pages/admin/admin.component';

export const routes: Routes = [
    {
        path: 'stops/:id/:type',
        component: DeparturesComponent,
    },
    {
        path: 'stops/exact/:dataOrigin/:id',
        component: DeparturesComponent,
    },
    {
        path: 'trip/:id',
        component: TripComponent,
    },
    {
        path: 'routes/:dataOrigin/:id',
        component: RouteDetailsComponent,
    },
    {
        path: 'routes/:dataOrigin/:id/timetable',
        component: RouteTimetableComponent,
    },
    {
        path: 'feed/:id',
        component: FeedDetailsComponent,
    },
    {
        path: 'agencies/:id',
        component: AgenciesComponent,
    },
    {
        path: 'alerts/:feedId/:alertId',
        component: AlertDetailComponent,
    },
    {
        path: 'alerts/:id',
        component: FeedAlertsComponent,
    },
    {
        path: 'feeds',
        component: FeedsComponent,
    },
    {
        path: 'coverage',
        component: CoverageComponent,
    },
    {
        path: 'map',
        component: MapComponent,
    },
    {
        path: 'train-stations',
        component: TrainStationsComponent,
    },
    {
        path: 'delays',
        component: DelaysComponent,
    },
    {
        path: 'delays/alerts',
        component: DelaysAlertsComponent,
    },
    {
        path: 'delays/stations',
        component: DelaysStationsComponent,
    },
    {
        path: 'admin',
        component: AdminComponent,
    },
    {
        path: 'morealpha',
        component: MorealphaComponent,
    },
    {
        path: '',
        component: MainComponent,
    },
    {
        path: '**',
        component: NotFoundComponent,
    },
];
