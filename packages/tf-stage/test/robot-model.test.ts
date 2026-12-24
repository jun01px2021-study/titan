import { describe, expect, test } from "bun:test";

import { robotModel, robotSpec } from "../src/robot-model";

describe("the robot models", () => {
	test("a class with a giant model of its own uses it", () => {
		expect(robotModel("heavy", true, "/a")).toMatchObject({
			hasGiant: true,
			url: "/a/robots/heavy-giant.glb",
		});
		expect(robotModel("medic", true, "/a")).toMatchObject({
			hasGiant: false,
			url: "/a/robots/medic.glb",
		});
	});

	test("a robot is BLU and stays a size the camera can frame", () => {
		expect(robotSpec({ cls: "pyro", giant: true, scale: 1.75 })).toEqual({
			cls: "pyro",
			robot: { giant: true, scale: 1.75 },
			team: "blu",
		});
		expect(
			robotSpec({ cls: "pyro", giant: true, scale: 500 }).robot?.scale
		).toBe(10);
	});
});
