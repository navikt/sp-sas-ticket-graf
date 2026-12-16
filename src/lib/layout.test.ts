import { describe, expect, it } from 'vitest';

import avklare from '../../fixtures/epic-avklare-rettighetskategori.json';
import { fetchEpicIssues, type Transport } from './github';
import { layoutGraph, TICKET_HEIGHT, TICKET_WIDTH, type GraphLayout } from './layout';
import type { Phase } from './phases';
import { buildEpicGraph, countStatuses, type Dependency, type EpicGraph, type Ticket } from './tickets';

function ticket(number: number, fase: string): Ticket {
    return {
        id: `navikt/sp-sas-issues#${number}`,
        number,
        title: `Ticket ${number}`,
        url: `https://github.com/navikt/sp-sas-issues/issues/${number}`,
        status: 'klar',
        closedAt: null,
        fase,
        repos: [],
        assignees: [],
        external: false,
        avklaring: null,
        wayfinder: null,
        epic: 'eksempel',
    };
}

function phase(key: string, tickets: Ticket[]): Phase {
    return {
        key,
        name: null,
        description: null,
        inferred: false,
        ticketIds: tickets.filter((it) => it.fase === key).map((it) => it.id),
        gate: null,
        done: 0,
        total: 0,
        status: 'ikke startet',
        finishedAt: null,
    };
}

function dependency(blocker: Ticket, blocked: Ticket): Dependency {
    return { id: `${blocker.id}->${blocked.id}`, blocker: blocker.id, blocked: blocked.id };
}

function graphOf(tickets: Ticket[], dependencies: Dependency[]): EpicGraph {
    const keys = [...new Set(tickets.flatMap((it) => (it.fase ? [it.fase] : [])))];
    return {
        epic: 'eksempel',
        spec: null,
        tickets,
        dependencies,
        phases: keys.map((it) => phase(it, tickets)),
        counts: countStatuses(tickets.map((it) => it.status)),
    };
}

function absolutePositions(layout: GraphLayout): Map<string, { x: number; y: number }> {
    const fases = new Map(layout.fases.map((it) => [it.id, it]));
    return new Map(
        layout.tickets.map(({ ticket, x, y, parent }) => {
            const offset = parent ? fases.get(parent)! : { x: 0, y: 0 };
            return [ticket.id, { x: x + offset.x, y: y + offset.y }];
        }),
    );
}

function overlaps(a: { x: number; y: number }, b: { x: number; y: number }): boolean {
    return Math.abs(a.x - b.x) < TICKET_WIDTH && Math.abs(a.y - b.y) < TICKET_HEIGHT;
}

describe('layoutGraph', () => {
    const forrige = [1, 2].map((it) => ticket(it, '1'));
    const uavhengige = [10, 11, 12, 13, 14, 15, 16].map((it) => ticket(it, '2'));
    const koblet = [20, 21].map((it) => ticket(it, '2'));
    const neste = ticket(30, '3');
    const tickets = [...forrige, ...uavhengige, ...koblet, neste];
    const dependencies = [
        dependency(forrige[0], koblet[0]),
        dependency(forrige[1], koblet[1]),
        dependency(koblet[1], neste),
    ];

    it('fordeler uavhengige tickets i en fase over flere kolonner', async () => {
        const layout = await layoutGraph(graphOf(tickets, dependencies));
        const fase = layout.fases.find((it) => it.fase === '2')!;
        const columns = Map.groupBy(
            layout.tickets.filter((it) => it.parent === fase.id),
            (it) => Math.round(it.x),
        );

        expect(columns.size).toBe(3);
        expect(Math.max(...[...columns.values()].map((it) => it.length))).toBeLessThanOrEqual(5);
    });

    it('lar ingen tickets overlappe og holder avhengigheter fra venstre mot høyre', async () => {
        const layout = await layoutGraph(graphOf(tickets, dependencies));
        const positions = absolutePositions(layout);
        const all = [...positions.values()];

        for (let i = 0; i < all.length; i++) {
            for (let j = i + 1; j < all.length; j++) expect(overlaps(all[i], all[j])).toBe(false);
        }
        for (const it of dependencies) {
            expect(positions.get(it.blocker)!.x).toBeLessThan(positions.get(it.blocked)!.x);
        }
    });

    it('lar ingen faser overlappe', async () => {
        const { fases } = await layoutGraph(graphOf(tickets, dependencies));
        for (let i = 0; i < fases.length; i++) {
            for (let j = i + 1; j < fases.length; j++) {
                const [a, b] = [fases[i], fases[j]];
                const separate =
                    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;
                expect(separate).toBe(true);
            }
        }
    });

    it('legger senere faser under eller til høyre for tidligere faser', async () => {
        const transport: Transport = async <T>() => avklare as T;
        const graph = buildEpicGraph(
            'avklare-rettighetskategori',
            await fetchEpicIssues(transport, 'avklare-rettighetskategori'),
        );
        const { fases } = await layoutGraph(graph);
        const order = graph.phases.map((it) => it.key);

        for (const a of fases) {
            for (const b of fases.filter((it) => order.indexOf(it.fase) > order.indexOf(a.fase))) {
                expect(b.x >= a.x + a.width || b.y >= a.y + a.height, `fase ${b.fase} etter fase ${a.fase}`).toBe(true);
            }
        }
    });

    describe('faser uten avhengigheter til andre faser', () => {
        const loseFaser = ['4', '5', '6', '7', '8', '9', '10', '11', '12'];
        const lose = loseFaser.flatMap((fase, index) => [ticket(100 + 2 * index, fase), ticket(101 + 2 * index, fase)]);
        const intern = dependency(lose[0], lose[1]);

        it('legges under eller til høyre for alle faser med avhengigheter', async () => {
            const { fases } = await layoutGraph(graphOf([...tickets, ...lose], [...dependencies, intern]));
            const koblede = fases.filter((it) => !loseFaser.includes(it.fase));

            for (const los of fases.filter((it) => loseFaser.includes(it.fase))) {
                for (const koblet of koblede) {
                    expect(
                        los.x >= koblet.x + koblet.width || los.y >= koblet.y + koblet.height,
                        `fase ${los.fase}`,
                    ).toBe(true);
                }
            }
        });

        it('fordeles i et rutenett i nummerrekkefølge', async () => {
            const { fases } = await layoutGraph(graphOf([...tickets, ...lose], [...dependencies, intern]));
            const losePosisjoner = loseFaser.map((fase) => fases.find((it) => it.fase === fase)!);

            expect(new Set(losePosisjoner.map((it) => Math.round(it.x))).size).toBeGreaterThan(1);
            expect(new Set(losePosisjoner.map((it) => Math.round(it.y))).size).toBeGreaterThan(1);
            for (let i = 1; i < losePosisjoner.length; i++) {
                const [a, b] = [losePosisjoner[i - 1], losePosisjoner[i]];
                expect(b.x >= a.x + a.width || b.y >= a.y + a.height, `fase ${b.fase} etter fase ${a.fase}`).toBe(true);
            }
        });
    });

    it('fordeler uavhengige tickets uten fase over flere kolonner', async () => {
        const utenFase = [40, 41, 42, 43, 44, 45, 46].map((it) => ({ ...ticket(it, 'x'), fase: null }));
        const koblet = [50, 51].map((it) => ({ ...ticket(it, 'x'), fase: null }));
        const alle = [...tickets, ...utenFase, ...koblet];
        const layout = await layoutGraph(graphOf(alle, [...dependencies, dependency(koblet[0], koblet[1])]));
        const ids = new Set(utenFase.map((it) => it.id));
        const columns = Map.groupBy(
            layout.tickets.filter((it) => ids.has(it.ticket.id)),
            (it) => Math.round(it.x),
        );

        expect(layout.tickets.filter((it) => ids.has(it.ticket.id)).every((it) => it.parent === null)).toBe(true);
        expect(columns.size).toBe(3);
        expect(Math.max(...[...columns.values()].map((it) => it.length))).toBeLessThanOrEqual(5);
    });

    it('legger én uavhengig ticket alene uten ekstra kolonner', async () => {
        const enslig = [ticket(1, '1')];
        const layout = await layoutGraph(graphOf(enslig, []));
        expect(layout.fases[0].width).toBeLessThan(2 * TICKET_WIDTH);
    });
});
