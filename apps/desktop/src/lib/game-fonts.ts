// TF2's own two fonts for the builder's board. The launcher ships neither: it
// reads them from the TF2 on this PC. Without them the board uses the
// launcher's font.
import { base64ToBytes } from "./hud-design";
import { call } from "./tauri";

let loading: Promise<void> | null = null;

async function load() {
	const fonts = await call("tf2_hud_fonts");
	await Promise.all(
		fonts.map(async ({ data, family }) => {
			const face = new FontFace(family, base64ToBytes(data));
			await face.load();
			document.fonts.add(face);
		})
	);
}

/** Once per window; asked again after TF2 wasn't found. */
export function loadGameFonts(): Promise<void> {
	loading ??= load().catch(() => {
		loading = null;
	});
	return loading;
}
