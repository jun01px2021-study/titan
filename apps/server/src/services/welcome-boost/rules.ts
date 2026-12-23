// The numbers of the welcome boost (#1716), from the servers config.
import {
	WELCOME_BOOST_DEFAULT_RULES,
	type WelcomeBoostRules,
	welcomeBoostRulesSchema,
} from "@hype/contracts/welcome-boost";
import {
	type mongoose,
	SERVERS_CONFIG_KEY,
	ServersConfigModel,
} from "@hype/db";

/** The stored numbers, or the defaults when there are none or they are broken. */
export function parseWelcomeBoostRules(stored: unknown): WelcomeBoostRules {
	const parsed = welcomeBoostRulesSchema.safeParse(stored ?? {});
	return parsed.success ? parsed.data : WELCOME_BOOST_DEFAULT_RULES;
}

export async function welcomeBoostRules(
	session?: mongoose.ClientSession
): Promise<WelcomeBoostRules> {
	const doc = await ServersConfigModel.findOne(
		{ key: SERVERS_CONFIG_KEY },
		{ welcomeBoost: 1 },
		{ session }
	).lean();
	return parseWelcomeBoostRules(doc?.welcomeBoost);
}
