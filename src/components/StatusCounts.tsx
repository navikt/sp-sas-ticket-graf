import { statusStyle } from '@/lib/status-style';
import { STATUSES, type Status } from '@/lib/tickets';

export function StatusCounts({
    counts,
    labels = {},
}: {
    counts: Record<Status, number>;
    labels?: Partial<Record<Status, string>>;
}) {
    return (
        <ul className="flex flex-wrap gap-2" aria-label="Statuser">
            {STATUSES.map((it) => {
                const emphasis = counts[it] > 0 ? statusStyle[it].emphasis : undefined;
                return (
                    <li
                        key={it}
                        data-testid={`count-${it}`}
                        title={statusStyle[it].description}
                        className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-sm ${emphasis?.chip ?? 'border-slate-200'}`}
                    >
                        <span className={`h-2.5 w-2.5 rounded-full ${statusStyle[it].dot}`} />
                        <span className={emphasis?.text ?? 'text-slate-600'}>
                            {labels[it] ?? statusStyle[it].label}
                        </span>
                        <span className={`font-semibold tabular-nums ${emphasis?.text ?? 'text-slate-900'}`}>
                            {counts[it]}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}
