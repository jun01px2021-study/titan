// Help center pack: Market & Trading (part 2 of 2). See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const market2Articles: HelpPackArticle[] = [
	{
		category: "market",
		content: `Open the item in your [inventory](/inventory) and press **Hold to sell** to sell it back to the shop, or the bin icon to delete it. Favourite an item (the heart icon) to protect it from both.

## Selling to the shop

You get **60%** of the lower of these two prices, in credits:

- the item's current shop price (including any sale), or
- the price you paid for it in the shop.

The button shows the exact amount before you sell. Hold it until the bar fills: the sale is instant and final.

Some items cannot be sold to the shop. The button then reads **Cannot be sold to the shop**. This covers:

- items priced over $5,000,
- items without a shop price,
- gifts, EXP packs and cheat codes.

To get more than the shop pays, list the item on the [Marketplace](/market) instead.

## Deleting

The bin icon in the inspect window deletes an item permanently. You are asked to confirm first. Deleted items do not come back.

Badges, medals and bounty heads can't be deleted, on the website or in game, so they have no bin icon.

## Favourites

Press the heart in an item's inspect window to favourite it. A favourited item:

- cannot be sold, listed on the Marketplace or deleted,
- is not offered when you pick items for an arcade game,
- can fill a **Random Item** slot in your [loadout](/loadout).

Unfavourite it first if you do want to sell or play it.

## Quick modes

When many items need the same action, switch on a quick mode in your inventory. One click then acts at once:

| Mode | One click |
| --- | --- |
| **Quicksell** | Sells the item back to the shop |
| **Quick delete** | Deletes the item permanently |
| **Quick favourite** | Favourites or unfavourites it |
| **Speed favourite** | Groups similar items; one click toggles every copy |

Quicksell and Quick delete only show unfavourited items that have a shop price, and Quick delete leaves out badges, medals and bounty heads. Be careful: there is no confirmation in these modes.

Related: [Inventory docs](https://titan.tf/docs/economy/inventory). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 157,
		revised: "2026-12-22T10:30:00.000Z",
		slug: "market-sell-delete-favourite",
		title: "How do I sell items to the shop, delete them or protect them?",
	},
	{
		category: "market",
		content: `No. Items in your Titan inventory can't be withdrawn to Steam. They are Titan items, and they exist only on titan.tf and on Titan servers.

## What you can do with Titan items

- Use and equip them when you play on a Titan server. See your [Loadout](/loadout).
- Trade them with other players on the [Trading](/trading) page.
- Sell them to other players on the [Marketplace](/market).
- Sell them to the shop from your [inventory](/inventory), if the item allows it.

## Gems

Gems have no cash value and cannot be withdrawn or exchanged for TF2 items or money.

## Watch out for fakes

Because Titan items can't leave Titan, nobody can send you a Titan item on Steam, and nobody can move your Titan items to Steam for you. Anyone who offers this is trying to scam you. Never give your Steam or Titan login to anyone.

Related: [Trading docs](https://titan.tf/docs/economy/trading), [Bank](/bank). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 158,
		revised: "2026-12-12T15:20:00.000Z",
		slug: "market-steam-withdrawals",
		title: "Can I withdraw items to Steam?",
	},
	{
		category: "market",
		content: `Send a trade offer on the [Trading](/trading) page. A trade offer can swap items, credits and gems between two players in one step. If a player allows it, choose **Send trade offer** in the menu of their profile. Otherwise you need their **trade URL**.

## Your trade URL

Find it in the **Trade URL** view on the [Trading](/trading) page. It contains a secret key, so only people you give the link to can use it. Press **Regenerate** to make the old link stop working at once.

## Sending an offer

1. Open the other player's profile, press the **…** button and choose **On Titan** under **Send trade offer**. If it is not there, open their trade URL.
2. Add items from your inventory and items you want from theirs.
3. Add credits or gems on either side if you like, plus an optional message.
4. Send it. They get a notification.

| Limit | Value |
| --- | --- |
| Items per side | Up to 200 |
| Message | Up to 1,000 characters (longer messages are cut off) |
| Offer lifetime | 14 days |

You cannot trade with yourself, with a wrong secret key, with a player who does not take offers from you, or with a player whose inventory is private. Nothing is held while an offer is pending: both players must still own every item and have the credits and gems when the offer is accepted.

## What happens to an offer

| Status | Meaning |
| --- | --- |
| Pending | Waiting for the other player |
| Accepted | Items and currency swapped in one step |
| Declined | The other player said no |
| Cancelled | The sender took it back |
| Expired | 14 days passed. Both sides are notified |
| Ended | An item or a balance was gone when the offer was accepted, so nothing moved |

The **Received**, **Sent** and **History** views list your offers. Traded items arrive unfavourited and leave the old owner's loadout. Items that are in an arcade game cannot be traded until they are back in your inventory.

## Who can send you offers

By default, only players with your trade URL can send you offers. In your [privacy settings](/settings/privacy), under **Trading**, choose **Everyone**, **Friends only**, **Unlisted** (the default) or **Private**, for Titan and for Steam separately. **On Steam** opens Steam's own trade offer page.

## Gifts from anyone

Switch on **Let anyone send me gifts** in your [privacy settings](/settings/privacy) to let anyone send offers that ask for nothing, even when your inventory is private. An offer that asks for anything follows your choice above, and you still accept or decline every offer.

Related: [Trade posts](/outpost?kind=titan), [Trading docs](https://titan.tf/docs/economy/trading). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 159,
		revised: "2026-12-23T17:30:00.000Z",
		slug: "market-trade-offers",
		title: "How do I trade with another player?",
	},
	{
		category: "market",
		content: `A trade post says what you **have** and what you **want**. Other players find it on the [trade posts board](/outpost?kind=titan) and send you an offer.

Unlike a [Marketplace](/market) listing, which sells at a fixed price to the first buyer, a post lets you choose which offer to accept. You can ask for items, credits, gems or "Offers".

## Making a post

1. Open [New trade post](/market/posts/new).
2. Pick what you have (items, and credits or gems if you like).
3. Pick what you want and add notes if you like.
4. Check the preview and post it.

A post holds nothing: everything stays yours until you accept an offer. If an item on the post leaves your inventory, the post marks it, and a post with nothing left closes by itself.

| Rule | Limit |
| --- | --- |
| Has | Up to 16 items, plus credits or gems you own |
| Wants | Up to 16 things |
| Notes | Up to 500 characters, plain text, no links to other sites |
| Open posts | 10 per player |
| Same item | On at most 2 of your open posts |
| New posts | 10 per hour |

## Bumping and expiry

- **Bump to the top** moves your post back to the top, once every 60 minutes per post. Bumps are free.
- A post not bumped for 14 days expires, and you get a notification.

Manage your posts on [My trade posts](/outpost/mine?kind=titan).

## Making an offer on a post

Press **Make an offer**. The trade offer builder opens with the post's items already picked. Add what you give and send it. You don't need the poster's trade URL, and you can have 1 pending offer per post. If the poster switched off offers, the post is only an advert.

## In game

| Command | What it does |
| --- | --- |
| \`!posts\` | Opens the trade posts board |
| \`!wts\` | Shows your last posted or bumped open post to everyone on the server, at most once every 10 minutes per server |

## Rules

No real-money trades and no links to other sites. Use **Report** on a post that breaks the rules.

Related: [Trade posts docs](https://titan.tf/docs/economy/trade-posts). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 160,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "market-trade-posts",
		title: "How do trade posts work?",
	},
	{
		category: "market",
		content: `Collect one of every card in a set, then craft the set into a **Supply Crate** of random rewards on the [Trading Cards](/inventory/cards) page.

## Getting cards

- Every 20 minutes you play on a Titan server, you have a chance at a trading card (about one every 5 hours of play, more often at weekends). Your play time carries over map changes.
- Supply drop and supply chest fragments can contain trading cards.

There are six sets: **Series 1: The Nine** (one card per class), **Series 2: Titan Maps** (the 8 maps played the most on Titan, from Orange Plaza to Dust), **Series 3: The Legends** (the 7 legends of Return of the Legends, from Jun to fk456, all Legendary), **Series 4: Titan EX** (5 Titan scenes Sarah made in SFM, four of them from her Main Menu Backgrounds mod), **Series 5: Return of the Legends** (a new edition of every map and legend card, each a posed scene one rarity above its base card) and **Series 6: Machine Attacks** (12 cards of the Machine Attacks campaign, from the Reaper Cymanic to Gray Mann). A legend's card drops when that legend or one of its robots falls, and about one time in ten it is that legend's SFM edition. On Titan's MvM servers, half of the play-time card drops are Series 6.

## Crafting a set

1. Open [Trading Cards](/inventory/cards). It shows each set and how many of each card you own.
2. When you own at least one of every card, the **Craft** button unlocks.
3. Press it. One copy of each card is used up and you get 10 reward rolls.

Crafting takes unfavourited copies first. If your only copy of a card is favourited, that copy is used.

## What the Supply Crate gives

| Rolls | Rarity | Quantity per roll |
| --- | --- | --- |
| 1 to 3 | Uncommon | 1 to 6 |
| 4 to 6 | Rare | 1 to 4 |
| 7 to 9 | Epic | 1 to 2 |
| 10 | Legendary | 1 |

Each roll picks a random item of that rarity. Everything goes straight into your [inventory](/inventory).

Related: [Chests and trading cards docs](https://titan.tf/docs/economy/chests), [Collection book](/collection). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 161,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "market-trading-cards",
		title: "How do trading cards work?",
	},
	{
		category: "market",
		content: `Use a **Weapon Repair Kit** from your [inventory](/inventory): open the kit, press **Use Weapon Repair Kit** and pick the weapon. You see the exact chances for that weapon before you confirm.

## Which weapons wear out?

Custom weapons that robots drop in MvM. The bar on the item and the text on its card, such as "Field-Tested, 212 of 400", show how much durability is left.

- At zero the weapon is **Broken**. It stays in your inventory, but it cannot be repaired, used or traded.
- Weapons from giant robots last longer.
- Weapons from Legends never wear out.

Repair a weapon before it reaches zero.

## What a kit does

| Result | Chance | Durability |
| --- | --- | --- |
| **Masterwork** | 10% | Back to 100% |
| **Success** | 55% | +50% |
| **Poor repair** | 20% | +20% |
| **Failed** | 15% | No change |

Mythic weapons fail 25% of the time and Exotic weapons 35%.

The kit is used up each time. A failed repair never damages your weapon. A kit does not work on a weapon at full durability, on a broken one or on the weapon of a Legend.

## How do I get a kit?

Craft one on the [Blueprints](/blueprints) page out of 3 custom weapons you can spare, or look for one on the [Marketplace](/market).

Related: [Inventory docs](https://titan.tf/docs/economy/inventory) · [What are blueprints?](/help/article/226) Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 225,
		revised: "2026-12-24T08:00:00.000Z",
		slug: "market-weapon-repair",
		title: "How do I repair a worn weapon?",
	},
	{
		category: "market",
		content: `A blueprint turns items you own into a new item. Open [Blueprints](/blueprints), pick one and fill its slots. Crafting is free: it costs no credits and no gems.

**What you put in is destroyed, and a craft cannot be undone.**

## How to craft

1. Open [Blueprints](/blueprints) and pick a blueprint.
2. Fill the slots yourself, or press **Fill for me**. It takes your lowest quality items first, then the most worn ones.
3. Check the list of items that will be destroyed.
4. Confirm. The new item goes into your [inventory](/inventory).

The new item says **crafted by** you. It can be traded only if every item you put in could be traded.

## Items that are never used

- Items you wear in a loadout
- Favourites
- Items listed on the market or in an open trade
- Broken weapons

Free such an item first if you want to use it. Mythic and Exotic weapons and the weapons of Legends only go in when you pick them yourself.

Related: [How do I repair a worn weapon?](/help/article/225) · [Inventory docs](https://titan.tf/docs/economy/inventory). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 226,
		revised: "2026-12-24T08:00:00.000Z",
		slug: "market-blueprints",
		title: "What are blueprints and how do I craft?",
	},
	{
		category: "market",
		content: `An Unusual item carries a Team Fortress 2 Unusual effect that plays in game. The effect belongs to that one copy and stays on it when it changes hands.

## How do I get one?

These items have a **5%** chance to come out Unusual when they come from a [chest](/help/article/151):

- Titles and building titles
- Gravestone messages
- Emotes and AFK sprites
- Custom taunts

The effect is random and each one is equally likely. **What's inside** on a chest shows the chance for chests that can give one. You can also trade for one, or look on the [Marketplace](/market).

## Where the effect shows

| Item | In game |
| --- | --- |
| **Title** | Around the title over your head |
| **Building title** | Over your buildings |
| **Emote or AFK sprite** | Around the picture over your head |
| **Custom taunt** | Around you while you dance |
| **Gravestone message** | At the stone and around its message |

On the site the effect shows with the item in your inventory, on the market and in trades.

## Good to know

- If you own the same item more than once, you wear the Unusual one.
- Unusual copies have their own group in your inventory, so selling your plain copies never takes one.
- You see at most the six nearest effects. Type \`!effects\` in chat to hide all particle effects for yourself.

Related: [Chest docs](https://titan.tf/docs/economy/chests) · [Loadout](/loadout). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 227,
		revised: "2026-12-24T08:00:00.000Z",
		slug: "market-unusual-items",
		title: "What are Unusual items?",
	},
];
