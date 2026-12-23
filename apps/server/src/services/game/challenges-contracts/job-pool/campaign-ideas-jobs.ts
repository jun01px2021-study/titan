// Job pool: jobs made from ideas of the campaigns (#1627), each with one goal,
// a name and a text of its own. They are normal Market jobs: they take turns
// with the rest of the pool and what a player does may count for a campaign
// too. A campaign itself has no contract on the Market.
//
// The Machine Attacks jobs ask for what anyone playing the episode does
// anyway, never for a goal of a Hard pack, and stay out of the draw while their
// episode is out of play (services/servers/map-pools/episodes.ts).
import {
	as,
	type JobClass,
	type JobSeed,
	job,
	MACHINE_ATTACKS,
	MVM,
	ORANGE,
	ROBOTS,
	task,
	using,
} from "./seed-kit";

const mvm = { map: MVM };
const episodes = { map: MACHINE_ATTACKS };
const onOrange = { map: ORANGE };

/** Robots in Mann vs. Machine, played as one class. */
const mvmAs = (cls: JobClass, ...rules: string[]) => ({
	map: MVM,
	parameters: as(cls, ROBOTS, ...rules),
});
/** Robots of one class. */
const mvmAgainst = (cls: JobClass) => ({
	map: MVM,
	parameters: `${cls}!ENEMY,${ROBOTS}`,
});
/** Robots on any version of one episode's map. */
const inEpisode = (n: string) => ({
	map: `mvm_ma_ep${n}_*`,
	parameters: ROBOTS,
});

const MVM_JOBS: readonly JobSeed[] = [
	job(
		"Clean Sweep",
		1,
		"Leave nothing for the next wave.",
		task("win_wave", 5, "Win # waves in Mann vs. Machine", mvm)
	),
	job(
		"Going the Distance",
		2,
		"The robots do not get tired. Neither do you.",
		task("win_wave", 15, "Win # waves in Mann vs. Machine", mvm)
	),
	job(
		"Paid in Full",
		2,
		"Mann Co. only pays for finished work.",
		task("complete_mission", 2, "Complete # Mann vs. Machine missions", mvm)
	),
	job(
		"Pipe Down",
		1,
		"They were getting loud anyway.",
		task(
			"kill",
			60,
			"Destroy # robots with a grenade launcher as Demoman",
			mvmAs("demoman", using("tf_weapon_grenadelauncher"))
		)
	),
	job(
		"Long Distance Call",
		2,
		"It rings once.",
		task(
			"headshot_damage",
			12_000,
			"Deal # headshot damage to robots as Sniper",
			mvmAs("sniper")
		)
	),
	job(
		"Slow Cooker",
		1,
		"Low heat, long wait, crispy circuits.",
		task("ignite", 50, "Set # robots on fire as Pyro", mvmAs("pyro"))
	),
	job(
		"Hands Off",
		2,
		"Put it down, point it at the door, drink something.",
		task(
			"damage",
			20_000,
			"Deal # damage to robots with your sentry",
			mvmAs("engineer", "damagetype;30")
		)
	),
	job(
		"Out of Rockets",
		1,
		"Theirs, not yours.",
		task("kill", 60, "Destroy # Soldier robots", mvmAgainst("soldier"))
	),
	job(
		"Return to Sender",
		1,
		"The grenades have your address. Send them back.",
		task("kill", 40, "Destroy # Demoman robots", mvmAgainst("demoman"))
	),
	job(
		"Belt Fed",
		2,
		"Keep it spinning until the noise stops.",
		task("damage", 30_000, "Deal # damage to robots as Heavy", mvmAs("heavy"))
	),
];

/** On any Machine Attacks episode. */
const ANY_EPISODE_JOBS: readonly JobSeed[] = [
	job(
		"Everybody Up",
		2,
		"Nobody watches the ending from the floor.",
		task("revive_player", 15, "Revive # teammates in Machine Attacks", episodes)
	),
	job(
		"Theme Song",
		1,
		"Every hero needs one. Yours is a trumpet.",
		task("deploy_banner", 10, "Deploy # banners in Machine Attacks", episodes)
	),
	job(
		"Cliffhanger",
		2,
		"You have to see how it ends.",
		task("win_wave", 3, "Win # waves in Machine Attacks", episodes)
	),
];

/** On one episode each. */
const ONE_EPISODE_JOBS: readonly JobSeed[] = [
	job(
		"Opening Night",
		1,
		"The sewer smells better once it is empty.",
		task(
			"damage",
			10_000,
			"Deal # damage to robots in Episode 1",
			inEpisode("1")
		)
	),
	job(
		"Flip the Switch",
		2,
		"Power on, lasers off, robots out.",
		task("kill", 120, "Destroy # robots in Episode 2", inEpisode("2"))
	),
	job(
		"Countdown",
		1,
		"The missile will not miss. Neither should you.",
		task(
			"damage",
			10_000,
			"Deal # damage to robots in Episode 3",
			inEpisode("3")
		)
	),
	job(
		"Prime Time",
		1,
		"Three bosses, one time slot.",
		task("kill", 90, "Destroy # robots in Episode 4", inEpisode("4"))
	),
	job(
		"Night Light",
		2,
		"It is dark down there. Muzzle flash helps.",
		task(
			"damage",
			20_000,
			"Deal # damage to robots in Episode 5",
			inEpisode("5")
		)
	),
	job(
		"Gate Crashers",
		1,
		"Knock first. Then do the other thing.",
		task(
			"damage",
			10_000,
			"Deal # damage to robots in Episode 6",
			inEpisode("6")
		)
	),
	job(
		"Full Speed Ahead",
		1,
		"The ship leaves when you say so.",
		task(
			"damage",
			12_000,
			"Deal # damage to robots in Episode 9",
			inEpisode("9")
		)
	),
	job(
		"Fan Club",
		1,
		"Keep the robots close to the fan and yourself far from it.",
		task(
			"damage",
			12_000,
			"Deal # damage to robots in Episode 10",
			inEpisode("10")
		)
	),
	job(
		"Channel Hopping",
		1,
		"Seven levels, one wizard, no remote.",
		task(
			"damage",
			12_000,
			"Deal # damage to robots in Episode 10B",
			inEpisode("10b")
		)
	),
	job(
		"Rerun",
		1,
		"Same place, louder robots.",
		task(
			"damage",
			15_000,
			"Deal # damage to robots in Episode 11",
			inEpisode("11")
		)
	),
	job(
		"Evacuation Notice",
		1,
		"The base is leaving. In pieces.",
		task("kill", 60, "Destroy # robots in Episode 12", inEpisode("12"))
	),
	job(
		"Sand in the Gears",
		1,
		"The desert does half the work.",
		task(
			"damage",
			15_000,
			"Deal # damage to robots in Episode 13",
			inEpisode("13")
		)
	),
	job(
		"Outpost Duty",
		2,
		"Take it, hold it, sweep the floor.",
		task(
			"damage",
			20_000,
			"Deal # damage to robots in Episode 14",
			inEpisode("14")
		)
	),
	job(
		"Toll Booth",
		1,
		"The convoy did not bring change. You collect anyway.",
		task(
			"damage",
			15_000,
			"Deal # damage to robots in Episode 15",
			inEpisode("15")
		)
	),
	job(
		"Top Floor",
		2,
		"The elevator only goes up. So does the bill.",
		task(
			"damage",
			20_000,
			"Deal # damage to robots in Episode 16",
			inEpisode("16")
		)
	),
	job(
		"Final Say",
		2,
		"Gray Mann likes to talk. Interrupt him.",
		task(
			"damage",
			25_000,
			"Deal # damage to robots in Episode 16B",
			inEpisode("16b")
		)
	),
];

/** Outside Mann vs. Machine. */
const OTHER_JOBS: readonly JobSeed[] = [
	job(
		"Big Game",
		2,
		"It shows up on time. Bring everyone.",
		task("defeat_boss", 2, "Defeat # bosses on Orange maps", onOrange)
	),
	job(
		"Orange Demolition",
		1,
		"Permits are for people with time.",
		task("destroy_building", 12, "Destroy # buildings on Orange maps", onOrange)
	),
	job(
		"Crate Expectations",
		1,
		"It fell from the sky. Hit it until it opens.",
		task("damage_supplydrop", 3000, "Deal # damage to supply drops")
	),
	job(
		"Not on My Watch",
		1,
		"They nearly had it. Nearly.",
		task("capture_block", 8, "Block # captures")
	),
	job(
		"Lost Property",
		1,
		"Somebody left these in the woods. Do not ask who.",
		task("sf_finditem", 12, "Find # pages in Slender Fortress")
	),
	job(
		"Out Before Dawn",
		1,
		"Walk. Do not run. Fine, run.",
		task("sf_escape", 2, "Escape # times in Slender Fortress")
	),
];

/** ./seed.ts writes them once to a pool that lacks them. */
export const CAMPAIGN_IDEA_JOBS: readonly JobSeed[] = [
	...MVM_JOBS,
	...ANY_EPISODE_JOBS,
	...ONE_EPISODE_JOBS,
	...OTHER_JOBS,
];
