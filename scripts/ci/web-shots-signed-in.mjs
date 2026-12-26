// A page of the live site that the server gates, for the Web shots workflow.
// The server sends a visitor the "Sign in required" card, or on /loadout the
// Builder, instead of the part a player sees. That part is in the page's own
// scripts all the same, so the test browser can show it: with test data only,
// nobody is signed in.

const SITE = "https://titan.tf";
const SCRIPT = /\/_next\/static\/chunks\/[\w.~-]+\.js/g;
/** The page's line that names what a visitor gets: its module and its scripts. */
const CARD = /I\[\d+,(\[[^\]]*\]),\\"(?:SignInRequired|Tf2BuilderTab)\\"\]/;
/** Where a module starts in a script: `559385,a=>{`, not `setTimeout(0,a=>{`. */
const MODULE = /(\d{3,}),\(?\w+(?:,\w+)*\)?=>\{/g;

/** The signed-out page around the part has a title and tabs of its own. */
const ONE_PAGE =
	"<style>[data-page]:has([data-page]){max-width:none;padding:0}[data-page]:has([data-page])>:not([data-page]){display:none}</style></head>";

/** The number of the module that exports this component; new in each build. */
export async function moduleOf(html, component) {
	const scripts = await Promise.all(
		[...new Set(html.match(SCRIPT))].map(async (path) => {
			const answer = await fetch(`${SITE}${path}`);
			return answer.ok ? answer.text() : "";
		})
	);
	for (const script of scripts) {
		const at = script.indexOf(`.s(["${component}",`);
		if (at >= 0) {
			return [...script.slice(0, at).matchAll(MODULE)].at(-1)?.[1];
		}
	}
}

/** Is this the page at `path`, as a visitor gets it? */
const isFor = (html, path) =>
	html.includes(`\\"callbackURL\\":\\"${path}\\"`) ||
	(path === "/loadout" && html.includes('\\"Tf2BuilderTab\\"'));

/** Shows `component` where the page at `path` has the visitor's part. */
export const signedInPage = (path, component) => async (html) => {
	if (!isFor(html, path)) {
		return html;
	}
	const id = await moduleOf(html, component);
	if (!(id && CARD.test(html))) {
		throw new Error(`${path} has no ${component} to show`);
	}
	return html
		.replace(CARD, (_line, scripts) => `I[${id},${scripts},\\"${component}\\"]`)
		.replace("</head>", ONE_PAGE);
};
