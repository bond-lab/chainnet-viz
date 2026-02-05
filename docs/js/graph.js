// ChainNet Visualizer - Static Version
// Uses pre-built sense data from OEWN (via local wn library)

import { boxWidth, boxHeight, wrapText } from './helpers.js';

// Color constants
const COLOR_METONYMY = "#FE6F5E";
const COLOR_METAPHOR = "#9B30FF";
const SYMBOL_METAPHOR = "\u21DD";  // ⇝
const SYMBOL_METONYMY = "\u21A6";  // ↦
const TOOLTIP_METAPHOR = `<b>\u21DD Metaphor</b><br>A figure of speech in which an expression is used to refer to something that it does not literally denote in order to suggest a similarity`;
const TOOLTIP_METONYMY = `<b>\u21A6 Metonymy</b><br>Substituting the name of an attribute or feature for the name of the thing itself (as in \u2018they counted heads\u2019)`;

// SVG dimensions
const width = 1200, height = 800;
const picsize = 40;
const textPadding = 15;

// Global data
let chainnetData = null;
let sensesData = null;
let araasacData = null;

function lemmaFromSenseKey(sk) {
    return sk.split('%')[0];
}

function getOEWNUrl(senseKey) {
    const lemma = lemmaFromSenseKey(senseKey);
    return `https://en-word.net/lemma/${encodeURIComponent(lemma)}`;
}

// Load static data files
async function loadData() {
    const [chainnetResp, sensesResp, araasacResp] = await Promise.all([
        fetch('data/chainnet.json'),
        fetch('data/senses.json'),
        fetch('data/araasac-ili.json')
    ]);
    chainnetData = await chainnetResp.json();
    sensesData = await sensesResp.json();
    araasacData = await araasacResp.json();
}

// Get lemma data from chainnet
function getLemmaData(lemma) {
    const senses = new Set();
    const links = [];
    if (chainnetData?.[lemma]) {
        for (const fromSk in chainnetData[lemma]) {
            senses.add(fromSk);
            for (const toSk in chainnetData[lemma][fromSk]) {
                senses.add(toSk);
                links.push([fromSk, toSk, chainnetData[lemma][fromSk][toSk]]);
            }
        }
    }
    return { nodes: Array.from(senses), links };
}

// Get sense data from pre-loaded senses.json
function getSenseData(senseKey) {
    return sensesData?.[senseKey] || null;
}

// Get ARASAAC picture URL from an ILI
function arasaacUrlFromIli(ili, lemma) {
    if (!araasacData?.[ili]) return null;
    const iliData = araasacData[ili];
    const araId = iliData[lemma]?.[0] || Object.values(iliData)[0]?.[0];
    return araId ? `https://static.arasaac.org/pictograms/${araId}/${araId}_300.png` : null;
}

// Get ARASAAC picture, with hypernym fallback
// Returns { url, indirect } where indirect=true means it's from a hypernym
function getArasaacPicture(sense, lemma) {
    const direct = arasaacUrlFromIli(sense.i, lemma);
    if (direct) return { url: direct, indirect: false };

    // Try direct hypernym ILIs as fallback
    if (sense.h) {
        for (const hili of sense.h) {
            const fallback = arasaacUrlFromIli(hili, lemma);
            if (fallback) return { url: fallback, indirect: true };
        }
    }
    return null;
}

// Tooltip div (created once)
const tooltip = d3.select("body").append("div")
    .style("position", "absolute")
    .style("background", "white")
    .style("border", "1px solid #ccc")
    .style("border-radius", "4px")
    .style("padding", "6px 10px")
    .style("font-size", "12px")
    .style("max-width", "300px")
    .style("box-shadow", "0 2px 6px rgba(0,0,0,0.15)")
    .style("pointer-events", "none")
    .style("opacity", 0);

// Initialize SVG
function initializeSVG() {
    d3.select("#container").style("width", "100%").style("overflow", "auto");
    const svg = d3.select("#container").append("svg")
        .attr("width", width).attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    svg.append("defs").selectAll("marker")
        .data(["M", "N"]).enter().append("marker")
        .attr("id", d => `${d}-arrow`)
        .attr("viewBox", "0 -5 10 10").attr("refX", 100).attr("refY", 0)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
        .append("path").attr("d", "M0,-5L10,0L0,5")
        .attr("fill", d => d === "M" ? COLOR_METAPHOR : COLOR_METONYMY);

    return svg;
}

// Create nodes and links
function createNodesAndLinks(svg, data) {
    const nodesData = data.nodes.map(id => ({ id }));
    const nodeById = new Map(nodesData.map(n => [n.id, n]));
    const linksData = data.links.map(([s, t, type]) => ({
        source: nodeById.get(s), target: nodeById.get(t), type
    })).filter(l => l.source && l.target);

    // Draw links
    svg.selectAll(".link").data(linksData).enter().append("line")
        .attr("class", "link").attr("stroke-width", 2)
        .attr("stroke", d => d.type === "M" ? COLOR_METAPHOR : COLOR_METONYMY)
        .attr("marker-end", d => `url(#${d.type}-arrow)`);

    // Link symbols (⇝ for metaphor, ↦ for metonymy) — tooltip on hover
    svg.selectAll(".link-label").data(linksData).enter().append("text")
        .attr("class", "link-label").attr("font-size", 18).attr("font-weight", "bold")
        .attr("text-anchor", "middle").attr("dominant-baseline", "central")
        .attr("fill", d => d.type === "M" ? COLOR_METAPHOR : COLOR_METONYMY)
        .style("cursor", "default")
        .text(d => d.type === "M" ? SYMBOL_METAPHOR : SYMBOL_METONYMY)
        .on("mouseenter", (e, d) => {
            tooltip.html(d.type === "M" ? TOOLTIP_METAPHOR : TOOLTIP_METONYMY)
                .style("opacity", 1)
                .style("left", (e.pageX + 12) + "px")
                .style("top", (e.pageY - 10) + "px");
        })
        .on("mousemove", (e) => {
            tooltip.style("left", (e.pageX + 12) + "px")
                .style("top", (e.pageY - 10) + "px");
        })
        .on("mouseleave", () => tooltip.style("opacity", 0));

    const incomingLinks = {};
    linksData.forEach(l => { if (!incomingLinks[l.target.id]) incomingLinks[l.target.id] = l.type; });

    // Draw nodes
    const node = svg.selectAll(".node-group").data(nodesData).enter().append("g")
        .attr("class", "node-group").style("cursor", "pointer")
        .on("click", (e, d) => window.open(getOEWNUrl(d.id), '_blank'));

    // Add clipPath definitions for each node
    const defs = svg.select("defs");
    nodesData.forEach((n, i) => {
        defs.append("clipPath").attr("id", `clip-${i}`)
            .append("rect")
            .attr("x", -boxWidth/2).attr("y", -boxHeight/2)
            .attr("width", boxWidth).attr("height", boxHeight)
            .attr("rx", 10).attr("ry", 10);
    });

    node.append("rect")
        .attr("width", boxWidth).attr("height", boxHeight)
        .attr("x", -boxWidth/2).attr("y", -boxHeight/2)
        .attr("fill", "rgba(255,255,255,0.9)").attr("stroke-width", 2).attr("rx", 10).attr("ry", 10)
        .attr("stroke", d => incomingLinks[d.id]
            ? (incomingLinks[d.id] === "M" ? COLOR_METAPHOR : COLOR_METONYMY) : "black");

    // Populate nodes with sense data
    for (let ni = 0; ni < nodesData.length; ni++) {
        const n = nodesData[ni];
        const g = node.filter(d => d.id === n.id);
        const sense = getSenseData(n.id);
        const lemma = lemmaFromSenseKey(n.id);

        if (!sense) {
            g.append("text").attr("text-anchor", "middle").attr("y", 0)
                .attr("font-weight", "bold").attr("font-size", 12).text(lemma);
            continue;
        }

        // Tooltip on hover
        g.on("mouseenter", (e) => {
            tooltip.html(`<em>${sense.s.join(", ")}</em><br>${sense.d}`)
                .style("opacity", 1)
                .style("left", (e.pageX + 12) + "px")
                .style("top", (e.pageY - 10) + "px");
        })
        .on("mousemove", (e) => {
            tooltip.style("left", (e.pageX + 12) + "px")
                .style("top", (e.pageY - 10) + "px");
        })
        .on("mouseleave", () => {
            tooltip.style("opacity", 0);
        });

        // Clipped content group
        const content = g.append("g").attr("clip-path", `url(#clip-${ni})`);

        // Picture (top-right corner)
        const pic = getArasaacPicture(sense, lemma);
        if (pic) {
            const imgX = boxWidth/2 - picsize - 5;
            const imgY = -boxHeight/2 + 5;
            content.append("image").attr("xlink:href", pic.url)
                .attr("width", picsize).attr("height", picsize)
                .attr("x", imgX).attr("y", imgY);
            if (pic.indirect) {
                // Dashed border to indicate image is from a hypernym
                content.append("rect")
                    .attr("x", imgX).attr("y", imgY)
                    .attr("width", picsize).attr("height", picsize)
                    .attr("fill", "none")
                    .attr("stroke", "#999")
                    .attr("stroke-width", 1.5)
                    .attr("stroke-dasharray", "3,2");
            }
        }

        // Synonyms (top-left, leaving room for picture)
        const synWidth = pic ? boxWidth - picsize - 20 : boxWidth - 2 * textPadding;
        const synLines = wrapText(sense.s.join(", "), synWidth);
        let yPos = -boxHeight/2 + textPadding + 10;
        synLines.forEach((line, i) => {
            content.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 14)
                .attr("font-weight", "bold").attr("font-size", 12).text(line);
        });
        yPos += synLines.length * 14 + 8;

        // Definition (below synonyms)
        const defLines = wrapText(sense.d, boxWidth - 2 * textPadding);
        defLines.forEach((line, i) => {
            content.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 12).attr("font-size", 10).text(line);
        });
    }

    return { node, nodesData, linksData };
}

// Layout design: see docs/LAYOUT.md for rationale.
function computeLayout(nodesData, linksData) {
    const targets = new Set(linksData.map(l => l.target.id));

    // Build adjacency with link types
    const children = new Map();
    linksData.forEach(l => {
        const sid = l.source.id, tid = l.target.id;
        if (!children.has(sid)) children.set(sid, []);
        children.get(sid).push({ id: tid, type: l.type });
    });

    // BFS to assign grid positions
    const pos = new Map();
    const roots = nodesData.filter(n => !targets.has(n.id));
    roots.forEach((n, i) => pos.set(n.id, { row: 0, col: i }));

    const queue = [...roots.map(n => n.id)];
    let qi = 0;
    while (qi < queue.length) {
        const id = queue[qi++];
        const { row: r, col: c } = pos.get(id);
        const ch = (children.get(id) || []).filter(x => !pos.has(x.id));
        const metCh  = ch.filter(x => x.type === "M");
        const metoCh = ch.filter(x => x.type === "N");

        // Metaphor children: below parent (row + 1), spread cols if several
        metCh.forEach((child, i) => {
            const offset = (i - (metCh.length - 1) / 2) * 0.8;
            pos.set(child.id, { row: r + 1, col: c + offset });
            queue.push(child.id);
        });

        // Metonymy children: beside parent (col + 1), spread rows if several
        metoCh.forEach((child, i) => {
            const offset = (i - (metoCh.length - 1) / 2) * 0.8;
            pos.set(child.id, { row: r + offset, col: c + 1 });
            queue.push(child.id);
        });
    }

    // Handle any unvisited nodes
    nodesData.forEach(n => { if (!pos.has(n.id)) pos.set(n.id, { row: 0, col: 0 }); });

    // Guarantee roots (row 0) stay above every other node: if any
    // non-root ended up at row <= 0 (via metonymy spread), shift all
    // non-root rows down so the smallest is at least 0.5.
    const rootIds = new Set(roots.map(n => n.id));
    let minNonRoot = Infinity;
    for (const [id, p] of pos) {
        if (!rootIds.has(id)) minNonRoot = Math.min(minNonRoot, p.row);
    }
    if (Number.isFinite(minNonRoot) && minNonRoot < 0.5) {
        const shift = 0.5 - minNonRoot;
        for (const [id, p] of pos) {
            if (!rootIds.has(id)) p.row += shift;
        }
    }

    let minRow = Infinity, maxRow = -Infinity, minCol = Infinity, maxCol = -Infinity;
    for (const { row: r, col: c } of pos.values()) {
        minRow = Math.min(minRow, r); maxRow = Math.max(maxRow, r);
        minCol = Math.min(minCol, c); maxCol = Math.max(maxCol, c);
    }

    return { pos, minRow, maxRow, minCol, maxCol };
}

// Force simulation with 2-D grid layout (metaphor ↕, metonymy ↔)
function startSimulation(nodesData, linksData, svg) {
    const { pos, minRow, maxRow, minCol, maxCol } = computeLayout(nodesData, linksData);
    const topMargin = 60;
    const pad = 10;
    const margin = boxWidth / 2 + pad;

    // Spacing: wide enough to read the link symbols between nodes
    const rowRange = maxRow - minRow || 1;
    const colRange = maxCol - minCol || 1;
    const verticalSpacing  = Math.min(boxHeight + 60,
        (height - topMargin - boxHeight - 2 * pad) / rowRange);
    const horizontalSpacing = Math.min(boxWidth + 50,
        (width - boxWidth - 2 * pad) / colRange);

    // Anchor grid from top-left so root sits upper-left and the
    // graph grows rightward (metonymy) and downward (metaphor).
    const originX = margin + 20;
    const originY = topMargin + boxHeight / 2 + 10;

    nodesData.forEach(d => {
        const { row: r, col: c } = pos.get(d.id);
        d.targetX = originX + (c - minCol) * horizontalSpacing;
        d.targetY = originY + (r - minRow) * verticalSpacing;
        d.x = d.targetX;
        d.y = d.targetY;
    });

    // Dynamic viewBox: shrink SVG to fit actual content
    const contentPad = 40;
    let vbMinX = Infinity, vbMaxX = -Infinity, vbMaxY = -Infinity;
    nodesData.forEach(d => {
        vbMinX = Math.min(vbMinX, d.targetX - boxWidth / 2);
        vbMaxX = Math.max(vbMaxX, d.targetX + boxWidth / 2);
        vbMaxY = Math.max(vbMaxY, d.targetY + boxHeight / 2);
    });
    const vbX = vbMinX - contentPad;
    const vbW = vbMaxX - vbMinX + 2 * contentPad;
    const vbH = vbMaxY + contentPad;
    svg.attr("viewBox", `${vbX} 0 ${vbW} ${vbH}`)
       .attr("width", vbW).attr("height", vbH);
    svg.select(".graph-title").attr("x", vbX + vbW / 2);

    // Custom force that pulls every node toward its grid target
    function forceHierarchy(alpha) {
        const strength = 0.8;
        nodesData.forEach(d => {
            d.vx += (d.targetX - d.x) * strength * alpha;
            d.vy += (d.targetY - d.y) * strength * alpha;
        });
    }

    const simulation = d3.forceSimulation(nodesData)
        .force("link", d3.forceLink(linksData).id(d => d.id).distance(150).strength(0.1))
        .force("charge", d3.forceManyBody().strength(-100))
        .force("hierarchy", forceHierarchy)
        .force("collision", d3.forceCollide().radius(
            Math.sqrt((boxWidth/2)**2 + (boxHeight/2)**2) + 5));

    const clampMinX = vbX + boxWidth / 2 + contentPad;
    const clampMaxX = vbX + vbW - boxWidth / 2 - contentPad;
    const clampMinY = topMargin + boxHeight / 2;
    const clampMaxY = vbH - boxHeight / 2 - contentPad;

    simulation.on("tick", () => {
        nodesData.forEach(d => {
            d.x = Math.max(clampMinX, Math.min(clampMaxX, d.x));
            d.y = Math.max(clampMinY, Math.min(clampMaxY, d.y));
        });
        svg.selectAll(".link")
            .attr("x1", d => d.source.x).attr("y1", d => d.source.y)
            .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
        svg.selectAll(".link-label")
            .attr("x", d => {
                const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y;
                const len = Math.sqrt(dx * dx + dy * dy) || 1;
                const side = d.type === "N" ? -1 : 1;
                return (d.source.x + d.target.x) / 2 + side * (-dy / len) * 14;
            })
            .attr("y", d => {
                const dx = d.target.x - d.source.x, dy = d.target.y - d.source.y;
                const len = Math.sqrt(dx * dx + dy * dy) || 1;
                const side = d.type === "N" ? -1 : 1;
                return (d.source.y + d.target.y) / 2 + side * (dx / len) * 14;
            });
        svg.selectAll(".node-group").attr("transform", d => `translate(${d.x},${d.y})`);
    });

    return simulation;
}

function drag(simulation) {
    return d3.drag()
        .on("start", (e, d) => { if (!e.active) simulation.alphaTarget(0.3).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag", (e, d) => { d.fx = e.x; d.fy = e.y; })
        .on("end", (e, d) => { if (!e.active) simulation.alphaTarget(0); d.fx = null; d.fy = null; });
}

async function updateVisualization(lemma) {
    d3.select("#container").selectAll("svg").remove();
    const svg = initializeSVG();
    const data = getLemmaData(lemma);

    if (!data.nodes.length) {
        // Title
        svg.append("text").attr("x", width/2).attr("y", 30)
            .attr("text-anchor", "middle").attr("font-size", 18).attr("font-weight", "bold")
            .text(`No data for "${lemma}"`);
        // Clickable link to OEWN
        const msg = svg.append("a")
            .attr("href", `https://en-word.net/lemma/${encodeURIComponent(lemma)}`)
            .attr("target", "_blank");
        msg.append("text").attr("x", width/2).attr("y", height/2)
            .attr("text-anchor", "middle").attr("font-size", 16).attr("fill", "#0d6efd")
            .style("cursor", "pointer")
            .text(`Look up "${lemma}" in OEWN`);
        return;
    }

    // Title inside SVG (repositioned by startSimulation after viewBox is computed)
    svg.append("text").attr("class", "graph-title")
        .attr("x", width/2).attr("y", 25)
        .attr("text-anchor", "middle").attr("font-size", 18).attr("font-weight", "bold")
        .text(`Tropes for ${lemma}`);

    const { node, nodesData, linksData } = createNodesAndLinks(svg, data);
    const simulation = startSimulation(nodesData, linksData, svg);
    node.call(drag(simulation));
}

async function main() {
    await loadData();
    const lemma = new URLSearchParams(window.location.search).get('lemma') || 'cherry';
    await updateVisualization(lemma);

    document.getElementById('fetchButton').addEventListener('click', async () => {
        const input = document.getElementById('lemmaInput').value.trim();
        if (input) {
            history.pushState({}, '', `?lemma=${encodeURIComponent(input)}`);
            await updateVisualization(input);
        }
    });
    document.getElementById('lemmaInput').addEventListener('keypress', e => {
        if (e.key === 'Enter') document.getElementById('fetchButton').click();
    });
}

main();
