import { wayfinderStyle } from '@/lib/status-style';
import type { WayfinderType } from '@/lib/tickets';

export function WayfinderChip({ type }: { type: WayfinderType }) {
    const style = wayfinderStyle[type];
    return (
        <span
            data-testid="wayfinder-type"
            data-type={type}
            title={style.description}
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${style.chip}`}
        >
            {style.label} · {style.mode}
        </span>
    );
}
