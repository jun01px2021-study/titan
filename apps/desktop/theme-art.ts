import type { Plugin } from "vite";

/** Where the art of the profile themes is: the launcher has no copy of its own. */
const SITE = "https://titan.tf";
const ART = /url\((?<quote>["']?)\/themes\//g;

/** The site's theme styles, with their art read from the website. */
export const withSiteArt = (css: string) =>
	css.replaceAll(ART, `url($<quote>${SITE}/themes/`);

/**
 * The Feed uses the website's stylesheets as they are (src/site-feed.css), and
 * those name the themes' art by its path. Runs after Tailwind has put the
 * stylesheets together, so it comes after it in the list of plugins.
 */
export function themeArt(): Plugin {
	return {
		enforce: "pre",
		generateBundle(_options, bundle) {
			for (const [name, file] of Object.entries(bundle)) {
				if (
					name.endsWith(".css") &&
					file.type === "asset" &&
					withSiteArt(String(file.source)) !== String(file.source)
				) {
					this.error(
						`${name} still names theme art the launcher does not have`
					);
				}
			}
		},
		name: "titan-theme-art",
		transform(code, id) {
			return id.split("?")[0]?.endsWith(".css")
				? { code: withSiteArt(code), map: null }
				: null;
		},
	};
}
