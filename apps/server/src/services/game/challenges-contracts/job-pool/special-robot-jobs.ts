// Job pool: contracts to destroy the special robots (#1715), Overclocked,
// Australium and Cursed, in three sizes each. The same report as the Special
// Robots campaign counts them (services/challenges/title-packs.ts), so one
// robot can count for both. Offered only on servers these robots visit
// (../contract-offers.ts): MvM and the normal modes with the `specialrobot`
// set. Cursed robots are the rarest, Overclocked ones the most common, and the
// goals follow that.
import {
	AUSTRALIUM,
	CURSED,
	OVERCLOCKED,
} from "../../../challenges/special-robots";
import { type JobSeed, job, task } from "./seed-kit";

export const SPECIAL_ROBOT_JOBS: readonly JobSeed[] = [
	job(
		"Power Surge",
		1,
		"They glow blue and run hot. In MvM and on the servers they visit; an assist counts too.",
		task(OVERCLOCKED.module, 3, "Destroy # Overclocked robots")
	),
	job(
		"Short Circuit",
		2,
		"More of the blue ones. In MvM and on the servers they visit; an assist counts too.",
		task(OVERCLOCKED.module, 10, "Destroy # Overclocked robots")
	),
	job(
		"Rolling Blackout",
		3,
		"Pull the plug on a whole production line. In MvM and on the servers they visit; an assist counts too.",
		task(OVERCLOCKED.module, 25, "Destroy # Overclocked robots")
	),
	job(
		"Gold Sample",
		1,
		"One solid gold robot, broken up for parts. In MvM and on the servers they visit; an assist counts too.",
		task(AUSTRALIUM.module, 1, "Destroy # Australium robot")
	),
	job(
		"Gold Standard",
		2,
		"Someone keeps building them out of Australium. Ask them to stop. In MvM and on the servers they visit; an assist counts too.",
		task(AUSTRALIUM.module, 3, "Destroy # Australium robots")
	),
	job(
		"Gold Reserve",
		3,
		"Enough scrap Australium to fill a vault. In MvM and on the servers they visit; an assist counts too.",
		task(AUSTRALIUM.module, 8, "Destroy # Australium robots")
	),
	job(
		"Bad Omen",
		1,
		"It glows purple and nobody wants to touch it. In MvM and on the servers they visit; an assist counts too.",
		task(CURSED.module, 1, "Destroy # Cursed robot")
	),
	job(
		"Ghost in the Machine",
		2,
		"Whatever is in there, let it out. In MvM and on the servers they visit; an assist counts too.",
		task(CURSED.module, 2, "Destroy # Cursed robots")
	),
	job(
		"Last Rites",
		3,
		"Five haunted robots, five short services. In MvM and on the servers they visit; an assist counts too.",
		task(CURSED.module, 5, "Destroy # Cursed robots")
	),
];
