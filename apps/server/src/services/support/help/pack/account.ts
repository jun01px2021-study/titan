// Help center pack: Account & Settings. See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const accountArticles: HelpPackArticle[] = [
	{
		category: "account",
		content: `No. Your Steam account is your Titan account, so it cannot be unlinked or swapped for a different Steam account.

## The Connections page

[Settings > Connections](/settings/connections) lists the accounts linked to your profile.

- **Steam** always shows **Connected**, together with your Steam ID. Steam is how you sign in, so it has no disconnect button.
- **Discord** has its own row. If the button reads **Unavailable**, Discord linking is switched off on the site and there is nothing you need to do.
- **Connected apps** lists other sites you signed in to with Titan. They know your Steam ID, and your name and avatar if they asked for them, never your email. Click **Stop sharing** to end it.

## Why Steam cannot be changed

Everything on Titan, from your levels and items to your posts, belongs to the Steam account you sign in with. That is also why:

- You never set a Titan password. You sign in with **Sign in with Steam** on the [login page](/login).
- Changing your Steam name or avatar changes them on Titan too. Click **Update from Steam** in [Settings > General](/settings/general) to refresh them straight away.

## Lost or stolen Steam account

Titan cannot recover a lost or stolen Steam account. Contact Steam Support first. Once you have your Steam account back, you can sign in to Titan again as normal, then check [Settings > Sessions](/settings/sessions) and sign out any devices you do not recognise.

If someone used your account to break the rules or trade away items, open a [support ticket](/tickets/new) and explain what happened.

Related: [How do I sign in?](/login) · [Terms of Service](/terms)
`,
		featured: false,
		legacy: false,
		number: 104,
		revised: "2026-12-24T00:00:00.000Z",
		slug: "account-connections",
		title: "Can I unlink Steam or move my account to another Steam account?",
	},
	{
		category: "account",
		content: `You change them in [Settings > General](/settings/general). Edit the fields, then click **Save profile**. **Reset** undoes changes you have not saved.

## Profile fields

| Field | Rules |
| --- | --- |
| **Username** | Letters and numbers only, up to 32 characters, and unique. Others use it to @mention you. |
| **Email** | Never shown to other players. |
| **Status** | Up to 140 characters. Shown on your profile and in game. |
| **Biography** | Supports [formatting](/formatting) such as bold, links and lists. |

If your account was imported from the old site, you also see your old **User ID**. It cannot be changed.

## Birthday

Add the day and month of your birthday. The year is never asked for.

On your birthday you get a birthday badge on the site and in game chat, and you are shown on the home page. If your profile is private, you are not shown on the home page.

Choose carefully:

- You can fix a mistake for 24 hours after saving.
- After that, your birthday is locked for a year.
- Removing it does not remove the lock.

Your birthday runs from midnight to midnight in the **Timezone** you pick under Preferences. On **Auto** that is the zone your browser reported last.

## Steam name and avatar

Your name and avatar come from Steam. If you changed them on Steam, click **Update from Steam** on the same page to refresh them. The Steam card also shows your SteamID, SteamID3 and SteamID64, each with a copy button.

Related: [Privacy settings](/settings/privacy) · [Formatting guide](/formatting)
`,
		featured: false,
		legacy: false,
		number: 105,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "account-general-settings",
		title: "How do I change my username, status, biography or birthday?",
	},
	{
		category: "account",
		content: `Go to [Settings > Privacy](/settings/privacy) and turn on **Private profile** or **Private inventory** in the **Website** card. Changes save as soon as you flip the switch.

## Privacy switches

| Switch | What it does |
| --- | --- |
| **Private profile** | Only you and moderators can see your profile. Other players only see a note that your profile is set to private. |
| **Private inventory** | Only you and moderators can see your inventory, and you cannot receive trade offers. |

A private profile also keeps you off the home page on your birthday, and only you and staff can open your friends, followers and following lists.

**Who can see my friends and follows** decides who may open those three lists while your profile is public: **Everyone** (the start), **Friends only** or **Only me**. How many players you follow and how many follow you always shows.

**Who can send me private messages** decides who may write to you in [Messages](/messages): **Everyone** (the start), **Friends only** or **Nobody**. Players you blocked never can.

The **Sessions** row has a **Manage** button that opens your signed-in devices.

## Trading settings

The **Trading** card holds the links other players and the site use to trade with you.

- **Steam trade URL**: paste your link from Steam and click **Save**. Use **Find my trade URL** to open the right Steam page. It is required for the Bank.
- **Titan trade URL**: players with this link can send you Titan trade offers. Use the copy button to share it.
- **Regenerate**: makes a new Titan trade URL. The old link stops working at once, and this cannot be undone. Use it if your link was shared somewhere you did not want.
- **Who can send me offers on Titan** and **on Steam**: two choices of their own, see below.
- **Let anyone send me gifts**: off by default. When on, players can send you credits, gems or items without your trade link. A gift asks for nothing back, and you accept or decline each one.

## Who can send you trade offers

You choose this for Titan and for Steam separately. Both start on **Unlisted**.

| Choice | On your profile | With your link |
| --- | --- | --- |
| **Everyone** | Signed-in players see **Send trade offer** | Works |
| **Friends only** | Only friends see it (you follow each other) | Works for friends |
| **Unlisted** | Not shown | Works for anyone who has the link |
| **Private** | Not shown | Titan refuses it. We show your Steam link to nobody |

A Steam link that someone already has keeps working until you make a new one on Steam. Players you blocked and trade-banned players never see **Send trade offer**.

## What staff can still see

Moderators can always see private profiles and inventories so they can handle reports and support tickets.

Related: [Privacy Policy](/privacy) · [Sessions](/settings/sessions) · [Inventory docs](https://titan.tf/docs/economy/inventory)
`,
		featured: false,
		legacy: false,
		number: 106,
		revised: "2026-12-24T13:00:00.000Z",
		slug: "account-privacy-and-trading-settings",
		title: "How do I make my profile or inventory private?",
	},
	{
		category: "account",
		content: `Your profile is your public page on titan.tf. Open it by clicking your avatar in the top bar and choosing your name. Every player you see on the site links to theirs.

## What others see

- **Header**: your Steam name and avatar, level, country, how long you have been with Titan, and your Following and Followers counts
- **Activity graph**: how much you played over the last 12 months
- **Sidebar**: your **Featured Items** with inventory, **Collection** and **Workshop collections**, then your **Badge Showcase**, **Badges**, **Medals** and **Status**. On your own profile the pencil on **Featured Items** picks up to 12 items and their order, and **Reorder sections** under the sidebar puts the sections in your own order for everyone

Below the header, tabs show more detail:

| Tab | Shows |
| --- | --- |
| **Activity** | Your posts on the feed |
| **Forum** | Your forum threads |
| **Achievements** | Your years of service and coins |
| **Statistics** | Your game statistics |
| **Analysis** | When you play, your playtime, favourite servers and team split |
| **Sessions** | Your recent game sessions on our servers |
| **Comments** | Comments players leave on your profile |

## Change what is on it

| To change | Go to |
| --- | --- |
| Name and avatar | Change them on Steam, then click **Update from Steam** in [Settings > General](/settings/general) |
| Status and biography | [Settings > General](/settings/general) |
| Hats, frames, banners and other flair | Your [Loadout](/loadout) |
| Who can see your profile | [Settings > Privacy](/settings/privacy) |

[Titan+](/plus) members can also set a custom profile URL, a profile banner and a name colour.

## Making it private

Turn on **Private profile** in [Settings > Privacy](/settings/privacy). Other players then see only a note that your profile is private. You and moderators can still see everything.

## Find other players

Browse the [Profiles](/profiles) page, or press **Ctrl K** and type a name. Click **Follow** on someone's profile to see their posts in your **Following** tab.

Related: [Privacy settings](/settings/privacy) · [Formatting guide](/formatting)
`,
		featured: false,
		legacy: false,
		number: 107,
		revised: "2026-12-12T15:30:00.000Z",
		slug: "account-profile-page",
		title: "What is on my profile page and how do I change it?",
	},
	{
		category: "account",
		content: `Open [Settings > Sessions](/settings/sessions). It lists every device signed in to your account, and you can sign out any of them from there.

## What each row shows

- The browser and operating system, for example a desktop browser or the in-game browser
- The IP address and country it signed in from
- When it signed in, when it was last active and when it expires
- A **Current** badge on the device you are using right now

## Sign out one device

1. Click the **X** next to the device.
2. Confirm with **Revoke**.

That device is signed out. If you revoke the device you are using, you are signed out too.

## Sign out everything except this device

1. Click **Clear sessions** at the top of the card.
2. Confirm with **Sign out others**.

Every device except the one you are using is signed out. Do this if you see a device you do not recognise.

## Name your devices

Click the pencil icon on a row to give it a nickname of up to 64 characters, so you can tell your devices apart.

## Good to know

- Try to keep fewer than 5 devices signed in.
- A sign-in lasts 7 days and is extended while you use the site.
- In-game browser sessions end when you disconnect from the server.
- To sign out of just the device in front of you, click your avatar in the top bar and choose **Sign out**.

If you think someone else got into your account, secure your Steam account first, then use **Clear sessions** and open a [support ticket](/tickets/new).

Related: [Privacy settings](/settings/privacy) · [Privacy Policy](/privacy)
`,
		featured: false,
		legacy: false,
		number: 108,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "account-sessions-sign-out",
		title: "How do I see where I'm signed in and sign out other devices?",
	},
	{
		category: "account",
		content: `The [Terms of Service](/terms) are at /terms and the [Privacy Policy](/privacy) is at /privacy. Both are also linked on the [login page](/login). You agree to both, together with the [Rules](/rules), when you sign in.

titan.tf is run by A Major Pte. Ltd., a company incorporated in Singapore.

## What the Terms cover

The service, your account, acceptable use, content you post, purchases, refunds, credits, gems and items, bans and suspensions, and ending your use. A few points players often ask about:

- You must be at least 16 years old to have an account.
- Your account is created the first time you join one of our game servers, even if you never visit the website.
- Your Steam account is your titan.tf account and cannot be unlinked or swapped.
- Trading credits, gems or items for real money, gift cards or crypto is not allowed.
- What you post stays yours. Staff can remove content that breaks the Terms or the Rules.

## What the Privacy Policy covers

Who we are, what we store and why, who can see it, other services that receive data, where your data is, how long we keep it, cookies, and your choices and rights.

## What you can do yourself

- Make your profile or inventory private in [Settings > Privacy](/settings/privacy).
- See your signed-in devices and sign them out in [Settings > Sessions](/settings/sessions).
- Change or clear your email and other details in [Settings > General](/settings/general).

## Data requests

There is no button to delete your account or download your data. To ask for a copy of your data, a correction or deletion, email privacy@titan.tf.

Other questions about these pages go to support@titan.tf, or you can [open a ticket](/tickets/new) while signed in.

Both pages show a "Last updated" date at the top, which changes whenever we update them.

Related: [Terms docs](https://titan.tf/docs/legal/terms) · [Privacy docs](https://titan.tf/docs/legal/privacy)
`,
		featured: false,
		legacy: false,
		number: 109,
		revised: "2026-12-12T15:30:00.000Z",
		slug: "account-terms-and-privacy",
		title:
			"Where are the Terms of Service and Privacy Policy, and how do I ask about my data?",
	},
	{
		category: "account",
		content: `Open the player's profile and press **Message**. Your conversations are on the [Messages](/messages) page, under **Chat** in the menu. Only the two of you can read them.

## Good to know

- A message is text only, up to 1,000 characters, and cannot be changed or taken back after you send it.
- You get one notification per conversation. It says who wrote to you, not what they wrote.
- The other player does not see whether you read their message.
- You can send 20 messages a minute and start 10 new conversations an hour.

## Why can I not write to someone?

| What you see | Why |
| --- | --- |
| This player only takes private messages from friends | They chose **Friends only**. Friends are players who follow each other |
| This player does not take private messages | They chose **Nobody** |
| You blocked this player | Press **Unblock** in the conversation to write again |

A player who blocked you cannot be messaged either, and banned players cannot send messages.

## Choose who can write to you

Go to [Settings > Privacy](/settings/privacy) and pick **Everyone**, **Friends only** or **Nobody** at **Who can send me private messages**. To stop one player, block them from their profile.

## Report a message

Press the flag beside a message you received and give a short reason. Staff see that message and up to 3 messages before and after it. They cannot open the rest of your conversation.

Related: [Private messages docs](https://titan.tf/docs/community/private-messages) · [Rules](/rules). Still stuck? Open a ticket at [/tickets/new](/tickets/new).
`,
		featured: false,
		legacy: false,
		number: 229,
		revised: "2026-12-24T13:00:00.000Z",
		slug: "account-private-messages",
		title: "How do private messages work?",
	},
];
