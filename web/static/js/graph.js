// Import helpers and constants
import { boxWidth, boxHeight, calculateIntersectionX, calculateIntersectionY, wrapText } from './helpers.js';

// Define color constants
const COLOR_METONOMY = "#FE6F5E";  // Bittersweet
const COLOR_METAPHOR = "#9B30FF";  // Purple
const LABEL_METAPHOR = "meta";
const LABEL_METONOMY = "meto";


// SVG dimensions
const width = 1200, height = 800;

const picsize = 40;
const textPadding = 15;

// For ticks
let lastMaxMove = Infinity;
let labelsPositioned = false;

// Function to initialize the SVG container and markers
function initializeSVG() {
      const container = d3.select("#container")
        .style("width", "100%")
        .style("height", "auto")
        .style("overflow", "auto");


    const svg = container.append("svg")
        .attr("width", width)
        .attr("height", height)
        .attr("viewBox", `0 0 ${width} ${height}`);

    // Add arrow markers for directional links
  svg.append("defs").selectAll("marker")
    .data(["metaphor", "metonymy"])
    .enter().append("marker")
    .attr("id", d => `${d}-arrow`)
    .attr("viewBox", "0 -5 10 10")
    .attr("refX", 100)  // Adjust this value for positioning if needed
    .attr("refY", 0)
    .attr("markerWidth", 6)
    .attr("markerHeight", 6)
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0,-5L10,0L0,5")
    .attr("fill", d => d === "metaphor" ? COLOR_METAPHOR : COLOR_METONOMY);
    return svg;
}

// Function to fetch data from the API
async function fetchData(lemma) {
    try {
        const response = await d3.json(`/api/lemma/${lemma}`);
        if (response) {
            // Update the title element
            d3.select("#title").text(`Tropes for ${lemma}`);
        }
        return response;
    } catch (error) {
        console.error("Error fetching data:", error);
        return null;
    }
}
function createNodesAndLinks(svg, data) {
    // Create node data
    const nodesData = data.nodes.map(id => ({ id }));
    
    // Create a map to find nodes by ID
    const nodeById = new Map(nodesData.map(node => [node.id, node]));

    // Create link data and replace IDs with actual node references
    const linksData = data.links.map(([source, target, type]) => {
        const sourceNode = nodeById.get(source);
        const targetNode = nodeById.get(target);

        if (!sourceNode || !targetNode) {
            console.warn(`Link mapping issue: Source or target node not found for link: ${source} -> ${target}`);
        }

        return {
            source: sourceNode,  // Replace source ID with the actual node reference
            target: targetNode,  // Replace target ID with the actual node reference
            type
        };
    }).filter(link => link.source && link.target); // Filter out any invalid links

    // Draw links using processed linksData
    const link = svg.selectAll(".link")
        .data(linksData)
        .enter()
        .append("line")
        .attr("class", "link")
        .attr("stroke-width", 2)
        .attr("stroke", d => d.type === "metaphor" ? COLOR_METAPHOR : COLOR_METONOMY)
        .attr("marker-end", d => `url(#${d.type}-arrow)`);

    // Add labels to links using processed linksData
    const linkLabel = svg.selectAll(".link-label")
        .data(linksData)
        .enter()
        .append("text")
        .attr("class", "link-label")
        .attr("font-size", 12)
        .attr("fill", "gray")
        .text(d => d.type === "metaphor" ? LABEL_METAPHOR : LABEL_METONOMY);

    // Incoming links map for styling nodes
    const incomingLinksMap = {};
    linksData.forEach(link => {
        if (!incomingLinksMap[link.target.id]) {
            incomingLinksMap[link.target.id] = link.type;
        }
    });

    // Draw nodes with outline color based on incoming links
    const node = svg.selectAll(".node-group")
        .data(nodesData)
        .enter()
        .append("g")
        .attr("class", "node-group")
	.on("click", function(event, d) {
	    const apiUrl = `/api/sense/${d.id}`;
	    window.open(apiUrl, '_blank');
	});
    
    node.append("rect")
        .attr("width", boxWidth)
        .attr("height", boxHeight)
        .attr("x", -boxWidth / 2)
        .attr("y", -boxHeight / 2)
        .attr("fill", "white")
        .attr("stroke", d => incomingLinksMap[d.id]
            ? (incomingLinksMap[d.id] === "metaphor" ? COLOR_METAPHOR : COLOR_METONOMY)
            : "black")
        .attr("stroke-width", 2)
        .attr("rx", 10)
        .attr("ry", 10);

    // Add text and images inside nodes
    node.each(function(d) {
        fetch(`/api/sense/${d.id}`)
            .then(response => response.json())
            .then(data => {
                const group = d3.select(this);
                const synonyms = data.synonyms.join(", ");
                const synonymLines = wrapText(synonyms,
					      0.6 * boxWidth  - 2 * textPadding);
                synonymLines.forEach((line, i) => {
                    group.append("text")
                        .attr("x", -boxWidth / 2 + textPadding)
                        .attr("y", -boxHeight / 2 + 2 * textPadding + i * 12)
                        .attr("text-anchor", "start")
                        .attr("font-weight", "bold")
                        .attr("font-size", 12)
                        .text(line);
                });
                const definitionLines = wrapText(data.definition,
						 boxWidth - 2 * textPadding);
                definitionLines.forEach((line, i) => {
                    group.append("text")
                        .attr("x", -boxWidth / 2 + textPadding)
                        .attr("y",  i * 12)
                        .attr("text-anchor", "start")
                        .attr("font-size", 10)
                        .text(line);
                });
                if (data.picture) {
                    group.append("image")
                        .attr("xlink:href", data.picture)
                        .attr("width", picsize)
                        .attr("height", picsize)
                        .attr("x", boxWidth / 2 - 40 - textPadding)
                        .attr("y", -boxHeight / 2);
                }
            });
    });

    return { link, linkLabel, node, nodesData, linksData };
}



function startSimulation(nodesData, linksData, svg) {

    // Set up the simulation with processed data
    const simulation = d3.forceSimulation(nodesData)
          .force("link", d3.forceLink(linksData).id(d => d.id).distance(200))
          .force("charge", d3.forceManyBody().strength(-300))
          .force("center", d3.forceCenter(width / 2, height / 2))
	  .force("collision", d3.forceCollide().radius(d => Math.sqrt((boxWidth / 2) ** 2 + (boxHeight / 2) ** 2) + 20)) // Prevents nodes from overlapping
	  .force("ordering", customOrderingForce(linksData));

    
    // Strengthen the link force to try to align nodes and minimize crossing
    simulation.force("link")
	.distance(200)  // Adjust distance to optimize the layout
	.strength(0.8); // Increase strength to keep nodes aligned

    // Increase repulsion to space nodes more apart
    simulation.force("charge")
	.strength(-500);  // More negative values will increase repulsion


      simulation.on("tick", () => {
        // Constrain nodes to stay within the SVG boundaries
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

    // simulation.on("end", () => {
    //     // Ensure the final positions of nodes, links, and labels are set
    //     positionLinkLabels(svg, processedLinksData);
    // });

    return simulation;
}

function customOrderingForce(linksData) {
    return function(alpha) {
        linksData.forEach(link => {
            const source = link.source;
            const target = link.target;

            // Use alpha to determine how much to move the target relative to the source
            const influenceFactor = 0.7 * alpha;  // Set a small adjustment factor for gradual influence

            if (link.type === "metaphor") {
                // Force the source to be above the target (adjust y-coordinates slightly)
                const desiredDistanceY = 100; // Adjust to balance the influence
                if (target.y < source.y) {
                    target.y += desiredDistanceY * influenceFactor;
                } else {
                    source.y -= desiredDistanceY * influenceFactor;
                }
            } else if (link.type === "metonymy") {
                // Force the source to be to the left of the target (adjust x-coordinates slightly)
                const desiredDistanceX = 100; // Adjust to balance the influence
                if (target.x < source.x) {
                    target.x += desiredDistanceX * influenceFactor;
                } else {
                    source.x -= desiredDistanceX * influenceFactor;
                }
            }
        });
    };
}
// Function for drag functionality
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


function getLemmaFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('lemma') || 'cherry'; // Default to 'chestnut' if no lemma is provided
}



async function updateVisualizationForLemma(lemma) {
    // Clear existing SVG content
    d3.select("#container").selectAll("svg").remove();  // Use selectAll to ensure all SVGs are targeted

    // Create new SVG and fetch updated data
    const svg = initializeSVG();
    const data = await fetchData(lemma);
    if (data) {
        d3.select("#title").text(`Tropes for ${lemma}`);
        const { link, node, linkLabel, nodesData, linksData } = createNodesAndLinks(svg, data);
        const simulation = startSimulation(nodesData, linksData, svg);
        node.call(drag(simulation));
    }
}

async function main() {
    let lemma = getLemmaFromURL();

    // Initial visualization
    await updateVisualizationForLemma(lemma);
    
    // Allow user input to change the visualization
    document.getElementById('fetchButton').addEventListener('click', async () => {
        const userInput = document.getElementById('lemmaInput').value.trim();
        const newUrl = `${window.location.pathname}?lemma=${userInput}`;
        window.history.pushState({ path: newUrl }, '', newUrl);
        if (userInput) {
            await updateVisualizationForLemma(userInput);
        }
    }); 
    
}


// Run the main function to set up the graph
main();
