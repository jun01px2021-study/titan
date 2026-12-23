// Browser mock of the HUDs page's commands (src-tauri/src/custom/huds.rs).
// Scenarios:
// - `tf2-running`: Steam says TF2 is running until `window.closeTf2()`;
// - `tf2-unknown`: Steam doesn't say (macOS);
// - `no-huds`: the custom folder has no HUD;
// - `two-huds`: two HUDs are on at once.
import type { Hud, HudCommands } from "./huds";
import type { CustomEntry, PackView } from "./types";

type HudsMock = {
	[K in Exclude<keyof HudCommands, "list_mod_conflicts">]: (
		args: HudCommands[K]["args"]
	) => HudCommands[K]["result"];
};

export function createHudsMock({
	custom,
	enable,
	fail,
	isOn,
	packs,
	scenarios,
}: {
	custom: { get: () => CustomEntry[]; set: (next: CustomEntry[]) => void };
	enable: (name: string, enabled: boolean) => void;
	fail: (code: string, message: string) => Error;
	isOn: (key: string) => boolean;
	packs: PackView[];
	scenarios: ReadonlySet<string>;
}): HudsMock {
	let running: boolean | null = scenarios.has("tf2-running");
	if (scenarios.has("tf2-unknown")) {
		running = null;
	}
	if (typeof window !== "undefined") {
		Object.assign(window, {
			closeTf2: () => {
				running = false;
			},
		});
	}
	if (scenarios.has("no-huds")) {
		custom.set(custom.get().filter((e) => e.contentType !== "hud"));
	} else if (scenarios.has("two-huds")) {
		enable("rayshud", true);
	}

	const list = (): Hud[] => {
		const own = custom
			.get()
			.filter((e) => e.contentType === "hud")
			.map(({ enabled, fileCount, name, size, source }) => ({
				enabled,
				fileCount,
				name,
				pack: null,
				size,
				source,
			}));
		const mysthud = packs.find((p) => p.key === "mysthud");
		const fromPacks = mysthud?.local
			? [
					{
						enabled: isOn("mysthud"),
						fileCount: mysthud.local.fileCount,
						name: "titan-mysthud",
						pack: "mysthud",
						size: mysthud.local.size,
					},
				]
			: [];
		return [...own, ...fromPacks].sort(
			(a, b) =>
				Number(b.enabled) - Number(a.enabled) || a.name.localeCompare(b.name)
		);
	};

	const needsClosed = () => {
		if (running) {
			throw fail("GAME_RUNNING", "TF2 is running. Close it and try again.");
		}
	};

	return {
		list_huds: list,
		park_hud: ({ name }) => {
			needsClosed();
			enable(name, false);
			return null;
		},
		save_hud_file: () => null,
		tf2_running: () => running,
		use_hud: ({ name }) => {
			needsClosed();
			const others = list().filter((h) => h.enabled && h.name !== name);
			for (const other of others) {
				enable(other.name, false);
			}
			enable(name, true);
			return others.map((h) => h.name);
		},
	};
}
