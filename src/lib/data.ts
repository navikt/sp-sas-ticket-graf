import 'server-only';
import type { Avklaring } from './avklaringer';
import {
    fetchAvklaringer,
    fetchEpicIssues,
    fetchEpicSummary,
    fetchEpics,
    fetchMap,
    fetchMaps,
    type EpicSummary,
} from './github';
import { buildEpicGraph, type Epic, type EpicGraph } from './tickets';
import { transport } from './transport';
import type { MapGraph, MapSummary } from './wayfinder';

export { now } from './transport';

export async function loadEpics(): Promise<Epic[]> {
    return fetchEpics(transport());
}

export async function loadEpicGraph(epic: string): Promise<EpicGraph> {
    return buildEpicGraph(epic, await fetchEpicIssues(transport(), epic));
}

export async function loadEpicSummary(epic: string): Promise<EpicSummary> {
    return fetchEpicSummary(transport(), epic);
}

export async function loadAvklaringer(): Promise<Avklaring[]> {
    return fetchAvklaringer(transport());
}

export async function loadMaps(): Promise<MapSummary[]> {
    return fetchMaps(transport());
}

export async function loadMap(number: number): Promise<MapGraph | null> {
    return fetchMap(transport(), number);
}
