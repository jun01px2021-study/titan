// One spelling per folder of a pack. Windows takes `CoF` and `cof` for the
// same folder, a game server's disk does not, so a pack read from a server
// could list both. Launchers up to 0.2.29 then deleted the files of the second
// spelling after installing them (titantf/titan#1541).

/** The spelling that most files use; the first in order when even. */
function usual(spellings: ReadonlyMap<string, number>): string {
	let best = "";
	let most = 0;
	for (const [name, files] of spellings) {
		if (files > most || (files === most && name < best)) {
			best = name;
			most = files;
		}
	}
	return best;
}

/**
 * The files with every folder spelled one way: as most of its files have it.
 * File names stay, and so do addresses: storage does tell the spellings apart.
 */
export function oneFolderSpelling<T extends { path: string }>(
	files: readonly T[]
): T[] {
	// Lower-cased folder path → its last segment as spelled → files below it.
	const folders = new Map<string, Map<string, number>>();
	for (const { path } of files) {
		let key = "";
		for (const name of path.split("/").slice(0, -1)) {
			key += `${name.toLowerCase()}/`;
			const spellings = folders.get(key) ?? new Map<string, number>();
			spellings.set(name, (spellings.get(name) ?? 0) + 1);
			folders.set(key, spellings);
		}
	}
	const names = new Map(
		[...folders].map(([key, spellings]) => [key, usual(spellings)])
	);
	return files.map((file) => {
		const segments = file.path.split("/");
		let key = "";
		const path = segments
			.map((name, i) => {
				if (i === segments.length - 1) {
					return name;
				}
				key += `${name.toLowerCase()}/`;
				return names.get(key) ?? name;
			})
			.join("/");
		return path === file.path ? file : { ...file, path };
	});
}
