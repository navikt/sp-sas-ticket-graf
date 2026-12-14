import Link from 'next/link';

import { groupAvklaringer, type Avklaring, type BlokkertTicket } from '@/lib/avklaringer';
import { epicTitle } from '@/lib/format';
import { avklaringStyle } from '@/lib/status-style';

import { Avatar } from './Avatar';
import { IssueTitle } from './IssueTitle';

export function Avklaringer({ avklaringer }: { avklaringer: Avklaring[] }) {
    if (avklaringer.length === 0) return null;
    const grupper = groupAvklaringer(avklaringer);

    return (
        <section aria-labelledby="avklaringer" data-testid="avklaringer" className="mt-10">
            <h2 id="avklaringer" className="text-lg font-semibold text-slate-900">
                Utestående avklaringer
            </h2>
            <p className="mt-1 text-sm text-slate-600">
                Spørsmål som må besvares før ticketene de blokkerer kan bygges.
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {grupper.map(({ type, avklaringer }) => (
                    <div
                        key={type ?? 'ikke-migrert'}
                        data-testid="avklaringsgruppe"
                        data-type={type ?? 'ikke-migrert'}
                        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                        <h3 className="flex items-center gap-2 font-semibold text-slate-900">
                            {type ? (
                                <span
                                    className={`rounded-md px-2 py-0.5 text-sm ring-1 ring-inset ${avklaringStyle[type].chip}`}
                                >
                                    {avklaringStyle[type].label}
                                </span>
                            ) : (
                                <span className="text-sm text-slate-600">Ikke migrert (labelen mangler-avklaring)</span>
                            )}
                            <span className="text-sm font-normal text-slate-500 tabular-nums">
                                {avklaringer.length}
                            </span>
                        </h3>
                        <ul className="mt-3 space-y-3">
                            {avklaringer.map((it) => (
                                <AvklaringItem key={it.id} avklaring={it} />
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
        </section>
    );
}

function AvklaringItem({ avklaring }: { avklaring: Avklaring }) {
    return (
        <li data-testid="avklaring" data-number={avklaring.number} className="text-sm">
            <div className="flex items-start justify-between gap-2">
                <a
                    href={avklaring.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-slate-900 hover:text-blue-700"
                >
                    <span className="font-mono text-xs text-slate-500">#{avklaring.number}</span>{' '}
                    <IssueTitle title={avklaring.title} />
                </a>
                <span className="flex shrink-0 -space-x-1.5">
                    {avklaring.assignees.map((it) => (
                        <Avatar key={it.login} assignee={it} />
                    ))}
                </span>
            </div>
            {avklaring.epic && (
                <Link href={`/${avklaring.epic}`} className="text-xs font-medium text-violet-700 hover:underline">
                    {epicTitle(avklaring.epic)}
                </Link>
            )}
            {avklaring.blocks.length > 0 && (
                <p data-testid="blokkerer" className="mt-0.5 text-xs text-slate-500">
                    Blokkerer{' '}
                    {avklaring.blocks.map((it, index) => [index > 0 && ', ', <TicketLink key={it.id} ticket={it} />])}
                </p>
            )}
        </li>
    );
}

function TicketLink({ ticket }: { ticket: BlokkertTicket }) {
    return (
        <a
            href={ticket.url}
            target="_blank"
            rel="noreferrer"
            title={ticket.title}
            className="text-blue-700 hover:underline"
        >
            #{ticket.number}
        </a>
    );
}
