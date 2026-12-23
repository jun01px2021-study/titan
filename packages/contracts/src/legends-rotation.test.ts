import { describe, expect, test } from "bun:test";

import { LEGEND_COUNT } from "./legends-hunt";
import {
	type LegendFall,
	ROTATION_DAY_MS,
	ROTATION_STANDING_FROM,
	ROTATION_TURNS,
	rotationDay,
	rotationNextTurn,
	rotationReversed,
	rotationSchedule,
	rotationTurnAt,
} from "./legends-rotation";

const utc = (iso: string) => new Date(`${iso}Z`);
/** 24/7 hours, about 3 h 25 min 42.857 s. */
const TURN_MS = ROTATION_DAY_MS / 7;

describe("global boss rotation (#871)", () => {
	test("one turn per legend", () => {
		expect(ROTATION_TURNS).toBe(LEGEND_COUNT);
	});

	test("a day starts at 00:00 UTC with its first turn", () => {
		const at = utc("2026-12-20T00:00:00.000");
		const turn = rotationTurnAt(at, []);
		expect(turn.turn).toBe(0);
		expect(turn.startsAt.getTime()).toBe(at.getTime());
		expect(turn.day).toBe(rotationDay(at));
		// The last millisecond of the day before is that day's last turn.
		const before = rotationTurnAt(new Date(at.getTime() - 1), []);
		expect(before.turn).toBe(6);
		expect(before.endsAt.getTime()).toBe(at.getTime());
	});

	test("turns last 24/7 hours and tile the day with no gap", () => {
		const schedule = rotationSchedule(utc("2026-12-19T13:00:00"), []);
		expect(schedule).toHaveLength(7);
		expect(schedule[0]?.startsAt.toISOString()).toBe(
			"2026-12-19T00:00:00.000Z"
		);
		expect(schedule[6]?.endsAt.toISOString()).toBe("2026-12-20T00:00:00.000Z");
		for (let i = 0; i < schedule.length; i += 1) {
			const turn = schedule[i];
			if (!turn) {
				throw new Error("missing turn");
			}
			const length = turn.endsAt.getTime() - turn.startsAt.getTime();
			expect(Math.abs(length - TURN_MS)).toBeLessThanOrEqual(1);
			if (i > 0) {
				expect(turn.startsAt.getTime()).toBe(
					schedule[i - 1]?.endsAt.getTime() ?? Number.NaN
				);
			}
		}
		// The first change is at 03:25:42.857 UTC.
		expect(schedule[1]?.startsAt.toISOString()).toBe(
			"2026-12-19T03:25:42.857Z"
		);
	});

	test("every legend gets a turn every day", () => {
		for (const iso of ["2026-12-19T05:00:00", "2026-12-20T05:00:00"]) {
			const slots = rotationSchedule(utc(iso), []).map((t) => t.slot);
			expect([...slots].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7]);
		}
	});

	test("the order runs I to VII one day and VII to I the next", () => {
		const a = rotationSchedule(utc("2026-12-19T12:00:00"), []);
		const b = rotationSchedule(utc("2026-12-20T12:00:00"), []);
		const forward = [1, 2, 3, 4, 5, 6, 7];
		const backward = [7, 6, 5, 4, 3, 2, 1];
		const orders = [a.map((t) => t.slot), b.map((t) => t.slot)];
		expect(orders).toContainEqual(forward);
		expect(orders).toContainEqual(backward);
		expect(a[0]?.reversed).not.toBe(b[0]?.reversed);
		// Even UTC days run forward.
		expect(rotationReversed(0)).toBe(false);
		expect(rotationReversed(1)).toBe(true);
		expect(rotationReversed(-1)).toBe(true);
	});

	test("a legend's turn moves to other hours on the next day", () => {
		const a = rotationSchedule(utc("2026-12-19T12:00:00"), []);
		const b = rotationSchedule(utc("2026-12-20T12:00:00"), []);
		// IV sits in the middle of both orders, so only its hours stay put.
		for (const slot of [1, 2, 3, 5, 6, 7]) {
			const hourA = a.find((t) => t.slot === slot)?.startsAt.getUTCHours();
			const hourB = b.find((t) => t.slot === slot)?.startsAt.getUTCHours();
			expect(hourA).not.toBe(hourB);
		}
	});

	test("the target at a moment is the turn of the schedule that holds it", () => {
		const day = utc("2026-12-21T00:00:00").getTime();
		for (let ms = day; ms < day + ROTATION_DAY_MS; ms += 997_331) {
			const at = new Date(ms);
			const turn = rotationTurnAt(at, []);
			expect(turn.startsAt.getTime()).toBeLessThanOrEqual(ms);
			expect(turn.endsAt.getTime()).toBeGreaterThan(ms);
			expect(rotationSchedule(at, [])[turn.turn]).toEqual(turn);
		}
	});

	test("boundaries are exact to the millisecond", () => {
		for (const turn of rotationSchedule(utc("2026-12-22T09:00:00"), [])) {
			expect(rotationTurnAt(turn.startsAt, [])).toEqual(turn);
			expect(rotationTurnAt(new Date(turn.endsAt.getTime() - 1), [])).toEqual(
				turn
			);
		}
	});

	test("the next turn follows on, across midnight too", () => {
		const first = rotationTurnAt(utc("2026-12-19T01:00:00"), []);
		const second = rotationNextTurn(first, []);
		expect(second.turn).toBe(1);
		expect(second.startsAt.getTime()).toBe(first.endsAt.getTime());
		const last = rotationTurnAt(utc("2026-12-19T23:00:00"), []);
		const morning = rotationNextTurn(last, []);
		expect(morning.day).toBe(last.day + 1);
		expect(morning.turn).toBe(0);
		expect(morning.startsAt.getTime()).toBe(last.endsAt.getTime());
		// The day that ran forward ends on VII, and the reversed one starts there.
		expect(morning.slot).toBe(last.slot);
	});

	test("the same moment gives the same target everywhere", () => {
		const at = utc("2026-12-24T17:43:12.345");
		expect(rotationTurnAt(new Date(at.getTime()), [])).toEqual(
			rotationTurnAt(at, [])
		);
	});
});

/** "slot start-end" of each turn of the day, as the page lists it at `at`. */
const day = (at: string, legends: LegendFall[]) =>
	rotationSchedule(utc(at), legends).map(
		(t) =>
			`${t.slot} ${t.startsAt.toISOString().slice(11, 16)}-${t.endsAt.toISOString().slice(11, 16)}`
	);
const slotAt = (at: string, legends: LegendFall[]) =>
	rotationTurnAt(utc(at), legends).slot;
const nextAt = (at: string, legends: LegendFall[]) =>
	rotationNextTurn(rotationTurnAt(utc(at), legends), legends);
const fell = (slot: number, at: string): LegendFall => ({
	beatenAt: `${at}Z`,
	slot,
});

// 25 Dec 2026 is an even UTC day (I to VII), 26 Dec runs VII to I.
describe("only the legends still standing get turns (#1614)", () => {
	const three = [fell(3, "2026-12-22T20:54:58.000")];

	test("one defeated: the other six share the day, 4 h each", () => {
		expect(day("2026-12-25T12:00:00", three)).toEqual([
			"1 00:00-04:00",
			"2 04:00-08:00",
			"4 08:00-12:00",
			"5 12:00-16:00",
			"6 16:00-20:00",
			"7 20:00-00:00",
		]);
		expect(nextAt("2026-12-25T05:00:00", three).slot).toBe(4);
	});

	test("the order still turns around every other day", () => {
		const slots = rotationSchedule(utc("2026-12-26T12:00:00"), three);
		expect(slots.map((t) => t.slot)).toEqual([7, 6, 5, 4, 2, 1]);
	});

	test("several defeated: the rest share the day; one left has all of it", () => {
		const gone = [1, 3, 5, 6].map((s) => fell(s, "2026-12-24T10:00:00.000"));
		expect(day("2026-12-25T12:00:00", gone)).toEqual([
			"2 00:00-08:00",
			"4 08:00-16:00",
			"7 16:00-00:00",
		]);
		const last = [...gone, fell(2, "2026-12-24T11:00:00.000")];
		last.push(fell(7, "2026-12-24T12:00:00.000"));
		expect(day("2026-12-25T12:00:00", last)).toEqual(["4 00:00-00:00"]);
		expect(nextAt("2026-12-25T12:00:00", last).slot).toBe(4);
	});

	test("all seven defeated: all rotate again", () => {
		const all = [1, 2, 3, 4, 5, 6, 7].map((s) =>
			fell(s, `2026-12-24T1${s}:00:00.000`)
		);
		const at = utc("2026-12-25T12:00:00");
		expect(rotationSchedule(at, all)).toEqual(rotationSchedule(at, []));
	});

	test("a legend falls in the middle of its turn: the next takes over at once", () => {
		const legends = [...three, fell(4, "2026-12-25T09:00:00.000")];
		expect(slotAt("2026-12-25T08:59:59.999", legends)).toBe(4);
		expect(slotAt("2026-12-25T09:00:00.000", legends)).toBe(5);
		// V, VI and VII share the 15 h left; IV leaves the list with its hour.
		expect(day("2026-12-25T09:00:00", legends)).toEqual([
			"1 00:00-04:00",
			"2 04:00-08:00",
			"5 09:00-14:00",
			"6 14:00-19:00",
			"7 19:00-00:00",
		]);
	});

	test("the last of the day falls in its turn: tomorrow's first takes over", () => {
		const legends = [...three, fell(7, "2026-12-25T21:00:00.000")];
		const turn = rotationTurnAt(utc("2026-12-25T21:00:00"), legends);
		expect(turn.slot).toBe(6);
		expect(turn.endsAt).toEqual(utc("2026-12-26T00:00:00"));
		expect(rotationNextTurn(turn, legends).slot).toBe(6);
	});

	test("a legend falls outside its turn: the running turn keeps its end", () => {
		const before = rotationTurnAt(utc("2026-12-25T09:00:00"), three);
		// II had its turn already: nothing else moves.
		const early = [...three, fell(2, "2026-12-25T09:00:00.000")];
		expect(rotationTurnAt(utc("2026-12-25T09:30:00"), early)).toEqual(before);
		expect(day("2026-12-25T09:30:00", early)).toEqual([
			"1 00:00-04:00",
			"4 08:00-12:00",
			"5 12:00-16:00",
			"6 16:00-20:00",
			"7 20:00-00:00",
		]);
		// VI was still to come: V and VII share its time.
		const later = [...three, fell(6, "2026-12-25T09:00:00.000")];
		expect(rotationTurnAt(utc("2026-12-25T09:30:00"), later)).toEqual(before);
		expect(day("2026-12-25T09:30:00", later).slice(2)).toEqual([
			"4 08:00-12:00",
			"5 12:00-18:00",
			"7 18:00-00:00",
		]);
	});

	test("the seventh falls: all rotate again from that moment", () => {
		const legends = [1, 2, 3, 4, 5, 6].map((s) =>
			fell(s, "2026-12-24T10:00:00.000")
		);
		legends.push(fell(7, "2026-12-25T12:00:00.000"));
		expect(slotAt("2026-12-25T11:59:59", legends)).toBe(7);
		// The plain day has IV from 10:17 to 13:42.
		const turn = rotationTurnAt(utc("2026-12-25T12:00:00"), legends);
		expect(turn.slot).toBe(4);
		expect(turn.startsAt).toEqual(utc("2026-12-25T12:00:00"));
		expect(nextAt("2026-12-25T12:00:00", legends).slot).toBe(5);
	});

	test("a moment before a fall keeps the target it had", () => {
		const legends = [...three, fell(4, "2026-12-25T09:00:00.000")];
		legends.push(fell(6, "2026-12-25T15:00:00.000"));
		for (let min = 0; min < 9 * 60; min += 7) {
			const at = new Date(utc("2026-12-25T00:00:00").getTime() + min * 60_000);
			expect(rotationTurnAt(at, legends).slot).toBe(
				rotationTurnAt(at, three).slot
			);
		}
	});

	test("the turns tile the day whoever falls, and only standing ones play", () => {
		const legends = [
			fell(5, "2026-12-24T03:11:07.123"),
			fell(1, "2026-12-26T01:02:03.004"),
			fell(6, "2026-12-26T07:08:09.010"),
			fell(2, "2026-12-26T11:12:13.014"),
		];
		const start = utc("2026-12-26T00:00:00").getTime();
		let at = start;
		while (at < start + ROTATION_DAY_MS) {
			const turn = rotationTurnAt(new Date(at), legends);
			expect(turn.startsAt.getTime()).toBe(at);
			const fall = legends.find((l) => l.slot === turn.slot)?.beatenAt;
			expect(fall ? new Date(fall).getTime() > at : true).toBe(true);
			at = turn.endsAt.getTime();
		}
		expect(at).toBe(start + ROTATION_DAY_MS);
	});

	test("the turns before the rule started stay as they ran", () => {
		const before = utc("2026-12-23T07:30:00");
		expect(rotationTurnAt(before, three).slot).toBe(3);
		expect(rotationTurnAt(before, three).endsAt).toEqual(
			ROTATION_STANDING_FROM
		);
		expect(day("2026-12-23T08:00:00", three)).toEqual([
			"1 00:00-03:25",
			"2 03:25-06:51",
			"4 08:00-12:00",
			"5 12:00-16:00",
			"6 16:00-20:00",
			"7 20:00-00:00",
		]);
	});
});
