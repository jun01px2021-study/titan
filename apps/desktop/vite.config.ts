import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, normalizePath, type Plugin } from "vite";

import { licenseNotices } from "../../scripts/supply/notices";
import { hudArt } from "./hud-art";
import { themeArt } from "./theme-art";

const host = process.env.TAURI_DEV_HOST;
const here = (path: string) =>
	normalizePath(fileURLToPath(new URL(path, import.meta.url)));
const uiSrc = here("../../packages/ui/src");
const contractsSrc = here("../../packages/contracts/src");
const desktopSrc = here("./src");
const siteSrc = here("../../packages/site/src");

// The website's own Next imports, for the pages drawn from packages/site.
const NEXT_SHIMS: Record<string, string> = {
	"next/dynamic": `${desktopSrc}/site/next/dynamic.tsx`,
	"next/link": `${desktopSrc}/site/next/link.tsx`,
	"next/navigation": `${desktopSrc}/site/next/navigation.ts`,
};

/**
 * `@/` means "this app's src" in both apps, so it depends on who imports:
 * packages/site files get packages/site/src, the desktop's own files keep
 * src/. `@hype/site/` is how the desktop reaches packages/site (#677). Runs
 * before vite's alias plugin, which cannot see the importer.
 */
function siteImports(): Plugin {
	return {
		enforce: "pre",
		name: "titan-site-imports",
		resolveId(source, importer, options) {
			const shim = NEXT_SHIMS[source];
			if (shim) {
				return shim;
			}
			let target: string | null = null;
			if (source.startsWith("@hype/site/")) {
				target = `${siteSrc}/${source.slice("@hype/site/".length)}`;
			} else if (source.startsWith("@/")) {
				const fromSite =
					importer !== undefined &&
					normalizePath(importer).startsWith(`${siteSrc}/`);
				target = `${fromSite ? siteSrc : desktopSrc}/${source.slice(2)}`;
			}
			return target
				? this.resolve(target, importer, { ...options, skipSelf: true })
				: null;
		},
	};
}

// https://v2.tauri.app/start/frontend/vite/
export default defineConfig({
	build: {
		// Tauri uses Chromium on Windows and WebKit on macOS / Linux.
		minify: process.env.TAURI_ENV_DEBUG ? false : "oxc",
		sourcemap: Boolean(process.env.TAURI_ENV_DEBUG),
		target:
			process.env.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari15",
	},
	clearScreen: false,
	envPrefix: ["VITE_", "TAURI_ENV_"],
	plugins: [
		siteImports(),
		react(),
		tailwindcss(),
		hudArt(),
		themeArt(),
		// dist/THIRD_PARTY_NOTICES.txt (Settings → Open-source licenses).
		licenseNotices({ product: "titan.tf desktop" }),
	],
	resolve: {
		alias: [
			{
				find: /^@hype\/ui\/components\/(?<subpath>.*)$/u,
				replacement: `${uiSrc}/components/$1.tsx`,
			},
			{
				find: /^@hype\/ui\/hooks\/(?<subpath>.*)$/u,
				replacement: `${uiSrc}/hooks/$1.ts`,
			},
			{
				find: /^@hype\/ui\/lib\/(?<subpath>.*)$/u,
				replacement: `${uiSrc}/lib/$1.ts`,
			},
			// Shared, dependency-free client modules (live stream); source only.
			{
				find: /^@hype\/contracts\/(?<subpath>.*)$/u,
				replacement: `${contractsSrc}/$1.ts`,
			},
		],
		// packages/site has its own node_modules links: one copy of each.
		dedupe: ["react", "react-dom", "@tanstack/react-query", "sonner"],
	},
	server: {
		hmr: host ? { host, port: 1421, protocol: "ws" } : undefined,
		host: host || false,
		port: 1420,
		strictPort: true,
		watch: { ignored: ["**/src-tauri/**"] },
	},
});
