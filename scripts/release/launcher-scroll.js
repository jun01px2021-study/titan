// Runs in the launcher's page, for launcher-use.ps1: opens Sounds, loads a few
// pages of its list, scrolls it down and up again and says how evenly the page
// drew (#1459). The same idea as "smooth:" in scripts/ci/web-shots-smooth.mjs.
(async () => {
	const PAGES = 5;
	const SCROLL_MS = 8000;
	const until = async (what, ready) => {
		const end = Date.now() + 60_000;
		while (!ready()) {
			if (Date.now() > end) {
				throw new Error(`${what}: not within 60 s`);
			}
			await new Promise((resolve) => setTimeout(resolve, 100));
		}
	};
	const rows = () => document.querySelectorAll("li.dl-item").length;
	const more = () =>
		[...document.querySelectorAll("button")].find(
			(button) => button.textContent.trim() === "Load more" && !button.disabled
		);

	window.location.hash = "#downloads/sounds";
	await until("the list of sounds", () => rows() > 0);
	for (let page = 1; page < PAGES; page += 1) {
		const had = rows();
		await until("the button for more sounds", more);
		more().click();
		await until("more sounds", () => rows() > had);
	}

	let box = document.querySelector("li.dl-item");
	while (
		box !== document.scrollingElement &&
		!(
			box.scrollHeight > box.clientHeight + 1 &&
			["auto", "scroll"].includes(getComputedStyle(box).overflowY)
		)
	) {
		box = box.parentElement;
	}
	const way = box.scrollHeight - box.clientHeight;
	const gaps = await new Promise((resolve) => {
		const waits = [];
		let first = 0;
		let last = 0;
		const step = (now) => {
			if (last) {
				waits.push(now - last);
			}
			first ||= now;
			last = now;
			const part = (now - first) / SCROLL_MS;
			if (part >= 1) {
				resolve(waits);
				return;
			}
			box.scrollTop = way * (1 - Math.abs(1 - 2 * part));
			requestAnimationFrame(step);
		};
		requestAnimationFrame(step);
	});
	gaps.sort((a, b) => a - b);
	const total = gaps.reduce((sum, gap) => sum + gap, 0);
	const at = (part) =>
		Math.round(gaps[Math.floor((gaps.length - 1) * part)] ?? 0);
	const slow = gaps.filter((gap) => gap > 50).length;
	window.location.hash = "#home";
	return `${rows()} sounds, ${Math.round(way)} px down and up at ${Math.round((gaps.length / total) * 1000)} frames a second; between two frames ${at(0.5)} ms mostly, ${at(0.95)} ms at the 95th percentile, ${at(1)} ms at most, ${slow} of ${gaps.length} over 50 ms`;
})();
