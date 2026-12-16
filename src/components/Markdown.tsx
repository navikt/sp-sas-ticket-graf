import { parseBlocks, parseInline, type ListItem } from '@/lib/markdown';

export function Markdown({ text, className = '' }: { text: string; className?: string }) {
    return (
        <div className={`space-y-2 ${className}`}>
            {parseBlocks(text).map((block, index) =>
                block.type === 'paragraph' ? (
                    <p key={index}>
                        <InlineText text={block.text} />
                    </p>
                ) : (
                    <List key={index} items={block.items} />
                ),
            )}
        </div>
    );
}

function List({ items }: { items: ListItem[] }) {
    return (
        <ul className="list-disc space-y-1 pl-5 marker:text-slate-400">
            {items.map((item, index) => (
                <li key={index}>
                    <InlineText text={item.text} />
                    {item.children.length > 0 && (
                        <div className="mt-1">
                            <List items={item.children} />
                        </div>
                    )}
                </li>
            ))}
        </ul>
    );
}

function InlineText({ text }: { text: string }) {
    return parseInline(text).map((it, index) => {
        switch (it.type) {
            case 'code':
                return (
                    <code key={index} className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em]">
                        {it.text}
                    </code>
                );
            case 'bold':
                return (
                    <strong key={index} className="font-semibold text-slate-900">
                        {it.text}
                    </strong>
                );
            case 'link':
                return (
                    <a
                        key={index}
                        href={it.href}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-700 hover:underline"
                    >
                        {it.text}
                    </a>
                );
            default:
                return <span key={index}>{it.text}</span>;
        }
    });
}
