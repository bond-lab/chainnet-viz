// ChainNet Visualizer - Static Version
// Uses en-word.net API for WordNet data

import { boxWidth, boxHeight, wrapText } from './helpers.js';

// Color constants
const COLOR_METONYMY = "#FE6F5E";  // Bittersweet
const COLOR_METAPHOR = "#9B30FF";  // Purple
const LABEL_METAPHOR = "meta";
const LABEL_METONYMY = "meto";

// SVG dimensions
const width = 1200, height = 800;
const picsize = 40;
const textPadding = 15;

// Global data
let chainnetData = null;
let araasacData = null;

// Convert ChainNet sense key format to OEWN format
// ChainNet: word%1:13:00:: → OEWN: word%1.13.00..
function senseKeyToOEWN(sk) {
    // Replace :: at end with ..
    // Replace : with .
    return sk.replace(/::/g, '..').replace(/:/g, '.');
}

// Extract lemma from sense key (e.g., "dog%1:05:00::" → "dog")
function lemmaFromSenseKey(sk) {
    return sk.split('%')[0];
}

// Build OEWN URL for a sense
function getOEWNUrl(senseKey) {
    const lemma = lemmaFromSenseKey(senseKey);
    return `https://en-word.net/lemma/${encodeURIComponent(lemma)}`;
}

// Cache for en-word.net API responses (localStorage)
const CACHE_PREFIX = 'oewn_';
const CACHE_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

function getCachedLemma(lemma) {
    try {
        const cached = localStorage.getItem(CACHE_PREFIX + lemma);
        if (cached) {
            const { data, timestamp } = JSON.parse(cached);
            if (Date.now() - timestamp < CACHE_TTL) {
                return data;
            }
            localStorage.removeItem(CACHE_PREFIX + lemma);
        }
    } catch (e) {
        // localStorage not available or quota exceeded
    }
    return null;
}

function setCachedLemma(lemma, data) {
    try {
        localStorage.setItem(CACHE_PREFIX + lemma, JSON.stringify({
            data,
            timestamp: Date.now()
        }));
    } catch (e) {
        // localStorage not available or quota exceeded
    }
}

// Load static data files
async function loadData() {
    try {
        const [chainnetResp, araasacResp] = await Promise.all([
            fetch('data/chainnet.json'),
            fetch('data/araasac-ili.json')
        ]);
        chainnetData = await chainnetResp.json();
        araasacData = await araasacResp.json();
        console.log('Loaded chainnet data:', Object.keys(chainnetData).length, 'lemmas');
        console.log('Loaded araasac data:', Object.keys(araasacData).length, 'ILIs');
    } catch (error) {
        console.error('Error loading data:', error);
    }
}

// Get lemma data from loaded chainnet
function getLemmaData(lemma) {
    const senses = new Set();
    const links = [];

    if (chainnetData && chainnetData[lemma]) {
        const lemmaData = chainnetData[lemma];
        for (const fromSk in lemmaData) {
            senses.add(fromSk);
            for (const toSk in lemmaData[fromSk]) {
                senses.add(toSk);
                links.push([fromSk, toSk, lemmaData[fromSk][toSk]]);
            }
        }
    }

    return { nodes: Array.from(senses), links };
}

// Fetch sense data from en-word.net (with caching)
async function fetchSenseData(senseKey) {
    const lemma = lemmaFromSenseKey(senseKey);
    const oewnSenseKey = senseKeyToOEWN(senseKey);

    console.log(`Looking for sense key: ${senseKey} -> ${oewnSenseKey}`);

    try {
        // Check cache first
        let synsets = getCachedLemma(lemma);

        if (!synsets) {
            console.log(`Fetching from en-word.net: ${lemma}`);
            const response = await fetch(`https://en-word.net/json/lemma/${encodeURIComponent(lemma)}`);
            if (!response.ok) {
                console.error(`API error for ${lemma}:`, response.status);
                return null;
            }
            synsets = await response.json();
            setCachedLemma(lemma, synsets);
            console.log(`Got ${synsets.length} synsets for ${lemma}`);
        }

        // Find the synset with matching sense key
        for (const synset of synsets) {
            for (const lemmaEntry of synset.lemmas) {
                // Log all sense keys for debugging
                if (lemmaEntry.lemma === lemma) {
                    console.log(`  Comparing: ${lemmaEntry.sense_key} vs ${oewnSenseKey}`);
                }
                if (lemmaEntry.sense_key === oewnSenseKey) {
                    console.log(`  MATCH found!`);
                    return {
                        definition: synset.definition,
                        synonyms: synset.lemmas.map(l => l.lemma),
                        ili: synset.ili,
                        synsetId: synset.id
                    };
                }
            }
        }
        console.log(`  No match found for ${oewnSenseKey}`);
    } catch (error) {
        console.error('Error fetching sense data:', error);
    }
    return null;
}

// Get ARASAAC picture URL
function getArasaacPicture(ili, lemma) {
    if (!araasacData || !ili) return null;

    const iliData = araasacData[ili];
    if (!iliData) return null;

    let araId = null;
    if (iliData[lemma]) {
        araId = iliData[lemma][0];
    } else {
        // Use first available
        const firstKey = Object.keys(iliData)[0];
        if (firstKey) {
            araId = iliData[firstKey][0];
        }
    }

    if (araId) {
        return `https://static.arasaac.org/pictograms/${araId}/${araId}_300.png`;
    }
    return null;
}

// Initialize SVG
function initializeSVG() {
    const container = d3.select("#container")
        .style("width", "100%")
        .style("height", "auto")
        .style("overflow", "auto");

    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    // Add arrow markers
    svg.append("defs").selectAll("marker")
        .data(["metaphor", "metonymy"])
        .enter().append("marker")
        .attr("id", d => `${d}-arrow`)
        .attr("viewBox", "0 -5 10 10")
        .attr("refX", 100)
        .attr("refY", 0)
        .attr("markerWidth", 6)
        .attr("markerHeight", 6)
        .attr("orient", "auto")
        .append("path")
        .attr("d", "M0,-5L10,0L0,5")
        .attr("fill", d => d === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY);

    return svg;
}

// Create nodes and links
function createNodesAndLinks(svg, data) {
    const nodesData = data.nodes.map(id => ({ id }));
    const nodeById = new Map(nodesData.map(node => [node.id, node]));

    const linksData = data.links.map(([source, target, type]) => ({
        source: nodeById.get(source),
        target: nodeById.get(target),
        type
    })).filter(link => link.source && link.target);

    // Draw links
    const link = svg.selectAll(".link")
        .data(linksData)
        .enter()
        .append("line")
        .attr("class", "link")
        .attr("stroke-width", 2)
        .attr("stroke", d => d.type === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY)
        .attr("marker-end", d => `url(#${d.type}-arrow)`);

    // Link labels
    const linkLabel = svg.selectAll(".link-label")
        .data(linksData)
        .enter()
        .append("text")
        .attr("class", "link-label")
        .attr("font-size", 12)
        .attr("fill", "gray")
        .text(d => d.type === "metaphor" ? LABEL_METAPHOR : LABEL_METONYMY);

    // Incoming links map for node styling
    const incomingLinksMap = {};
    linksData.forEach(link => {
        if (!incomingLinksMap[link.target.id]) {
            incomingLinksMap[link.target.id] = link.type;
        }
    });

    // Draw nodes
    const node = svg.selectAll(".node-group")
        .data(nodesData)
        .enter()
        .append("g")
        .attr("class", "node-group")
        .style("cursor", "pointer")
        .on("click", function(event, d) {
            // Open OEWN page for this lemma
            window.open(getOEWNUrl(d.id), '_blank');
        });

    node.append("rect")
        .attr("width", boxWidth)
        .attr("height", boxHeight)
        .attr("x", -boxWidth / 2)
        .attr("y", -boxHeight / 2)
        .attr("fill", "white")
        .attr("stroke", d => incomingLinksMap[d.id]
            ? (incomingLinksMap[d.id] === "metaphor" ? COLOR_METAPHOR : COLOR_METONYMY)
            : "black")
        .attr("stroke-width", 2)
        .attr("rx", 10)
        .attr("ry", 10);

    // Add loading indicator
    node.append("text")
        .attr("class", "loading-text")
        .attr("text-anchor", "middle")
        .attr("y", 5)
        .attr("fill", "#999")
        .attr("font-size", 10)
        .text("Loading...");

    // Fetch and populate node content
    node.each(async function(d) {
        const group = d3.select(this);
        const senseData = await fetchSenseData(d.id);

        // Remove loading text
        group.select(".loading-text").remove();

        if (!senseData) {
            // Show sense key info when no data found
            const lemma = lemmaFromSenseKey(d.id);
            const senseInfo = d.id.split('%')[1] || '';
            group.append("text")
                .attr("text-anchor", "middle")
                .attr("y", -10)
                .attr("fill", "#333")
                .attr("font-weight", "bold")
                .attr("font-size", 12)
                .text(lemma);
            group.append("text")
                .attr("text-anchor", "middle")
                .attr("y", 10)
                .attr("fill", "#999")
                .attr("font-size", 9)
                .text(senseInfo);
            group.append("text")
                .attr("text-anchor", "middle")
                .attr("y", 30)
                .attr("fill", "#666")
                .attr("font-size", 10)
                .text("(click for OEWN)");
            return;
        }

        // Add synonyms
        const synonyms = senseData.synonyms.join(", ");
        const synonymLines = wrapText(synonyms, 0.6 * boxWidth - 2 * textPadding);
        synonymLines.forEach((line, i) => {
            group.append("text")
                .attr("x", -boxWidth / 2 + textPadding)
                .attr("y", -boxHeight / 2 + 2 * textPadding + i * 12)
                .attr("text-anchor", "start")
                .attr("font-weight", "bold")
                .attr("font-size", 12)
                .text(line);
        });

        // Add definition
        const definitionLines = wrapText(senseData.definition, boxWidth - 2 * textPadding);
        definitionLines.forEach((line, i) => {
            group.append("text")
                .attr("x", -boxWidth / 2 + textPadding)
                .attr("y", i * 12)
                .attr("text-anchor", "start")
                .attr("font-size", 10)
                .text(line);
        });

        // Add ARASAAC picture
        const pictureUrl = getArasaacPicture(senseData.ili, lemmaFromSenseKey(d.id));
        if (pictureUrl) {
            group.append("image")
                .attr("xlink:href", pictureUrl)
                .attr("width", picsize)
                .attr("height", picsize)
                .attr("x", boxWidth / 2 - 40 - textPadding)
                .attr("y", -boxHeight / 2);
        }
    });

    return { link, linkLabel, node, nodesData, linksData };
}

// Start force simulation
function startSimulation(nodesData, linksData, svg) {
    const simulation = d3.forceSimulation(nodesData)
        .force("link", d3.forceLink(linksData).id(d => d.id).distance(200))
        .force("charge", d3.forceManyBody().strength(-500))
        .force("center", d3.forceCenter(width / 2, height / 2))
        .force("collision", d3.forceCollide().radius(Math.sqrt((boxWidth / 2) ** 2 + (boxHeight / 2) ** 2) + 20))
        .force("ordering", customOrderingForce(linksData));

    simulation.force("link").distance(200).strength(0.8);

    simulation.on("tick", () => {
        // Constrain nodes to stay within bounds
        const padding = 10;
        nodesData.forEach(d => {
            d.x = Math.max(boxWidth / 2 + padding, Math.min(width - boxWidth / 2 - padding, d.x));
            d.y = Math.max(boxHeight / 2 + padding, Math.min(height - boxHeight / 2 - padding, d.y));
        });

        svg.selectAll(".link")
            .attr("x1", d => d.source?.x || 0)
            .attr("y1", d => d.source?.y || 0)
            .attr("x2", d => d.target?.x || 0)
            .attr("y2", d => d.target?.y || 0);

        svg.selectAll(".link-label")
            .attr("x", d => (d.source?.x + d.target?.x) / 2 || 0)
            .attr("y", d => (d.source?.y + d.target?.y) / 2 || 0);

        svg.selectAll(".node-group")
            .attr("transform", d => `translate(${d.x},${d.y})`);
    });

    return simulation;
}

// Custom ordering force
function customOrderingForce(linksData) {
    return function(alpha) {
        linksData.forEach(link => {
            const source = link.source;
            const target = link.target;
            const influenceFactor = 0.7 * alpha;

            if (link.type === "metaphor") {
                const desiredDistanceY = 100;
                if (target.y < source.y) {
                    target.y += desiredDistanceY * influenceFactor;
                } else {
                    source.y -= desiredDistanceY * influenceFactor;
                }
            } else if (link.type === "metonymy") {
                const desiredDistanceX = 100;
                if (target.x < source.x) {
                    target.x += desiredDistanceX * influenceFactor;
                } else {
                    source.x -= desiredDistanceX * influenceFactor;
                }
            }
        });
    };
}

// Drag functionality
function drag(simulation) {
    function dragstarted(event, d) {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
    }

    function dragged(event, d) {
        d.fx = event.x;
        d.fy = event.y;
    }

    function dragended(event, d) {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
    }

    return d3.drag()
        .on("start", dragstarted)
        .on("drag", dragged)
        .on("end", dragended);
}

// Get lemma from URL
function getLemmaFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('lemma') || 'cherry';
}

// Update visualization
async function updateVisualizationForLemma(lemma) {
    d3.select("#container").selectAll("svg").remove();

    const svg = initializeSVG();
    const data = getLemmaData(lemma);

    if (data.nodes.length === 0) {
        d3.select("#title").text(`No data for "${lemma}"`);
        svg.append("text")
            .attr("x", width / 2)
            .attr("y", height / 2)
            .attr("text-anchor", "middle")
            .attr("font-size", 16)
            .attr("fill", "#666")
            .text(`No metaphor/metonymy data found for "${lemma}"`);
        return;
    }

    d3.select("#title").text(`Tropes for ${lemma}`);
    const { node, nodesData, linksData } = createNodesAndLinks(svg, data);
    const simulation = startSimulation(nodesData, linksData, svg);
    node.call(drag(simulation));
}

// Main entry point
async function main() {
    // Load data first
    await loadData();

    let lemma = getLemmaFromURL();
    await updateVisualizationForLemma(lemma);

    // Handle search
    document.getElementById('fetchButton').addEventListener('click', async () => {
        const userInput = document.getElementById('lemmaInput').value.trim();
        if (userInput) {
            const newUrl = `${window.location.pathname}?lemma=${encodeURIComponent(userInput)}`;
            window.history.pushState({ path: newUrl }, '', newUrl);
            await updateVisualizationForLemma(userInput);
        }
    });

    // Handle enter key
    document.getElementById('lemmaInput').addEventListener('keypress', async (e) => {
        if (e.key === 'Enter') {
            document.getElementById('fetchButton').click();
        }
    });
}

main();
