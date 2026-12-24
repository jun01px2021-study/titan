// Where the rolled HUD puts your own numbers (#1660): beside the crosshair,
// lower down, along the bottom or in the corners. Everything is placed by
// the edge of what is really drawn, from the middle or from the nearest side
// of the screen, so it holds on every ratio.

import type { AxisAlign, HudLayout } from "@hype/tf-hud";

import type { Dice } from "@/lib/randomize/dice";

import { setPlacement, setVisible } from "@/lib/tf2/hud/layout";
import { type Deal, gamePanels, on } from "./deal";
import { drawnBox } from "./room";

/** An edge of a part this far from an anchor of the screen, at this height. */
interface Spot {
	align: AxisAlign;
	far: number;
	id: string;
	/** Which of the part's own edges stands there. */
	side: "left" | "right";
	/** Its middle, from the middle of the screen. */
	y: number;
}

export interface Arrangement {
	/**
	 * The top of the chat's panel: above the name under the crosshair, which
	 * TF2's own chat runs into on 4:3, and under the Engineer's buildings.
	 */
	chat: number;
	/** The class portrait, which stands in the lower left corner. */
	portrait: boolean;
	spots: readonly Spot[];
}

const METERS = ["metal", "itemMeter"] as const;
const CHARGES = ["demoCharge", "bowCharge"] as const;

/** Everything an arrangement moves. */
export const PLACED: ReadonlySet<string> = new Set([
	"ammo",
	"chat",
	"health",
	"uber",
	...CHARGES,
	...METERS,
]);

/** The same spot for the parts that no class has together. */
const all = (ids: readonly string[], spot: Omit<Spot, "id">): Spot[] =>
	ids.map((id) => ({ ...spot, id }));

const fromMiddle = (side: Spot["side"], far: number, y: number) =>
	({ align: "center", far, side, y }) as const;

/** Health left and ammo right of the middle, the meters over the ammo. */
function around(far: number, y: number): Spot[] {
	return [
		{ id: "health", ...fromMiddle("right", -far, y) },
		...all(["ammo", "uber"], fromMiddle("left", far, y)),
		...all(METERS, fromMiddle("left", far, y - 46)),
		...all(CHARGES, fromMiddle("left", far, y + 27)),
	];
}

/** The Über meter with its plate, the widest of what stands by the ammo. */
const UBER_WIDE = 128;
const HIGH_CHAT = 136;
const LOW_CHAT = 188;

export const ARRANGEMENTS: readonly {
	deal: (dice: Dice) => Arrangement;
	name: string;
	often: number;
}[] = [
	{
		deal: (dice) => {
			const far = dice.int(44, 66);
			const y = dice.int(16, 18);
			return {
				chat: HIGH_CHAT,
				portrait: true,
				spots: [
					{ id: "health", ...fromMiddle("right", -far, y) },
					...all(["ammo", "uber"], fromMiddle("left", far, y)),
					...all(METERS, fromMiddle("left", far + UBER_WIDE, y)),
					...all(CHARGES, fromMiddle("left", far + UBER_WIDE, y + 27)),
				],
			};
		},
		name: "beside the crosshair",
		often: 2,
	},
	{
		deal: (dice) => ({
			chat: dice.int(HIGH_CHAT, LOW_CHAT),
			portrait: false,
			spots: around(dice.int(132, 144), dice.int(96, 124)),
		}),
		name: "under the crosshair",
		often: 2,
	},
	{
		deal: (dice) => ({
			chat: dice.int(HIGH_CHAT, LOW_CHAT),
			portrait: false,
			spots: around(dice.int(146, 160), dice.int(166, 176)),
		}),
		name: "along the bottom",
		often: 2,
	},
	{
		deal: (dice) => {
			const portrait = dice.chance(0.5);
			const edge = dice.int(12, 24);
			// Beside the portrait health reaches the middle on 4:3, where it fits
			// just between who a Medic heals and the flag panel.
			const y = portrait ? 147 : dice.int(166, 174);
			const right = { align: "end", far: edge, side: "right" } as const;
			return {
				chat: dice.int(HIGH_CHAT, LOW_CHAT),
				portrait,
				spots: [
					{
						align: "start",
						far: portrait ? 116 : edge,
						id: "health",
						side: "left",
						y,
					},
					...all(["ammo", "uber"], { ...right, y }),
					...all(METERS, { ...right, y: y - 46 }),
					...all(CHARGES, { ...right, y: y + 27 }),
				],
			};
		},
		name: "in the corners",
		often: 3,
	},
];

const HALF_SCREEN = 240;

const start = ({ align, far, side }: Spot, left: number, wide: number) => {
	const own = side === "left" ? left : left + wide;
	return align === "end" ? far + own : far - own;
};

/** The layout with its own numbers standing in this arrangement. */
export function arrange(
	layout: HudLayout,
	{ defaults }: Deal,
	{ chat, portrait, spots }: Arrangement
): HudLayout {
	const elements = gamePanels(layout, defaults);
	let next = setVisible(
		layout,
		on("playerClass"),
		portrait ? undefined : false
	);
	for (const spot of spots) {
		const element = elements.find(({ def }) => def.id === spot.id);
		const box = element && drawnBox(element, layout);
		if (!(element && box)) {
			continue;
		}
		const left = box.left - element.frame.left;
		const middle = box.top - element.frame.top + box.tall / 2;
		next = setPlacement(next, on(spot.id), {
			x: {
				align: spot.align,
				offset: Math.round(start(spot, left, box.wide)),
			},
			y: {
				align: "start",
				offset: Math.round(HALF_SCREEN + spot.y - middle),
			},
		});
	}
	return setPlacement(next, on("chat"), {
		x: undefined,
		y: { align: "start", offset: chat },
	});
}
