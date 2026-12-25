// pets_tf2: how a walking pet looks while it goes (titantf/titan#2011). The NPC of walk.sp has its place on the floor
// and looks where it goes; what players see gets the same on top as a flying pet: its height over the floor ("lift"),
// its front ("turn"), the movement by code ("motion"), leaning, wheels, and legs as fast as it goes (motion.sp).
// The entity has that look only between the NPC's own thinks and moves: those find it where the NPC is, or it would
// walk on air. The NPC moves 17 times a second, so the look goes there in between and players see one smooth line.

#define LOOK_NPC   0.06 // seconds between two thinks of an NPC in CBaseNPC
#define LOOK_PUT   64.0 // the NPC is this far from what players see: it was put there
#define LOOK_ROUND 90.0 // most degrees in one tick of a pet that rolls, or it seems to roll back

enum struct WalkLook
{
	bool on;         // the entity has the look now
	bool wants;      // it gets it after the NPC's think
	float own[3];    // where the NPC itself is and looks
	float ownAng[3];
	float at[3];     // what players see
	float ang[3];
	float from[3];   // the way of the look to where the NPC is
	float to[3];
	float gone;      // seconds on that way
	float rolled;
	float started;   // its base animation, for one that does not loop
	bool still;      // that is a pose without movement
}

static WalkLook g_Look[MAXPLAYERS + 1];
static int g_LookOf[2048]; // the player of a walking pet's entity

/** A new walking pet at `pos`: its poses are set, and it stands as it is until its first move. */
void Look_Start(int client, int pet, const float pos[3])
{
	WalkLook fresh;
	fresh.from = pos;
	fresh.to = pos;
	g_Look[client] = fresh;
	PetMove move;
	float ang[3];
	GetEntPropVector(pet, Prop_Data, "m_angRotation", ang);
	move.pos = pos;
	move.yaw = ang[1];
	g_Move[client] = move;
	Anim_Forget(client);
	Motion_Poses(pet);
	g_LookOf[pet] = client;
	SDKHook(pet, SDKHook_Think, Look_BeforeThink);
	SDKHook(pet, SDKHook_ThinkPost, Look_AfterThink);
}

/** The entity is where the NPC is again. */
static void Look_Off(int client, int pet)
{
	if (!g_Look[client].on)
		return;
	g_Look[client].on = false;
	view_as<CBaseEntity>(pet).SetAbsOrigin(g_Look[client].own);
	view_as<CBaseEntity>(pet).SetLocalAngles(g_Look[client].ownAng);
}

static void Look_On(int client, int pet)
{
	GetEntPropVector(pet, Prop_Data, "m_vecOrigin", g_Look[client].own);
	GetEntPropVector(pet, Prop_Data, "m_angRotation", g_Look[client].ownAng);
	g_Look[client].on = true;
	view_as<CBaseEntity>(pet).SetAbsOrigin(g_Look[client].at);
	view_as<CBaseEntity>(pet).SetLocalAngles(g_Look[client].ang);
}

/** Before the pet's move of this tick, and while it waits unseen: no look until Look_Think gives it one. */
void Look_Drop(int client, int pet)
{
	Look_Off(client, pet);
	g_Look[client].wants = false;
}

public void Look_BeforeThink(int pet)
{
	int client = g_LookOf[pet];
	if (PetEntity(client) == pet)
		Look_Off(client, pet);
}

public void Look_AfterThink(int pet)
{
	int client = g_LookOf[pet];
	if (PetEntity(client) == pet && g_Look[client].wants)
		Look_On(client, pet);
}

/** Its base animation starts (Npc_Sequence). */
void Look_Plays(int client)
{
	g_Look[client].started = GetGameTime();
	g_Look[client].still = false;
	g_Anim[client].rate = 1.0;
}

/** Its legs go as fast as it does, and an animation that does not loop plays again. */
static void Look_Animate(int client, int pet, int type, int state, float speed)
{
	if (state == STATE_NONE) // it eats
		return;
	if (state != STATE_JUMPING && !g_Look[client].still && g_Seq[client][state] >= 0
		&& GetEntProp(pet, Prop_Data, "m_bSequenceLoops") == 0 && GetEntProp(pet, Prop_Data, "m_bSequenceFinished") != 0)
	{
		if (GetGameTime() - g_Look[client].started < ANIM_STILL)
			g_Look[client].still = true;
		else
			Npc_Sequence(client, pet, state);
	}
	Anim_Pace(client, pet, Anim_Rate(client, type, state, speed));
}

/**
 * After each move of a walking pet. `pos` is where the NPC is; after this it is where the pet is seen, without its hop,
 * and `ang` how it is turned.
 */
void Look_Think(int client, int pet, int type, float speed, float pos[3], float ang[3])
{
	int state = g_State[client], motion = g_Pet[type].motion;
	if (state != STATE_WALKING && state != STATE_JUMPING)
		speed = 0.0;
	Look_Animate(client, pet, type, state, speed);
	GetEntPropVector(pet, Prop_Data, "m_angRotation", ang);
	if (motion == MOTION_NONE && g_Pet[type].lift == 0.0 && g_Pet[type].turn == 0.0)
		return; // a model that walks by itself: as the NPC is

	PetMove move;
	WalkLook look;
	move = g_Move[client];
	look = g_Look[client];
	float step = GetTickInterval(), before = move.pos[2];
	if (GetVectorDistance(pos, move.pos) > LOOK_PUT)
	{
		look.from = pos;
		look.to = pos;
		move.pos = pos;
		move.vel[2] = 0.0;
		move.yaw = ang[1];
		before = pos[2];
	}
	else if (GetVectorDistance(pos, look.to) > 0.01)
	{
		look.from = move.pos;
		look.to = pos;
		look.gone = 0.0;
	}
	look.gone += step;
	float part = look.gone < LOOK_NPC ? look.gone / LOOK_NPC : 1.0;
	for (int i = 0; i < 3; i++)
		move.pos[i] = look.from[i] + (look.to[i] - look.from[i]) * part;
	move.vel[2] += ((move.pos[2] - before) / step - move.vel[2]) * Motion_Ease(6.0, step);

	float turning = Motion_Clamp(Motion_Between(ang[1], move.yaw) * Motion_Ease(12.0, step) / step, 540.0), lift, sway;
	move.yaw = Motion_Between(move.yaw + turning * step, 0.0);
	Motion_Into(move, motion, turning, speed, step);
	Motion_Lean(move, motion, speed, 0.0, state == STATE_JUMPING, step, lift, sway);
	Motion_Angles(client, type, move, sway, look.rolled, speed, step, ang);
	if (motion == MOTION_ROLL)
	{
		ang[0] = Motion_Between(look.rolled + Motion_Clamp(ang[0] - look.rolled, LOOK_ROUND), 0.0);
		look.rolled = ang[0];
	}
	pos = move.pos;
	pos[2] += Pet_Lift(client, type);
	look.at = pos;
	look.at[2] += lift;
	look.ang = ang;
	look.wants = true;
	g_Move[client] = move;
	g_Look[client] = look;
	Look_On(client, pet);
	if ((g_Pet[type].wheels[0] > 0.0 || g_Pet[type].wheels[1] > 0.0) && Move_Turn(client))
		Wheels_Think(client, pet, type, speed, turning, step * float(MOVE_TICKS));
}
