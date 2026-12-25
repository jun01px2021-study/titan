import { describe, expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";

import { HeadlineText, headlineWords } from "@/components/social/headline-text";

describe("headlineWords", () => {
	test("names the credits in the server's sentences", () => {
		for (const [kind, text, words] of [
			["safe_unlocked", "Code 0042 · Pot $22,831", "Pot $22,831 credits"],
			["safe_unlocked", "Pot $22 · Bonus $5,000", "Pot $22 credits ·"],
			["safe_unlocked", "Pot $22 · Bonus $5,000", "Bonus $5,000 credits"],
			["safe_status", "The 1st safe currently has $50", "has $50 credits"],
			["safe_status", "with a bonus of $5,000", "of $5,000 credits"],
			["lottery_winner", "Ana has won $9 from Lottery #2", "$9 credits from"],
			["lottery_winner", "Nobody has won it, worth $12.5!", "$12.5 credits!"],
			["lottery_contribution", "worth $3 to this week's", "$3 credits to"],
			["coinflip_win", "Ana won a $640 coinflip", "$640 credits coinflip"],
			["jackpot_win", "Ana won the $640 jackpot", "$640 credits jackpot"],
			["jackpot_win", "$1,640 won in total.", "$1,640 credits won"],
			["mystery_box", '"Crate" for $2.5', "for $2.5 credits"],
		] as const) {
			expect(headlineWords(kind, text)).toContain(words);
		}
	});

	test("leaves names and real money alone", () => {
		for (const [kind, text] of [
			["giveaway", "Keys for $5"],
			["mystery_box", '"Win for $5"'],
			["lottery_contribution", "worth S$158.94 to this week's lottery."],
			["plus_donation", "Ann has donated S$9.41"],
		] as const) {
			expect(headlineWords(kind, text)).toBe(text);
		}
	});
});

test("HeadlineText draws the coin and the number", () => {
	const html = renderToStaticMarkup(
		<HeadlineText kind="mystery_box">{'"Crate" for $1'}</HeadlineText>
	);
	expect(html).toContain('title="$1 credits"');
	expect(html).toContain('<span aria-hidden="true">$1</span>');
	expect(html).toContain("<img");
});
