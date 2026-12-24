// The weekly packs of February 2027 (titantf/titan#1908), Weeks 16 to 20. The
// next month gets a file like this one and a line in WEEKLY_PACKS
// (./weekly-packs.ts), which has the rules of a week.
import type { SeasonPack } from "./season-pack";
import { ANY_ENEMY, MVM, ROBOTS, SPY_ONLY, week } from "./weekly-pack";

export const FEBRUARY_2027: readonly SeasonPack[] = [
	week({
		challenges: [
			{
				description:
					"Destroy 15 Overclocked robots, the ones that glow blue. An assist counts too.",
				module: "destroy_overclocked",
				name: "Pull the Plug",
				points: 15,
			},
			{
				description: "Repair 2,000 health of buildings with your wrench.",
				module: "heal_building",
				name: "Rewired",
				points: 2000,
			},
			{
				description: "Deploy 4 ÜberCharges. A friend makes it easier.",
				module: "deploy_ubercharge",
				name: "Fully Charged",
				points: 4,
			},
			{
				description: "Pick up 40 ammo packs.",
				module: "use_ammopack",
				name: "Fresh Batteries",
				points: 40,
			},
			{
				description:
					"Get off the carpet. Earn 150 points by moving through the air: every half second counts 1 point.",
				module: "distance_air",
				name: "Static Cling",
				points: 150,
			},
			{
				description: "Win 5 waves of Mann vs. Machine.",
				filter: MVM,
				module: "win_wave",
				name: "Keep the Lights On",
				points: 5,
			},
			{
				description: "Finish 1 contract from the board.",
				module: "finish_job",
				name: "Call an Electrician",
				points: 1,
			},
		],
		freeAt: "2027-01-28T00:00:00Z",
		line: "Overclocked robots, ÜberCharges and loose wires: mind the sparks.",
		number: 16,
		theme: "High Voltage",
	}),
	// Lunar New Year is on 6 February 2027, the Year of the Goat.
	week({
		challenges: [
			{
				description: "Land 20 rocket jumps. Every firework comes down again.",
				module: "rocket_jump_land",
				name: "Fireworks",
				points: 20,
			},
			{
				description: "Set 60 players or robots on fire, in any mode.",
				filter: ANY_ENEMY,
				module: "ignite",
				name: "Light the Lanterns",
				points: 60,
			},
			{
				description:
					"Climb something. Earn 1,200 points by moving on the ground: every half second counts 1 point.",
				module: "distance",
				name: "Mountain Goat",
				points: 1200,
			},
			{
				description: "Collect $2,000 in Mann vs. Machine.",
				filter: MVM,
				module: "collect_money",
				name: "Red Envelopes",
				points: 2000,
			},
			{
				description: "Assist in eliminating 40 players or robots, in any mode.",
				filter: ANY_ENEMY,
				module: "assist",
				name: "Family Reunion",
				points: 40,
			},
			{
				description:
					"Destroy 2 Australium robots, the solid gold ones. An assist counts too.",
				module: "destroy_australium",
				name: "Good Fortune",
				points: 2,
			},
			{
				description: "Play for 88 minutes on any server.",
				module: "play_time",
				name: "Lucky Eights",
				points: 88,
			},
		],
		freeAt: "2027-02-04T00:00:00Z",
		line: "Fireworks, lanterns and a very stubborn goat for the Lunar New Year.",
		number: 17,
		theme: "Year of the Goat",
	}),
	// Valentine's Day is on 14 February.
	week({
		challenges: [
			{
				description: "Revive 4 teammates in Mann vs. Machine.",
				filter: MVM,
				module: "revive_player",
				name: "Kiss of Life",
				points: 4,
			},
			{
				description:
					"Eliminate 14 players or robots with a headshot, in any mode.",
				filter: { ...ANY_ENEMY, killTypes: { any: [1] } },
				module: "kill",
				name: "Love at First Shot",
				points: 14,
			},
			{
				description: "Heal 14,000 health for your team.",
				module: "heal",
				name: "Big Heart",
				points: 14_000,
			},
			{
				description:
					"Destroy 14 giant robots in Mann vs. Machine. They never call back.",
				filter: { ...MVM, target: { ...ROBOTS, giant: true } },
				module: "kill",
				name: "Big Crush",
				points: 14,
			},
			{
				description: "Pick up 28 health kits.",
				module: "use_healthkit",
				name: "Box of Chocolates",
				points: 28,
			},
			{
				description:
					"Place 1 bounty on another player. Nothing says it like a price on their head.",
				module: "place_bounty",
				name: "Secret Admirer",
				points: 1,
			},
			{
				description:
					"Play 8 waves of Mann vs. Machine to the end, won or lost.",
				module: "play_wave",
				name: "Dinner and a Show",
				points: 8,
			},
		],
		freeAt: "2027-02-11T00:00:00Z",
		line: "Valentine's week: heal them, revive them or shoot them in the head.",
		number: 18,
		theme: "Heartbreakers",
	}),
	week({
		challenges: [
			{
				description: "Backstab 15 players or robots, in any mode.",
				filter: { ...ANY_ENEMY, killTypes: { any: [2] } },
				module: "kill",
				name: "Cloak and Dagger",
				points: 15,
			},
			{
				description: "Make 2 Sentry Busters blow up.",
				module: "sentrybuster_detonate",
				name: "This Message Will Self-Destruct",
				points: 2,
			},
			{
				description: "Stop 8 bomb carriers in Mann vs. Machine.",
				filter: MVM,
				module: "kill_bomb_carrier",
				name: "Intercept the Package",
				points: 8,
			},
			{
				description: "Deal 5,000 damage to robots with headshots.",
				filter: { ...MVM, target: ROBOTS },
				module: "headshot_damage",
				name: "Long-Range Surveillance",
				points: 5000,
			},
			{
				description: "Use 5 Power Up Canteens in Mann vs. Machine.",
				filter: MVM,
				module: "use_powerup",
				name: "Gadget Briefing",
				points: 5,
			},
			{
				description:
					"Walk around as Spy and act natural. Earn 300 points by moving on the ground: every half second counts 1 point.",
				filter: SPY_ONLY,
				module: "distance",
				name: "Nothing to See Here",
				points: 300,
			},
			{
				description: "Complete 1 Mann vs. Machine mission.",
				filter: MVM,
				module: "complete_mission",
				name: "Should You Choose to Accept It",
				points: 1,
			},
		],
		freeAt: "2027-02-18T00:00:00Z",
		line: "Knives, gadgets and a suspicious package: trust nobody, not even you.",
		number: 19,
		theme: "Secret Agents",
	}),
	week({
		challenges: [
			{
				description: "Deal 15,000 damage to tanks in Mann vs. Machine.",
				filter: MVM,
				module: "damage_tank",
				name: "Heavy Percussion",
				points: 15_000,
			},
			{
				description: "Eliminate 150 robots as Heavy in Mann vs. Machine.",
				filter: { ...MVM, self: { classes: ["heavy"] }, target: ROBOTS },
				module: "kill",
				name: "Lead Singer",
				points: 150,
			},
			{
				description: "Deploy 6 banners as Soldier.",
				module: "deploy_banner",
				name: "Backing Vocals",
				points: 6,
			},
			{
				description: "Land 15 sticky jumps. The crowd will catch you.",
				module: "sticky_jump_land",
				name: "Stage Dive",
				points: 15,
			},
			{
				description: "Take 5,000 damage from robots in Mann vs. Machine.",
				filter: { ...MVM, target: ROBOTS },
				module: "absorb_damage",
				name: "Wall of Sound",
				points: 5000,
			},
			{
				description:
					"Destroy 1 Cursed robot, the kind that glows purple. An assist counts too.",
				module: "destroy_cursed",
				name: "Play It Backwards",
				points: 1,
			},
			{
				description:
					"Play 10 waves of Mann vs. Machine to the end, won or lost.",
				module: "play_wave",
				name: "World Tour",
				points: 10,
			},
		],
		freeAt: "2027-02-25T00:00:00Z",
		line: "Tanks on drums and Heavy on lead: the loudest week of the year.",
		number: 20,
		theme: "Heavy Metal",
	}),
];
