"use client";

// Where robots come from (#1618): the points of the mission's map as chips,
// and a search over all of them.

import { ChipField } from "../chip-field";
import { spawnPointLook } from "../spawn-point-look";
import { useSpawnPoints } from "./use-names";

/** Points shown as chips; the search has the others. */
const SHOWN = 12;

export function SpawnField({
	onChange,
	value,
}: {
	onChange: (where: string[]) => void;
	value: readonly string[];
}) {
	const points = useSpawnPoints();
	return (
		<ChipField
			addLabel="Another spawn point"
			group="spawn"
			kind="spawnpoint"
			label="Where they come from"
			lookOf={spawnPointLook}
			onChange={onChange}
			options={points.slice(0, SHOWN)}
			value={value}
		/>
	);
}
