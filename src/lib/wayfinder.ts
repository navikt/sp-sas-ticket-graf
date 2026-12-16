import { buildTickets, countStatuses, type Dependency, type Issue, type Status, type Ticket } from './tickets';

export interface WayfinderMap {
    number: number;
    title: string;
    url: string;
    state: 'OPEN' | 'CLOSED';
    closedAt: string | null;
    body: string;
}

export interface MapSections {
    destination: string | null;
    notes: string | null;
    decisions: string | null;
    fog: string | null;
    outOfScope: string | null;
}

export interface MapGraph {
    map: WayfinderMap;
    sections: MapSections;
    tickets: Ticket[];
    dependencies: Dependency[];
    phases: [];
    counts: Record<Status, number>;
    /** Åpne, ublokkerte og ikke tatt, i kartets rekkefølge. */
    frontier: string[];
}

export interface MapSummary {
    number: number;
    title: string;
    url: string;
    state: 'OPEN' | 'CLOSED';
    counts: Record<Status, number>;
}

const SECTION_NAMES: Record<keyof MapSections, string[]> = {
    destination: ['destination', 'destinasjon', 'mål'],
    notes: ['notes', 'notater'],
    decisions: ['decisions so far', 'beslutninger så langt', 'beslutninger'],
    fog: ['not yet specified', 'ikke spesifisert ennå', 'ikke spesifisert'],
    outOfScope: ['out of scope', 'utenfor scope'],
};

export function mapTitle(title: string): string {
    return title.replace(/^Kart:\s*/i, '');
}

export function parseMapSections(body: string): MapSections {
    const sections: MapSections = { destination: null, notes: null, decisions: null, fog: null, outOfScope: null };
    const parts = body.replace(/<!--[\s\S]*?-->/g, '').split(/^##\s+(.+?)\s*$/m);
    for (let index = 1; index < parts.length; index += 2) {
        const heading = parts[index].toLowerCase();
        const key = (Object.keys(SECTION_NAMES) as (keyof MapSections)[]).find((it) =>
            SECTION_NAMES[it].includes(heading),
        );
        const content = parts[index + 1]?.trim();
        if (key && content && !sections[key]) sections[key] = content;
    }
    return sections;
}

export function frontierOf(tickets: Ticket[]): string[] {
    return tickets.filter((it) => !it.external && it.status === 'klar').map((it) => it.id);
}

/** `children` er sub-issuene til kartet i kartets rekkefølge. Den bestemmer hvilken ticket som er neste. */
export function buildMapGraph(map: WayfinderMap, children: Issue[]): MapGraph {
    const { tickets, dependencies } = buildTickets(children, null);
    const own = tickets.filter((it) => !it.external);
    return {
        map,
        sections: parseMapSections(map.body),
        tickets: tickets.map((it) => ({ ...it, fase: null })),
        dependencies,
        phases: [],
        counts: countStatuses(own.map((it) => it.status)),
        frontier: frontierOf(tickets),
    };
}
