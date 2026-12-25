import type { Point } from '../types/game'
import { MAP_SIZE } from './world'

export interface MapViewport { span?:number; zoom: number; origin: Point }
export const initialViewport = (span=MAP_SIZE): MapViewport => ({ span, zoom: 1, origin: { x: 0, y: 0 } })
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
export function mapViewport(zoom: number, origin: Point,span=MAP_SIZE): MapViewport {
  const limit = span - span / zoom
  return { span, zoom, origin: { x: clamp(origin.x, 0, limit), y: clamp(origin.y, 0, limit) } }
}
export function mapPoint(view: MapViewport, relative: Point): Point {
  const span = (view.span??MAP_SIZE) / view.zoom
  return { x: view.origin.x + relative.x * span, y: view.origin.y + relative.y * span }
}
export function mapCell(view: MapViewport, relative: Point): Point {
  const p = mapPoint(view, relative)
  return { x: clamp(Math.floor(p.x), 0, (view.span??MAP_SIZE) - 1), y: clamp(Math.floor(p.y), 0, (view.span??MAP_SIZE) - 1) }
}
export function zoomMap(view: MapViewport, direction: number, pin: Point): MapViewport {
  const zoom = clamp(view.zoom * 1.25 ** direction, 1, 6)
  const position = mapPoint(view, pin)
  return mapViewport(zoom, { x: position.x - pin.x * (view.span??MAP_SIZE) / zoom, y: position.y - pin.y * (view.span??MAP_SIZE) / zoom },view.span)
}
export function panMap(view: MapViewport, from: Point, to: Point): MapViewport {
  const span = (view.span??MAP_SIZE) / view.zoom
  return mapViewport(view.zoom, { x: view.origin.x + (from.x - to.x) * span, y: view.origin.y + (from.y - to.y) * span },view.span)
}
