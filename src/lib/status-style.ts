import type { Avklaringstype, Status, WayfinderType } from './tickets';

interface StatusStyle {
    label: string;
    description: string;
    card: string;
    accent: string;
    badge: string;
    dot: string;
    color: string;
    emphasis?: { chip: string; text: string };
}

export const statusStyle: Record<Status, StatusStyle> = {
    ferdig: {
        label: 'Ferdig',
        description: 'Issuet er lukket',
        card: 'border-emerald-200 bg-white',
        accent: 'bg-emerald-500',
        badge: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
        dot: 'bg-emerald-500',
        color: '#10b981',
    },
    'mangler-avklaring': {
        label: 'Mangler avklaring',
        description: 'Åpen avklaring, eller åpent med den gamle labelen mangler-avklaring',
        card: 'border-rose-300 bg-white',
        accent: 'bg-rose-500',
        badge: 'bg-rose-50 text-rose-700 ring-rose-600/20',
        dot: 'bg-rose-500',
        color: '#f43f5e',
        emphasis: { chip: 'border-rose-300 bg-rose-50', text: 'font-semibold text-rose-700' },
    },
    pågår: {
        label: 'Pågår',
        description: 'Åpent og tildelt',
        card: 'border-sky-300 bg-white shadow-sky-100',
        accent: 'bg-sky-500',
        badge: 'bg-sky-50 text-sky-700 ring-sky-600/20',
        dot: 'bg-sky-500',
        color: '#0ea5e9',
    },
    klar: {
        label: 'Klar',
        description: 'Åpent, ingen åpne blokkeringer',
        card: 'border-amber-300 bg-white',
        accent: 'bg-amber-400',
        badge: 'bg-amber-50 text-amber-800 ring-amber-600/25',
        dot: 'bg-amber-400',
        color: '#fbbf24',
    },
    blokkert: {
        label: 'Blokkert',
        description: 'Venter på åpne blokkeringer, også avklaringer',
        card: 'border-dashed border-slate-300 bg-slate-50',
        accent: 'bg-slate-300',
        badge: 'bg-slate-100 text-slate-600 ring-slate-500/20',
        dot: 'bg-slate-400',
        color: '#94a3b8',
    },
};

export const avklaringStyle: Record<Avklaringstype, { label: string; chip: string }> = {
    fag: { label: 'Fag', chip: 'bg-violet-50 text-violet-700 ring-violet-600/20' },
    juridisk: { label: 'Juridisk', chip: 'bg-amber-50 text-amber-800 ring-amber-600/25' },
    design: { label: 'Design', chip: 'bg-pink-50 text-pink-700 ring-pink-600/20' },
    teknisk: { label: 'Teknisk', chip: 'bg-cyan-50 text-cyan-800 ring-cyan-600/20' },
};

export const wayfinderStyle: Record<WayfinderType, { label: string; mode: string; chip: string; description: string }> =
    {
        research: {
            label: 'Research',
            mode: 'AFK',
            chip: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
            description: 'Finner fakta som en beslutning venter på. Agenten gjør det alene.',
        },
        prototype: {
            label: 'Prototype',
            mode: 'HITL',
            chip: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20',
            description: 'Lager noe enkelt og konkret å reagere på, sammen med et menneske.',
        },
        grilling: {
            label: 'Grilling',
            mode: 'HITL',
            chip: 'bg-orange-50 text-orange-800 ring-orange-600/25',
            description: 'En samtale med et menneske som ender i en beslutning.',
        },
        task: {
            label: 'Oppgave',
            mode: 'HITL/AFK',
            chip: 'bg-teal-50 text-teal-800 ring-teal-600/20',
            description: 'Arbeid som må gjøres før en beslutning kan tas.',
        },
    };
