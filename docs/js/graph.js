// ChainNet Visualizer - Static Version
// Uses pre-built sense data from OEWN (via local wn library)

import { boxWidth, boxHeight, wrapText } from './helpers.js';

// Color constants
const COLOR_METONYMY = "#FE6F5E";
const COLOR_METAPHOR = "#9B30FF";
const LABEL_METAPHOR = "meta";
const LABEL_METONYMY = "meto";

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
    const direct = arasaacUrlFromIli(sense.ili, lemma);
    if (direct) return { url: direct, indirect: false };

    // Try direct hypernym ILIs as fallback
    if (sense.hypernym_ilis) {
        for (const hili of sense.hypernym_ilis) {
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
        .data(["metaphor", "metonymy"]).enter().append("marker")
        .attr("id", d => `${d}-arrow`)
        .attr("viewBox", "0 -5 10 10").attr("refX", 100).attr("refY", 0)
        .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto")
        .append("path").attr("d", "M0,-5L10,0L0,5")
        .attr("fill", d => d === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY);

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
        .attr("stroke", d => d.type === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY)
        .attr("marker-end", d => `url(#${d.type}-arrow)`);

    svg.selectAll(".link-label").data(linksData).enter().append("text")
        .attr("class", "link-label").attr("font-size", 12).attr("fill", "gray")
        .text(d => d.type === "metaphor" ? LABEL_METAPHOR : LABEL_METONYMY);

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
        .attr("fill", "white").attr("stroke-width", 2).attr("rx", 10).attr("ry", 10)
        .attr("stroke", d => incomingLinks[d.id]
            ? (incomingLinks[d.id] === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY) : "black");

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
            tooltip.html(`<em>${sense.synonyms.join(", ")}</em><br>${sense.definition}`)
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
        const synLines = wrapText(sense.synonyms.join(", "), synWidth);
        let yPos = -boxHeight/2 + textPadding + 10;
        synLines.forEach((line, i) => {
            content.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 14)
                .attr("font-weight", "bold").attr("font-size", 12).text(line);
        });
        yPos += synLines.length * 14 + 8;

        // Definition (below synonyms)
        const defLines = wrapText(sense.definition, boxWidth - 2 * textPadding);
        defLines.forEach((line, i) => {
            content.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 12).attr("font-size", 10).text(line);
        });
    }

    return { node, nodesData, linksData };
}

// Compute hierarchical layout: depths and initial x-positions to reduce crossings
function computeLayout(nodesData, linksData) {
    const nodeMap = new Map(nodesData.map(n => [n.id, n]));
    const targets = new Set(linksData.map(l => l.target.id));

    // Build adjacency
    const children = new Map();
    const parents = new Map();
    linksData.forEach(l => {
        const sid = l.source.id, tid = l.target.id;
        if (!children.has(sid)) children.set(sid, []);
        children.get(sid).push(tid);
        if (!parents.has(tid)) parents.set(tid, []);
        parents.get(tid).push(sid);
    });

    // BFS to compute depths
    const depth = new Map();
    const roots = nodesData.filter(n => !targets.has(n.id));
    const queue = roots.map(n => [n.id, 0]);
    while (queue.length) {
        const [id, d] = queue.shift();
        if (depth.has(id)) continue;
        depth.set(id, d);
        (children.get(id) || []).forEach(cid => {
            if (!depth.has(cid)) queue.push([cid, d + 1]);
        });
    }
    const maxD = Math.max(0, ...depth.values());
    nodesData.forEach(n => { if (!depth.has(n.id)) depth.set(n.id, maxD + 1); });

    // Group nodes by depth level
    const levels = new Map();
    nodesData.forEach(n => {
        const d = depth.get(n.id);
        if (!levels.has(d)) levels.set(d, []);
        levels.get(d).push(n);
    });

    // Barycenter heuristic: order nodes at each level by mean x of parents
    // First pass: assign initial x by order within level
    const maxLevel = Math.max(...levels.keys());
    const xPos = new Map();

    // Roots get evenly spaced positions
    const rootNodes = levels.get(0) || [];
    rootNodes.forEach((n, i) => {
        xPos.set(n.id, (i + 1) / (rootNodes.length + 1));
    });

    // Subsequent levels: barycenter of parents
    for (let d = 1; d <= maxLevel; d++) {
        const lvl = levels.get(d) || [];
        lvl.forEach(n => {
            const pars = parents.get(n.id) || [];
            if (pars.length > 0) {
                const mean = pars.reduce((s, p) => s + (xPos.get(p) || 0.5), 0) / pars.length;
                xPos.set(n.id, mean);
            } else {
                xPos.set(n.id, 0.5);
            }
        });
        // Re-order to avoid overlaps: sort by barycenter, then space evenly
        lvl.sort((a, b) => (xPos.get(a.id) || 0) - (xPos.get(b.id) || 0));
        lvl.forEach((n, i) => {
            xPos.set(n.id, (i + 1) / (lvl.length + 1));
        });
    }

    // Second pass (bottom-up) to refine parent positions based on children
    for (let d = maxLevel - 1; d >= 0; d--) {
        const lvl = levels.get(d) || [];
        lvl.forEach(n => {
            const ch = children.get(n.id) || [];
            if (ch.length > 0) {
                const mean = ch.reduce((s, c) => s + (xPos.get(c) || 0.5), 0) / ch.length;
                // Blend with current position
                xPos.set(n.id, (xPos.get(n.id) + mean) / 2);
            }
        });
        lvl.sort((a, b) => (xPos.get(a.id) || 0) - (xPos.get(b.id) || 0));
        lvl.forEach((n, i) => {
            xPos.set(n.id, (i + 1) / (lvl.length + 1));
        });
    }

    return { depth, xPos, maxDepth: maxD };
}

// Force simulation with hierarchical top-down layout
function startSimulation(nodesData, linksData, svg) {
    const { depth, xPos, maxDepth } = computeLayout(nodesData, linksData);
    const topMargin = 60; // room for title
    const pad = 10;
    const margin = boxWidth / 2 + pad;

    // Compute target positions
    const usableHeight = height - topMargin - boxHeight;
    const levelSpacing = maxDepth > 0 ? usableHeight / maxDepth : 0;
    const usableWidth = width - 2 * margin;

    nodesData.forEach(d => {
        d.targetY = topMargin + boxHeight / 2 + depth.get(d.id) * levelSpacing;
        d.targetX = margin + xPos.get(d.id) * usableWidth;
        // Set initial positions near targets to speed up convergence
        d.x = d.targetX;
        d.y = d.targetY;
    });

    // Custom forces for hierarchical positioning
    function forceHierarchy(alpha) {
        const yStrength = 0.8;
        const xStrength = 0.3;
        nodesData.forEach(d => {
            d.vy += (d.targetY - d.y) * yStrength * alpha;
            d.vx += (d.targetX - d.x) * xStrength * alpha;
        });
    }

    const simulation = d3.forceSimulation(nodesData)
        .force("link", d3.forceLink(linksData).id(d => d.id).distance(180).strength(0.1))
        .force("charge", d3.forceManyBody().strength(-200))
        .force("hierarchy", forceHierarchy)
        .force("collision", d3.forceCollide().radius(Math.sqrt((boxWidth/2)**2 + (boxHeight/2)**2) + 10));

    simulation.on("tick", () => {
        nodesData.forEach(d => {
            d.x = Math.max(margin, Math.min(width - margin, d.x));
            d.y = Math.max(topMargin + boxHeight/2, Math.min(height - boxHeight/2 - pad, d.y));
        });
        svg.selectAll(".link")
            .attr("x1", d => d.source.x).attr("y1", d => d.source.y)
            .attr("x2", d => d.target.x).attr("y2", d => d.target.y);
        svg.selectAll(".link-label")
            .attr("x", d => (d.source.x + d.target.x)/2)
            .attr("y", d => (d.source.y + d.target.y)/2);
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

    // Title inside SVG
    svg.append("text").attr("x", width/2).attr("y", 25)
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
