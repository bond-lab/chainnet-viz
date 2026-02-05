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

    node.append("rect")
        .attr("width", boxWidth).attr("height", boxHeight)
        .attr("x", -boxWidth/2).attr("y", -boxHeight/2)
        .attr("fill", "white").attr("stroke-width", 2).attr("rx", 10).attr("ry", 10)
        .attr("stroke", d => incomingLinks[d.id]
            ? (incomingLinks[d.id] === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY) : "black");

    // Populate nodes with sense data
    for (const n of nodesData) {
        const g = node.filter(d => d.id === n.id);
        const sense = getSenseData(n.id);
        const lemma = lemmaFromSenseKey(n.id);

        if (!sense) {
            g.append("text").attr("text-anchor", "middle").attr("y", 0)
                .attr("font-weight", "bold").attr("font-size", 12).text(lemma);
            continue;
        }

        // Picture (top-right corner)
        const pic = getArasaacPicture(sense, lemma);
        if (pic) {
            const imgX = boxWidth/2 - picsize - 5;
            const imgY = -boxHeight/2 + 5;
            g.append("image").attr("xlink:href", pic.url)
                .attr("width", picsize).attr("height", picsize)
                .attr("x", imgX).attr("y", imgY);
            if (pic.indirect) {
                // Dashed border to indicate image is from a hypernym
                g.append("rect")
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
            g.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 14)
                .attr("font-weight", "bold").attr("font-size", 12).text(line);
        });
        yPos += synLines.length * 14 + 8;

        // Definition (below synonyms)
        const defLines = wrapText(sense.definition, boxWidth - 2 * textPadding);
        defLines.forEach((line, i) => {
            g.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", yPos + i * 12).attr("font-size", 10).text(line);
        });
    }

    return { node, nodesData, linksData };
}

// Force simulation
function startSimulation(nodesData, linksData, svg) {
    const simulation = d3.forceSimulation(nodesData)
        .force("link", d3.forceLink(linksData).id(d => d.id).distance(200).strength(0.8))
        .force("charge", d3.forceManyBody().strength(-500))
        .force("center", d3.forceCenter(width/2, height/2))
        .force("collision", d3.forceCollide().radius(Math.sqrt((boxWidth/2)**2 + (boxHeight/2)**2) + 20));

    simulation.on("tick", () => {
        const pad = 10;
        nodesData.forEach(d => {
            d.x = Math.max(boxWidth/2 + pad, Math.min(width - boxWidth/2 - pad, d.x));
            d.y = Math.max(boxHeight/2 + pad, Math.min(height - boxHeight/2 - pad, d.y));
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
