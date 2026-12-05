export type Brush = CanvasRenderingContext2D
export function canvas(width: number, height: number) {
  const node = document.createElement('canvas')
  node.width = width
  node.height = height
  return node
}
export function rect(g: Brush, color: string, x: number, y: number, w: number, h: number) {
  g.fillStyle = color
  g.fillRect(x, y, w, h)
}
export function poly(g: Brush, color: string, points: number[][]) {
  const edges = points.map((a, i) => [a, points[(i + 1) % points.length]])
  for (let y = Math.min(...points.map(p => p[1])); y < Math.max(...points.map(p => p[1])); y++) {
    const line = y + .5
    const intersections: number[] = []
    for (const [a, b] of edges) {
      if ((a[1] <= line && b[1] > line) || (b[1] <= line && a[1] > line)) intersections.push(a[0] + (line - a[1]) * (b[0] - a[0]) / (b[1] - a[1]))
    }
    intersections.sort((a, b) => a - b)
    for (let i = 0; i + 1 < intersections.length; i += 2) rect(g, color, Math.round(intersections[i]), y, Math.round(intersections[i + 1]) - Math.round(intersections[i]), 1)
  }
}
export function oval(g: Brush, color: string, x: number, y: number, width: number, height: number) {
  for (let row = 0; row < height; row++) {
    const span = Math.sqrt(1 - ((row + .5 - height / 2) / (height / 2)) ** 2)
    const left = Math.round(width * (1 - span) / 2)
    rect(g, color, x + left, y + row, width - left * 2, 1)
  }
}

