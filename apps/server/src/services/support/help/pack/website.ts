// Help center pack: Website. See ./types for how to edit.
import type { HelpPackArticle } from "./types";

export const websiteArticles: HelpPackArticle[] = [
	{
		category: "website",
		content: `The feed is the stream of posts on the [home page](/) where players share updates, comment and like. Sign in, type in the box at the top and click **Post**.

## Writing a post

1. Type your message in the box that says "What's happening?".
2. Click **Post**.
3. The first time, and again about once a week on each browser, you see the posting rules. Click **Agree and post** to send it.

A post can be up to 5,000 characters and a comment up to 2,000. Both support [formatting](/formatting) and emotes. Type \`@\` and the start of a player's name or username, then pick them from the list to mention them. Up to 10 mentioned players per post or comment get a notification.

## Posting rules

- **No spamming.** You cannot post the same thing twice within 24 hours.
- **No NSFW or gore.**
- **No advertising.** Trade adverts go on the [trade posts board](/outpost?kind=titan) instead.
- **Be nice.**

## Feed tabs

| Tab | Shows |
| --- | --- |
| **For You** | Posts close to you: players you follow, your guild, players on the servers you play on, and popular posts (signed in only) |
| **Trending** | Posts with the most likes and comments, newer ones first |
| **Recent** | Everything, newest first, with new forum threads |
| **Guild** | Your guild's posts (guild members only) |

The filter button beside the tabs narrows **Recent** to **Following** (signed in only), **Players** or **News**. Press **Recent** to see everything again.

The site posts things like new blog posts, giveaways, lottery results, new parties and Titan+ purchases.

## Following players

- Open a player's profile and click **Follow**. They do not have to follow you back.
- Players who follow each other are **Friends**.
- You can follow up to 1,000 players.
- To unfollow, click **Following** or **Friends** again.

## Staying up to date

You are subscribed to your own posts and every post you comment on, so you get a notification for new comments. To stop, open the post's menu and choose **Unsubscribe**.

Related: [Help center](/help) · [Feed docs](https://titan.tf/docs/community/activity-feed) · [Rules](/rules)
`,
		featured: false,
		legacy: false,
		number: 197,
		revised: "2026-12-22T12:00:00.000Z",
		slug: "website-activity-feed",
		title: "How does the feed work?",
	},
	{
		category: "website",
		content: `News, updates and articles are on the [Blog](/updates/blog). What's new on the game servers and the site is on [GitHub](https://github.com/titantf/titan/releases), and older notes are in the [Patch notes](/updates/patches) archive.

## Reading the blog

- Use the **Year** filter to jump to older posts.
- Sort by newest, oldest or title.
- Each post shows how long it takes to read.
- Use the **Patch notes** button at the top of the blog to switch to the patch notes.
- At the end of a post you can like it and move to the previous or next post.

## Get new posts as they come out

- **Feed**: every new blog post is announced on the [feed](/), so you see them while scrolling.
- **RSS**: click **RSS** at the top of the [Blog](/updates/blog) to add the feed to your RSS reader.
- **Search**: press **Ctrl K** and type a few words. Blog posts and patch notes have their own result sections.

## Who writes the blog?

Blog posts are written by the Titan team. Players cannot publish blog posts. If you want to share news with the community, write a post on the [feed](/) or start a thread on the [Forum](/forum).

Related: [Patch notes](/updates/patches) · [Feed](/) · [Forum](/forum)
`,
		featured: false,
		legacy: false,
		number: 198,
		revised: "2026-12-22T12:00:00.000Z",
		slug: "website-blog",
		title: "Where can I read Titan news and patch notes?",
	},
	{
		category: "website",
		content: `Open the menu (the three dots) on your post and choose **Edit** or **Delete**. You can only edit or delete your own posts.

## Edit a post

1. Click the menu on your post.
2. Choose **Edit**.
3. Change your text and click **Save changes**.

Edited posts show **edited** next to the time, so others know the post changed.

Only posts you wrote yourself can be edited. Posts the site makes for you, such as a giveaway or a Titan+ purchase, cannot.

## Delete a post

1. Click the menu on your post.
2. Choose **Delete**.
3. The site warns: "Your post will be permanently wiped from the feed."
4. Press and hold **Hold to delete** until it fills up.

Deleting is permanent. Neither you nor our staff can bring the post back, so use **Edit** if you only want to fix something.

## Comments

Comments cannot be edited. To change a comment, delete it and write a new one: open the comment's menu, choose **Delete** and confirm.

## Other options in the post menu

| Option | What it does |
| --- | --- |
| **Copy link** | Copies a link to the post |
| **Subscribe** / **Unsubscribe** | Turns notifications for new comments on or off |
| **Report** | Reports someone else's post to staff |

## Removed by staff

If a post breaks the [Rules](/rules), a moderator can remove it. It then shows "This post was deleted by an administrator." If you think that was a mistake, open a [support ticket](/tickets/new).

Related: [Help center](/help) · [Feed docs](https://titan.tf/docs/community/activity-feed)
`,
		featured: false,
		legacy: false,
		number: 199,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "website-edit-delete-post",
		title: "How do I edit or delete my post?",
	},
	{
		category: "website",
		content: `The site uses Markdown, so you add formatting by typing a few symbols around your text. The full list is on the [Formatting](/formatting) page.

## The basics

| You type | You get |
| --- | --- |
| \`**Bold**\` | **Bold** |
| \`*Italics*\` | *Italics* |
| \`~~Struck~~\` | ~~Struck~~ |
| \`> Quote\` | A quote |
| \`# Header\` | A header (up to six levels with \`######\`) |
| \`- Item\` | A bullet list |
| \`1. Item\` | A numbered list |
| \`- [ ] Task\` | A task list |
| \`---\` | A dividing line |
| \`[Text](https://link)\` | A link that opens in a new tab |

A single line break is kept, so you do not need empty lines between short lines. Tables in the Markdown table format work too.

## Extras

- **Emotes**: type the emote name between colons, like \`:Name:\`. See [Emotes](/emotes) for the list.
- **Images**: use \`![description](https://address)\`. The address must start with https.
- **Forum threads and items**: \`!thread <id>\` and \`!item <id>\` turn into links to that thread or item.
- **Mentions**: type \`@\` and the start of a player's name or username, then pick them from the list. The mention links to their profile and keeps working after a name change. Up to 10 mentioned players per post or comment get a notification.

## Where each kind of formatting works

| Where | What works |
| --- | --- |
| Forum threads and forum comments | Everything, including spoilers, coloured text, centred text and YouTube videos |
| Posts and comments, bios, support tickets and more | Markdown, emotes, \`!thread\` and \`!item\` |
| Website chat | Plain text and emotes only |
| Chat on our game servers | The text faces below |

The forum only tags are \`[spoiler]\`, \`[color: red]\` (also green, orange, blue, dark or light), \`[center]\` and \`[video]\`. Close each one with its matching end tag, such as \`[/spoiler]\`.

Raw HTML does not work anywhere. It shows up as plain text.

## Text faces in game chat

When you play on a Titan server, these shortcuts in your chat message become a text face:

| Type | Shows |
| --- | --- |
| \`:shrug:\` | \`¯\\_(ツ)_/¯\` |
| \`:lenny:\` | \`( ͡° ͜ʖ ͡°)\` |
| \`:thinking:\` | \`( ͠° ͟ʖ ͡°)\` |
| \`:tableflip:\` | \`(╯°□°)╯︵ ┻━┻\` |
| \`:unflip:\` | \`┬─┬ ノ( ゜-゜ノ)\` |
| \`:disapprove:\` | \`ಠ_ಠ\` |
| \`:bear:\` | \`ʕ•ᴥ•ʔ\` |
| \`:cool:\` | \`(⌐■_■)\` |
| \`:cry:\` | \`(╥﹏╥)\` |
| \`:fight:\` | \`(ง •̀_•́)ง\` |

Related: [Formatting docs](https://titan.tf/docs/formatting) · [Forum](/forum)
`,
		featured: false,
		legacy: false,
		number: 200,
		revised: "2026-12-24T09:00:00.000Z",
		slug: "website-formatting",
		title: "How do I format text in posts, comments and my bio?",
	},
	{
		category: "website",
		content: `Go to [Settings > Customization](/settings/customization). Changes show at once in the preview, and most of them follow you to every device you sign in on.

For a quick switch, click your avatar in the top bar and use **Theme** or **Accent colour**.

## Theme

- **Accent colour**: colours buttons, links, badges and highlights. Pick from 12 accents. The first four are the TF2 team colours.
- **Appearance**:

| Option | Looks like |
| --- | --- |
| **System** | Follows your device's light or dark mode |
| **Light** | Light pages |
| **Dark** | Soft graphite |
| **Lights out** | Pure black, best on OLED screens |
| **Navy** | Deep dark blue |
| **Classic Titan** | The blue slate of the old titan.tf |

- **Navigation bar**: keep the default or paint the top bar in a colour and shade. **Inverse** keeps the bar plain and colours its words and icons instead.

## Layout and extras

| Switch | What it does |
| --- | --- |
| **Full width** | On: pages use the whole window. Off: a narrower column for easier reading on wide screens |
| **Menu beside the page** | On a wide window the menu stands right next to the page, with its labels |
| **Quiet look** | One calm column with plain text menus, your device's font and no side panels |
| **Low performance mode** | For a slow phone or PC, lag or low fps. 3D views become still pictures with a **Show in 3D** button, effects and blur go, and videos wait for you to press play |
| **Snow** | Falling snow from 1 December to 15 January |
| **Christmas music** | Soft carols from 1 December to 15 January |
| **Sounds** | Plays sounds when you open crates and buy things |

**Low performance mode** has three choices. **Auto** (the default) turns it on by itself when your device is weak or the page stays slow, and tells you once with an **Undo** button. **On** and **Off** stay as you set them.

These follow your account to every device you sign in on. Only **Low performance mode** stays on the device you set it on, because it is about that device.

## What you wear

Your look (hats, frames, backdrops, nameplates, name styles, banners and effects), your wallet leather, your page background and your Titan+ perks are in the **Site** part of your [Loadout](/loadout/site).

Settings keeps **Show other players' flair**: turn it off if you prefer a cleaner page. Yours still shows to you. It follows your account too.

Related: [Settings](/settings) · [Formatting guide](/formatting)
`,
		featured: false,
		legacy: false,
		number: 201,
		revised: "2026-12-24T07:30:00.000Z",
		slug: "website-look-and-feel",
		title: "How do I change the site's theme, colours and layout?",
	},
	{
		category: "website",
		content: `Click **Notifications** (the bell) in the site menu, or the bell tab at the bottom of the screen on a phone. It opens your [Notifications](/notifications) page.

The bell shows a dot when something new arrives. Opening the page clears the badge.

## Categories

Notifications are sorted into categories, each with its own count. Pick one from the list to see only those:

**Trading**, **Market**, **Items**, **Forum**, **Activity**, **Arcade**, **Store**, **Support** and **Titan**.

For example, when someone follows you or @mentions you on the feed, you get a notification.

## Finding and tidying notifications

- Switch between all and **Unread** only.
- Use the search box to find a notification by its text.
- Filter by year and sort by **Newest first** or **Oldest first**.
- **Clear filters** resets everything.
- Mark a single notification as read or unread.
- **Mark all as read** clears every unread notification at once.
- Click **Load more** at the bottom to see older notifications.

## On your computer or phone

Titan can also tell you when the site is closed. Open [Settings > General](/settings/general) and look under **Notifications**:

- **This browser**: press **Turn on** and allow notifications when your browser asks. On an iPhone or iPad, first tap **Share**, then **Add to Home Screen**, and open Titan from there.
- **Launcher**: notifications on Windows from the [Titan Launcher](/downloads). **Quiet while a game runs** keeps them back until you close the game.
- **Event reminders**: a notification 30 minutes before an event you answered **Going** or **Maybe**.

You can switch each category on or off. The bell on the site always keeps everything.

## In game

Type \`!notifications\` in chat to open your website notifications from the server. \`!inbox\`, \`!mail\`, \`!noti\` and \`!notification\` do the same.

In [Settings > Game](/settings/game), the **Unread Inbox** option under **Notifications** reminds you in game when you have unread notifications.

Related: [Feed](/) · [Commands](/commands)
`,
		featured: false,
		legacy: false,
		number: 202,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "website-notifications",
		title: "Where do I find my notifications?",
	},
	{
		category: "website",
		content: `A post you deleted yourself cannot be restored, not by you and not by our staff. Deleting a post wipes it from the feed for good.

## Why there is no undo

When you choose **Delete** in a post's menu, the site asks you to confirm with "Your post will be permanently wiped from the feed." You have to press and hold **Hold to delete** to go ahead, so a single slip of the mouse cannot remove a post.

If you deleted a post by mistake, the only option is to write it again as a new post.

## If a moderator removed your post

Posts removed by staff show as **deleted by an administrator**. These are different: staff can review them and put them back if the removal was a mistake.

1. Copy the link to the post if you still have it.
2. Open a [support ticket](/tickets/new).
3. Explain which post it was and why you think it should come back.

Staff decide based on the [Rules](/rules), so a post that breaks them will stay removed.

## Avoid deleting by accident

- Need to fix a typo? Use **Edit** in the post menu instead of deleting. Edited posts show "edited" next to the time.
- Comments cannot be edited, only deleted, so check them before you send.

Related: [Help center](/help) · [Feed docs](https://titan.tf/docs/community/activity-feed)
`,
		featured: false,
		legacy: true,
		number: 14,
		revised: "2026-12-09T14:37:00.000Z",
		slug: "website-restore-deleted-post",
		title: "How do I restore an accidentally deleted post?",
	},
	{
		category: "website",
		content: `Press **Ctrl K** (or **⌘K** on a Mac) on any page, or click **Search** in the menu. A search box opens that finds everything on the site: pages, settings, items, maps, players and more.

On a phone, tap the **Search** button in the top bar or the bottom tabs.

## What you can search for

Pages, settings and achievements show from the first letter. The rest needs at least 2. Results are grouped, with the best match first:

- **The site:** pages, your settings, help articles, docs, blog posts and patch notes
- **Players and groups:** players, guilds and servers
- **Items:** the item catalog, market listings and trade posts
- **The game:** maps, missions, campaigns, battle passes, achievements, titles and chat commands
- **The community:** forum threads, activity posts, events, giveaways, votes and Workshop submissions

You don't need the exact name. Type "cash" for the Bank or "appeal" for Support, and a small typo such as "inventroy" still finds the right page. A setting opens on its own page with the row lit up.

## Using the search box

1. Open it with **Ctrl K**.
2. Start typing.
3. Use the arrow keys to move through the results and **Enter** to open one.
4. Press **Esc** to close it.

## See every result

Choose **See all results for** your search to open the full [Search](/search) page. It has the same groups on a page of its own, and you can keep changing your search there.

## Tips

- Search for a player by their name. Their profile opens from the result.
- If nothing shows up, try a shorter or different word.
- A search can be up to 64 characters long.

Related: [Profiles](/profiles) · [Commands](/commands)
`,
		featured: false,
		legacy: false,
		number: 203,
		revised: "2026-12-23T10:00:00.000Z",
		slug: "website-search",
		title: "How do I search the site?",
	},
];
