/** Data contract of the V2 map. No three.js, no imports: every region file and the game may use it. +X east, +Z south, metres. */
export type V2 = readonly [number, number];
export type Style = 'old' | 'renovated' | 'modern' | 'commercial' | 'seaside' | 'workshop' | 'pera';

export interface RoadDef {
  id: string; name: string; region: string;
  /** Control points; a third element names a graph node. A road changes its id only at a node with exactly two arms. */
  pts: readonly (readonly [number, number, string?])[];
  /** 0 = pedestrian street: no carriageway and no kerb, stone from wall to wall, `walk` metres to each side of the middle. */
  lanes: 0 | 2 | 4 | 6; laneW: number; median: number; park: number; walk: number; speed: number;
  /** Lower value has priority at unsignalled junctions. */
  rank: number;
  /** Surface height per control point: elevated structure, not part of the ground distance field. */
  deck?: readonly number[];
  /** Tunnel: the road is covered between these two distances from its first point. Its deck lies below the ground. */
  tube?: readonly [number, number];
  surface?: 'asphalt' | 'cobble';
  /** Sides, seen in point order, that get generated building lots. Default: both. */
  fronts?: 'both' | 'left' | 'right' | 'none';
  mix?: readonly (readonly [Style, number])[]; shops?: number; floors?: readonly [number, number];
  /** Depth of the gardens between pavement and houses. */
  garden?: number;
  /** Kerb trees, picked at random; an empty list means none. */
  trees?: readonly string[];
}
export interface RegionDef { id: string; name: string; box: readonly [number, number, number, number]; character: string; pedDensity: number; trafficDensity: number }

export type AreaMat = 'promenade' | 'grass' | 'asphalt2' | 'concrete' | 'marble' | 'soil' | 'paving' | 'cycle' | 'cobble' | 'granite' | 'void';
export interface Area {
  id: string; mat: AreaMat;
  /** Convex or concave polygon, or a path (polyline + width). Earlier entries win. */
  poly?: readonly V2[]; path?: readonly V2[]; width?: number; circle?: readonly [number, number, number];
  /** Keeps generated buildings out. */
  keepOut?: boolean;
  /** Square metres of its box per tree or bush of a park, 75 without it. */
  per?: number;
}
export interface Landmark {
  id: string; kind: string; name: string; region: string; x: number; z: number;
  /** Local +Z (the main front) points to (sin yaw, cos yaw), as everywhere in the game. */
  yaw: number;
  /** Width along local x, depth along local z. */
  foot: readonly [number, number]; height: number;
  /** `sea`: stands in the water or crosses the quay; `air`: on or over the deck; `v1`: already modelled in landmarks.ts. */
  on?: 'sea' | 'air' | 'v1';
  note: string;
}
/** Vehicle entrance across pavements: oriented box from a to b, half width hw. */
export interface Drive { a: V2; b: V2; hw: number }
/** Way down to a car park: starts at street level at (x, z), falls by `depth` below the ground over `len` metres in the direction of `yaw`. */
export interface Ramp { x: number; z: number; yaw: number; len: number; w: number; depth: number }
/** `side` 1 = right of the edge direction a → b, as in dress.ts. */
export interface BusStop { name: string; a: string; b: string; t: number; side: 1 | -1 }
export interface Viewpoint { id: string; name: string; x: number; z: number; yaw: number }
