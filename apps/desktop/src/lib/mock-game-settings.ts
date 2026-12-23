// Browser mock of the TF2 settings (src-tauri/src/game_settings/). Scenarios:
// - `settings-autoexec`: the player's autoexec.cfg sets the frame limit and
//   the crosshair's colour, the colour to one the launcher doesn't have;
// - `settings-too-long`: the launch options leave no room for the file;
// - `settings-fail`: the first change isn't saved, the next one is;
// - `no-tf2` (mock-game.ts): there is no TF2 to set up.
import {
	type GameSetting,
	type GameSettingControl,
	type GameSettingGroup,
	type GameSettingsCommands,
	GROUPS,
} from "./game-settings";
import { hasTf2 } from "./mock-game";
import type { Settings } from "./types";

/** What is left of Steam's 512 for the player's own (`with_exec`). */
const ROOM = 434;

const SWITCH: GameSettingControl = { type: "switch" };
const slider = (min: number, max: number, step = 1): GameSettingControl => ({
	max,
	min,
	step,
	type: "slider",
});
const choice = (...options: string[]): GameSettingControl => ({
	options,
	type: "choice",
});
const SOUND = choice(
	"default",
	"electro",
	"notes",
	"percussion",
	"retro",
	"space",
	"beepo",
	"vortex",
	"squasher"
);

/** Every setting with TF2's default, as in table.rs. */
const TABLE: Record<
	GameSettingGroup,
	[id: string, control: GameSettingControl, value: string][]
> = {
	crosshair: [
		[
			"crosshair",
			choice(
				"weapon",
				"crosshair1",
				"crosshair2",
				"crosshair3",
				"crosshair4",
				"crosshair5",
				"crosshair6",
				"crosshair7"
			),
			"weapon",
		],
		["crosshairSize", slider(16, 64), "32"],
		[
			"crosshairColour",
			choice(
				"grey",
				"white",
				"green",
				"cyan",
				"yellow",
				"orange",
				"red",
				"pink"
			),
			"grey",
		],
	],
	graphics: [
		["graphics", choice("best", "balanced", "fastest"), "best"],
		[
			"frameLimit",
			choice(
				"fps60",
				"fps120",
				"fps144",
				"fps165",
				"fps240",
				"fps300",
				"fps400",
				"none"
			),
			"fps400",
		],
		["showFps", SWITCH, "off"],
		["weather", SWITCH, "on"],
	],
	hits: [
		["damageNumbers", SWITCH, "on"],
		["addUpDamage", SWITCH, "off"],
		["hitSound", SWITCH, "on"],
		["hitSoundKind", SOUND, "default"],
		["hitVolume", slider(0, 1, 0.05), "0.75"],
		["killSound", SWITCH, "on"],
		["killSoundKind", SOUND, "default"],
		["killVolume", slider(0, 1, 0.05), "0.75"],
	],
	network: [["network", choice("tf2", "smooth", "steady", "unsteady"), "tf2"]],
	playing: [
		["fastSwitch", SWITCH, "off"],
		["autoReload", SWITCH, "on"],
		["rezoom", SWITCH, "on"],
		["medigunToggle", SWITCH, "on"],
		["medicCalls", SWITCH, "on"],
		["rawMouse", SWITCH, "on"],
		["colourblind", SWITCH, "off"],
	],
	view: [
		["fov", slider(75, 90), "90"],
		["weaponFov", slider(54, 90), "54"],
		["smallWeapons", SWITCH, "off"],
		["drawWeapon", SWITCH, "on"],
		["leftHanded", SWITCH, "off"],
	],
};

const PLAY_ONLY = ["drawWeapon", "frameLimit", "showFps"];

/** What the player's own files say in `settings-autoexec`. */
const AUTOEXEC: Record<string, string | null> = {
	crosshairColour: null,
	frameLimit: "fps300",
};

function start(autoexec: boolean): GameSetting[] {
	return GROUPS.flatMap(({ id: group }) =>
		TABLE[group].map(([id, control, normal]) => {
			const inAutoexec = autoexec && id in AUTOEXEC;
			const value = inAutoexec ? (AUTOEXEC[id] ?? null) : normal;
			return {
				before: value,
				changed: false,
				control,
				group,
				id,
				inAutoexec,
				playOnly: PLAY_ONLY.includes(id),
				value,
			};
		})
	);
}

export function createGameSettingsMock(
	scenarios: ReadonlySet<string>,
	fail: (code: string, message: string) => Error,
	settings: Pick<Settings, "launchOptions">
) {
	const all = start(scenarios.has("settings-autoexec"));
	let broken = scenarios.has("settings-fail");
	if (scenarios.has("settings-too-long")) {
		settings.launchOptions = "-novid ".repeat(70).trim();
	}
	const answer = () => {
		if (!hasTf2(scenarios)) {
			throw fail(
				"TF2_NOT_FOUND",
				"Team Fortress 2 wasn't found. Choose its folder, then try again."
			);
		}
		return {
			settings: structuredClone(all),
			tooLong: settings.launchOptions.length > ROOM,
		};
	};
	const put = (setting: GameSetting, value: string | null) => {
		setting.value = value;
		setting.changed = value !== setting.before;
	};
	return {
		get_game_settings: answer,
		reset_game_settings: ({ id }) => {
			for (const setting of all) {
				if (id === undefined || setting.id === id) {
					put(setting, setting.before);
				}
			}
			return answer();
		},
		set_game_setting: ({ id, value }) => {
			if (broken) {
				broken = false;
				throw fail(
					"IO",
					"The launcher isn't allowed to change that file. Close TF2 and try again."
				);
			}
			const setting = all.find((one) => one.id === id);
			if (setting) {
				const number = setting.control.type === "slider";
				// 0.8, not 0.8000000000000001.
				put(setting, number ? String(Number(Number(value).toFixed(4))) : value);
			}
			return answer();
		},
	} satisfies {
		[K in keyof GameSettingsCommands]: (
			args: GameSettingsCommands[K]["args"]
		) => GameSettingsCommands[K]["result"];
	};
}
