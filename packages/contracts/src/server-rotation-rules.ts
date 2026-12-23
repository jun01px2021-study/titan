/** Map names and the size of a rotation without zod, for client bundles (`./server-rotation` re-exports them). */

const WORKSHOP_ID_RE = /\.ugc\d+$/i;

/**
 * A map's own name: a server names a Workshop map with its folder and id
 * ("workshop/pl_x.ugc123" is "pl_x").
 */
export const bareMap = (map: string): string =>
	(map.split("/").pop() ?? map).replace(WORKSHOP_ID_RE, "");

/** Whether two names are the same map, whatever the case or folder. */
export const sameMap = (a: string, b: string): boolean =>
	bareMap(a).toLowerCase() === bareMap(b).toLowerCase();

/** Different maps of a rotation. */
export const rotationMapCount = (rotation: {
	groups: readonly { maps: readonly string[] }[];
}): number =>
	new Set(
		rotation.groups.flatMap((group) => group.maps.map((m) => m.toLowerCase()))
	).size;
