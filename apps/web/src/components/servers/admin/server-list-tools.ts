import { byText } from "@hype/contracts/list-options";
import type { StaffServerPlace } from "@hype/contracts/staff-server-place";

import type { ListSort } from "@/components/admin/kit/list-tools-rows";

import { placeLine } from "./server-place";

/** What the search of a staff server list reads: name, country and address. */
export const placeText = (place: StaffServerPlace, ...more: string[]) =>
	[place.name, placeLine(place), ...more].join(" ");

/** The two orders every staff server list has. */
export const PLACE_SORTS: readonly ListSort<StaffServerPlace>[] = [
	{ label: "Registry order", value: "registry" },
	{ compare: byText((row) => row.name), label: "Name", value: "name" },
];
