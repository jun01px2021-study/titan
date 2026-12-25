import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { groupsOf, OptionSelect } from "./option-select";

const CURRENCIES = [
	{ label: "All currencies", value: "" },
	{ label: "Gems", value: "gems" },
];
const noop = () => undefined;

describe("OptionSelect", () => {
	test("is a named button that shows the picked option, also for an empty value", () => {
		const html = renderToStaticMarkup(
			<OptionSelect
				id="currency"
				onValueChange={noop}
				options={CURRENCIES}
				value=""
			/>
		);
		expect(html).toContain('id="currency"');
		expect(html).toContain('role="combobox"');
		expect(html).toContain("All currencies");
		expect(html).not.toContain("<select");
	});

	test("shows the placeholder and blocks the form while nothing is picked", () => {
		const html = renderToStaticMarkup(
			<OptionSelect
				id="region"
				name="region"
				onValueChange={noop}
				options={[{ label: "Asia", value: "asia" }]}
				placeholder="Select a region"
				required
				value=""
			/>
		);
		expect(html).toContain("Select a region");
		const input = html.match(/<input[^>]*data-control-id="region"[^>]*>/)?.[0];
		expect(input).toContain('name="region"');
		expect(input).toContain("required");
	});

	test("shows the picture of the picked option, and only that one", () => {
		const html = renderToStaticMarkup(
			<OptionSelect
				onValueChange={noop}
				options={[
					{ icon: <i data-icon="a" />, label: "A", value: "a" },
					{ icon: <i data-icon="b" />, label: "B", value: "b" },
				]}
				value="b"
			/>
		);
		expect(html).toContain('data-icon="b"');
		expect(html).not.toContain('data-icon="a"');
	});

	test("shows the dot of the picked option, and an empty ring for none", () => {
		const html = (value: string) =>
			renderToStaticMarkup(
				<OptionSelect
					onValueChange={noop}
					options={[
						{ label: "Any quality", mark: { color: null }, value: "" },
						{ label: "Strange", mark: { color: "#cf6a32" }, value: "strange" },
					]}
					value={value}
				/>
			);
		expect(html("strange")).toContain("background-color:#cf6a32");
		expect(html("")).toContain('data-slot="option-dot"');
		expect(html("")).not.toContain("background-color");
	});

	test("keeps named groups and collects the options around them", () => {
		const fonts = {
			label: "Your fonts",
			options: [{ label: "A", value: "a" }],
		};
		expect(
			groupsOf([...CURRENCIES, fonts, { label: "B", value: "b" }])
		).toEqual([
			{ label: null, options: CURRENCIES },
			fonts,
			{ label: null, options: [{ label: "B", value: "b" }] },
		]);
	});
});
