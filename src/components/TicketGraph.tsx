'use client';

import '@xyflow/react/dist/style.css';

import Link from 'next/link';
import { useEffect, useRef, useState, type RefObject } from 'react';

import type { FaseNode, FlowNode, TicketNode } from '@/lib/flow';
import { statusStyle } from '@/lib/status-style';
import {
    Background,
    BackgroundVariant,
    Controls,
    Handle,
    MiniMap,
    Panel,
    Position,
    ReactFlow,
    useReactFlow,
    type Edge,
    type NodeProps,
} from '@xyflow/react';

import { Avatar } from './Avatar';
import { AvklaringChip } from './AvklaringChip';
import { IssueTitle } from './IssueTitle';
import { StatusBadge } from './StatusBadge';
import { WayfinderChip } from './WayfinderChip';

const MAX_REPOS = 2;

function TicketCard({ data }: NodeProps<TicketNode>) {
    const { ticket, closedLabel, closesPhase, next } = data;
    const style = statusStyle[ticket.status];
    const extraRepos = ticket.repos.length - MAX_REPOS;

    return (
        <div
            data-testid="ticket"
            data-number={ticket.number}
            data-status={ticket.status}
            data-external={ticket.external}
            data-closes-phase={closesPhase ?? undefined}
            data-next={next || undefined}
            className={`group relative flex h-full w-full flex-col overflow-hidden rounded-xl border py-2.5 pr-3 pl-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${style.card} ${ticket.external ? 'border-dashed opacity-90' : ''} ${closesPhase ? 'ring-2 ring-slate-900/10 ring-offset-1' : ''} ${next ? 'ring-2 ring-amber-400 ring-offset-2' : ''}`}
        >
            <span className={`absolute inset-y-0 left-0 w-1.5 ${style.accent}`} aria-hidden />
            <Handle type="target" position={Position.Left} className="!h-2 !w-2 !border-0 !bg-slate-300 !opacity-0" />
            <Handle type="source" position={Position.Right} className="!h-2 !w-2 !border-0 !bg-slate-300 !opacity-0" />

            <div className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                    <span className="font-mono text-xs font-medium text-slate-500">#{ticket.number}</span>
                    {ticket.avklaring && <AvklaringChip type={ticket.avklaring} />}
                    {ticket.wayfinder && <WayfinderChip type={ticket.wayfinder} />}
                    {next && (
                        <span
                            data-testid="neste"
                            title="Den første ticketen på frontieren i kartets rekkefølge"
                            className="shrink-0 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-semibold text-amber-950"
                        >
                            Neste
                        </span>
                    )}
                    {closesPhase && (
                        <span
                            data-testid="closes-phase"
                            title={`Når denne er ferdig, er fase ${closesPhase} ferdig`}
                            className="flex items-center gap-1 truncate rounded-md bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-white"
                        >
                            <FlagIcon />
                            Avslutter fase {closesPhase}
                        </span>
                    )}
                </span>
                <StatusBadge status={ticket.status} />
            </div>

            {ticket.external && ticket.epic && (
                <Link
                    href={`/${ticket.epic}`}
                    className="nodrag relative z-10 mt-1 w-fit truncate text-[11px] font-medium text-violet-700 hover:underline"
                >
                    ↗ {ticket.epic}
                </Link>
            )}

            <a
                href={ticket.url}
                target="_blank"
                rel="noreferrer"
                title={ticket.title}
                className="nodrag mt-1 line-clamp-2 text-[13px] leading-snug font-semibold text-slate-900 group-hover:text-blue-700 after:absolute after:inset-0 after:content-['']"
            >
                <IssueTitle title={ticket.title} />
            </a>

            <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
                <div className="flex min-w-0 flex-wrap gap-1">
                    {ticket.repos.slice(0, MAX_REPOS).map((repo) => (
                        <span
                            key={repo}
                            className="truncate rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600"
                        >
                            {repo}
                        </span>
                    ))}
                    {extraRepos > 0 && (
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                            +{extraRepos}
                        </span>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                    {closedLabel && (
                        <span className="text-[11px] whitespace-nowrap text-emerald-700" data-testid="closed-at">
                            ✓ {closedLabel}
                        </span>
                    )}
                    <div className="flex -space-x-1.5">
                        {ticket.assignees.map((it) => (
                            <Avatar key={it.login} assignee={it} />
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

const faseStyle = {
    ferdig: {
        box: 'border-emerald-300 bg-emerald-50/70',
        title: 'text-emerald-800',
        badge: 'bg-emerald-600 text-white',
    },
    pågår: { box: 'border-sky-200 bg-white/80', title: 'text-slate-600', badge: 'bg-sky-100 text-sky-800' },
    'ikke startet': {
        box: 'border-dashed border-slate-300 bg-white/60',
        title: 'text-slate-500',
        badge: 'bg-slate-100 text-slate-500',
    },
} as const;

function FaseGroup({ data }: NodeProps<FaseNode>) {
    const { phase, finishedLabel } = data;
    const style = faseStyle[phase.status];

    return (
        <div
            data-testid="fase"
            data-fase={phase.key}
            data-status={phase.status}
            className={`h-full w-full rounded-3xl border-2 ${style.box}`}
        >
            <div className="flex items-center gap-2 px-6 pt-3.5">
                <span className={`shrink-0 text-xs font-bold tracking-[0.12em] uppercase ${style.title}`}>
                    Fase {phase.key}
                </span>
                {phase.name && (
                    <span className={`truncate text-xs font-medium ${style.title}`} title={phase.name}>
                        · {phase.name}
                    </span>
                )}
                <span
                    data-testid="fase-status"
                    className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${style.badge}`}
                >
                    {phase.status === 'ferdig'
                        ? `✓ Ferdig ${finishedLabel ?? ''}`.trim()
                        : `${phase.done}/${phase.total} ferdig`}
                </span>
            </div>
        </div>
    );
}

function FlagIcon() {
    return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 shrink-0" fill="currentColor" aria-hidden>
            <path d="M3 1.5a.75.75 0 0 1 .75.75V3h8.69a.5.5 0 0 1 .4.8L11.5 5.75l1.34 1.95a.5.5 0 0 1-.4.8H3.75v6.25a.75.75 0 0 1-1.5 0V2.25A.75.75 0 0 1 3 1.5Z" />
        </svg>
    );
}

function FullscreenButton({ target }: { target: RefObject<HTMLDivElement | null> }) {
    const { fitView } = useReactFlow();
    const [fullscreen, setFullscreen] = useState(false);

    useEffect(() => {
        const onChange = () => {
            setFullscreen(document.fullscreenElement === target.current);
            // Vent til nettleseren har endret størrelsen på grafen før den tilpasses skjermen.
            requestAnimationFrame(() => fitView({ padding: 0.08 }));
        };
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, [fitView, target]);

    const toggle = () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void target.current?.requestFullscreen();
    };
    const label = fullscreen ? 'Avslutt fullskjerm' : 'Vis i fullskjerm';

    return (
        <Panel position="top-right">
            <button
                type="button"
                onClick={toggle}
                aria-pressed={fullscreen}
                title={label}
                data-testid="fullskjerm"
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
                <FullscreenIcon exit={fullscreen} />
                {label}
            </button>
        </Panel>
    );
}

function FullscreenIcon({ exit }: { exit: boolean }) {
    return (
        <svg
            viewBox="0 0 16 16"
            className="h-3.5 w-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden
        >
            {exit ? (
                <path d="M6 2v4H2M10 2v4h4M6 14v-4H2M10 14v-4h4" strokeLinecap="round" strokeLinejoin="round" />
            ) : (
                <path d="M2 6V2h4M14 6V2h-4M2 10v4h4M14 10v4h-4" strokeLinecap="round" strokeLinejoin="round" />
            )}
        </svg>
    );
}

const nodeTypes = { ticket: TicketCard, fase: FaseGroup };

export function TicketGraph({ nodes, edges }: { nodes: FlowNode[]; edges: Edge[] }) {
    const container = useRef<HTMLDivElement>(null);

    return (
        <div ref={container} className="h-full w-full bg-slate-50">
            <ReactFlow
                nodes={nodes}
                edges={edges}
                nodeTypes={nodeTypes}
                nodesDraggable={false}
                nodesConnectable={false}
                elementsSelectable={false}
                fitView
                fitViewOptions={{ padding: 0.08 }}
                minZoom={0.2}
                maxZoom={1.75}
                forceColorMode="light"
            >
                <Background variant={BackgroundVariant.Dots} gap={20} size={1.2} color="#cbd5e1" />
                <Controls showInteractive={false} position="bottom-left" />
                <MiniMap
                    pannable
                    zoomable
                    position="bottom-right"
                    className="!rounded-xl !border !border-slate-200 !shadow-sm"
                    style={{ width: 168, height: 108 }}
                    maskColor="rgba(241,245,249,0.7)"
                    nodeBorderRadius={8}
                    nodeColor={(node) =>
                        node.type === 'ticket' ? statusStyle[(node as TicketNode).data.ticket.status].color : '#f1f5f9'
                    }
                />
                <FullscreenButton target={container} />
            </ReactFlow>
        </div>
    );
}
