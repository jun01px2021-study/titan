import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { late } from "./late";

const Hello = ({ name }: { name: string }) =>
	createElement("p", null, `Hello ${name}`);

test("a late part draws nothing until its code is read, then draws at once", async () => {
	const Part = late(() => Promise.resolve(Hello));
	const draw = () => renderToStaticMarkup(createElement(Part, { name: "Ann" }));
	expect(draw()).toBe("");
	await Part.load();
	expect(draw()).toBe("<p>Hello Ann</p>");
});

test("the code is read once, and again after it could not be read", async () => {
	let reads = 0;
	const Part = late(() => {
		reads += 1;
		return reads === 1
			? Promise.reject(new Error("no file"))
			: Promise.resolve(Hello);
	});
	await expect(Part.load()).rejects.toThrow("no file");
	await Part.load();
	await Part.load();
	expect(reads).toBe(2);
});
