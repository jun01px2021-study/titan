import { describe, expect, test } from "bun:test";

import { byPlace, staffPlace } from "./format";

describe("staffPlace (#951)", () => {
	test("a Hong Kong server left on the SEA default is listed under HK", () => {
		expect(
			staffPlace(
				{
					address: "172.197.202.150:27015",
					alias: "titan.tf HK 2 | MvM",
					countryId: "hk",
					region: "SEA",
				},
				"Machine Attacks"
			)
		).toEqual({
			address: "172.197.202.150:27015",
			countryId: "HK",
			flagId: "",
			name: "titan.tf HK 2 | MvM",
			region: "HK",
		});
	});

	test("a German server is in EU, with its own flag code kept", () => {
		const place = staffPlace({
			address: "4.184.181.153:27015",
			alias: "titan.tf EU | x1000",
			countryId: "DE",
			flagId: "DE ",
			region: "SEA",
		});
		expect(place.region).toBe("EU");
		expect(place.countryId).toBe("DE");
		expect(place.flagId).toBe("de");
	});

	test("a region staff picked stays", () => {
		expect(
			staffPlace({ address: "1.2.3.4:27015", countryId: "SG", region: "AU" })
				.region
		).toBe("AU");
	});

	test("without a display name: the live hostname, else the address", () => {
		const row = { address: "1.2.3.4:27015", alias: "", region: "SEA" };
		expect(staffPlace(row, " x1000 ").name).toBe("x1000");
		expect(staffPlace(row).name).toBe("1.2.3.4:27015");
		expect(staffPlace(row, "").name).toBe("1.2.3.4:27015");
	});

	test("an alias that is a connect host is the address, not the name", () => {
		const place = staffPlace(
			{ address: "1.2.3.4:27015", alias: "us.titan.tf:27015" },
			"x1000"
		);
		expect(place.address).toBe("us.titan.tf:27015");
		expect(place.name).toBe("x1000");
	});

	test("lists sort by region, then name", () => {
		const rows = [
			{ name: "titan.tf US | MvM", region: "US" },
			{ name: "titan.tf HK 2 | MvM", region: "HK" },
			{ name: "titan.tf EU | x1000", region: "EU" },
			{ name: "titan.tf HK | MvM", region: "HK" },
		];
		expect(rows.sort(byPlace).map((row) => row.name)).toEqual([
			"titan.tf EU | x1000",
			"titan.tf HK | MvM",
			"titan.tf HK 2 | MvM",
			"titan.tf US | MvM",
		]);
	});

	test("no country: empty code, SEA stays SEA", () => {
		const place = staffPlace({ address: "1.2.3.4:27015" });
		expect(place.countryId).toBe("");
		expect(place.region).toBe("SEA");
	});
});
