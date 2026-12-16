import Link from 'next/link';

import { Avklaringer } from '@/components/Avklaringer';
import { ErrorPanel } from '@/components/ErrorPanel';
import { Progress } from '@/components/Progress';
import type { Avklaring } from '@/lib/avklaringer';
import { loadAvklaringer, loadEpicSummary, loadEpics, loadMaps, now } from '@/lib/data';
import { epicTitle } from '@/lib/format';
import { statusStyle } from '@/lib/status-style';
import { type Epic, INACTIVE_AFTER_DAYS, isEpicDone, isEpicInactive, type Status, STATUSES } from '@/lib/tickets';
import { mapTitle, type MapSummary } from '@/lib/wayfinder';

export const dynamic = 'force-dynamic';

type EpicOverview = { epic: Epic; counts: Record<Status, number>; lastUpdatedAt: string | null };

export default async function Home() {
    let overview: EpicOverview[];
    let avklaringer: Avklaring[];
    let maps: MapSummary[];
    try {
        const epics = await loadEpics();
        [overview, avklaringer, maps] = await Promise.all([
            Promise.all(epics.map(async (epic) => ({ epic, ...(await loadEpicSummary(epic.slug)) }))),
            loadAvklaringer(),
            loadMaps(),
        ]);
    } catch (error) {
        return <ErrorPanel error={error} />;
    }

    const today = now();
    const notDone = overview.filter((it) => !isEpicDone(it.counts));
    const active = notDone.filter((it) => !isEpicInactive(it.lastUpdatedAt, today));
    const inactive = notDone.filter((it) => isEpicInactive(it.lastUpdatedAt, today));
    const done = overview.filter((it) => isEpicDone(it.counts));

    return (
        <main className="mx-auto max-w-5xl px-6 py-12">
            <h1 className="text-3xl font-semibold tracking-tight">Epicer</h1>
            <p className="mt-2 text-slate-600">
                Velg en epic for å se avhengighetene mellom ticketene og hvor langt dere har kommet.
            </p>
            <Link
                href="/tidslinje"
                className="mt-2 inline-block font-medium text-blue-700 underline hover:text-blue-900"
            >
                Se tidslinjen
            </Link>

            {overview.length === 0 ? (
                <p className="mt-10 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">
                    Fant ingen labels som starter med <code>epic:</code> i navikt/sp-sas-issues.
                </p>
            ) : (
                <>
                    <section aria-labelledby="aktive-epicer" className="mt-8">
                        <h2 id="aktive-epicer" className="text-lg font-semibold text-slate-900">
                            Pågående epicer
                        </h2>
                        {active.length === 0 ? (
                            <p className="mt-4 text-sm text-slate-500">
                                {notDone.length === 0
                                    ? 'Alle epicene er ferdige.'
                                    : `Ingen epicer er oppdatert de siste ${INACTIVE_AFTER_DAYS} dagene.`}
                            </p>
                        ) : (
                            <EpicCards overview={active} testId="aktive-epicer" />
                        )}
                    </section>

                    {inactive.length > 0 && (
                        <CollapsibleEpics
                            title="Inaktive epicer"
                            description={`Ikke oppdatert de siste ${INACTIVE_AFTER_DAYS} dagene.`}
                            overview={inactive}
                            testId="inaktive-epicer"
                        />
                    )}

                    {done.length > 0 && (
                        <CollapsibleEpics title="Ferdige epicer" overview={done} testId="ferdige-epicer" />
                    )}
                </>
            )}

            <WayfinderMaps maps={maps} />

            <Avklaringer avklaringer={avklaringer} />
        </main>
    );
}

function WayfinderMaps({ maps }: { maps: MapSummary[] }) {
    if (maps.length === 0) return null;
    const open = maps.filter((it) => it.state === 'OPEN');
    const closed = maps.filter((it) => it.state === 'CLOSED');

    return (
        <section aria-labelledby="wayfinder-kart" className="mt-10">
            <h2 id="wayfinder-kart" className="text-lg font-semibold text-slate-900">
                Wayfinder-kart
            </h2>
            <p className="mt-1 text-sm text-slate-600">
                Kart over beslutningene som må tas før veien til destinasjonen er klar.
            </p>
            {open.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">Ingen åpne kart.</p>
            ) : (
                <MapCards maps={open} testId="aapne-kart" />
            )}
            {closed.length > 0 && (
                <details data-testid="lukkede-kart" className="group/kart mt-6">
                    <summary className="flex cursor-pointer list-none items-center gap-2 font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                        <svg
                            aria-hidden
                            viewBox="0 0 20 20"
                            className="h-4 w-4 -rotate-90 text-slate-400 transition group-open/kart:rotate-0"
                        >
                            <path
                                fill="currentColor"
                                d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z"
                            />
                        </svg>
                        Lukkede kart ({closed.length})
                    </summary>
                    <MapCards maps={closed} />
                </details>
            )}
        </section>
    );
}

function MapCards({ maps, testId }: { maps: MapSummary[]; testId?: string }) {
    return (
        <ul data-testid={testId} className="mt-4 grid gap-4 sm:grid-cols-2">
            {maps.map((map) => {
                const total = STATUSES.reduce((sum, it) => sum + map.counts[it], 0);
                return (
                    <li key={map.number}>
                        <Link
                            href={`/kart/${map.number}`}
                            data-testid="kart-card"
                            className="group block h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <h3 className="font-semibold text-slate-900 group-hover:text-blue-700">
                                    {mapTitle(map.title)}
                                </h3>
                                <span className="shrink-0 text-sm text-slate-500 tabular-nums">
                                    {map.counts.ferdig}/{total}
                                </span>
                            </div>
                            <p className="mt-1 text-sm text-slate-500">Kart #{map.number}</p>
                            <Progress counts={map.counts} className="mt-4" />
                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                {STATUSES.filter((it) => map.counts[it] > 0).map((it) => (
                                    <span key={it} className="inline-flex items-center gap-1.5">
                                        <span className={`h-2 w-2 rounded-full ${statusStyle[it].dot}`} />
                                        {map.counts[it]}{' '}
                                        {it === 'klar' ? 'på frontieren' : statusStyle[it].label.toLowerCase()}
                                    </span>
                                ))}
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}

function CollapsibleEpics({
    title,
    description,
    overview,
    testId,
}: {
    title: string;
    description?: string;
    overview: EpicOverview[];
    testId: string;
}) {
    return (
        <details data-testid={testId} className="group/epicer mt-10">
            <summary className="flex cursor-pointer list-none items-center gap-2 text-lg font-semibold text-slate-900 [&::-webkit-details-marker]:hidden">
                <svg
                    aria-hidden
                    viewBox="0 0 20 20"
                    className="h-4 w-4 -rotate-90 text-slate-400 transition group-open/epicer:rotate-0"
                >
                    <path
                        fill="currentColor"
                        d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z"
                    />
                </svg>
                {title} ({overview.length})
            </summary>
            {description && <p className="mt-2 text-sm text-slate-500">{description}</p>}
            <EpicCards overview={overview} />
        </details>
    );
}

function EpicCards({ overview, testId }: { overview: EpicOverview[]; testId?: string }) {
    return (
        <ul data-testid={testId} className="mt-4 grid gap-4 sm:grid-cols-2">
            {overview.map(({ epic, counts }) => {
                const total = STATUSES.reduce((sum, it) => sum + counts[it], 0);
                return (
                    <li key={epic.slug}>
                        <Link
                            href={`/${epic.slug}`}
                            data-testid="epic-card"
                            className="group block h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                        >
                            <div className="flex items-start justify-between gap-3">
                                <h3 className="font-semibold text-slate-900 group-hover:text-blue-700">
                                    {epicTitle(epic.slug)}
                                </h3>
                                <span className="shrink-0 text-sm text-slate-500 tabular-nums">
                                    {counts.ferdig}/{total}
                                </span>
                            </div>
                            {epic.description && <p className="mt-1 text-sm text-slate-500">{epic.description}</p>}
                            <Progress counts={counts} className="mt-4" />
                            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                                {STATUSES.filter((it) => counts[it] > 0).map((it) => (
                                    <span
                                        key={it}
                                        className={`inline-flex items-center gap-1.5 ${statusStyle[it].emphasis?.text ?? ''}`}
                                    >
                                        <span className={`h-2 w-2 rounded-full ${statusStyle[it].dot}`} />
                                        {counts[it]} {statusStyle[it].label.toLowerCase()}
                                    </span>
                                ))}
                            </div>
                        </Link>
                    </li>
                );
            })}
        </ul>
    );
}
