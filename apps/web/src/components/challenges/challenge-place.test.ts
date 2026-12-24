/// <reference types="bun" />

import { describe, expect, test } from "bun:test";
import type { ChallengeTargets } from "@hype/contracts/challenge-now";

import { contractTarget } from "@/components/servers/challenge-now/challenge-model";

import { campaignOf } from "./campaign/campaign-model";
import {
	sampleCategory,
	sampleSet,
	sampleStep,
} from "./campaign/campaign-test-data";
import {
	challengeStep,
	communityContract,
	stepContract,
} from "./challenge-place";
import type { HubChallenge, HubSet, HubStepRules } from "./types";

const targets: ChallengeTargets = {
	missions: { mvm_decoy: ["mvm_decoy_advanced"] },
	on: true,
	places: [{ maps: ["mvm_decoy"], modes: ["mvm"] }],
	servers: [],
};

const campaign = (steps: HubChallenge[], patch: Partial<HubSet> = {}) => {
	const set = sampleSet("Episode 1", { challenges: steps, ...patch });
	return campaignOf(sampleCategory("Machine Attacks", [set]), set, "live");
};
const nextName = (steps: HubChallenge[], patch: Partial<HubSet> = {}) =>
	challengeStep(campaign(steps, patch), targets)?.challenge.name ?? null;

const rules = (patch: Partial<HubStepRules> = {}): HubStepRules => ({
	classes: [],
	maps: [],
	modes: [],
	timeLimit: null,
	...patch,
});
const decoy = { match: "exact" as const, pattern: "mvm_decoy_advanced" };

describe("a campaign step", () => {
	const mission = sampleStep("Disarm", { maps: ["mvm_decoy_advanced"] });

	test("asks for the mission it counts on", () => {
		const { set, steps } = campaign([mission]);
		const [step] = steps;
		if (!step) {
			throw new Error("no step");
		}
		expect(contractTarget(stepContract(set, step), targets)).toEqual({
			gamemodes: { any: [], none: [] },
			kind: "rule",
			maps: { any: [decoy], none: [] },
		});
	});

	test("the head takes the first open step that a server can run", () => {
		expect(
			nextName([
				{ ...mission, name: "1. Done", progress: 10 },
				sampleStep("2. Anywhere"),
				sampleStep("3. Not ours", { maps: ["mvm_mars"] }),
				{ ...mission, name: "4. Ours" },
				{ ...mission, name: "5. Later" },
			])
		).toBe("4. Ours");
	});

	test("has no button when it is locked, paused or ended", () => {
		expect(nextName([mission])).toBe("Disarm");
		expect(nextName([{ ...mission, locked: true }])).toBeNull();
		expect(nextName([{ ...mission, status: "disabled" }])).toBeNull();
		expect(nextName([mission], { expired: true })).toBeNull();
		expect(nextName([mission], { lockedBy: ["Episode 0"] })).toBeNull();
	});

	test("an event's campaign counts on the event's server alone", () => {
		const event = { id: "e", title: "Event" };
		expect(nextName([mission], { event })).toBeNull();
	});

	test("with several objectives takes the first open one", () => {
		const step = (progress: number) =>
			sampleStep("Both", {
				objectives: [
					{ goal: 1, name: "a", progress, rules: rules({ maps: [decoy] }) },
					{ goal: 1, name: "b", progress: 0 },
				],
				points: 2,
				progress,
			});
		expect(nextName([step(0)])).toBe("Both");
		expect(nextName([step(1)])).toBeNull();
	});

	test("keeps off the maps it does not count on", () => {
		const not = { maps: [{ ...decoy, pattern: "mvm_decoy" }], modes: [] };
		const step = sampleStep("Mode", { modes: ["mvm"] });
		expect(nextName([step])).toBe("Mode");
		expect(
			nextName([{ ...step, rules: rules({ modes: ["mvm"], not }) }])
		).toBeNull();
	});
});

describe("the community contract", () => {
	const week = {
		goal: 550,
		progress: 538,
		rules: rules({ modes: ["mvm"] }),
		status: "active" as const,
	};

	test("asks for its mode until the goal is met", () => {
		expect(contractTarget(communityContract(week), targets)).toMatchObject({
			gamemodes: { any: ["mvm"] },
			kind: "rule",
		});
		const done = { ...week, status: "completed" as const };
		expect(contractTarget(communityContract(done), targets)).toBeNull();
		const overtime = { points: 0, stages: [], startedAt: "" };
		expect(
			contractTarget(communityContract({ ...done, overtime }), targets)
		).toMatchObject({ kind: "rule" });
	});

	test("has no button when it counts anywhere", () => {
		const anywhere = communityContract({ ...week, rules: undefined });
		expect(contractTarget(anywhere, targets)).toBeNull();
	});
});
