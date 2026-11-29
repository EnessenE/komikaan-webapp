import { StopType } from './gtfsstop';
import { GTFSStopTime } from './gtfsstop-time';

export interface GTFSSearchStop {
    id: string;
    code: string;
    name: string;
    description: string;

    adjustedCoordinates: SimpleCoordinate[];

    mergedStops: number;
    lastUpdated: Date;

    zone: string;
    locationType: string;
    parentStation: string;
    platformCode: string;
    dataOrigin: string;
    stopType: StopType;

    /** Municipality/city derived from the coordinates (NL gemeente or worldwide GADM level 2). */
    place: string | null;

    /** Province/region of the place (NL provincie or GADM level 1). */
    province: string | null;

    /** ISO 3166-1 alpha-3 country code, for rendering a flag emoji. */
    country: string | null;

    departures: GTFSStopTime[];
}

export interface SimpleCoordinate{
    longitude: number;
    latitude: number;
}