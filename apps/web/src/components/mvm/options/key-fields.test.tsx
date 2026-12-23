/// <reference types="bun" />

// Every key of a mission file can be set in the editor, and Rafmod's show it
// (#919, #1618).
import { describe, expect, test } from "bun:test";
import {
	ANY_NAME,
	blockKeys,
	KEY_BLOCKS,
	type KeyInfo,
} from "@hype/contracts/mvm/catalog/keys";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";

import { controlOf, startNode } from "@/lib/mvm/key-nodes";

import { KEY_CONTROLS } from "./key-fields";
import { keyLook } from "./key-look";

const MARK = "data-rafmod";
/** Choices side by side show Rafmod's mark; a longer list is a menu. */
const SIDE_BY_SIDE = 6;

const nothing = () => undefined;
const client = new QueryClient();

const KEYS = KEY_BLOCKS.flatMap((block) =>
	blockKeys(block).map((info) => ({ at: `${block}.${info.key}`, block, info }))
);

const nameOf = ({ key }: KeyInfo) => (key === ANY_NAME ? "some name" : key);

function drawn(info: KeyInfo): string {
	const Control = KEY_CONTROLS[info.type];
	return renderToStaticMarkup(
		<QueryClientProvider client={client}>
			<Control
				info={info}
				look={keyLook(info, nameOf(info))}
				node={startNode(info, nameOf(info))}
				onChange={nothing}
			/>
		</QueryClientProvider>
	);
}

const hasOwnMark = (info: KeyInfo) =>
	Boolean(info.block) || info.choices?.some(({ rafmod }) => rafmod);

describe("every key the list knows", () => {
	test("opens in its own control when it is added", () => {
		const typedOnly = KEYS.filter(
			({ block, info }) =>
				controlOf(block, startNode(info, nameOf(info)))?.key !== info.key
		);
		expect(typedOnly.map(({ at }) => at)).toEqual([]);
	});

	test("draws a control, with the mark when only Rafmod reads it", () => {
		const wrong = KEYS.filter(({ info }) => {
			const html = drawn(info);
			const isMarked = html.includes(MARK);
			return (
				html === "" ||
				(isMarked !== info.rafmod && !(isMarked && hasOwnMark(info)))
			);
		});
		expect(wrong.map(({ at }) => at)).toEqual([]);
	}, 60_000);

	test("shows the mark on a choice only Rafmod reads", () => {
		const mixed = KEYS.filter(({ info }) =>
			info.choices?.some(({ rafmod }) => rafmod)
		);
		expect(mixed.map(({ at }) => at)).toContain("bot.WeaponRestrictions");
		for (const { info } of mixed) {
			expect(info.choices?.length).toBeLessThanOrEqual(SIDE_BY_SIDE);
			expect(drawn(info)).toContain(MARK);
		}
	});
});
