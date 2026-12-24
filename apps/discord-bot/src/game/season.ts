// /season: the current season, how long it runs, the asker's own standing and
// next rewards, and the top players.
import type { SeasonView } from "../backend-game";
import type { PanelBlock } from "../cards/panel";
import type { Command, CommandContext } from "../context";
import { invoker, linkButton, notice, reply } from "../interaction";
import { num, playerName, timeLeft } from "../text";
import { panelReply } from "./panel-reply";

type You = NonNullable<SeasonView["you"]>;

function standing(you: You): PanelBlock[] {
	const { pass } = you;
	const blocks: PanelBlock[] = [
		{
			items: [
				{ label: "Your rank", value: you.rank ? `#${num(you.rank)}` : "None" },
				{ label: "Season level", value: num(you.level) },
				{ currency: "xp", label: "Season XP", value: num(you.xp) },
				...(pass
					? [
							{
								label: "Battle pass",
								value: `${num(pass.level)} / ${num(pass.maxLevel)}`,
							},
						]
					: []),
			],
			type: "tiles",
		},
		{
			currency: "xp",
			label: `Level ${num(you.level + 1)}`,
			note: you.nextBadge
				? `Next reward: the level ${you.nextBadge.level} season badge`
				: "Every level badge of this season is yours",
			share: you.xpIntoLevel / you.xpForNextLevel,
			type: "progress",
			value: `${num(you.xpIntoLevel)} / ${num(you.xpForNextLevel)}`,
		},
	];
	if (pass?.nextReward) {
		blocks.push({
			head: `Next in ${pass.name}`,
			rows: [
				{
					note: `At pass level ${pass.nextReward.level}`,
					picture: pass.nextReward.image,
					text: pass.nextReward.name,
				},
			],
			type: "rows",
		});
	}
	return blocks;
}

export const seasonCommand =
	(ctx: CommandContext): Command =>
	async (i) => {
		const me = invoker(i);
		const { season, top, you } = await ctx.backend.season(me?.id ?? null);
		const path = "/leaderboards/seasons";
		if (!season) {
			return reply({
				components: [linkButton("Seasons", ctx.site(path))],
				content: "No season is running right now.",
			});
		}
		const blocks = you ? standing(you) : [];
		if (top.length) {
			blocks.push({
				head: "Top players",
				rows: top.map((r) => ({
					currency: "xp",
					flag: r.countryCode,
					rank: r.rank,
					text: playerName(r.name),
					values: [`Level ${num(r.level)}`, num(r.xp)],
				})),
				type: "rows",
			});
		}
		if (!you) {
			blocks.push({
				text: "Link your Steam account with /link to see your own rank here.",
				type: "text",
			});
		}
		if (!blocks.length) {
			return notice("This season has no players yet.");
		}
		return panelReply(ctx, {
			blocks,
			buttons: [["Season leaderboard", path]],
			name: "season",
			// The numbers of a private profile are for its owner only.
			private: you?.private === true,
			right: season.active ? timeLeft(season.endsAt, ctx.now()) : "Ended",
			title: season.name,
		});
	};
