// The MvM rotation and what is out of play, read by the MvM tests
// (mvm-server.test.ts, mvm-community-maps.test.ts).
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { readPulled } from "./gen-missions";

export const GAME = join(import.meta.dir, "..", "..", "game");
export const read = (rel: string) =>
	readFileSync(join(GAME, rel), "utf8").replaceAll("\r\n", "\n");

export const STOCK_MVM = [
	"mvm_decoy",
	"mvm_coaltown",
	"mvm_mannworks",
	"mvm_bigrock",
	"mvm_mannhattan",
	"mvm_rottenburg",
	"mvm_ghost_town",
];
export const rotation = read("server/rotations/mvm.txt")
	.split("\n")
	.map((line) => line.split("//")[0].trim())
	.filter(Boolean);
// Machine Attacks maps out of play (missions-pulled.txt, #936): out of the rotation, files kept for a fix.
export const pulled = readPulled(read("custom/mvm/missions-pulled.txt"));
