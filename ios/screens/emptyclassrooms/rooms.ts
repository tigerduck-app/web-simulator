/** What a room holds in each of the day's periods: nothing, a booking, or a class. */
export type Slot = 'free' | 'booked' | { name: string; teacher: string };
export interface Room {
  room: string;
  slots: Slot[];
}

export interface Place {
  room: string;
  building: string;
  /** 1 is the ground floor and 0 is B1. */
  level: number;
  number: number | null;
}

/** Reads `TR-214`, `TR-310-1`, `IB-9F`, `EE-B03`, `T4-B1` and `HHC-A304`; null for a name without a floor. */
export function placeOf(name: string): Place | null {
  const room = name.toUpperCase().replace(/\s/g, '');
  const hall = /^HHC-([A-Z])(\d{3,4})/.exec(room);
  if (hall) return { room, building: `HHC-${hall[1]}`, level: Math.floor(Number(hall[2]) / 100), number: Number(hall[2]) };
  const match = /^([A-Z]{1,3}\d?)-(.+)$/.exec(room);
  if (match) {
    const floor = floorOf(match[2]);
    return floor && { room, building: match[1], ...floor };
  }
  const written = /(\d+)樓/.exec(room);
  return written && { room, building: room.slice(0, written.index), level: Number(written[1]), number: null };
}

/** The part after the building's code. `B03` is room 03 of B1; what follows the digits names part of a room. */
function floorOf(rest: string): { level: number; number: number | null } | null {
  const read = (pattern: RegExp) => pattern.exec(rest)?.slice(1).map(Number);
  let found: number[] | undefined;
  if ((found = read(/^B(\d)$/))) return { level: 1 - found[0], number: null };
  if ((found = read(/^B(\d)(\d{2})/))) return { level: 1 - found[0], number: found[1] };
  if ((found = read(/^B(\d{2})/))) return { level: 0, number: found[0] };
  if ((found = read(/^(\d+)F$/))) return { level: found[0], number: null };
  if ((found = read(/^(\d{3,4})/))) return { level: Math.floor(found[0] / 100), number: found[0] };
  return null;
}

export const floorLabel = (level: number) => (level >= 1 ? `${level}F` : `B${1 - level}`);

/** Where the main campus's buildings stand, in degrees. */
const BUILDINGS: Record<string, [latitude: number, longitude: number]> = {
  AD: [25.01323, 121.54108], AU: [25.01404, 121.54165], E1: [25.01336, 121.54214], E2: [25.01253, 121.54072], EE: [25.01189, 121.54137],
  IA: [25.01461, 121.54319], IB: [25.01304, 121.54025], LB: [25.01382, 121.54121], MA: [25.01239, 121.54126], RB: [25.01423, 121.5414],
  T1: [25.01435, 121.54178], T2: [25.01208, 121.5409], T3: [25.0135, 121.54291], T4: [25.01388, 121.54177], TR: [25.01505, 121.5428],
};
const isOnMap = (place: Place | null | undefined): place is Place => !!place && place.building in BUILDINGS;

function metres(from: string, to: string): number {
  const [a, b] = [BUILDINGS[from], BUILDINGS[to]];
  if (!a || !b) return Infinity;
  const east = (b[1] - a[1]) * 111_320 * Math.cos(((a[0] + b[0]) / 2) * Math.PI / 180);
  return Math.hypot(east, (b[0] - a[0]) * 111_320);
}

const floorSeconds = (floors: number) => Math.min(15 * floors, 45 + 3 * floors);

/** How long the way from one room to another takes: the app's CampusWalk. */
function walkSeconds(from: Place, to: Place): number {
  if (from.room === to.room) return 0;
  if (from.building === to.building) {
    const floors = Math.abs(from.level - to.level);
    return floors ? floorSeconds(floors) : 1 + Math.min(Math.abs((from.number ?? 0) - (to.number ?? 0)), 9);
  }
  return (1.3 * metres(from.building, to.building)) / 1.2 + 60 + floorSeconds(Math.abs(from.level - 1)) + floorSeconds(Math.abs(to.level - 1));
}

export type Move = { kind: 'same' } | { kind: 'floors'; floors: number } | { kind: 'walk'; minutes: number };
/** How one gets from a class to a room; null on the same floor, or when a place is not known. */
export function moveBetween(from: Place | null, to: Place | null): Move | null {
  if (!from || !to) return null;
  if (from.room === to.room) return { kind: 'same' };
  if (from.building === to.building) return from.level === to.level ? null : { kind: 'floors', floors: to.level - from.level };
  const seconds = walkSeconds(from, to);
  return Number.isFinite(seconds) ? { kind: 'walk', minutes: Math.max(1, Math.round(seconds / 60)) } : null;
}

const isFree = (room: Room, period: number) => (room.slots[period] ?? 'booked') === 'free';
/** The last period a room stays free from `period` on, or null when it is taken then. */
export function freeUntil(room: Room, period: number): number | null {
  if (!isFree(room, period)) return null;
  let last = period;
  while (isFree(room, last + 1)) last += 1;
  return last;
}

/** A class of the student's day in one room, by the periods it takes. */
export interface Stop {
  room: string;
  first: number;
  last: number;
}
export interface Suggestion {
  previous?: Stop;
  next?: Stop;
  rooms: { room: Room; freeUntil: number }[];
}

/** The rooms that suit a gap between classes best, or null without one: the app's RoomSuggestion. */
export function suggest(rooms: Room[], period: number, classes: Stop[], limit = 3): Suggestion | null {
  if (classes.some(({ first, last }) => first <= period && period <= last)) return null;
  const previous = classes.filter(({ last }) => last < period).sort((a, b) => b.last - a.last)[0];
  const next = classes.filter(({ first }) => first > period).sort((a, b) => a.first - b.first)[0];
  const [from, to] = [previous, next].map((stop) => (stop ? placeOf(stop.room) : null));
  if (!isOnMap(from) && !isOnMap(to)) return null;
  const ranked = rooms.flatMap((room) => {
    const until = freeUntil(room, period);
    if (until === null) return [];
    const place = placeOf(room.room);
    const seconds = place ? (isOnMap(from) ? walkSeconds(from, place) : 0) + (isOnMap(to) ? walkSeconds(place, to) : 0) : Infinity;
    return [{ room, freeUntil: until, fits: next !== undefined && until >= next.first - 1, seconds }];
  }).sort((a, b) =>
    Number(b.fits) - Number(a.fits) || (a.seconds === b.seconds ? 0 : a.seconds - b.seconds) || b.freeUntil - a.freeUntil || (a.room.room < b.room.room ? -1 : 1));
  return ranked.length ? { previous, next, rooms: ranked.slice(0, limit) } : null;
}

export interface Building {
  code: string;
  free: Room[];
}

const USUAL_ORDER = ['TR', 'IB', 'T4', 'T3', 'EE', 'E1', 'E2'];
/** Buildings in the student's own order, then the usual one, then by code. */
function ordered(codes: string[], order: readonly string[]): string[] {
  const known = [...order, ...USUAL_ORDER];
  const rank = (code: string) => (known.includes(code) ? known.indexOf(code) : known.length);
  return codes.toSorted((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}

/** The student's order once the buildings shown stand as in `moved`. Those of other days keep their places. */
export function reordered(order: readonly string[], moved: string[]): string[] {
  const next = moved.values();
  return ordered([...new Set([...order, ...moved, ...USUAL_ORDER])], order).map((code) => (moved.includes(code) ? next.next().value! : code));
}

/** Every building with rooms that day and which of them are free. */
export function buildingsOf(rooms: Room[], period: number, order: readonly string[] = []): Building[] {
  const codes = new Map<string, Room[]>();
  for (const room of rooms) {
    const code = placeOf(room.room)?.building ?? room.room;
    codes.set(code, [...(codes.get(code) ?? []), room]);
  }
  return ordered([...codes.keys()], order).map((code) => ({ code, free: codes.get(code)!.filter((room) => isFree(room, period)) }));
}

/** A building's free rooms by floor, from the lowest up. */
export function floorsOf(building: Building): { level: number; rooms: Room[] }[] {
  const levels = new Map<number, Room[]>();
  for (const room of building.free) {
    const level = placeOf(room.room)?.level ?? 1;
    levels.set(level, [...(levels.get(level) ?? []), room]);
  }
  const numberOf = (room: Room) => placeOf(room.room)?.number ?? 0;
  return [...levels].sort(([a], [b]) => a - b).map(([level, all]) => ({ level, rooms: all.sort((a, b) => numberOf(a) - numberOf(b) || (a.room < b.room ? -1 : 1)) }));
}

/** The closest two other buildings with a free room. */
export const nearby = (buildings: Building[], code: string) =>
  buildings
    .filter((other) => other.code !== code && other.free.length)
    .map((building) => ({ building, away: metres(code, building.code) }))
    .sort((a, b) => (a.away === b.away ? (a.building.code < b.building.code ? -1 : 1) : a.away - b.away))
    .slice(0, 2)
    .map(({ building }) => building);

/** The building shown first: the picked one, else of those with a free room the closest to the next class, or to the last one after it. */
export function buildingShown(buildings: Building[], picked: string | null, period: number, classes: Stop[]): Building | undefined {
  const next = classes.filter(({ last }) => last >= period).sort((a, b) => a.first - b.first)[0] ?? classes.toSorted((a, b) => b.last - a.last)[0];
  const near = next && placeOf(next.room)?.building;
  const open = buildings.filter(({ free }) => free.length);
  const away = (open.length ? open : buildings).map((building) => ({ building, metres: near ? metres(near, building.code) : Infinity }));
  return buildings.find(({ code }) => code === picked) ?? away.sort((a, b) => (a.metres === b.metres ? 0 : a.metres - b.metres))[0]?.building;
}
