import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import type { Plugin } from "vite";

const webPublic = fileURLToPath(new URL("../web/public/", import.meta.url));

/** The website's folders with the pictures the HUD board draws. */
const FOLDERS = ["hud/tf2", "avatars/class"];
const TYPES: Record<string, string> = {
	svg: "image/svg+xml",
	txt: "text/plain; charset=utf-8",
	webp: "image/webp",
};
const FONT_FACES = /@font-face\s*\{[^}]*\}\s*/gu;

/** Their paths under the site's own address, such as `hud/tf2/ammo.webp`. */
function pictures(): string[] {
	return FOLDERS.flatMap((folder) =>
		readdirSync(`${webPublic}${folder}`, {
			encoding: "utf8",
			recursive: true,
		})
			.map((file) => `${folder}/${file.replaceAll("\\", "/")}`)
			.filter((path) => TYPES[path.split(".").at(-1) ?? ""])
	);
}

/**
 * The HUD builder's pictures (#584), at the website's own addresses: the
 * board's styles and drawings name them that way, and an SVG symbol has to
 * come from the page's own address.
 *
 * TF2's fonts are Valve's and not in the repository, so the board's
 * `@font-face` rules go; src/lib/game-fonts.ts takes the fonts from
 * the player's own TF2.
 */
export function hudArt(): Plugin {
	return {
		configureServer(server) {
			const known = new Set(pictures());
			server.middlewares.use((request, response, next) => {
				const path = (request.url ?? "").split("?", 1)[0]?.slice(1) ?? "";
				if (!known.has(path)) {
					next();
					return;
				}
				response.setHeader(
					"content-type",
					TYPES[path.split(".").at(-1) ?? ""] ?? "application/octet-stream"
				);
				response.end(readFileSync(`${webPublic}${path}`));
			});
		},
		enforce: "pre",
		generateBundle() {
			for (const path of pictures()) {
				this.emitFile({
					fileName: path,
					source: readFileSync(`${webPublic}${path}`),
					type: "asset",
				});
			}
		},
		name: "titan-hud-art",
		transform(code, id) {
			return id.endsWith("/components/tf2/hud/hud-board.css")
				? { code: code.replace(FONT_FACES, ""), map: null }
				: null;
		},
	};
}
