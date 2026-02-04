// Box dimensions
export const boxWidth = 180;
export const boxHeight = 120;


// Helper function to calculate X intersection point
export function calculateIntersectionX(source, target, position) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const angle = Math.atan2(dy, dx);

    // Offset based on angle and box width
    const offsetX = (Math.abs(Math.cos(angle)) * boxWidth) / 2;
    return position === "start" ? source.x + offsetX * Math.sign(dx) : target.x - offsetX * Math.sign(dx);
}

// Helper function to calculate Y intersection point
export function calculateIntersectionY(source, target, position) {
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const angle = Math.atan2(dy, dx);

    // Offset based on angle and box height
    const offsetY = (Math.abs(Math.sin(angle)) * boxHeight) / 2;
    return position === "start" ? source.y + offsetY * Math.sign(dy) : target.y - offsetY * Math.sign(dy);
}


// Helper function to wrap text
export function wrapText(text, width) {
    const words = text.split(" ");
    let line = [];
    const lines = [];
    
    words.forEach(word => {
        let testLine = [...line, word].join(" ");
        if (getTextWidth(testLine) < width) {
            line.push(word);
        } else {
            lines.push(line.join(" "));
            line = [word];
        }
    });
    lines.push(line.join(" "));  // Add the last line
    return lines;
}

// Function to approximate the width of a text line (for simplicity)
function getTextWidth(text) {
    const context = document.createElement("canvas").getContext("2d");
    context.font = "10px sans-serif";  // Use the same font as your SVG text
    return context.measureText(text).width;
}

