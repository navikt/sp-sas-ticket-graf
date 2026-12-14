import { describe, expect, it } from 'vitest';

import avklaringer from '../../fixtures/avklaringer.json';
import eksempel from '../../fixtures/epic-eksempel.json';
import epics from '../../fixtures/epics.json';
import { groupAvklaringer } from './avklaringer';
import { fetchAvklaringer, fetchEpicSummary, fetchEpicIssues, fetchEpics, type Transport } from './github';
import { layoutGraph, TICKET_HEIGHT, TICKET_WIDTH } from './layout';
import {
    buildEpicGraph,
    deriveStatus,
    isEpicDone,
    isEpicInactive,
    parseFase,
    parseFaser,
    parseRepos,
    type Issue,
} from './tickets';

const fixtureTransport: Transport = async <T>(query: string) => (query.includes('query Epics') ? epics : eksempel) as T;

async function eksempelGraph() {
    return buildEpicGraph('eksempel', await fetchEpicIssues(fixtureTransport, 'eksempel'));
}

describe('deriveStatus', () => {
    const open = { state: 'OPEN' as const, labels: [] as string[], assigneeCount: 0, openBlockerCount: 0 };

    it('er ferdig når issuet er lukket, uansett blokkeringer', () => {
        expect(deriveStatus({ ...open, state: 'CLOSED', openBlockerCount: 2 })).toBe('ferdig');
    });

    it('mangler avklaring når issuet har labelen, også om det er tildelt og blokkert', () => {
        expect(deriveStatus({ ...open, labels: ['mangler-avklaring'], assigneeCount: 1, openBlockerCount: 1 })).toBe(
            'mangler-avklaring',
        );
    });

    it('mangler avklaring når issuet er en åpen avklaring, også om det er tildelt', () => {
        expect(deriveStatus({ ...open, labels: ['avklaring:juridisk'], assigneeCount: 1 })).toBe('mangler-avklaring');
    });

    it('er en vanlig ticket når avklaring-labelen har en ukjent type', () => {
        expect(deriveStatus({ ...open, labels: ['avklaring:annet'] })).toBe('klar');
    });

    it('er ferdig når issuet er lukket, selv om det fortsatt har labelen mangler-avklaring', () => {
        expect(deriveStatus({ ...open, state: 'CLOSED', labels: ['mangler-avklaring'] })).toBe('ferdig');
    });

    it('er pågår når issuet er tildelt, også om det har åpne blokkeringer', () => {
        expect(deriveStatus({ ...open, assigneeCount: 1, openBlockerCount: 1 })).toBe('pågår');
    });

    it('er blokkert når issuet har åpne blokkeringer og ingen er tildelt', () => {
        expect(deriveStatus({ ...open, openBlockerCount: 1 })).toBe('blokkert');
    });

    it('er klar når issuet er åpent, ikke tildelt og uten åpne blokkeringer', () => {
        expect(deriveStatus(open)).toBe('klar');
    });
});

describe('fetchEpicSummary', () => {
    it('teller statusene uten specen', async () => {
        const node = (
            state: 'OPEN' | 'CLOSED',
            assignees: number,
            openBlockers: number,
            labels: string[] = [],
            closedAt: string | null = null,
            updatedAt = '2026-10-01T10:00:00Z',
        ) => ({
            state,
            closedAt,
            updatedAt,
            assignees: { totalCount: assignees },
            labels: { nodes: labels.map((name) => ({ name })) },
            issueDependenciesSummary: { blockedBy: openBlockers },
        });
        const transport: Transport = async <T>() =>
            ({
                repository: {
                    issues: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                        nodes: [
                            node('CLOSED', 0, 0, ['spec-issue'], '2026-10-25T10:00:00Z', '2026-10-25T10:00:00Z'),
                            node('CLOSED', 1, 1),
                            node('OPEN', 1, 1),
                            node('OPEN', 0, 2, [], null, '2026-10-20T10:00:00Z'),
                            node('OPEN', 0, 0),
                            node('OPEN', 0, 0),
                            node('OPEN', 1, 0, ['mangler-avklaring']),
                        ],
                    },
                },
            }) as T;

        expect(await fetchEpicSummary(transport, 'x')).toEqual({
            counts: { ferdig: 1, 'mangler-avklaring': 1, pågår: 1, blokkert: 1, klar: 2 },
            deliveredAt: null,
            lastUpdatedAt: '2026-10-25T10:00:00Z',
        });
    });

    it('bruker siste closedAt når alle tickets er lukket, men ignorerer specen', async () => {
        const transport: Transport = async <T>() =>
            ({
                repository: {
                    issues: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                        nodes: [
                            {
                                state: 'CLOSED',
                                closedAt: '2026-10-25T10:00:00Z',
                                updatedAt: '2026-10-25T10:00:00Z',
                                assignees: { totalCount: 0 },
                                labels: { nodes: [{ name: 'spec-issue' }] },
                                issueDependenciesSummary: { blockedBy: 0 },
                            },
                            {
                                state: 'CLOSED',
                                closedAt: '2026-10-10T10:00:00Z',
                                updatedAt: '2026-10-10T10:00:00Z',
                                assignees: { totalCount: 0 },
                                labels: { nodes: [] },
                                issueDependenciesSummary: { blockedBy: 0 },
                            },
                            {
                                state: 'CLOSED',
                                closedAt: '2026-10-20T10:00:00Z',
                                updatedAt: '2026-10-20T10:00:00Z',
                                assignees: { totalCount: 0 },
                                labels: { nodes: [] },
                                issueDependenciesSummary: { blockedBy: 0 },
                            },
                        ],
                    },
                },
            }) as T;

        expect(await fetchEpicSummary(transport, 'x')).toEqual({
            counts: { ferdig: 2, 'mangler-avklaring': 0, pågår: 0, blokkert: 0, klar: 0 },
            deliveredAt: '2026-10-20T10:00:00Z',
            lastUpdatedAt: '2026-10-25T10:00:00Z',
        });
    });

    it('returnerer null for deliveredAt når noe er åpent', async () => {
        const transport: Transport = async <T>() =>
            ({
                repository: {
                    issues: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                        nodes: [
                            {
                                state: 'CLOSED',
                                closedAt: '2026-10-10T10:00:00Z',
                                updatedAt: '2026-10-10T10:00:00Z',
                                assignees: { totalCount: 0 },
                                labels: { nodes: [] },
                                issueDependenciesSummary: { blockedBy: 0 },
                            },
                            {
                                state: 'OPEN',
                                closedAt: null,
                                updatedAt: '2026-10-12T10:00:00Z',
                                assignees: { totalCount: 0 },
                                labels: { nodes: [] },
                                issueDependenciesSummary: { blockedBy: 0 },
                            },
                        ],
                    },
                },
            }) as T;

        expect((await fetchEpicSummary(transport, 'x')).deliveredAt).toBeNull();
    });
});

describe('isEpicInactive', () => {
    const now = new Date('2026-11-12T12:00:00Z');

    it('er pågående når noe er oppdatert de siste 7 dagene', () => {
        expect(isEpicInactive('2026-11-05T12:00:00Z', now)).toBe(false);
        expect(isEpicInactive('2026-11-12T11:00:00Z', now)).toBe(false);
    });

    it('er inaktiv når ingenting er oppdatert de siste 7 dagene', () => {
        expect(isEpicInactive('2026-11-05T11:59:59Z', now)).toBe(true);
    });

    it('er inaktiv uten issuer', () => {
        expect(isEpicInactive(null, now)).toBe(true);
    });
});

describe('parsing av issue-teksten', () => {
    const body = '**Spec:** [x](y)\n\n**Fase:** 2\n\n**Repo:** `spleis`, `sp-rettighetskategori` (nytt)\n';

    it('leser fasen', () => {
        expect(parseFase(body)).toBe('2');
        expect(parseFase('Ingen fase her')).toBeNull();
    });

    it('leser navnene på fasene fra Faser-listen i specen', () => {
        const spec =
            '## Problem\n\nNoe.\n\n**Faser:**\n\n1. Grunnmur\n2. Skyggemodus \n- 3: Rull ut\n\n## Løsning\n\n1. Ikke en fase\n';
        expect(parseFaser(spec)).toEqual(
            new Map([
                ['1', { name: 'Grunnmur', description: null }],
                ['2', { name: 'Skyggemodus', description: null }],
                ['3', { name: 'Rull ut', description: null }],
            ]),
        );
        expect(parseFaser('**Faser:**\r\n1. Grunnmur\r\n')).toEqual(
            new Map([['1', { name: 'Grunnmur', description: null }]]),
        );
        expect(parseFaser('## Problem\n\n1. Ikke en fase\n')).toEqual(new Map());
    });

    it('leser navnet i fet skrift og beskrivelsen fram til ticketene', () => {
        const spec =
            '## Faser\n\nHver ticket har linjen `**Fase:**`.\n\n' +
            '1. **Skyggedrift og backfill.** Spleis bruker `sitt` eget grunnlag. Ticketer: #302 og #303.\n' +
            '2. **Verifisering.** Ticket: #328.\n' +
            '3. **Opprydding**\n\n## Brukerhistorier\n\n1. Som saksbehandler vil jeg noe\n';
        expect(parseFaser(spec)).toEqual(
            new Map([
                ['1', { name: 'Skyggedrift og backfill', description: 'Spleis bruker sitt eget grunnlag.' }],
                ['2', { name: 'Verifisering', description: null }],
                ['3', { name: 'Opprydding', description: null }],
            ]),
        );
    });

    it('gir ingen faser når specen mangler eller ikke kan leses', () => {
        expect(parseFaser('')).toEqual(new Map());
        expect(parseFaser(null as unknown as string)).toEqual(new Map());
        expect(parseFaser('## Faser\n\n1. ****\n2.\n')).toEqual(new Map());
    });

    it('leser repoene i kodeformat fra Repo-linjen', () => {
        expect(parseRepos(body)).toEqual(['spleis', 'sp-rettighetskategori']);
        expect(parseRepos('**Hva skal lages:** `ikke-et-repo`')).toEqual([]);
    });
});

describe('fetchEpics', () => {
    it('lister epicene fra labelene sortert på navn', async () => {
        const result = await fetchEpics(fixtureTransport);
        expect(result.map((it) => it.slug)).toEqual([
            'avklare-rettighetskategori',
            'eksempel',
            'ferdig-eksempel',
            'graderte-andre-ytelser',
        ]);
    });
});

describe('isEpicDone', () => {
    it('er ferdig når alle ticketene er ferdige', () => {
        expect(isEpicDone({ ferdig: 3, 'mangler-avklaring': 0, pågår: 0, klar: 0, blokkert: 0 })).toBe(true);
    });

    it('er ikke ferdig når noe gjenstår', () => {
        expect(isEpicDone({ ferdig: 3, 'mangler-avklaring': 0, pågår: 0, klar: 0, blokkert: 1 })).toBe(false);
    });

    it('er ikke ferdig uten tickets', () => {
        expect(isEpicDone({ ferdig: 0, 'mangler-avklaring': 0, pågår: 0, klar: 0, blokkert: 0 })).toBe(false);
    });
});

describe('buildEpicGraph', () => {
    it('utleder status for hver ticket i epicen', async () => {
        const graph = await eksempelGraph();
        const status = Object.fromEntries(graph.tickets.map((it) => [it.number, it.status]));
        expect(status).toMatchObject({
            901: 'ferdig',
            902: 'ferdig',
            903: 'pågår',
            904: 'klar',
            905: 'blokkert',
            906: 'blokkert',
            907: 'mangler-avklaring',
        });
        expect(graph.counts).toEqual({ ferdig: 2, 'mangler-avklaring': 1, pågår: 1, klar: 1, blokkert: 2 });
    });

    it('tar med blokkeringer fra andre epicer som eksterne tickets', async () => {
        const graph = await eksempelGraph();
        const external = graph.tickets.filter((it) => it.external);
        expect(external.map((it) => [it.number, it.epic, it.status])).toEqual([
            [22, 'avklare-rettighetskategori', 'ferdig'],
            [38, 'graderte-andre-ytelser', 'blokkert'],
        ]);
    });

    it('lager én avhengighet per blokkering, fra blokkeringen til ticketen den blokkerer', async () => {
        const graph = await eksempelGraph();
        expect(graph.dependencies).toHaveLength(9);
        expect(graph.dependencies).toContainEqual({
            id: 'navikt/sp-sas-issues#38->navikt/sp-sas-issues#906',
            blocker: 'navikt/sp-sas-issues#38',
            blocked: 'navikt/sp-sas-issues#906',
        });
    });

    it('tegner ikke spec-issuet som en ticket, men husker det som specen for epicen', async () => {
        const graph = await eksempelGraph();

        expect(graph.spec).toEqual({
            number: 900,
            title: 'Eksempel på en epic med alle statuser',
            url: 'https://github.com/navikt/sp-sas-issues/issues/900',
        });
        expect(graph.tickets.map((it) => it.number)).not.toContain(900);
        expect(Object.values(graph.counts).reduce((sum, it) => sum + it, 0)).toBe(7);
    });

    it('teller ikke en ekstern ticket to ganger når den blokkerer flere', () => {
        const blocker = {
            repository: 'navikt/sp-sas-issues',
            number: 1,
            title: 'Ekstern',
            url: 'u',
            state: 'OPEN' as const,
            closedAt: null,
            assignees: [],
            labels: ['epic:annen'],
            openBlockerCount: 0,
        };
        const issue = (number: number): Issue => ({
            ...blocker,
            number,
            labels: ['epic:x'],
            body: '',
            blockedBy: [blocker],
        });
        const graph = buildEpicGraph('x', [issue(2), issue(3)]);
        expect(graph.tickets.filter((it) => it.external)).toHaveLength(1);
        expect(graph.dependencies).toHaveLength(2);
    });
});

describe('layoutGraph', () => {
    it('legger ticketene i fasebokser og ticketer uten fase utenfor', async () => {
        const layout = await layoutGraph(await eksempelGraph());
        expect(layout.fases.map((it) => it.fase)).toEqual(['1', '2', '3']);

        const parentOf = Object.fromEntries(layout.tickets.map((it) => [it.ticket.number, it.parent]));
        expect(parentOf).toMatchObject({ 901: 'fase:1', 904: 'fase:2', 906: 'fase:3', 907: null, 22: null });
    });

    it('holder ticketene innenfor fasen sin', async () => {
        const layout = await layoutGraph(await eksempelGraph());
        for (const { parent, x, y } of layout.tickets) {
            if (!parent) continue;
            const fase = layout.fases.find((it) => it.id === parent)!;
            expect(x).toBeGreaterThanOrEqual(0);
            expect(y).toBeGreaterThanOrEqual(0);
            expect(x + TICKET_WIDTH).toBeLessThanOrEqual(fase.width);
            expect(y + TICKET_HEIGHT).toBeLessThanOrEqual(fase.height);
        }
    });

    it('plasserer en blokkering til venstre for ticketen den blokkerer', async () => {
        const layout = await layoutGraph(await eksempelGraph());
        const absoluteX = (number: number) => {
            const positioned = layout.tickets.find((it) => it.ticket.number === number)!;
            const fase = layout.fases.find((it) => it.id === positioned.parent);
            return positioned.x + (fase?.x ?? 0);
        };
        expect(absoluteX(901)).toBeLessThan(absoluteX(902));
        expect(absoluteX(905)).toBeLessThan(absoluteX(906));
    });
});

describe('avklaringer', () => {
    const transport: Transport = async <T>() => avklaringer as T;

    it('henter type, epic og bare de åpne ticketene avklaringen blokkerer', async () => {
        const [fag, juridisk, teknisk, gammel] = await fetchAvklaringer(transport);

        expect(fag).toMatchObject({ number: 951, type: 'fag', epic: 'eksempel' });
        expect(fag.blocks.map((it) => it.number)).toEqual([905, 906]);
        expect(juridisk).toMatchObject({ type: 'juridisk', epic: null });
        expect(juridisk.blocks.map((it) => it.number)).toEqual([905]);
        expect(teknisk.assignees.map((it) => it.login)).toEqual(['chsko']);
        expect(gammel).toMatchObject({ number: 907, type: null });
    });

    it('grupperer etter type med fag først og de umigrerte sist', async () => {
        const grupper = groupAvklaringer(await fetchAvklaringer(transport));

        expect(grupper.map((it) => it.type)).toEqual(['fag', 'juridisk', 'teknisk', null]);
    });

    it('viser avklaringstypen på noden i grafen', () => {
        const issue: Issue = {
            repository: 'navikt/sp-sas-issues',
            number: 1,
            title: 'Avklare: noe',
            url: '',
            state: 'OPEN',
            closedAt: null,
            body: '',
            assignees: [],
            labels: ['avklaring:design', 'epic:eksempel'],
            openBlockerCount: 0,
            blockedBy: [],
        };

        const [ticket] = buildEpicGraph('eksempel', [issue]).tickets;
        expect(ticket).toMatchObject({ avklaring: 'design', status: 'mangler-avklaring' });
    });
});
