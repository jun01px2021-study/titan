// The step "restyle:<selector>" of the Web shots workflow (#2004): what it
// costs to add one element to the page. A `:has()` rule that styles something
// below or beside the element it looks at makes the browser work out the styles
// of the whole page again, for every element that comes or goes.

/** About as long as the home feed gets when a player reads on for a while. */
const LONG_PAGE = 13_000;
const GROW_MS = 30_000;
const ROUNDS = 15;
/** Something comes after the element with the `:has()`, which `plain` wrote as "§". */
const ENDS_ELSEWHERE = /§[^,]*[\s>+~]/;

/**
 * In the page: scrolls to the end until the feed is long enough. A feed that
 * ends before that (signed out it is short) gets copies of its own posts.
 */
async function grow({ long, ms, target }) {
	const end = performance.now() + ms;
	const count = () => document.getElementsByTagName("*").length;
	let before = 0;
	let still = 0;
	while (count() < long && still < 10 && performance.now() < end) {
		still = count() === before ? still + 1 : 0;
		before = count();
		window.scrollTo({ behavior: "instant", top: document.body.scrollHeight });
		await new Promise((resolve) => setTimeout(resolve, 500));
	}
	const loaded = count();
	const posts = [...document.querySelectorAll(target)];
	for (let at = 0; posts.length > 0 && count() < long; at += 1) {
		const post = posts[at % posts.length];
		post.after(post.cloneNode(true));
	}
	window.scrollTo({ behavior: "instant", top: 0 });
	await new Promise((resolve) => setTimeout(resolve, 1500));
	return { count: count(), loaded };
}

/**
 * In the page: ms for one change in `box`, with the page as it is, then
 * without the `:has()` rules that style something else than the element they
 * look at, then without any `:has()` rule. In that order: the browser keeps
 * its notes about a rule on an element, so rules only ever go.
 */
function timeChanges(box, { endsElsewhere, rounds }) {
	const plain = (selector) => {
		let text = selector.replace(/\\./g, "_").replace(/\[[^\]]*\]/g, "[]");
		let last = "";
		while (text !== last) {
			last = text;
			text = text
				.replace(/:has\([^()]*\)/g, "§")
				.replace(/:(?:is|where|not)\(([^()]*)\)/g, (_, inner) => {
					if (endsElsewhere.test(inner)) {
						return "§ ";
					}
					return inner.includes("§") ? "§" : "";
				})
				.replace(/:[\w-]+\([^()§]*\)/g, "");
		}
		return text;
	};
	const elsewhere = (selector) => endsElsewhere.test(plain(selector));
	const drop = (holder, unwanted) => {
		let gone = 0;
		for (let at = holder.cssRules.length - 1; at >= 0; at -= 1) {
			const rule = holder.cssRules[at];
			if (rule.selectorText && unwanted(rule.selectorText)) {
				holder.deleteRule(at);
				gone += 1;
			} else if (rule.cssRules?.length) {
				gone += drop(rule, unwanted);
			}
		}
		return gone;
	};
	const dropAll = (unwanted) => {
		let gone = 0;
		for (const sheet of document.styleSheets) {
			try {
				gone += drop(sheet, unwanted);
			} catch {
				// A sheet of another site cannot be read.
			}
		}
		return gone;
	};

	const node = document.createElement("span");
	// Reading a colour makes the browser finish its styles; the sum keeps the read.
	let read = 0;
	const finish = () => {
		read += getComputedStyle(node).color.length;
		read += getComputedStyle(box).color.length;
	};
	const settle = () => {
		finish();
		read += document.body.offsetHeight;
	};
	/** The middle and the slowest of the times one change took. */
	const time = (change, undo) => {
		const times = [];
		for (let round = 0; round < rounds; round += 1) {
			settle();
			const start = performance.now();
			change();
			finish();
			times.push(performance.now() - start);
			undo();
		}
		settle();
		times.sort((a, b) => a - b);
		return [times[Math.floor(rounds / 2)], times.at(-1)];
	};
	const all = () => {
		const add = time(
			() => box.append(node),
			() => node.remove()
		);
		box.append(node);
		const flip = (name) =>
			time(
				() => node.setAttribute(name, "true"),
				() => node.removeAttribute(name)
			);
		const result = {
			"adding an empty span": add,
			"aria-expanded on it": flip("aria-expanded"),
			"data-popup-open on it": flip("data-popup-open"),
			"an attribute no rule reads": flip("data-nothing-reads-this"),
		};
		node.remove();
		return result;
	};
	const asIs = all();
	const far = dropAll(elsewhere);
	const withoutFar = all();
	const near = dropAll((selector) => plain(selector).includes("§"));
	return { asIs, far, near, read, withoutAny: all(), withoutFar };
}

/** Logs the times of the changes, in ms. */
export async function restyle(page, name, target) {
	const { count, loaded } = await page.evaluate(grow, {
		long: LONG_PAGE,
		ms: GROW_MS,
		target,
	});
	const { asIs, far, near, withoutAny, withoutFar } = await page
		.locator(target)
		.first()
		.evaluate(
			timeChanges,
			{ endsElsewhere: ENDS_ELSEWHERE, rounds: ROUNDS },
			{ timeout: 30_000 }
		);
	const line = (times) =>
		Object.entries(times)
			.map(
				([change, [middle, most]]) =>
					`${change} ${middle.toFixed(1)} ms (${most.toFixed(1)} at most)`
			)
			.join(", ");
	console.log(
		[
			`${name}: "${target}" on a page of ${count} elements (${loaded} before posts were copied), ${ROUNDS} times each`,
			`as it is: ${line(asIs)}`,
			`without the ${far} :has() rules that style something else: ${line(withoutFar)}`,
			`without the other ${near} too: ${line(withoutAny)}`,
		].join("\n  ")
	);
}
