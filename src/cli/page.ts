import type { Page } from '../types';

const WIDTH = 180;
const HEIGHT = 44;
const COLUMN = 230;
const ROW = 60;
const MARGIN = 20;
const SHOWN = 24;
const LOOP = 30;

const STYLE = `
body { color: var(--vscode-foreground); font-family: var(--vscode-font-family); padding: 0 16px; }
h1 { font-size: 1.2em; }
h2 { font-size: 1em; }
.drawing { overflow: auto; }
.edge { fill: none; stroke: var(--vscode-editorWidget-border, var(--vscode-foreground)); }
.head { fill: var(--vscode-foreground); }
.node { cursor: pointer; }
.node rect { fill: var(--vscode-editorWidget-background); stroke: var(--vscode-editorWidget-border, var(--vscode-foreground)); }
.node.centre rect { stroke: var(--vscode-focusBorder); stroke-width: 2; }
.node:hover rect, .node:focus rect { stroke: var(--vscode-focusBorder); stroke-width: 3; }
.node:focus { outline: none; }
.node text { fill: var(--vscode-editor-foreground); font-size: 12px; }
.node text.detail { fill: var(--vscode-descriptionForeground); font-size: 11px; }
button { background: none; border: 0; padding: 0; cursor: pointer; font: inherit; color: var(--vscode-textLink-foreground); }
button:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
li { margin: 4px 0; }
`;

const SCRIPT = `
const api = acquireVsCodeApi();
const open = (event) => {
  const target = event.target.closest('[data-index]');
  if (!target) return;
  event.preventDefault();
  api.postMessage({ open: Number(target.dataset.index) });
};
document.querySelector('.node.centre')?.scrollIntoView({ block: 'nearest', inline: 'center' });
document.addEventListener('click', open);
document.addEventListener('keydown', (event) => {
  if ((event.key === 'Enter' || event.key === ' ') && event.target.closest('g[data-index]')) {
    open(event);
  }
});
`;

/**
 * A drawing of calls as a page for a webview: an SVG drawing and the same as a
 * text list. Its content security policy only lets through the style and the
 * script that carry the nonce, and it loads nothing.
 *
 * @param page - What to draw.
 * @param nonce - A value that is new for each page.
 * @returns The HTML.
 */
export function renderPage(page: Page, nonce: string): string {
  return `<!DOCTYPE html>
<html lang="${escape(page.language)}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(page.title)}</title>
<style nonce="${nonce}">${STYLE}</style>
</head>
<body>
<h1>${escape(page.title)}</h1>
${page.notes.map((text) => `<p>${escape(text)}</p>`).join('\n')}
${drawing(page)}
${list(page)}
<script nonce="${nonce}">${SCRIPT}</script>
</body>
</html>`;
}

/**
 * A text safe to write in HTML, in content or in a quoted attribute.
 *
 * @param text - Any text.
 * @returns The text with the special characters replaced.
 */
export function escape(text: string): string {
  return text.replace(/[&<>"']/g, (found) => `&#${found.charCodeAt(0)};`);
}

function drawing(page: Page): string {
  if (!page.nodes.length) return '';
  const first = Math.min(...page.nodes.map((node) => node.level));
  const rows = new Map<number, number>();
  const places = page.nodes.map((node) => {
    const row = rows.get(node.level) ?? 0;
    rows.set(node.level, row + 1);
    return { x: MARGIN + (node.level - first) * COLUMN, y: MARGIN + row * ROW };
  });
  const width = Math.max(...places.map((place) => place.x)) + WIDTH + LOOP;
  const height = Math.max(...places.map((place) => place.y)) + HEIGHT + MARGIN;
  const edges = page.edges.map(({ from, to }) => {
    const start = places[from];
    const end = places[to];
    return start && end
      ? `<path class="edge" marker-end="url(#head)" d="${curve(start, end)}"/>`
      : '';
  });
  const nodes = page.nodes.map((node, index) => {
    const { x, y } = places[index] as { x: number; y: number };
    const full = `${node.label}, ${node.detail}`;
    return `<g class="node${node.centre ? ' centre' : ''}" data-index="${index}" tabindex="0" role="button" aria-label="${escape(full)}">
<title>${escape(full)}</title>
<rect x="${x}" y="${y}" width="${WIDTH}" height="${HEIGHT}" rx="4"/>
<text x="${x + 8}" y="${y + 18}">${escape(end(node.label, false))}</text>
<text class="detail" x="${x + 8}" y="${y + 35}">${escape(end(node.detail, true))}</text>
</g>`;
  });
  return `<div class="drawing">
<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="group" aria-label="${escape(page.drawingLabel)}">
<defs><marker id="head" viewBox="0 0 8 8" refX="8" refY="4" markerWidth="8" markerHeight="8" orient="auto"><path class="head" d="M0 0 8 4 0 8z"/></marker></defs>
${edges.join('\n')}
${nodes.join('\n')}
</svg>
</div>`;
}

/**
 * The line of a call: left to right between columns, around the right side
 * within one, and right to left for a call back to an earlier column.
 */
function curve(start: { x: number; y: number }, end: { x: number; y: number }): string {
  const y1 = start.y + HEIGHT / 2;
  const y2 = end.y + HEIGHT / 2;
  if (start.x === end.x) {
    const x = start.x + WIDTH;
    return `M${x} ${y1} C${x + LOOP} ${y1} ${x + LOOP} ${y2} ${x} ${y2}`;
  }
  const forward = end.x > start.x;
  const x1 = forward ? start.x + WIDTH : start.x;
  const x2 = forward ? end.x : end.x + WIDTH;
  const bend = forward ? LOOP : -LOOP;
  return `M${x1} ${y1} C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`;
}

function list(page: Page): string {
  if (!page.nodes.length) return '';
  const items = page.nodes.map(
    (node, index) =>
      `<li><button type="button" data-index="${index}">${escape(node.label)}</button> ${escape(
        [node.detail, node.relations].filter(Boolean).join('. '),
      )}</li>`,
  );
  return `<h2>${escape(page.listTitle)}</h2>
<ul>
${items.join('\n')}
</ul>`;
}

/** A text cut to the room of a box, keeping its start, or its end for a path. */
function end(text: string, keepEnd: boolean): string {
  if (text.length <= SHOWN) return text;
  return keepEnd ? `...${text.slice(-SHOWN + 3)}` : `${text.slice(0, SHOWN - 3)}...`;
}
