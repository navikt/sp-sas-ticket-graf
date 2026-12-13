import { avklaringStyle } from '@/lib/status-style';
import type { Avklaringstype } from '@/lib/tickets';

export function AvklaringChip({ type }: { type: Avklaringstype }) {
    return (
        <span
            data-testid="avklaringstype"
            className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${avklaringStyle[type].chip}`}
        >
            Avklaring · {avklaringStyle[type].label.toLowerCase()}
        </span>
    );
}
