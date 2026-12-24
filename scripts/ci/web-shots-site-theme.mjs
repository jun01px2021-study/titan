// The `theme:<id>` step of web-shots.mjs: puts a site theme (titantf/titan
// #1784, ids in packages/contracts/src/site-themes.ts) on the page in this
// browser only. A theme that is not launched is never set by the site, so this
// is how its look is proven on the live pages. A reload takes it off again.

/** The colours a theme always changes, as the page has them now. */
const coloursOf = (page) =>
	page.evaluate(() => {
		const style = getComputedStyle(document.documentElement);
		return ["--background", "--foreground", "--card"]
			.map((name) => style.getPropertyValue(name).trim())
			.join(" ");
	});

export async function wearSiteTheme(page, name, id) {
	const before = await coloursOf(page);
	await page.evaluate((theme) => {
		document.documentElement.setAttribute("data-site-theme", theme);
	}, id);
	await page.waitForTimeout(500);
	const after = await coloursOf(page);
	if (after === before) {
		throw new Error(`no colours for the site theme "${id}" here`);
	}
	console.log(`${name}: site theme ${id}`);
}
