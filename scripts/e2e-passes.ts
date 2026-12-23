/**
 * webperf measures how fast a page answers a click, so it gets the machine to
 * itself: a second pass, one test at a time, after the other projects. With
 * --grep everything stays in one pass, because a pass without a match fails.
 */
function playwrightPasses(args: string[]): [string[], string[] | null] {
	const isWebperf = (i: number) =>
		args[i] === "--project" && args[i + 1] === "webperf";
	const at = args.findIndex((_, i) => isWebperf(i));
	const others = args.some((arg, i) => arg === "--project" && !isWebperf(i));
	const grep = args.some((arg) => arg === "-g" || arg.startsWith("--grep"));
	if (at === -1 || !others || grep) {
		return [args, null];
	}
	return [
		args.filter((_, i) => i !== at && i !== at + 1),
		// Its own output folder and no HTML report: the first pass keeps both.
		[
			"--project",
			"webperf",
			"--workers",
			"1",
			"--reporter",
			"list",
			"--output",
			"e2e/.output/webperf",
		],
	];
}

/** Runs every pass, then fails if one did: a failed flow hides no slow page. */
export async function runPasses(
	args: string[],
	run: (label: string, args: string[]) => Promise<void>
): Promise<void> {
	const [together, alone] = playwrightPasses(args);
	const errors: unknown[] = [];
	const note = (error: unknown) => errors.push(error);
	await run("playwright", together).catch(note);
	if (alone) {
		await run("playwright (webperf)", alone).catch(note);
	}
	if (errors.length > 0) {
		throw errors[0];
	}
}
