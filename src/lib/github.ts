import type { Avklaring } from './avklaringer';
import {
    AVKLARING_PREFIX,
    AVKLARINGSTYPER,
    avklaringstypeOf,
    countStatuses,
    deriveStatus,
    EPIC_PREFIX,
    epicOf,
    isEpicDone,
    MANGLER_AVKLARING_LABEL,
    SPEC_LABEL,
    type Assignee,
    type Blocker,
    type Epic,
    type Issue,
    type Status,
    ticketId,
    WAYFINDER_MAP_LABEL,
} from './tickets';
import { buildMapGraph, type MapGraph, type MapSummary } from './wayfinder';

export const OWNER = 'navikt';
export const REPO = 'sp-sas-issues';

export type Transport = <T>(query: string, variables: Record<string, unknown>) => Promise<T>;

// GitHub regner kostnaden ut fra hvor mange noder spørringen kan returnere, ikke hvor mange som finnes.
// Hver blokkerer koster to delforespørsler, så denne grensen styrer nesten hele kostnaden.
export const MAX_BLOCKERS = 20;

export const EPICS_QUERY = /* GraphQL */ `
    query Epics($owner: String!, $name: String!) {
        repository(owner: $owner, name: $name) {
            labels(first: 100, query: "epic:") {
                nodes {
                    name
                    description
                }
            }
        }
    }
`;

const ISSUE_NODE_FIELDS = /* GraphQL */ `
          number
          title
          url
          state
          closedAt
          updatedAt
          body
          repository {
            nameWithOwner
          }
          assignees(first: 10) {
            nodes {
              login
              avatarUrl
            }
          }
          labels(first: 20) {
            nodes {
              name
            }
          }
          issueDependenciesSummary {
            blockedBy
            totalBlockedBy
          }
          blockedBy(first: ${MAX_BLOCKERS}) {
            nodes {
              number
              title
              url
              state
              closedAt
              repository {
                nameWithOwner
              }
              assignees(first: 10) {
                nodes {
                  login
                  avatarUrl
                }
              }
              labels(first: 20) {
                nodes {
                  name
                }
              }
              issueDependenciesSummary {
                blockedBy
              }
            }
          }
`;

export const EPIC_ISSUES_QUERY = /* GraphQL */ `
  query EpicIssues($owner: String!, $name: String!, $label: String!, $cursor: String) {
    repository(owner: $owner, name: $name) {
      issues(first: 100, after: $cursor, labels: [$label], states: [OPEN, CLOSED]) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          ${ISSUE_NODE_FIELDS}
        }
      }
    }
  }
`;

// Et kart med flere tickets enn dette viser bare de første. Grensen styrer kostnaden sammen med MAX_BLOCKERS.
export const MAX_MAP_TICKETS = 50;

export const MAPS_QUERY = /* GraphQL */ `
    query Maps($owner: String!, $name: String!, $label: String!, $cursor: String) {
        repository(owner: $owner, name: $name) {
            issues(first: 50, after: $cursor, labels: [$label], states: [OPEN, CLOSED]) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    number
                    title
                    url
                    state
                    subIssues(first: ${MAX_MAP_TICKETS}) {
                        nodes {
                            state
                            assignees {
                                totalCount
                            }
                            labels(first: 20) {
                                nodes {
                                    name
                                }
                            }
                            issueDependenciesSummary {
                                blockedBy
                            }
                        }
                    }
                }
            }
        }
    }
`;

export const MAP_QUERY = /* GraphQL */ `
  query Map($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      issue(number: $number) {
        number
        title
        url
        state
        closedAt
        body
        labels(first: 20) {
          nodes {
            name
          }
        }
        subIssuesSummary {
          total
        }
        subIssues(first: ${MAX_MAP_TICKETS}) {
          nodes {
            ${ISSUE_NODE_FIELDS}
          }
        }
      }
    }
  }
`;

export const EPIC_SUMMARY_QUERY = /* GraphQL */ `
    query EpicSummary($owner: String!, $name: String!, $label: String!, $cursor: String) {
        repository(owner: $owner, name: $name) {
            issues(first: 100, after: $cursor, labels: [$label], states: [OPEN, CLOSED]) {
                pageInfo {
                    hasNextPage
                    endCursor
                }
                nodes {
                    state
                    closedAt
                    updatedAt
                    assignees {
                        totalCount
                    }
                    labels(first: 20) {
                        nodes {
                            name
                        }
                    }
                    issueDependenciesSummary {
                        blockedBy
                    }
                }
            }
        }
    }
`;

export const AVKLARING_LABELS = [...AVKLARINGSTYPER.map((it) => `${AVKLARING_PREFIX}${it}`), MANGLER_AVKLARING_LABEL];

export const AVKLARINGER_QUERY = /* GraphQL */ `
  query Avklaringer($owner: String!, $name: String!, $labels: [String!], $cursor: String) {
    repository(owner: $owner, name: $name) {
      issues(first: 100, after: $cursor, labels: $labels, states: [OPEN]) {
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          number
          title
          url
          repository {
            nameWithOwner
          }
          assignees(first: 10) {
            nodes {
              login
              avatarUrl
            }
          }
          labels(first: 20) {
            nodes {
              name
            }
          }
          blocking(first: ${MAX_BLOCKERS}) {
            nodes {
              number
              title
              url
              state
              repository {
                nameWithOwner
              }
              labels(first: 20) {
                nodes {
                  name
                }
              }
            }
          }
        }
      }
    }
  }
`;

interface Nodes<T> {
    nodes: T[];
}

interface IssueFields {
    number: number;
    title: string;
    url: string;
    state: 'OPEN' | 'CLOSED';
    closedAt: string | null;
    repository: { nameWithOwner: string };
    assignees: Nodes<{ login: string; avatarUrl: string | null }>;
    labels: Nodes<{ name: string }>;
}

interface BlockerNode extends IssueFields {
    issueDependenciesSummary: { blockedBy: number };
}

interface IssueNode extends IssueFields {
    updatedAt: string;
    body: string;
    issueDependenciesSummary: { blockedBy: number; totalBlockedBy: number };
    blockedBy: Nodes<BlockerNode>;
}

interface SummaryNode {
    state: 'OPEN' | 'CLOSED';
    closedAt: string | null;
    updatedAt: string;
    assignees: { totalCount: number };
    labels: Nodes<{ name: string }>;
    issueDependenciesSummary: { blockedBy: number };
}

interface AvklaringNode extends Omit<IssueFields, 'state' | 'closedAt'> {
    blocking: Nodes<Omit<IssueFields, 'assignees' | 'closedAt'>>;
}

interface Page<T> {
    repository: {
        issues: Nodes<T> & { pageInfo: { hasNextPage: boolean; endCursor: string | null } };
    };
}

export interface EpicsResponse {
    repository: { labels: Nodes<{ name: string; description: string | null }> };
}

export type EpicIssuesResponse = Page<IssueNode>;
export type EpicSummaryResponse = Page<SummaryNode>;
export type AvklaringerResponse = Page<AvklaringNode>;

interface MapSummaryNode {
    number: number;
    title: string;
    url: string;
    state: 'OPEN' | 'CLOSED';
    subIssues: Nodes<Omit<SummaryNode, 'closedAt' | 'updatedAt'>>;
}

export type MapsResponse = Page<MapSummaryNode>;

export interface MapResponse {
    repository: {
        issue:
            | (Omit<IssueFields, 'repository' | 'assignees'> & {
                  body: string;
                  subIssuesSummary: { total: number };
                  subIssues: Nodes<IssueNode>;
              })
            | null;
    };
}

export interface EpicSummary {
    counts: Record<Status, number>;
    deliveredAt: string | null;
    lastUpdatedAt: string | null;
}

export async function fetchEpics(transport: Transport): Promise<Epic[]> {
    const data = await transport<EpicsResponse>(EPICS_QUERY, { owner: OWNER, name: REPO });
    return data.repository.labels.nodes
        .filter((it) => it.name.startsWith(EPIC_PREFIX))
        .map((it) => ({ slug: it.name.slice(EPIC_PREFIX.length), description: it.description || null }))
        .sort((a, b) => a.slug.localeCompare(b.slug, 'nb'));
}

export async function fetchEpicIssues(transport: Transport, epic: string): Promise<Issue[]> {
    const nodes = await fetchAllPages<IssueNode>(transport, EPIC_ISSUES_QUERY, epicVariables(epic));
    return nodes.map(toIssue);
}

export async function fetchEpicSummary(transport: Transport, epic: string): Promise<EpicSummary> {
    const nodes = await fetchAllPages<SummaryNode>(transport, EPIC_SUMMARY_QUERY, epicVariables(epic));
    const issues = nodes.filter((it) => !it.labels.nodes.some((label) => label.name === SPEC_LABEL));
    const counts = countStatuses(
        issues.map((it) =>
            deriveStatus({
                state: it.state,
                labels: it.labels.nodes.map((label) => label.name),
                assigneeCount: it.assignees.totalCount,
                openBlockerCount: it.issueDependenciesSummary.blockedBy,
            }),
        ),
    );
    const deliveredAt = isEpicDone(counts) ? latest(issues.map((it) => it.closedAt)) : null;
    const lastUpdatedAt = latest(nodes.map((it) => it.updatedAt));

    return { counts, deliveredAt, lastUpdatedAt };
}

export async function fetchAvklaringer(transport: Transport): Promise<Avklaring[]> {
    const nodes = await fetchAllPages<AvklaringNode>(transport, AVKLARINGER_QUERY, { labels: AVKLARING_LABELS });
    return nodes.map((node) => {
        const labels = node.labels.nodes.map((it) => it.name);
        return {
            id: ticketId(node.repository.nameWithOwner, node.number),
            number: node.number,
            title: node.title,
            url: node.url,
            type: avklaringstypeOf(labels),
            epic: epicOf(labels),
            assignees: node.assignees.nodes.map((it): Assignee => ({
                login: it.login,
                avatarUrl: it.avatarUrl || null,
            })),
            blocks: node.blocking.nodes
                .filter((it) => it.state === 'OPEN')
                .map((it) => ({
                    id: ticketId(it.repository.nameWithOwner, it.number),
                    number: it.number,
                    title: it.title,
                    url: it.url,
                    epic: epicOf(it.labels.nodes.map((label) => label.name)),
                })),
        };
    });
}

export async function fetchMaps(transport: Transport): Promise<MapSummary[]> {
    const nodes = await fetchAllPages<MapSummaryNode>(transport, MAPS_QUERY, { label: WAYFINDER_MAP_LABEL });
    return nodes
        .map((node) => ({
            number: node.number,
            title: node.title,
            url: node.url,
            state: node.state,
            counts: countStatuses(
                node.subIssues.nodes.map((it) =>
                    deriveStatus({
                        state: it.state,
                        labels: it.labels.nodes.map((label) => label.name),
                        assigneeCount: it.assignees.totalCount,
                        openBlockerCount: it.issueDependenciesSummary.blockedBy,
                    }),
                ),
            ),
        }))
        .sort((a, b) => b.number - a.number);
}

/** Gir `null` når issuet ikke finnes eller ikke er et wayfinder-kart. */
export async function fetchMap(transport: Transport, number: number): Promise<MapGraph | null> {
    const data = await transport<MapResponse>(MAP_QUERY, { owner: OWNER, name: REPO, number });
    const issue = data.repository.issue;
    if (!issue || !issue.labels.nodes.some((it) => it.name === WAYFINDER_MAP_LABEL)) return null;
    if (issue.subIssuesSummary.total > issue.subIssues.nodes.length) {
        console.warn(
            `Kartet ${OWNER}/${REPO}#${number} har ${issue.subIssuesSummary.total} tickets, men siden viser bare ${MAX_MAP_TICKETS}`,
        );
    }
    return buildMapGraph(
        {
            number: issue.number,
            title: issue.title,
            url: issue.url,
            state: issue.state,
            closedAt: issue.closedAt,
            body: issue.body,
        },
        issue.subIssues.nodes.map(toIssue),
    );
}

function latest(timestamps: (string | null)[]): string | null {
    return (
        timestamps.filter((it): it is string => it !== null).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
    );
}

function epicVariables(epic: string) {
    return { label: `${EPIC_PREFIX}${epic}` };
}

async function fetchAllPages<T>(transport: Transport, query: string, variables: Record<string, unknown>): Promise<T[]> {
    const nodes: T[] = [];
    let cursor: string | null = null;
    do {
        const data: Page<T> = await transport<Page<T>>(query, { owner: OWNER, name: REPO, ...variables, cursor });
        const page = data.repository.issues;
        nodes.push(...page.nodes);
        cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
    } while (cursor);
    return nodes;
}

function toIssue(node: IssueNode): Issue {
    if (node.issueDependenciesSummary.totalBlockedBy > node.blockedBy.nodes.length) {
        console.warn(
            `${node.repository.nameWithOwner}#${node.number} har ${node.issueDependenciesSummary.totalBlockedBy} blokkeringer, men grafen viser bare ${MAX_BLOCKERS}`,
        );
    }
    return {
        ...toCommonFields(node),
        body: node.body,
        openBlockerCount: node.issueDependenciesSummary.blockedBy,
        blockedBy: node.blockedBy.nodes.map(toBlocker),
    };
}

function toBlocker(node: BlockerNode): Blocker {
    return {
        ...toCommonFields(node),
        openBlockerCount: node.issueDependenciesSummary.blockedBy,
    };
}

function toCommonFields(node: IssueFields) {
    return {
        repository: node.repository.nameWithOwner,
        number: node.number,
        title: node.title,
        url: node.url,
        state: node.state,
        closedAt: node.closedAt,
        assignees: node.assignees.nodes.map((it): Assignee => ({ login: it.login, avatarUrl: it.avatarUrl || null })),
        labels: node.labels.nodes.map((it) => it.name),
    };
}
