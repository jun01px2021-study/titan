import type { Group, Texture } from "three";

import type { ENAMEL } from "./coin-face";

/** Ticket proportions (a coin's radius is 1); insets count from the edge. */
export const TICKET: {
	bead: number;
	corner: number;
	face: number;
	half: number;
	hh: number;
	hw: number;
	notch: number;
	rim: number;
	roll: number;
	trim: number;
};
/** The ticket's wine-red enamel. */
export const TICKET_ENAMEL: typeof ENAMEL;

/** The closed outline, counter-clockwise, `inset` in from the edge. */
export function ticketOutline(inset?: number): [number, number][];
/** The reward ticket as a group facing +Z (turn it with rotation.y). */
export function buildTicket(mapSize?: number, studio?: Texture | null): Group;
/** The same work in small steps, for idle time; ends with the ticket. */
export function ticketSteps(
	mapSize: number,
	studio: Texture | null
): Generator<undefined, Group, unknown>;
