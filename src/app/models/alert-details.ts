import { Alert } from './gtfsalert';

export interface AlertActivePeriod {
    id: string;
    dataOrigin: string;
    startTime: string | null;
    endTime: string | null;
    lastUpdated: string;
}

export interface AlertEntityInfo {
    agencyId: string | null;
    agencyName: string | null;
    routeId: string | null;
    routeShortName: string | null;
    routeLongName: string | null;
    routeColor: string | null;
    routeTextColor: string | null;
    routeType: number | null;
    tripId: string | null;
    stopId: string | null;
    stopName: string | null;
    stopLatitude: number | null;
    stopLongitude: number | null;
    stopType: number | null;
}

export interface AlertHistoryEntry {
    internalId: number;
    alertId: string;
    dataOrigin: string;
    changedAt: string;
    changeType: string;
    field: string | null;
    oldValue: string | null;
    newValue: string | null;
    snapshot: string | null;
}

export interface AlertMapPoint {
    shapeId: string;
    latitude: number;
    longitude: number;
    sequence: number;
    routeColor: string | null;
    routeShortName: string | null;
}

export interface AlertDetails {
    alert: Alert | null;
    periods: AlertActivePeriod[];
    entities: AlertEntityInfo[];
    history: AlertHistoryEntry[];
    mapShapes: AlertMapPoint[];
}
