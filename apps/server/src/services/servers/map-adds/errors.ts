// Why a step of a map add does not go on (titantf/titan#1489).

/** Something outside the job is missing: tried again by itself. */
export class MapAddWait extends Error {
	override name = "MapAddWait";
}

/** Trying again changes nothing until staff do something. */
export class MapAddRefused extends Error {
	override name = "MapAddRefused";
}

/** The private bucket has deleted a part of a file. */
export class PartsGone extends MapAddRefused {
	override name = "PartsGone";
	constructor(file: string) {
		super(
			`The uploaded parts of ${file} are gone (they are kept for a week). Add the map again.`
		);
	}
}
