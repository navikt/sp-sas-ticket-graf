import ELK, { type ElkExtendedEdge, type ElkNode } from 'elkjs/lib/elk.bundled.js';

import type { Ticket, TicketGraphData } from './tickets';

export const TICKET_WIDTH = 272;
export const TICKET_HEIGHT = 128;

export interface PositionedTicket {
    ticket: Ticket;
    x: number;
    y: number;
    parent: string | null;
}

export interface PositionedFase {
    id: string;
    fase: string;
    x: number;
    y: number;
    width: number;
    height: number;
}

export interface GraphLayout {
    fases: PositionedFase[];
    tickets: PositionedTicket[];
    width: number;
    height: number;
}

const elk = new ELK();

export function faseGroupId(fase: string): string {
    return `fase:${fase}`;
}

// Tickets uten fase legges i en usynlig gruppe, slik at rutenettet deres ikke deler lag med fasene.
const UTEN_FASE_ID = 'uten-fase';

// ELK legger tickets uten avhengigheter i samme lag, og en fase med mange slike blir en lang kolonne.
// Det samme gjelder tickets uten fase (fase = null).
// Usynlige kanter mellom dem gir rader i et rutenett. Kantene brukes bare til layouten og tegnes ikke.
function gridEdges(graph: TicketGraphData, fase: string | null): ElkExtendedEdge[] {
    const connected = new Set(graph.dependencies.flatMap((it) => [it.blocker, it.blocked]));
    const isolated = graph.tickets.filter((it) => (it.fase ?? null) === fase && !connected.has(it.id));
    const columns = Math.ceil(Math.sqrt(isolated.length));
    return isolated.flatMap((ticket, index) => {
        const next = isolated[index + 1];
        if (!next || (index + 1) % columns === 0) return [];
        return [{ id: `grid:${ticket.id}->${next.id}`, sources: [ticket.id], targets: [next.id] }];
    });
}

// Faser uten avhengigheter til andre faser, og med høyere nummer enn alle faser som har det, kalles løse faser.
// ELK ville stablet dem i første kolonne. I stedet legges de i et eget rutenett, slik som tickets uten avhengigheter.
function looseFases(graph: TicketGraphData): string[] {
    const faseOf = new Map(graph.tickets.map((it) => [it.id, it.fase ?? null]));
    const connected = new Set<string>();
    for (const { blocker, blocked } of graph.dependencies) {
        const [a, b] = [faseOf.get(blocker) ?? null, faseOf.get(blocked) ?? null];
        if (a === b) continue;
        if (a) connected.add(a);
        if (b) connected.add(b);
    }
    const fases = graph.phases.map((it) => it.key);
    const lastConnected = fases.findLastIndex((it) => connected.has(it));
    return fases.slice(lastConnected + 1);
}

const ROOT_PADDING = 12;
const FASE_SPACING = 72;

function layoutOptions(): Record<string, string> {
    return {
        'elk.algorithm': 'layered',
        'elk.direction': 'RIGHT',
        'elk.hierarchyHandling': 'INCLUDE_CHILDREN',
        'elk.edgeRouting': 'ORTHOGONAL',
        'elk.layered.spacing.nodeNodeBetweenLayers': '72',
        'elk.spacing.nodeNode': '28',
        'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
        'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
        // Faser i samme kolonne legges i nummerrekkefølge ovenfra og ned. Avhengighetene bestemmer fortsatt kolonnene.
        'elk.layered.crossingMinimization.forceNodeModelOrder': 'true',
    };
}

async function layoutElk(
    graph: TicketGraphData,
    fases: string[],
    withUtenFase: boolean,
    orderEdges: ElkExtendedEdge[] = [],
): Promise<ElkNode> {
    const included = new Set(
        graph.tickets.filter((it) => (it.fase ? fases.includes(it.fase) : withUtenFase)).map((it) => it.id),
    );
    const ticketNode = (ticket: Ticket): ElkNode => ({
        id: ticket.id,
        width: TICKET_WIDTH,
        height: TICKET_HEIGHT,
    });

    return elk.layout({
        id: 'root',
        layoutOptions: layoutOptions(),
        children: [
            ...fases.map((fase): ElkNode => ({
                id: faseGroupId(fase),
                layoutOptions: { 'elk.padding': '[top=48,left=24,bottom=24,right=24]' },
                children: graph.tickets.filter((it) => it.fase === fase).map(ticketNode),
            })),
            ...(withUtenFase && graph.tickets.some((it) => !it.fase)
                ? [
                      {
                          id: UTEN_FASE_ID,
                          layoutOptions: { 'elk.padding': '[top=0,left=0,bottom=0,right=0]' },
                          children: graph.tickets.filter((it) => !it.fase).map(ticketNode),
                      },
                  ]
                : []),
        ],
        edges: [
            ...graph.dependencies
                .filter((it) => included.has(it.blocker) && included.has(it.blocked))
                .map((it) => ({ id: it.id, sources: [it.blocker], targets: [it.blocked] })),
            ...[...fases, ...(withUtenFase ? [null] : [])].flatMap((fase) => gridEdges(graph, fase)),
            ...orderEdges,
        ],
    });
}

function isAfter(later: Box, earlier: Box): boolean {
    return later.x >= earlier.x + earlier.width || later.y >= earlier.y + earlier.height;
}

// ELK kan legge en senere fase til venstre for og over en tidligere når fasene ikke avhenger av hverandre.
// Da legges det inn en usynlig kant mellom akkurat de to fasene, og layouten kjøres på nytt til ingen fase havner foran en tidligere.
async function layoutInOrder(graph: TicketGraphData, fases: string[]): Promise<ElkNode> {
    const orderEdges: ElkExtendedEdge[] = [];
    for (;;) {
        const result = await layoutElk(graph, fases, true, orderEdges);
        const boxes = new Map(
            (result.children ?? []).map((it) => [
                it.id,
                { x: it.x ?? 0, y: it.y ?? 0, width: it.width ?? 0, height: it.height ?? 0 },
            ]),
        );
        const misplaced = fases.flatMap((later, index) =>
            fases
                .slice(0, index)
                .filter((earlier) => !isAfter(boxes.get(faseGroupId(later))!, boxes.get(faseGroupId(earlier))!))
                .map((earlier) => ({
                    id: `fase-rekkefølge:${earlier}->${later}`,
                    sources: [faseGroupId(earlier)],
                    targets: [faseGroupId(later)],
                })),
        );
        if (misplaced.length === 0) return result;
        orderEdges.push(...misplaced);
    }
}

interface Box {
    x: number;
    y: number;
    width: number;
    height: number;
}

// Pakker de løse fasene i rader i nummerrekkefølge, så en senere fase ligger til høyre for eller under en tidligere.
function packRows(sizes: { width: number; height: number }[], columns: number): Box[] {
    const boxes: Box[] = [];
    let y = 0;
    for (let row = 0; row * columns < sizes.length; row++) {
        const items = sizes.slice(row * columns, (row + 1) * columns);
        let x = 0;
        for (const it of items) {
            boxes.push({ x, y, ...it });
            x += it.width + FASE_SPACING;
        }
        y += Math.max(...items.map((it) => it.height)) + FASE_SPACING;
    }
    return boxes;
}

// Grafen vises på en bred skjerm. Velger plasseringen som lar grafen zoomes mest inn når den tilpasses en 16:9-flate.
function fitScore(width: number, height: number): number {
    return Math.max(width / 16, height / 9);
}

export async function layoutGraph(graph: TicketGraphData): Promise<GraphLayout> {
    const loose = new Set(looseFases(graph));
    const mainFases = graph.phases.map((it) => it.key).filter((it) => !loose.has(it));
    const hasMain = mainFases.length > 0 || graph.tickets.some((it) => !it.fase);
    const result = hasMain ? await layoutInOrder(graph, mainFases) : { id: 'root', children: [] };
    const byId = new Map(graph.tickets.map((it) => [it.id, it]));
    const positionedFases: PositionedFase[] = [];
    const positionedTickets: PositionedTicket[] = [];

    for (const child of result.children ?? []) {
        if (child.id === UTEN_FASE_ID) {
            for (const grandchild of child.children ?? []) {
                positionedTickets.push({
                    ticket: byId.get(grandchild.id)!,
                    x: (child.x ?? 0) + (grandchild.x ?? 0),
                    y: (child.y ?? 0) + (grandchild.y ?? 0),
                    parent: null,
                });
            }
            continue;
        }
        positionedFases.push({
            id: child.id,
            fase: child.id.slice('fase:'.length),
            x: child.x ?? 0,
            y: child.y ?? 0,
            width: child.width ?? 0,
            height: child.height ?? 0,
        });
        for (const grandchild of child.children ?? []) {
            positionedTickets.push({
                ticket: byId.get(grandchild.id)!,
                x: grandchild.x ?? 0,
                y: grandchild.y ?? 0,
                parent: child.id,
            });
        }
    }

    let width = hasMain ? (result.width ?? 0) : 0;
    let height = hasMain ? (result.height ?? 0) : 0;

    if (loose.size > 0) {
        const looseLayouts = await Promise.all(
            [...loose].map(async (fase) => (await layoutElk(graph, [fase], false)).children![0]),
        );
        const sizes = looseLayouts.map((it) => ({ width: it.width ?? 0, height: it.height ?? 0 }));
        const anchors = hasMain
            ? [
                  { x: width - ROOT_PADDING + FASE_SPACING, y: ROOT_PADDING },
                  { x: ROOT_PADDING, y: height - ROOT_PADDING + FASE_SPACING },
              ]
            : [{ x: ROOT_PADDING, y: ROOT_PADDING }];

        const candidates = anchors.flatMap((anchor) =>
            sizes.map((_, index) => {
                const boxes = packRows(sizes, index + 1).map((it) => ({
                    ...it,
                    x: it.x + anchor.x,
                    y: it.y + anchor.y,
                }));
                const w = Math.max(width, ...boxes.map((it) => it.x + it.width + ROOT_PADDING));
                const h = Math.max(height, ...boxes.map((it) => it.y + it.height + ROOT_PADDING));
                return { boxes, width: w, height: h };
            }),
        );
        const best = candidates.reduce((a, b) => (fitScore(b.width, b.height) < fitScore(a.width, a.height) ? b : a));

        looseLayouts.forEach((child, index) => {
            const box = best.boxes[index];
            positionedFases.push({ id: child.id, fase: child.id.slice('fase:'.length), ...box });
            for (const grandchild of child.children ?? []) {
                positionedTickets.push({
                    ticket: byId.get(grandchild.id)!,
                    x: grandchild.x ?? 0,
                    y: grandchild.y ?? 0,
                    parent: child.id,
                });
            }
        });
        width = best.width;
        height = best.height;
    }

    return {
        fases: positionedFases,
        tickets: positionedTickets,
        width,
        height,
    };
}
