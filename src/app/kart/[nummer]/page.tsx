import { notFound } from 'next/navigation';

import { Avatar } from '@/components/Avatar';
import { ClientTicketGraph } from '@/components/ClientTicketGraph';
import { ErrorPanel } from '@/components/ErrorPanel';
import { IssueTitle } from '@/components/IssueTitle';
import { Markdown } from '@/components/Markdown';
import { Progress } from '@/components/Progress';
import { StatusBadge } from '@/components/StatusBadge';
import { StatusCounts } from '@/components/StatusCounts';
import { WayfinderChip } from '@/components/WayfinderChip';
import { loadMap } from '@/lib/data';
import { toFlow } from '@/lib/flow';
import { formatDate } from '@/lib/format';
import { layoutGraph } from '@/lib/layout';
import { wayfinderStyle } from '@/lib/status-style';
import { WAYFINDER_TYPES, type Ticket } from '@/lib/tickets';
import { mapTitle, type MapGraph } from '@/lib/wayfinder';

export const dynamic = 'force-dynamic';

export default async function MapPage({ params }: { params: Promise<{ nummer: string }> }) {
    const { nummer } = await params;
    const number = Number(nummer);
    if (!Number.isInteger(number) || number <= 0) notFound();

    let data;
    try {
        const graph = await loadMap(number);
        data = graph && { graph, layout: await layoutGraph(graph) };
    } catch (error) {
        return <ErrorPanel error={error} />;
    }
    if (!data) notFound();
    const { graph, layout } = data;
    const { map, sections } = graph;

    const nextId = graph.frontier[0] ?? null;
    const { nodes, edges } = toFlow(graph, layout, nextId);
    const total = graph.tickets.filter((it) => !it.external).length;

    return (
        <main className="mx-auto flex max-w-[1600px] flex-col gap-5 px-6 py-6">
            <section>
                <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 ring-1 ring-emerald-600/20 ring-inset">
                    Wayfinder-kart
                </span>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight">{mapTitle(map.title)}</h1>
                <p className="mt-1 text-sm text-slate-500">
                    <a className="text-blue-700 hover:underline" href={map.url} target="_blank" rel="noreferrer">
                        Kart #{map.number}
                    </a>
                    {map.state === 'CLOSED' && (
                        <span data-testid="kart-lukket">
                            {' '}
                            · Lukket{map.closedAt ? ` ${formatDate(map.closedAt)}` : ''}
                        </span>
                    )}
                </p>
            </section>

            {sections.destination && (
                <section
                    aria-labelledby="destinasjon"
                    data-testid="destinasjon"
                    className="rounded-2xl bg-slate-900 p-5 text-slate-100 shadow-sm"
                >
                    <h2 id="destinasjon" className="text-xs font-bold tracking-[0.12em] text-slate-400 uppercase">
                        Destinasjon
                    </h2>
                    <Markdown
                        text={sections.destination}
                        className="mt-2 text-[15px] leading-relaxed [&_a]:text-sky-300 [&_code]:bg-slate-800 [&_strong]:text-white"
                    />
                </section>
            )}

            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
                    <div className="min-w-48 flex-1">
                        <div className="flex items-baseline justify-between text-sm">
                            <span className="font-medium text-slate-700">Framdrift</span>
                            <span className="text-slate-500 tabular-nums" data-testid="progress-label">
                                {graph.counts.ferdig} av {total} løst
                            </span>
                        </div>
                        <Progress counts={graph.counts} className="mt-2" />
                    </div>
                    <StatusCounts counts={graph.counts} labels={{ klar: 'På frontieren' }} />
                </div>
            </section>

            <Frontier graph={graph} />

            {total === 0 ? (
                <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-slate-500">
                    Kartet har ingen tickets ennå.
                </p>
            ) : (
                <section
                    className="max-h-[78vh] min-h-[420px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 shadow-sm"
                    style={{ aspectRatio: `${layout.width + 160} / ${layout.height + 160}` }}
                    aria-label="Avhengighetsgraf"
                >
                    <ClientTicketGraph nodes={nodes} edges={edges} />
                </section>
            )}

            <div className="grid gap-5 lg:grid-cols-2">
                <section
                    aria-labelledby="beslutninger"
                    data-testid="beslutninger"
                    className="rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-sm"
                >
                    <h2 id="beslutninger" className="font-semibold text-slate-900">
                        Beslutninger så langt
                    </h2>
                    {sections.decisions ? (
                        <Markdown text={sections.decisions} className="mt-3" />
                    ) : (
                        <p className="mt-3 text-slate-500">Ingen beslutninger ennå.</p>
                    )}
                </section>
                <section
                    aria-labelledby="ikke-spesifisert"
                    data-testid="ikke-spesifisert"
                    className="rounded-2xl border-2 border-dashed border-slate-300 bg-gradient-to-br from-slate-100 to-white p-5 text-sm text-slate-600"
                >
                    <h2 id="ikke-spesifisert" className="font-semibold text-slate-700">
                        Ikke spesifisert ennå
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                        Spørsmål vi ser komme, men ikke kan formulere skarpt nok til en ticket ennå.
                    </p>
                    {sections.fog ? (
                        <Markdown text={sections.fog} className="mt-3" />
                    ) : (
                        <p className="mt-3 text-slate-500">Ingenting. Veien fram er kartlagt.</p>
                    )}
                </section>
            </div>

            {(sections.notes || sections.outOfScope) && (
                <div className="grid items-start gap-5 lg:grid-cols-2">
                    {sections.notes && <Collapsible title="Notater" testId="notater" text={sections.notes} />}
                    {sections.outOfScope && (
                        <Collapsible title="Utenfor scope" testId="utenfor-scope" text={sections.outOfScope} />
                    )}
                </div>
            )}

            {total > 0 && <TicketTable graph={graph} />}

            <TypeLegend />
        </main>
    );
}

function Frontier({ graph }: { graph: MapGraph }) {
    const byId = new Map(graph.tickets.map((it) => [it.id, it]));
    const frontier = graph.frontier.map((id) => byId.get(id)!);
    const claimed = graph.tickets.filter((it) => !it.external && it.status === 'pågår');
    if (frontier.length === 0 && claimed.length === 0) return null;

    return (
        <div className="grid gap-5 lg:grid-cols-2">
            <section
                aria-labelledby="frontieren"
                data-testid="frontieren"
                className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm"
            >
                <h2 id="frontieren" className="font-semibold text-slate-900">
                    Frontieren
                </h2>
                <p className="mt-1 text-xs text-slate-600">
                    Åpne tickets uten åpne blokkeringer som ingen har tatt. Den første i kartets rekkefølge er neste.
                </p>
                {frontier.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Ingen tickets kan tas akkurat nå.</p>
                ) : (
                    <ol className="mt-3 space-y-2">
                        {frontier.map((it, index) => (
                            <TicketRow key={it.id} ticket={it} next={index === 0} />
                        ))}
                    </ol>
                )}
            </section>
            <section
                aria-labelledby="tatt"
                data-testid="tatt"
                className="rounded-2xl border border-sky-200 bg-sky-50/60 p-5 shadow-sm"
            >
                <h2 id="tatt" className="font-semibold text-slate-900">
                    Pågår
                </h2>
                <p className="mt-1 text-xs text-slate-600">Tickets som noen har tatt.</p>
                {claimed.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500">Ingen har tatt en ticket.</p>
                ) : (
                    <ul className="mt-3 space-y-2">
                        {claimed.map((it) => (
                            <TicketRow key={it.id} ticket={it} />
                        ))}
                    </ul>
                )}
            </section>
        </div>
    );
}

function TicketRow({ ticket, next = false }: { ticket: Ticket; next?: boolean }) {
    return (
        <li
            data-testid="kart-ticket"
            data-number={ticket.number}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
        >
            {ticket.wayfinder && <WayfinderChip type={ticket.wayfinder} />}
            <a
                href={ticket.url}
                target="_blank"
                rel="noreferrer"
                className="min-w-0 flex-1 truncate font-medium text-slate-900 hover:text-blue-700"
            >
                <span className="mr-1.5 font-mono text-xs text-slate-400">#{ticket.number}</span>
                <IssueTitle title={ticket.title} />
            </a>
            {next && (
                <span
                    data-testid="neste"
                    className="shrink-0 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950"
                >
                    Neste
                </span>
            )}
            <span className="flex shrink-0 -space-x-1.5">
                {ticket.assignees.map((it) => (
                    <Avatar key={it.login} assignee={it} />
                ))}
            </span>
        </li>
    );
}

function Collapsible({ title, testId, text }: { title: string; testId: string; text: string }) {
    return (
        <details
            data-testid={testId}
            className="group/seksjon rounded-2xl border border-slate-200 bg-white p-5 text-sm text-slate-700 shadow-sm"
        >
            <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                <svg
                    aria-hidden
                    viewBox="0 0 20 20"
                    className="h-4 w-4 -rotate-90 text-slate-400 transition group-open/seksjon:rotate-0"
                >
                    <path
                        fill="currentColor"
                        d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z"
                    />
                </svg>
                {title}
            </summary>
            <Markdown text={text} className="mt-3" />
        </details>
    );
}

function TicketTable({ graph }: { graph: MapGraph }) {
    const own = graph.tickets.filter((it) => !it.external);
    const byId = new Map(graph.tickets.map((it) => [it.id, it]));

    return (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <h2 className="border-b border-slate-200 px-4 py-3 text-sm font-semibold text-slate-700">
                Alle tickets i kartets rekkefølge
            </h2>
            <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs tracking-wide text-slate-500 uppercase">
                    <tr>
                        <th className="px-4 py-2 font-medium">Issue</th>
                        <th className="px-4 py-2 font-medium">Type</th>
                        <th className="px-4 py-2 font-medium">Status</th>
                        <th className="px-4 py-2 font-medium">Blokkeres av</th>
                        <th className="px-4 py-2 font-medium">Løst</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {own.map((ticket) => {
                        const blockers = graph.dependencies
                            .filter((it) => it.blocked === ticket.id)
                            .map((it) => byId.get(it.blocker)!);
                        return (
                            <tr key={ticket.id} data-testid="kart-rad" className="hover:bg-slate-50">
                                <td className="px-4 py-2">
                                    <a
                                        href={ticket.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-slate-900 hover:text-blue-700 hover:underline"
                                    >
                                        <span className="mr-2 font-mono text-xs text-slate-400">#{ticket.number}</span>
                                        <IssueTitle title={ticket.title} />
                                    </a>
                                </td>
                                <td className="px-4 py-2">
                                    {ticket.wayfinder ? <WayfinderChip type={ticket.wayfinder} /> : '–'}
                                </td>
                                <td className="px-4 py-2">
                                    <StatusBadge status={ticket.status} />
                                </td>
                                <td className="px-4 py-2 text-slate-500">
                                    {blockers.length === 0
                                        ? '–'
                                        : blockers.map((it, index) => (
                                              <span key={it.id}>
                                                  {index > 0 && ', '}
                                                  <a
                                                      href={it.url}
                                                      target="_blank"
                                                      rel="noreferrer"
                                                      title={it.title}
                                                      className={`font-mono text-xs hover:underline ${it.status === 'ferdig' ? 'text-slate-400 line-through' : 'text-slate-700'}`}
                                                  >
                                                      #{it.number}
                                                  </a>
                                              </span>
                                          ))}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-slate-500">
                                    {ticket.closedAt ? formatDate(ticket.closedAt) : '–'}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </section>
    );
}

function TypeLegend() {
    return (
        <section aria-label="Tickettyper" className="text-xs text-slate-500">
            <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {WAYFINDER_TYPES.map((it) => (
                    <li key={it} className="flex items-center gap-1.5">
                        <WayfinderChip type={it} />
                        {wayfinderStyle[it].description}
                    </li>
                ))}
            </ul>
            <p className="mt-2">HITL: sammen med et menneske. AFK: agenten gjør det alene.</p>
        </section>
    );
}
