// Help center pack: Arcade (part 1 of 2). See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const arcade1Articles: HelpPackArticle[] = [
	{
		category: "arcade",
		content: `Break the Safe is a race to guess a safe's 4-digit code. Each guess costs 5 lucky coins, and the first player to guess right wins the whole pot as credits. Play on the [Break the Safe](/arcade/breakthesafe) page.

## How to play

1. Open [Break the Safe](/arcade/breakthesafe) while signed in.
2. Type a code into the **Keypad** and press **Try code**, or click a code in the grid. Use the **0xxx** to **9xxx** buttons to move through the grid.
3. If the code is right, the pot is yours. If not, try another.

Codes already tried by anyone are crossed out and can't be tried again. The page shows what share of all codes has been tried, so each wrong guess makes the next one more likely to win.

## The rules

| Rule | Value |
| --- | --- |
| Cost per guess | 5 lucky coins |
| Codes | 0000 to 9999, each tried once per safe |
| Starting pot | $1,000 in credits |
| Each wrong guess | Adds $3 to the pot |
| Every hour | The pot grows by a random amount from $50 to $100 |

## Winning

The player who enters the right code gets the whole pot as credits. The win is announced on the game servers and in the feed, and a new safe appears.

## When the safe explodes

The safe explodes when the hourly growth takes the pot to $50,000, or when a wrong code is tried while the pot is at $49,995 or more. Nobody wins. A new safe appears with a $1,000 pot.

## Checking it was fair

The code is fixed when the safe appears. Its hash and public seed show under **Round integrity** from the start. After the safe is opened or explodes, check it on the [verify page](/arcade/breakthesafe/fair). Past safes are in the [history](/arcade/breakthesafe/history).

Related: [Lottery](/arcade/lottery), [Break the Safe docs](https://titan.tf/docs/casino/break-the-safe). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 162,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "arcade-break-the-safe",
		title: "How does Break the Safe work?",
	},
	{
		category: "arcade",
		content: `A coinflip is a 50/50 game between two players. Both put in the same number of lucky coins and the winner gets all of them. Play on the [Coinflips](/arcade/coinflips) page.

## Creating a coinflip

1. Open [Coinflips](/arcade/coinflips) and choose how many lucky coins to play for.
2. Choose your side, **Red** or **Blue**, and create the coinflip.
3. The coins leave your balance and your coinflip appears in the lobby.

## Joining a coinflip

1. Pick an open coinflip in the lobby. It shows how many lucky coins joining costs.
2. Join it. You take the other side and the coin flips at once.

| Rule | Value |
| --- | --- |
| Lucky coins per side | 1 to 1,000,000, the same for both players |
| Players | The host and one challenger |
| Fee | None |

You can't join your own coinflip.

## Cancelling

Until someone joins, the host can press **Cancel & return coins** on the coinflip's page. If nobody joins within **7 days**, it is cancelled for you and the coins go back to your balance. Once a challenger joins, it can't be cancelled.

Lucky coins reset after the weekly lottery draw. A coinflip that is still open then is cancelled, and its coins are reset like all others.

## Winning

The winner gets the lucky coins of both players. Both get a notification with the result.

## Checking it was fair

The winning side is fixed when the coinflip is created. Its hash shows on the coinflip's page before anyone joins. After the flip, you can check it on the [verify page](/arcade/coinflips/fair). Past flips are in the [history](/arcade/coinflips/history). Older ones were played with items.

Related: [Super Jackpot](/arcade/jackpot), [Coinflips docs](https://titan.tf/docs/casino/coinflips). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 163,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-coinflips",
		title: "How do coinflips work?",
	},
	{
		category: "arcade",
		content: `Giveaways let players give items away to the community, and entering is free. One random entrant wins every item in the giveaway. Find them on the [Giveaways](/arcade/giveaways) page.

## Entering a giveaway

1. Open [Giveaways](/arcade/giveaways) while signed in and pick one under **Active giveaways**.
2. Press **Join**.

You can enter each giveaway once, and you can't enter your own. There is no level or account requirement.

## Hosting a giveaway

1. On [Giveaways](/arcade/giveaways), press **New giveaway**.
2. Fill in the form and pick the items to give away.
3. Press **Create**. Your items leave your inventory and the giveaway is posted to the feed.

| Field | Options |
| --- | --- |
| Items | 1 to 5,000 from your inventory. Favourited items are not offered |
| Title | Required, up to 120 characters |
| Message | Optional, up to 5,000 characters, Markdown supported |
| Maximum entries | Any number, or 0 for no limit |
| Length | 1 minute up to 4 months |

## How it ends

| What happens | Result |
| --- | --- |
| The entry limit is reached | It ends at once and a winner is drawn |
| The time runs out | A winner is drawn from everyone who entered |
| Nobody entered | The items go back to the host's inventory |

The winner gets every item in their inventory and a notification. There is no house cut on giveaways.

## Checking it was fair

Each giveaway page has a **Provably fair** card with the hash and client seed. Once the giveaway ends, the server seed is shown too, and the card confirms the seed matches the hash. The winner is drawn from the entries in the order people joined.

Related: [Provably fair docs](https://titan.tf/docs/casino/provably-fair), [Giveaways docs](https://titan.tf/docs/casino/giveaways). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 164,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "arcade-giveaways",
		title: "How do giveaways work?",
	},
	{
		category: "arcade",
		content: `No. No game in the arcade takes a fee or a house cut, and neither do the games on our servers.

| Game | What the winner gets |
| --- | --- |
| [Coinflips](/arcade/coinflips) | The lucky coins of both players |
| [Super Jackpot](/arcade/jackpot) | Every lucky coin in the pot |
| [Lottery](/arcade/lottery) | Every item in the pot |
| [Break the Safe](/arcade/breakthesafe) | The whole pot as credits |
| [Giveaways](/arcade/giveaways) | Every item |

Nothing is staked in [Titan Farm](/arcade/farm) and [The Climb](/arcade/climb).

## Older games

Coinflips and Super Jackpot rounds were once played with items. At most one item, worth up to 10% of the pot, then went into the lottery pot. That ended when these games changed to lucky coins.

Related: [Coinflips](/arcade/coinflips), [Super Jackpot](/arcade/jackpot), [Arcade docs](https://titan.tf/docs/casino). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 165,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-house-cut",
		title: "Does the arcade take a fee or house cut?",
	},
	{
		category: "arcade",
		content: `When you play on a Titan server, type \`!casino\` to open the casino menu, or use the commands below. The games are played with lucky coins, which you earn by playing. No game takes credits, gems or items as a bet.

## Commands

| Game | Command | You put in |
| --- | --- | --- |
| Coinflip duel | \`!coinbet <coins>\` | 0 to 100,000 lucky coins |
| Rock, paper, scissors duel | \`!rpsbet <coins>\` | 0 to 100,000 lucky coins |
| Jackpot | \`!jackpot <coins>\` | 1 to 100,000 lucky coins |
| Towers | \`!towers\` | 15 lucky coins, pays credits |
| Bounties | \`!bounty\`, then \`!setbounty <amount>\` | $0.10 to $100,000 of credits |

## Duels

Pick an opponent on the server. They put in the same number of coins and have 30 seconds to accept. The winner gets all the coins, and a duel for 0 is free. \`!coinflip\` (or \`!flip\`) and \`!rps\` are free practice modes.

## Bounties

\`!bounty\` lists open bounties. The next player to kill the target collects every bounty on them.

## Limits and refunds

- You can lose at most 100,000 lucky coins in duels and $10,000 in bounties per UTC day.
- The same two players can play at most 20 duels a day.
- When you leave the server or the map changes, your open duel challenges are cancelled and the coins come back. So do the 15 coins of a Towers climb you did not finish.
- Coins still held after a server crash come back 2 hours after the last action.

In-game seeds are not shown, so you can't verify these results yourself.

Related: [Arcade](/arcade), [In-game casino docs](https://titan.tf/docs/casino/in-game). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 166,
		revised: "2026-12-24T00:45:00.000Z",
		slug: "arcade-in-game-casino",
		title: "How does the in-game casino work?",
	},
	{
		category: "arcade",
		content: `When you put items into a game, they leave your inventory and are held by that game until it ends. They are safe, and they either come back to you or go to the winner. No game takes items as a bet: [Coinflips](/arcade/coinflips) and the [Super Jackpot](/arcade/jackpot) are played with lucky coins.

## What holds items

| Where | When the items leave |
| --- | --- |
| [Giveaways](/arcade/giveaways) | When you create a giveaway |
| [Lottery](/arcade/lottery) | When you press **Contribute** |
| [Bundles](/market/bundles) | When you put a bundle up for sale |

At the top of your [inventory](/inventory), the count shows how many of your items are **in games**.

## While an item is held

- You can't trade, list, equip, use, sell or delete it.
- If it was the last copy you had equipped, it is taken out of your loadout.
- Favourited items can't be put into a game at all. Unfavourite an item first if you really want to play it.

## Getting items back

| What happens | Where your items go |
| --- | --- |
| Your old coinflip or jackpot round with items was never finished | Back to your inventory |
| Nobody enters your giveaway | Back to your inventory |
| You **Withdraw** an unsold bundle | Back to your inventory |
| You win | The prize goes straight to your inventory |
| Your giveaway or bundle finds a new owner | To the winner or buyer |

Lottery contributions are part of the prize and don't come back. If nobody buys a ticket, they carry over to the next lottery.

Related: [Arcade](/arcade), [Inventory](/inventory). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 167,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-items-in-games",
		title: "Where are my items while they are in a game?",
	},
	{
		category: "arcade",
		content: `The Super Jackpot is a shared pot of lucky coins with one winner. Play on the [Super Jackpot](/arcade/jackpot) page.

## Joining a round

1. Open [Super Jackpot](/arcade/jackpot).
2. Choose how many lucky coins to put in, from 1 to 1,000,000.
3. Press **Join jackpot**. The coins leave your balance.

You can join once per round.

## Your chance

Your chance is what you put in divided by the whole pot. 100 coins in a pot of 1,000 is a 10% chance. Behind the scenes, every lucky coin is one ticket.

## When the round is drawn

| What happens | Result |
| --- | --- |
| A second player joins | The draw is set for the next half-hour mark (:00 or :30) plus one minute. A countdown shows on the page |
| Nobody else joins within 24 hours | You get your coins back and the round starts over |
| Lucky coins reset after the weekly lottery draw | An open round ends without a winner, and its coins are reset like all others |

## Winning

The winner gets every lucky coin in the pot. There is no fee. Everyone in the round is told who won, and a new round starts at once.

## Checking it was fair

Each round's hash shows before the draw. After the round, paste the hash into the [verify page](/arcade/jackpot/fair) to check the result. Past rounds are in the [history](/arcade/jackpot/history). Older ones were played with items.

Related: [Coinflips](/arcade/coinflips), [Jackpot docs](https://titan.tf/docs/casino/jackpot). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 168,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-jackpot",
		title: "How does the Super Jackpot work?",
	},
	{
		category: "arcade",
		content: `The [arcade leaderboard](/leaderboards/arcade) shows the arcade records of the 25 players with the highest player score. It is ordered by coinflip wins, most first.

## What it shows

| Column | What it counts |
| --- | --- |
| Coinflip wins | Finished coinflips the player won |
| Coinflip losses | Finished coinflips the player lost |
| Jackpot wins | Super Jackpot rounds won |
| Safes opened | Break the Safe safes the player cracked |
| Lotteries won | Lotteries won |

Only finished coinflips count. Open coinflips that nobody has joined yet don't count as losses.

## Who is on it

The board takes the top 25 players by score first, then shows their arcade records. So a player with many coinflip wins but a lower score may not appear. Playing more arcade games does not by itself put you on the board.

## Boards per game

Press the name of a game above the board to see its own top 100: [Titan Farm](/leaderboards/arcade/farm), [The Climb](/leaderboards/arcade/climb), [Fort Fortune](/leaderboards/arcade/fortune), [Coinflips](/leaderboards/arcade/coinflips), [Super Jackpot](/leaderboards/arcade/jackpot), [Lottery](/leaderboards/arcade/lottery) and [Break the Safe](/leaderboards/arcade/breakthesafe). There everybody counts, whatever their score. A new result can take a few minutes to show.

## Regions and countries

Use the bar at the top to narrow the board:

- **Global** shows everyone.
- A region button, such as **Europe** or **North America**, shows players from that region. Only regions with players get a button.
- The country picker shows players from one country.

Your region and country come from the country on your profile.

## On the arcade page

The [Arcade](/arcade) page shows the same table under **Arcade leaderboards**. Press **All leaderboards** to see every [leaderboard](/leaderboards).

Related: [Coinflips](/arcade/coinflips), [Super Jackpot](/arcade/jackpot). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 169,
		revised: "2026-12-24T03:00:00.000Z",
		slug: "arcade-leaderboard",
		title: "How does the arcade leaderboard work?",
	},
	{
		category: "arcade",
		content: `The lottery is a weekly draw for a pot of items. You buy tickets with lucky coins, 1 lucky coin per ticket, and one ticket wins the whole pot. Play on the [Lottery](/arcade/lottery) page.

## Buying tickets

1. Open [Lottery](/arcade/lottery). The page shows the pot, the number of tickets sold and a countdown to the draw.
2. Click a ticket number to buy it, or use **Auto buy** to buy many tickets in a row from a starting number. Numbers already taken are skipped and not charged.

| Rule | Value |
| --- | --- |
| Price | 1 lucky coin per ticket |
| Ticket numbers | 8 digits. Each number belongs to one player per lottery |
| Per purchase | Up to 10,000 tickets. Buy again for more |

Your chance is your tickets divided by all tickets sold. Every ticket is an equal entry.

## The prize pot

The pot is made of items that players give with **Contribute**.

Contributing is a gift to the winner. It does not raise your chance. Only tickets count.

## The draw

The lottery is drawn once a week. The lottery page shows the exact draw time and a countdown.

- **Someone wins:** every item in the pot goes to the winner's inventory, and they get a notification.
- **No tickets were sold:** the pot carries over to the next lottery.

A new lottery starts right after the draw.

## Lucky coins reset after the draw

When the lottery is drawn, **everyone's lucky coins reset to 0**. Spend them on tickets or another [arcade](/arcade) game before the countdown ends. Coins that wait in an open coinflip or Super Jackpot round are reset too.

## Checking it was fair

Each lottery has a server seed hash, shown before the draw. After the draw, check it on the [verify page](/arcade/lottery/fair). Past lotteries, with their winners and pots, are in the [history](/arcade/lottery/history).

Related: [Break the Safe](/arcade/breakthesafe), [Gems history](/bank/history), [Lottery docs](https://titan.tf/docs/casino/lottery). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 170,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-lottery",
		title: "How does the lottery work?",
	},
	{
		category: "arcade",
		content: `Lucky coins are a free currency you earn by playing on Titan servers. You spend them on games in the [Arcade](/arcade). They reset to 0 after every lottery draw, so spend them each week.

## How to earn them

When you play on a Titan server, you get:

- **1 lucky coin for every minute** of play. Time spent AFK counts too.
- **1 lucky coin for every round you win.**
- **Sometimes 1 lucky coin instead of gems** when you pick up a gem drop.

On **Mondays** you earn double. Monday follows the local time of the server's region.

There is no cap on how many you can hold. Your balance shows in the site header, and [Gems history](/bank/history) lists what you earned.

## What they are for

| Game | Cost |
| --- | --- |
| [Lottery](/arcade/lottery) | 1 lucky coin per ticket |
| [Break the Safe](/arcade/breakthesafe) | 5 lucky coins per guess |
| [Coinflips](/arcade/coinflips) | You choose, 1 or more. The winner gets both sides |
| [Super Jackpot](/arcade/jackpot) | You choose, 1 or more. One player wins the pot |

Lucky coins can't be added to trade offers. Only items, credits and gems can.

## The weekly reset

When the lottery is drawn, **everyone's lucky coins reset to 0**. Coins you didn't spend are gone. The [lottery](/arcade/lottery) page shows a countdown to the next draw, so check it and use your coins before then.

Related: [Lottery](/arcade/lottery), [Break the Safe](/arcade/breakthesafe), [Economy docs](https://titan.tf/docs/economy). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 171,
		revised: "2026-12-24T01:00:00.000Z",
		slug: "arcade-lucky-coins",
		title: "What are lucky coins and how do I get them?",
	},
];
