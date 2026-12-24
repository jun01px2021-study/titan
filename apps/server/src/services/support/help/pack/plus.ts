// Help center pack: Titan Plus. See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const plusArticles: HelpPackArticle[] = [
	{
		category: "plus",
		content: `Open [Billing](/billing) and press **Manage or cancel**. It opens Polar's customer portal, where you can cancel your card subscription.

## Cancelling

1. Go to [Billing](/billing).
2. Press **Manage or cancel**.
3. Cancel the subscription in Polar's portal.

After you cancel, you keep Titan+ until the end of the period you already paid for. It does not renew after that.

If you do not see **Manage or cancel**, no card subscription is running on your account. The button then reads **Card receipts** if you have paid by card before, or **Get Titan+** if you have not.

## Titan+ that does not renew

Only Titan+ paid by card is a subscription. These end by themselves, so there is nothing to cancel:

- Titan+ paid with TF2 keys
- a Titan+ Access Pass from the [Gifts](/gifts) shop
- the 7-day free trial
- months from a promo code

## Checking your time and payments

The [Billing](/billing) page lists your Titan+ bills, Bank bills and card payments.

## Other things that can end Titan+

- If a subscription is revoked instead of cancelled, the remaining paid time is removed straight away.
- If your account is banned, the subscription is set to end at the end of the current period.

Want your money back instead? See [Can I refund Titan+?](/help/article/20).

Related: [Terms](/terms), [What is Titan+?](/help/article/19). Need help? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 146,
		revised: "2026-12-23T05:00:00.000Z",
		slug: "plus-manage-cancel-subscription",
		title: "How do I manage or cancel my Titan+ subscription?",
	},
	{
		category: "plus",
		content: `Refunds of card payments are made through our payment partner, Polar. To ask for one, contact us at support@titan.tf or, if you are signed in, open a ticket at [/tickets/new](/tickets/new). Your rights under consumer law are not affected.

## What a refund changes

| Refund | What happens to your Titan+ |
| --- | --- |
| Full refund of a card payment | The Titan+ time from that order is removed |
| Partial refund | It is recorded, and nothing is taken back |

## If you only want to stop paying

You do not need a refund to stop a card subscription. Cancel it with **Manage or cancel** on the [Billing](/billing) page. You keep Titan+ until the end of the period you already paid for.

## Titan+ paid with TF2 keys

If Steam reverses a key trade that was used for Titan+, the Titan+ time from that trade is removed, and neither your Titan account nor that Steam account can pay with keys again.

## Other ways you got Titan+

Titan+ from the free trial, a gift pass or a promo code was not a card payment, so there is no card payment to refund.

Related: [Terms](/terms), [Billing](/billing), [What is Titan+?](/help/article/19).
`,
		featured: false,
		legacy: true,
		number: 20,
		revised: "2026-12-23T05:00:00.000Z",
		slug: "plus-refunds",
		title: "Can I refund Titan+?",
	},
	{
		category: "plus",
		content: `Open **Your perks** on the [Titan+](/plus/perks) page (the same settings are in the **Site** part of your [Loadout](/loadout/site#plus)), change what you want and press **Save profile** or **Save in-game look** on that card. The profile ones are also under **Titan+ profile** in [Settings](/settings/general). You need an active Titan+ membership.

## Profile

| Setting | Rules |
| --- | --- |
| **Profile URL** | Your own address at /p/your-name. Letters and numbers only, up to 32 characters, and not already taken |
| **Profile banner** | An https image link, up to 512 characters. Leave it empty for none |
| **Name colour** | A 6-digit hex colour, such as FF69B4. The # is optional |

## In game

These show when you play on a Titan server.

| Setting | Rules |
| --- | --- |
| **Custom title** | Your chat tag, up to 32 characters |
| **Custom title colour** | A 6-digit hex colour |
| **RED custom title** and **BLU custom title** | Another chat tag for while you play on that team, up to 32 characters, each with its own colour. Left empty, your custom title and its colour show |
| **Join message** | Shown to everyone in chat when you join a server, up to 64 characters. Write \`{name}\` where your name goes |
| **Chat prefix colour** | A 6-digit hex colour for the prefix before your name, such as your level or rank |
| **Trail colour** | A 6-digit hex colour |
| **Target HUD colour** | A 6-digit hex colour. Add 2 more digits for its opacity, such as FF69B480 for half see-through. The site has an **Opacity** slider for it |
| **Trail** | **Disabled**, **Solid**, **Thick Outline** or **Thin Outline** |

Leave a colour empty to use the default. Clear **Custom title** to remove your tag, and the RED and BLU titles if you set them.

The join message is plain text: no colour codes, and no words that are blocked in chat. Players see it once every 2 minutes at most, and not when the map changes. It shows instead of a Join Message item you have equipped.

## Changing it in game

Type \`!plus\` in game to open the Titan+ menu. It shows how long your Titan+ lasts and has a row for each setting. Several settings also have chat commands, such as \`!tag\`, \`!tcolor\`, \`!pcolor\`, \`!hudcolor\`, \`!ctrail\` and \`!ctc\`. See [How do I set a custom tag?](/help/article/24) and the [command list](https://titan.tf/docs/commands).

## Good to know

- If your Titan+ ends, saving is no longer possible until you have Titan+ again. Your RED and BLU titles and your join message are hidden until then, not deleted.
- Everything you set is public, so the rules apply.

Related: [What is Titan+?](/help/article/19), [Titan+ docs](https://titan.tf/docs/economy/titan-plus). Need help? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 147,
		revised: "2026-12-24T09:00:00.000Z",
		slug: "plus-settings",
		title: "How do I change my Titan+ settings?",
	},
	{
		category: "plus",
		content: `With Titan+ you can set your own chat tag with \`!tag\` and its colour with \`!tcolor\` when you play on a Titan server, or set both on the site.

## In game

| Command | What it does |
| --- | --- |
| \`!tag <text>\` or \`!t <text>\` | Sets your tag to the text |
| \`!tag\` | Asks you for the new tag. Type it in chat within 30 seconds, or type \`cancel\` to keep your current tag |
| \`!tcolor <hex>\` | Sets the tag colour |
| \`!pcolor <hex>\` | Sets the colour of your chat prefix, such as your level or rank. \`!pcolor\` alone resets it |

The colour is a 6-digit hex code without the \`#\`, for example \`!tcolor FF69B4\` for pink. If the code is not valid, you get "The hex value you have provided is invalid." Any colour picker that shows hex codes works, including the one in your browser or image editor.

If you do not have Titan+, these commands reply "You must be a Titan Plus subscriber to access this command."

## On the site

1. Open **Your perks** on the [Titan+](/plus/perks) page.
2. In the **In-game** card, fill in **Custom title** (up to 32 characters) and **Custom title colour**.
3. Press **Save in-game look**.

To wear another tag on each team, fill in **RED custom title** and **BLU custom title** too. A team you leave empty shows **Custom title**.

To remove your tag, clear **Custom title** and the team titles, and save.

## Tips

- Your tag is public, so the server rules apply to it.
- The same page also sets your trail, trail colour and target HUD colour.

Related: [Commands](https://titan.tf/docs/commands), [Titan+ docs](https://titan.tf/docs/economy/titan-plus). Need help? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: true,
		number: 24,
		revised: "2026-12-24T03:45:00.000Z",
		slug: "plus-tag-customization",
		title: "How do I set a custom tag and tag colour with Titan+?",
	},
	{
		category: "plus",
		content: `Titan+ is Titan's membership. It gives you extra gems, custom tags and colours in game, and profile extras on the site, and it helps keep the servers running.

## Perks

### In game

- Exclusive pink tag and a **Titan+** status on the HUD
- Reserved slots: the last free slots of every server are kept for Titan+ members and staff, so you can join when it is full for everyone else
- +1 gem on every gem drop
- Custom tag with \`!tag\` and \`!tcolor\`, and the colour of your chat prefix with \`!pcolor\`. You can set another tag for RED and for BLU on the site
- A join message: your own line in chat when you join a server
- Target HUD colour with \`!hudcolor\`
- Trails+ with \`!ctrail\` and \`!ctc\`
- 5 contracts at a time instead of 3, in any mix. If your Titan+ ends, you keep the ones you have
- Up to 8 Daily contracts at once instead of 5. If your Titan+ ends, you keep the ones you have
- Daily contracts only for members, up to 3 of the 8. They pay 1.5 times the usual reward, and pause if your Titan+ ends
- Player skins (\`!skins\`) and respawn effects (\`!re\`)
- Lost trails with \`!lt\`: 251 unusual taunt effects and 209 special effects. The 418 unusual hat effects are free for everyone, and so are 8 presets of your setup
- 116 Titan+ pets with \`!pets\`. Another 43 pets are free for everyone. The **Pets** tab on the [Titan+](/plus) page lists both
- Trail gun: right click with your melee weapon to launch a random prop, such as a beach ball or a pumpkin. \`!propgun\` turns it off and on. See [where it works](https://titan.tf/docs/economy/titan-plus#trail-gun)
- Fake item messages with \`/fakeitem\`
- All farm perks on the Idle server with \`!farmshop\`, free and without a time limit. See [The Idle server](https://titan.tf/docs/servers#farm-perks)

### On the site

- 100 emote slots instead of 5
- Name colour, custom profile banner and custom profile URL
- Your own profile theme, made in the [theme designer](/theme): up to 5 designs
- A Titan+ badge

## How to get it

The [Titan+](/plus) page shows every option.

| Way | What you get |
| --- | --- |
| **Keys**: TF2 keys sent by Steam trade offer, on [Exchange](/bank/exchange?pay=keys&get=plus) in the Bank | 1 key = 1 month, 3 keys = 3 months, 10 keys = 12 months |
| **Free trial** for members of the [Titan Steam group](https://steamcommunity.com/groups/titantf) | 7 days, once per account. Your Steam profile must be public. |
| **Gift pass** from the [Gifts](/gifts) shop, paid in gems | 1 month when used from the inventory |
| **Card** subscription through our payment partner, Polar | Monthly, renews until you cancel |

Key payments are credited by staff. Put your SteamID64 and name in the trade offer message so they can find your account. If the Titan+ page shows no **Subscribe** tab, card payments are switched off at the moment and you can use one of the other ways.

New time is added on top of the Titan+ you already have. A Titan+ month is 31 days.

Once you have Titan+, use **Personalize** on the [Titan+](/plus) page to set your look.

Related: [Titan+ docs](https://titan.tf/docs/economy/titan-plus), [Can I refund Titan+?](/help/article/20). Questions? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: true,
		legacy: true,
		number: 19,
		revised: "2026-12-24T09:56:00.000Z",
		slug: "plus-what-is-titan-plus",
		title: "What is Titan+?",
	},
];
