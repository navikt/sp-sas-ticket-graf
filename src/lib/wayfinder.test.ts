import { describe, expect, it } from 'vitest';

import kart from '../../fixtures/wayfinder-kart-eksempel.json';
import { fetchMap, fetchMaps, MAP_QUERY, MAPS_QUERY, type MapResponse, type Transport } from './github';
import { parseBlocks, parseInline } from './markdown';
import { parseMapSections } from './wayfinder';

const mapResponse = kart as MapResponse;

const fixtureTransport: Transport = async <T>(query: string, variables: Record<string, unknown>) => {
    if (query === MAP_QUERY) {
        return (variables.number === 960 ? mapResponse : { repository: { issue: null } }) as T;
    }
    throw new Error(`Uventet spørring ${query}`);
};

describe('parseMapSections', () => {
    it('henter seksjonene i kartet og fjerner HTML-kommentarer', () => {
        const sections = parseMapSections(mapResponse.repository.issue!.body);

        expect(sections.destination).toMatch(/^En spec i `navikt\/sp-sas-issues`/);
        expect(sections.decisions).toMatch(/^- \[Undersøke hvordan eksempel-appen deployes\]/);
        expect(sections.decisions).not.toContain('<!--');
        expect(sections.fog).toContain('Arbeidsflyt for designere');
        expect(sections.outOfScope).toContain('Demoer av andre apper');
        expect(sections.notes).toContain('Oppdiktet kart for mock.');
    });

    it('gir null for tomme og manglende seksjoner', () => {
        const sections = parseMapSections('## Destination\n\nEt mål.\n\n## Decisions so far\n\n<!-- tom -->\n');

        expect(sections.destination).toBe('Et mål.');
        expect(sections.decisions).toBeNull();
        expect(sections.fog).toBeNull();
    });
});

describe('fetchMap', () => {
    it('beholder kartets rekkefølge og finner frontieren', async () => {
        const graph = (await fetchMap(fixtureTransport, 960))!;
        const own = graph.tickets.filter((it) => !it.external);

        expect(own.map((it) => `${it.number}:${it.wayfinder}:${it.status}`)).toEqual([
            '961:research:ferdig',
            '962:grilling:pågår',
            '963:research:klar',
            '964:prototype:klar',
            '965:grilling:blokkert',
            '966:task:blokkert',
        ]);
        expect(graph.frontier).toEqual(['navikt/sp-sas-issues#963', 'navikt/sp-sas-issues#964']);
        expect(graph.counts).toMatchObject({ ferdig: 1, pågår: 1, klar: 2, blokkert: 2 });
        expect(graph.tickets.find((it) => it.number === 970)).toMatchObject({
            external: true,
            avklaring: 'teknisk',
        });
        expect(graph.phases).toEqual([]);
    });

    it('gir null når issuet ikke finnes eller ikke er et kart', async () => {
        expect(await fetchMap(fixtureTransport, 1)).toBeNull();

        const notAMap: Transport = async <T>() =>
            ({
                repository: {
                    issue: { ...mapResponse.repository.issue!, labels: { nodes: [{ name: 'spec-issue' }] } },
                },
            }) as T;
        expect(await fetchMap(notAMap, 960)).toBeNull();
    });
});

describe('fetchMaps', () => {
    it('teller statusene til ticketene i hvert kart', async () => {
        const transport: Transport = async <T>(query: string) => {
            if (query !== MAPS_QUERY) throw new Error('Uventet spørring');
            return {
                repository: {
                    issues: {
                        pageInfo: { hasNextPage: false, endCursor: null },
                        nodes: [
                            {
                                number: 960,
                                title: 'Kart: Eksempel',
                                url: 'https://github.com/navikt/sp-sas-issues/issues/960',
                                state: 'OPEN',
                                subIssues: {
                                    nodes: [
                                        {
                                            state: 'CLOSED',
                                            assignees: { totalCount: 1 },
                                            labels: { nodes: [{ name: 'wayfinder:research' }] },
                                            issueDependenciesSummary: { blockedBy: 0 },
                                        },
                                        {
                                            state: 'OPEN',
                                            assignees: { totalCount: 0 },
                                            labels: { nodes: [{ name: 'wayfinder:grilling' }] },
                                            issueDependenciesSummary: { blockedBy: 0 },
                                        },
                                    ],
                                },
                            },
                        ],
                    },
                },
            } as T;
        };

        const [map] = await fetchMaps(transport);
        expect(map).toMatchObject({ number: 960, state: 'OPEN', counts: { ferdig: 1, klar: 1 } });
    });
});

describe('parseBlocks', () => {
    it('lager avsnitt og nøstede lister', () => {
        expect(
            parseBlocks('Et avsnitt\nsom fortsetter.\n\n- Første\n  - Under\n- Andre\n  fortsatt\n\nSlutt.'),
        ).toEqual([
            { type: 'paragraph', text: 'Et avsnitt som fortsetter.' },
            {
                type: 'list',
                items: [
                    { text: 'Første', children: [{ text: 'Under', children: [] }] },
                    { text: 'Andre fortsatt', children: [] },
                ],
            },
            { type: 'paragraph', text: 'Slutt.' },
        ]);
    });
});

describe('parseInline', () => {
    it('finner kode, fet skrift og lenker', () => {
        expect(parseInline('Se `kode`, **viktig** og [lenken](https://nav.no).')).toEqual([
            { type: 'text', text: 'Se ' },
            { type: 'code', text: 'kode' },
            { type: 'text', text: ', ' },
            { type: 'bold', text: 'viktig' },
            { type: 'text', text: ' og ' },
            { type: 'link', text: 'lenken', href: 'https://nav.no' },
            { type: 'text', text: '.' },
        ]);
    });

    it('lager ikke lenker av andre protokoller enn http og https', () => {
        expect(parseInline('[klikk](javascript:alert(1))')).toEqual([
            { type: 'text', text: '[klikk](javascript:alert(1)' },
            { type: 'text', text: ')' },
        ]);
    });
});
