// How often one stream hears about one topic. A hint makes the client
// refetch, so a topic that changes many times a second (server heartbeats,
// shared challenge progress) must not turn into more requests than the poll
// it replaced. The first hint of a quiet topic goes out after the coalesce
// window; after that the topic waits at least its gap, and what changes in
// between is sent as one hint when the gap ends.
import { LIVE_COALESCE_MS, type LiveTopic } from "@hype/contracts/live";

const SECOND = 1000;

/**
 * Minimum time between two frames that name the same topic on one stream.
 * Every topic of the contract is listed (a new topic fails the type check
 * until it has a gap). Each gap is well under the interval of the poll the
 * topic replaced.
 */
export const LIVE_TOPIC_GAP_MS: Readonly<Record<LiveTopic, number>> = {
	activity: 2 * SECOND,
	"admin-activity": 5 * SECOND,
	"admin-game-sync": 5 * SECOND,
	"admin-key-payments": 2 * SECOND,
	"admin-orders": 2 * SECOND,
	"admin-rcon": 2 * SECOND,
	"admin-seeds": 5 * SECOND,
	bingo: SECOND,
	"birthday-gifts": SECOND,
	// A card on the table waits for nobody: a turn is 20 s.
	blackjack: SECOND / 2,
	// A big opening moves on every second or so.
	"bulk-jobs": 2 * SECOND,
	"challenge-boards": 2 * SECOND,
	challenges: 10 * SECOND,
	coinflips: SECOND / 2,
	contracts: 5 * SECOND,
	// The end of a flight is seen at once.
	crash: SECOND / 2,
	events: 2 * SECOND,
	forum: 2 * SECOND,
	giveaways: SECOND,
	"group-chats": SECOND,
	"group-typing": SECOND,
	// Every guild's lines reach every signed-in stream: at most one refetch
	// of the viewer's own guild card per 10 s.
	"guild-log": 10 * SECOND,
	jackpot: SECOND / 2,
	"key-order": SECOND / 2,
	// Both players see every change of the table at once.
	"live-trades": SECOND / 2,
	lottery: SECOND,
	me: SECOND,
	messages: SECOND,
	news: SECOND,
	orders: SECOND,
	// A move is seen at once, like at blackjack.
	poker: SECOND / 2,
	"post-counts": 2 * SECOND,
	// Every like on a comment reaches every signed-in stream; a client asks
	// only for the comments on its screen, in one request.
	"reply-counts": 3 * SECOND,
	roulette: SECOND,
	safe: SECOND,
	servers: 3 * SECOND,
	social: 2 * SECOND,
	trades: SECOND,
};

/** The gap of `topic`, never under the coalesce window. */
export const liveTopicGap = (topic: LiveTopic): number =>
	Math.max(LIVE_COALESCE_MS, LIVE_TOPIC_GAP_MS[topic]);
