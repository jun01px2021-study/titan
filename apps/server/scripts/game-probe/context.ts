// What every property shares: random numbers, results and the server under test.
import { makeRng, type Probe, Recorder } from "./lib";
import { PORT, SEED } from "./options";

export const rng = makeRng(SEED);
export const rec = new Recorder();
export const probe: Probe = {
	baseUrl: `http://127.0.0.1:${PORT}`,
	calls: [],
	serverErrors: [],
};
export const now = () => Math.floor(Date.now() / 1000);

/* -------------------------------- properties --------------------------------- */

export type Prop = () => Promise<void>;
