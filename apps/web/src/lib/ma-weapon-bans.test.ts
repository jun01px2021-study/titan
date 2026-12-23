import { describe, expect, test } from "bun:test";

import { runsMachineAttacks } from "./ma-weapon-bans";

describe("runsMachineAttacks", () => {
	test("by name, map or mission", () => {
		expect(
			runsMachineAttacks({
				state: { hostname: "titan.tf DE | Machine Attacks" },
			})
		).toBe(true);
		expect(runsMachineAttacks({ state: { map: "mvm_ma_ep1_3_v4" } })).toBe(
			true
		);
		expect(
			runsMachineAttacks({ state: { mission: "mvm_x_machineattacks" } })
		).toBe(true);
		expect(
			runsMachineAttacks({
				alias: "titan.tf HK | MvM",
				state: { hostname: "titan.tf HK | MvM", map: "mvm_coaltown" },
			})
		).toBe(false);
	});
});
