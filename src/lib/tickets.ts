import { derivePhases, type Phase } from './phases';

export type Status = 'ferdig' | 'mangler-avklaring' | 'pågår' | 'klar' | 'blokkert';

export const STATUSES: readonly Status[] = ['ferdig', 'mangler-avklaring', 'pågår', 'klar', 'blokkert'];

export const EPIC_PREFIX = 'epic:';
export const SPEC_LABEL = 'spec-issue';
export const MANGLER_AVKLARING_LABEL = 'mangler-avklaring';
export const AVKLARING_PREFIX = 'avklaring:';
export const AVKLARINGSTYPER = ['fag', 'juridisk', 'design', 'teknisk'] as const;

export type Avklaringstype = (typeof AVKLARINGSTYPER)[number];

export const WAYFINDER_PREFIX = 'wayfinder:';
export const WAYFINDER_MAP_LABEL = 'wayfinder:map';
export const WAYFINDER_TYPES = ['research', 'prototype', 'grilling', 'task'] as const;

export type WayfinderType = (typeof WAYFINDER_TYPES)[number];

export interface Assignee {
    login: string;
    avatarUrl: string | null;
}

export interface Issue {
    repository: string;
    number: number;
    title: string;
    url: string;
    state: 'OPEN' | 'CLOSED';
    closedAt: string | null;
    body: string;
    assignees: Assignee[];
    labels: string[];
    openBlockerCount: number;
    blockedBy: Blocker[];
}

export type Blocker = Omit<Issue, 'body' | 'blockedBy'>;

export interface Epic {
    slug: string;
    description: string | null;
}

export interface Ticket {
    id: string;
    number: number;
    title: string;
    url: string;
    status: Status;
    closedAt: string | null;
    fase: string | null;
    repos: string[];
    assignees: Assignee[];
    external: boolean;
    epic: string | null;
    avklaring: Avklaringstype | null;
    wayfinder: WayfinderType | null;
}

export interface Dependency {
    id: string;
    blocker: string;
    blocked: string;
}

export interface Spec {
    number: number;
    title: string;
    url: string;
}

export interface EpicGraph {
    epic: string;
    spec: Spec | null;
    tickets: Ticket[];
    dependencies: Dependency[];
    phases: Phase[];
    counts: Record<Status, number>;
}

export type TicketGraphData = Pick<EpicGraph, 'tickets' | 'dependencies' | 'phases'>;

export function ticketId(repository: string, number: number): string {
    return `${repository}#${number}`;
}

export function epicOf(labels: string[]): string | null {
    const label = labels.find((it) => it.startsWith(EPIC_PREFIX));
    return label ? label.slice(EPIC_PREFIX.length) : null;
}

export function avklaringstypeOf(labels: string[]): Avklaringstype | null {
    const types = labels.map((it) => it.startsWith(AVKLARING_PREFIX) && it.slice(AVKLARING_PREFIX.length));
    return AVKLARINGSTYPER.find((it) => types.includes(it)) ?? null;
}

export function wayfinderTypeOf(labels: string[]): WayfinderType | null {
    const types = labels.map((it) => it.startsWith(WAYFINDER_PREFIX) && it.slice(WAYFINDER_PREFIX.length));
    return WAYFINDER_TYPES.find((it) => types.includes(it)) ?? null;
}

export function deriveStatus(issue: {
    state: Issue['state'];
    labels: string[];
    assigneeCount: number;
    openBlockerCount: number;
}): Status {
    if (issue.state === 'CLOSED') return 'ferdig';
    if (issue.labels.includes(MANGLER_AVKLARING_LABEL) || avklaringstypeOf(issue.labels)) return 'mangler-avklaring';
    if (issue.assigneeCount > 0) return 'pågår';
    if (issue.openBlockerCount > 0) return 'blokkert';
    return 'klar';
}

export function countStatuses(statuses: Status[]): Record<Status, number> {
    const counts = Object.fromEntries(STATUSES.map((it) => [it, 0])) as Record<Status, number>;
    for (const status of statuses) counts[status]++;
    return counts;
}

export function isEpicDone(counts: Record<Status, number>): boolean {
    return counts.ferdig > 0 && STATUSES.every((it) => it === 'ferdig' || counts[it] === 0);
}

export const INACTIVE_AFTER_DAYS = 7;

export function isEpicInactive(lastUpdatedAt: string | null, now: Date): boolean {
    if (lastUpdatedAt === null) return true;
    return now.getTime() - Date.parse(lastUpdatedAt) > INACTIVE_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

export function parseFase(body: string): string | null {
    return body.match(/^\*\*Fase:\*\*\s*(.+?)\s*$/m)?.[1] ?? null;
}

export interface FaseInfo {
    name: string;
    description: string | null;
}

export function parseFaser(body: string): Map<string, FaseInfo> {
    const faser = new Map<string, FaseInfo>();
    if (typeof body !== 'string') return faser;
    const lines = body.split(/\r?\n/);
    const start = lines.findIndex((it) => /^(\*\*Faser:\*\*|#{2,3}\s+Faser)\s*$/.test(it.trim()));
    if (start < 0) return faser;

    for (const line of lines.slice(start + 1)) {
        const item = line.match(/^(?:[-*]\s+)?(\d+)[.:)]\s+(.+?)\s*$/);
        const fase = item && parseFaseItem(item[2]);
        if (item && fase) faser.set(item[1], fase);
        else if (/^#/.test(line) || (faser.size > 0 && /^\S/.test(line))) break;
    }
    return faser;
}

function parseFaseItem(text: string): FaseInfo | null {
    const bold = text.match(/^\*\*(.+?)\*\*\s*(.*)$/);
    const name = (bold ? bold[1] : text)
        .replace(/[.:]\s*$/, '')
        .replace(/^\*+|\*+$/g, '')
        .trim();
    const description = (bold?.[2] ?? '')
        .replace(/\s*Tickets?(?:er)?:.*$/, '')
        .replace(/`/g, '')
        .trim();
    return name ? { name, description: description || null } : null;
}

export function parseRepos(body: string): string[] {
    const line = body.match(/^\*\*Repo:\*\*(.*)$/m)?.[1];
    if (!line) return [];
    return [...line.matchAll(/`([^`]+)`/g)].map((it) => it[1]);
}

export function buildEpicGraph(epic: string, epicIssues: Issue[]): EpicGraph {
    const specIssue = epicIssues.find((it) => it.labels.includes(SPEC_LABEL));
    const spec = specIssue ? { number: specIssue.number, title: specIssue.title, url: specIssue.url } : null;
    const issues = epicIssues.filter((it) => !it.labels.includes(SPEC_LABEL));
    const { tickets, dependencies } = buildTickets(issues, epic);

    const sorted = [...tickets].sort((a, b) => Number(a.external) - Number(b.external) || a.number - b.number);
    const counts = countStatuses(sorted.filter((it) => !it.external).map((it) => it.status));

    const phases = derivePhases(sorted, dependencies, specIssue ? parseFaser(specIssue.body) : new Map());
    return { epic, spec, tickets: sorted, dependencies, phases, counts };
}

/**
 * Lager tickets av issuene i samme rekkefølge, med blokkeringene utenfor issuene til slutt.
 * `epic` er `null` når issuene ikke hører til en epic, for eksempel ticketene i et wayfinder-kart.
 */
export function buildTickets(issues: Issue[], epic: string | null): { tickets: Ticket[]; dependencies: Dependency[] } {
    const tickets = new Map<string, Ticket>();

    for (const issue of issues) {
        const id = ticketId(issue.repository, issue.number);
        tickets.set(id, {
            id,
            number: issue.number,
            title: issue.title,
            url: issue.url,
            status: deriveStatus({ ...issue, assigneeCount: issue.assignees.length }),
            closedAt: issue.closedAt,
            fase: parseFase(issue.body),
            repos: parseRepos(issue.body),
            assignees: issue.assignees,
            external: false,
            epic: epic ?? epicOf(issue.labels),
            avklaring: avklaringstypeOf(issue.labels),
            wayfinder: wayfinderTypeOf(issue.labels),
        });
    }

    const dependencies: Dependency[] = [];
    for (const issue of issues) {
        const blocked = ticketId(issue.repository, issue.number);
        for (const blocker of issue.blockedBy) {
            const id = ticketId(blocker.repository, blocker.number);
            if (!tickets.has(id)) {
                tickets.set(id, {
                    id,
                    number: blocker.number,
                    title: blocker.title,
                    url: blocker.url,
                    status: deriveStatus({ ...blocker, assigneeCount: blocker.assignees.length }),
                    closedAt: blocker.closedAt,
                    fase: null,
                    repos: [],
                    assignees: blocker.assignees,
                    external: true,
                    epic: epicOf(blocker.labels),
                    avklaring: avklaringstypeOf(blocker.labels),
                    wayfinder: wayfinderTypeOf(blocker.labels),
                });
            }
            dependencies.push({ id: `${id}->${blocked}`, blocker: id, blocked });
        }
    }

    const all = [...tickets.values()];
    return {
        tickets: [
            ...all.filter((it) => !it.external),
            ...all.filter((it) => it.external).sort((a, b) => a.number - b.number),
        ],
        dependencies,
    };
}
