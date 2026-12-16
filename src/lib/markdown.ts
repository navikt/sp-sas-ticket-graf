export type Inline =
    | { type: 'text'; text: string }
    | { type: 'code'; text: string }
    | { type: 'bold'; text: string }
    | { type: 'link'; text: string; href: string };

export interface ListItem {
    text: string;
    children: ListItem[];
}

export type Block = { type: 'paragraph'; text: string } | { type: 'list'; items: ListItem[] };

const LIST_ITEM = /^(\s*)[-*]\s+(.*)$/;

export function parseBlocks(markdown: string): Block[] {
    const blocks: Block[] = [];
    let paragraph: string[] = [];
    let stack: { indent: number; items: ListItem[] }[] = [];

    const flushParagraph = () => {
        if (paragraph.length > 0) blocks.push({ type: 'paragraph', text: paragraph.join(' ') });
        paragraph = [];
    };
    const closeList = () => (stack = []);

    for (const line of markdown.split(/\r?\n/)) {
        const item = line.match(LIST_ITEM);
        if (item) {
            flushParagraph();
            const indent = item[1].length;
            const entry: ListItem = { text: item[2].trim(), children: [] };
            if (stack.length === 0) {
                const items: ListItem[] = [];
                blocks.push({ type: 'list', items });
                stack.push({ indent, items });
            }
            while (stack.length > 1 && indent < stack.at(-1)!.indent) stack.pop();
            const top = stack.at(-1)!;
            if (indent > top.indent && top.items.length > 0) {
                const children = top.items.at(-1)!.children;
                stack.push({ indent, items: children });
                children.push(entry);
            } else {
                top.items.push(entry);
            }
        } else if (line.trim() === '') {
            flushParagraph();
        } else if (stack.length > 0 && /^\s+/.test(line)) {
            const items = stack.at(-1)!.items;
            items.at(-1)!.text += ` ${line.trim()}`;
        } else {
            closeList();
            paragraph.push(line.trim());
        }
    }
    flushParagraph();
    return blocks;
}

const INLINE = /`([^`]+)`|\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;

export function parseInline(text: string): Inline[] {
    const result: Inline[] = [];
    let last = 0;
    for (const match of text.matchAll(INLINE)) {
        if (match.index > last) result.push({ type: 'text', text: text.slice(last, match.index) });
        const [all, code, bold, linkText, href] = match;
        if (code !== undefined) result.push({ type: 'code', text: code });
        else if (bold !== undefined) result.push({ type: 'bold', text: bold });
        else if (/^https?:\/\//.test(href)) result.push({ type: 'link', text: linkText, href });
        else result.push({ type: 'text', text: all });
        last = match.index + all.length;
    }
    if (last < text.length) result.push({ type: 'text', text: text.slice(last) });
    return result;
}
