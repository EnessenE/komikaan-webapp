export interface GTFSStopTime {
    tripId: string;

    plannedArrivalTime?: Date | null;
    plannedDepartureTime?: Date | null;
    actualArrivalTime: Date;
    actualDepartureTime: Date;
    realTime: boolean;

    stopHeadsign: string;
    headsign: string;
    shortname: string;
    routeShortName: string;
    routeLongName: string;
    dataOrigin: string;
    
    operator: string;
    tripScheduleRelationship?: string | null;
    stopScheduleRelationship?: string | null;

    plannedPlatform: string;
    actualPlatform: string;

    routeUrl: string;
    routeType: string;
    routeDesc: string;
    routeColor: string;
    routeTextColor: string;

    canceled: boolean;

    startsBefore: boolean;
    startsFrom: string;
    endsAt: string;
}
