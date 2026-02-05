# Graph layout design

Design notes for the force-directed layout in `js/graph.js`.

## Axes reflect trope types

The graph is positioned on a 2-D grid whose axes correspond to the two
ChainNet trope types:

- **Metaphor** links → vertical (parent above, child below)
- **Metonymy** links → horizontal (parent left, child right)

This mirrors how linguists typically sketch these relations: similarity
(metaphor) as a vertical chain of meaning shifts, contiguity (metonymy)
as a sideways extension.

## Link appearance

Links are visually distinguished in two ways:

| Cue       | Metaphor          | Metonymy           |
|-----------|--------------------|---------------------|
| Colour    | purple (`#9B30FF`) | red-orange (`#FE6F5E`) |
| Symbol    | ⇝                 | ↦                  |

Symbols are rendered in bold at 18 px and positioned *beside* the link
(perpendicular offset) rather than on top of it, so they never obscure
the line.  Hovering near a link shows a tooltip with the trope name and
its OEWN definition.

## Root anchoring

The grid is anchored in the upper-left of the SVG so the root sense (no
incoming links) sits at the top-left and the graph grows rightward and
downward.  A post-BFS normalisation step guarantees that root nodes
always occupy the topmost row — even when metonymy spread would
otherwise push siblings above them.

## Force simulation

After the grid assigns target positions a d3 force simulation nudges
nodes into their final places.  It combines:

| Force            | Purpose                              |
|------------------|--------------------------------------|
| Grid-snap (0.8)  | Keeps the metaphor/metonymy axes     |
| Link (weak)      | Aesthetic edge lengths               |
| Repulsive charge | Prevents bunching                    |
| Collision        | No overlapping boxes                 |

## Clustering

Spacing is capped (`boxHeight + 60` vertically, `boxWidth + 50`
horizontally) so that even large graphs stay clustered rather than
filling the entire viewport.

## Dynamic viewBox

The SVG viewBox is computed from the actual node target positions (plus
40 px padding) so the bounding box is always just a little larger than
the content.

## Transparency

Node backgrounds use 0.9 opacity so that links occluded by a box remain
faintly visible.
