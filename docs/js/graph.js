// ChainNet Visualizer - Static Version
// Uses en-word.net API for WordNet data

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
let araasacData = null;
const oewnCache = new Map(); // Cache OEWN responses by lemma

// Convert ChainNet sense key to OEWN format
function senseKeyToOEWN(sk) {
    return sk.replace(/::/g, '..').replace(/:/g, '.');
}

function lemmaFromSenseKey(sk) {
    return sk.split('%')[0];
}

function getOEWNUrl(senseKey) {
    const lemma = lemmaFromSenseKey(senseKey);
    return `https://en-word.net/lemma/${encodeURIComponent(lemma)}`;
}

// Load static data files
async function loadData() {
    const [chainnetResp, araasacResp] = await Promise.all([
        fetch('data/chainnet.json'),
        fetch('data/araasac-ili.json')
    ]);
    chainnetData = await chainnetResp.json();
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

// Fetch OEWN data for a lemma (cached)
async function fetchOEWNLemma(lemma) {
    if (oewnCache.has(lemma)) return oewnCache.get(lemma);
    try {
        const resp = await fetch(`https://en-word.net/json/lemma/${encodeURIComponent(lemma)}`);
        if (!resp.ok) return null;
        const data = await resp.json();
        oewnCache.set(lemma, data);
        return data;
    } catch {
        return null;
    }
}

// Get sense data from OEWN
async function getSenseData(senseKey) {
    const lemma = lemmaFromSenseKey(senseKey);
    const oewnSk = senseKeyToOEWN(senseKey);
    const synsets = await fetchOEWNLemma(lemma);
    if (!synsets) return null;

    for (const synset of synsets) {
        for (const entry of synset.lemmas) {
            if (entry.sense_key === oewnSk) {
                return {
                    definition: synset.definition,
                    synonyms: synset.lemmas.map(l => l.lemma),
                    ili: synset.ili
                };
            }
        }
    }
    return null;
}

// Get ARASAAC picture URL
function getArasaacPicture(ili, lemma) {
    if (!araasacData?.[ili]) return null;
    const iliData = araasacData[ili];
    const araId = iliData[lemma]?.[0] || Object.values(iliData)[0]?.[0];
    return araId ? `https://static.arasaac.org/pictograms/${araId}/${araId}_300.png` : null;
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
async function createNodesAndLinks(svg, data) {
    const nodesData = data.nodes.map(id => ({ id }));
    const nodeById = new Map(nodesData.map(n => [n.id, n]));
    const linksData = data.links.map(([s, t, type]) => ({
        source: nodeById.get(s), target: nodeById.get(t), type
    })).filter(l => l.source && l.target);

    // Pre-fetch all sense data (one API call per unique lemma)
    const lemmas = [...new Set(nodesData.map(n => lemmaFromSenseKey(n.id)))];
    await Promise.all(lemmas.map(l => fetchOEWNLemma(l)));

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
        const group = svg.select(`.node-group:nth-child(${nodesData.indexOf(n) + linksData.length * 2 + 3})`);
        const g = node.filter(d => d.id === n.id);
        const sense = await getSenseData(n.id);
        const lemma = lemmaFromSenseKey(n.id);

        if (!sense) {
            g.append("text").attr("text-anchor", "middle").attr("y", 0)
                .attr("font-weight", "bold").attr("font-size", 12).text(lemma);
            continue;
        }

        // Synonyms
        const synLines = wrapText(sense.synonyms.join(", "), 0.6 * boxWidth - 2 * textPadding);
        synLines.forEach((line, i) => {
            g.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", -boxHeight/2 + 2*textPadding + i*12)
                .attr("font-weight", "bold").attr("font-size", 12).text(line);
        });

        // Definition
        const defLines = wrapText(sense.definition, boxWidth - 2 * textPadding);
        defLines.forEach((line, i) => {
            g.append("text").attr("x", -boxWidth/2 + textPadding)
                .attr("y", i * 12).attr("font-size", 10).text(line);
        });

        // Picture
        const pic = getArasaacPicture(sense.ili, lemma);
        if (pic) {
            g.append("image").attr("xlink:href", pic)
                .attr("width", picsize).attr("height", picsize)
                .attr("x", boxWidth/2 - 40 - textPadding).attr("y", -boxHeight/2);
        }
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
        d3.select("#title").text(`No data for "${lemma}"`);
        svg.append("text").attr("x", width/2).attr("y", height/2)
            .attr("text-anchor", "middle").attr("font-size", 16).attr("fill", "#666")
            .text(`No metaphor/metonymy data found for "${lemma}"`);
        return;
    }

    d3.select("#title").text(`Tropes for ${lemma}`);
    const { node, nodesData, linksData } = await createNodesAndLinks(svg, data);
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
