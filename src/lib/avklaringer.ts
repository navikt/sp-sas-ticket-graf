import { AVKLARINGSTYPER, type Assignee, type Avklaringstype } from './tickets';

export interface BlokkertTicket {
    id: string;
    number: number;
    title: string;
    url: string;
    epic: string | null;
}

export interface Avklaring {
    id: string;
    number: number;
    title: string;
    url: string;
    /** `null` for issues som fortsatt har den gamle labelen mangler-avklaring. */
    type: Avklaringstype | null;
    epic: string | null;
    assignees: Assignee[];
    blocks: BlokkertTicket[];
}

export interface AvklaringGruppe {
    type: Avklaringstype | null;
    avklaringer: Avklaring[];
}

export function groupAvklaringer(avklaringer: Avklaring[]): AvklaringGruppe[] {
    return [...AVKLARINGSTYPER, null]
        .map((type) => ({
            type,
            avklaringer: avklaringer.filter((it) => it.type === type).sort((a, b) => a.number - b.number),
        }))
        .filter((it) => it.avklaringer.length > 0);
}
