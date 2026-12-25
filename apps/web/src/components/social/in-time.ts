/**
 * What `read` answers within `ms`, else undefined: also when it fails. For
 * parts a page can show without, so a slow read never holds the page back.
 */
export async function inTime<T>(
	read: Promise<T>,
	ms: number
): Promise<T | undefined> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const late = new Promise<undefined>((resolve) => {
		timer = setTimeout(resolve, ms, undefined);
	});
	try {
		return await Promise.race([read.catch(() => undefined), late]);
	} finally {
		clearTimeout(timer);
	}
}
