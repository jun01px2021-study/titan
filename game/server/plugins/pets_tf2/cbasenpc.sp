// pets_tf2: the few CBaseNPC 1.15 natives the walking pets use (titantf/titan#1378), declared here instead of
// including cbasenpc.inc (it lives with SF2 and does not build warning-free under setup.sh's -E). The names
// match the extension's own ("Methodmap.Method", properties "Methodmap.prop.set"), each declared in the same
// methodmap as there, so they bind to it. The extension is optional: every native used is in g_NpcNatives and
// marked optional in AskPluginLoad2, and walk.sp calls none of them unless all are bound (Npc_MapReady).

#undef REQUIRE_EXTENSIONS
public Extension __ext_cbasenpc =
{
	name = "cbasenpc",
	file = "cbasenpc.ext",
	autoload = 1,
	required = 0,
};
#define REQUIRE_EXTENSIONS

#define INVALID_NPC   view_as<CBaseNPC>(-1)
#define NULL_AREA     view_as<CNavArea>(0)
#define NULL_PET_PATH view_as<PathFollower>(0)

typedef PetActorFilter = function bool(int entity, int contentsMask, int desiredcollisiongroup);

typedef PetClimb = function bool(CBaseNPC_Locomotion loco, const float goal[3], const float forwards[3], int entity);

methodmap CEntityFactory < Handle
{
	public native CEntityFactory(const char[] classname, Function postConstructor = INVALID_FUNCTION, Function onRemove = INVALID_FUNCTION, Handle plugin = null);
	public native void DeriveFromNPC();
	public native void Install();
};

methodmap INextBot
{
	public native bool SetPosition(const float pos[3]);
};

methodmap ILocomotion
{
	public native void Run();
	public native void FaceTowards(const float pos[3]);
	public native void Approach(const float pos[3], float goalWeight = 1.0);
	public native bool IsOnGround();
	public native bool IsClimbingOrJumping();
	public native bool IsStuck();
	public native float GetStuckDuration();
	public native void ClearStuckStatus(const char[] reason = "");
	public native float GetGroundSpeed();
	public native void GetVelocity(float vel[3]);
	public native void Jump(); // not in g_NpcNatives: without it a pet that eats does not hop
};

methodmap NextBotGroundLocomotion < ILocomotion
{
	public native void SetVelocity(const float vel[3]);
};

enum LocomotionCallbackType // the extension's own order
{
	LocomotionCallback_ClimbUpToLedge = 5,
};

methodmap CBaseNPC_Locomotion < NextBotGroundLocomotion
{
	public native void SetCallback(LocomotionCallbackType callbackType, PetClimb callback);
};

methodmap CBaseNPC
{
	public native INextBot GetBot();
	public native NextBotGroundLocomotion GetLocomotion();
	public native void SetBodyMins(float vec[3]);
	public native void SetBodyMaxs(float vec[3]);
	property float flStepSize
	{
		public native get();
		public native set(float value);
	}
	property float flGravity
	{
		public native get();
		public native set(float value);
	}
	property float flAcceleration
	{
		public native get();
		public native set(float value);
	}
	property float flJumpHeight
	{
		public native get();
		public native set(float value);
	}
	property float flDeathDropHeight
	{
		public native get();
		public native set(float value);
	}
	property float flWalkSpeed
	{
		public native get();
		public native set(float value);
	}
	property float flRunSpeed
	{
		public native get();
		public native set(float value);
	}
	property float flMaxYawRate
	{
		public native get();
		public native set(float value);
	}
};

enum CNPCs
{
	TheNPCs
};

methodmap CNPCs
{
	public native any FindNPCByEntIndex(int entity);
};

methodmap Path
{
	public native bool ComputeToPos(INextBot bot, const float pos[3], float maxPathLength = 0.0, bool includeGoalIfPathFails = true);
	public native bool IsValid();
	public native float GetLength();
	public native void MoveCursorToClosestPosition(const float pos[3], int seek = 0, float alongLimit = 0.0); // 0: of all of it
	public native float GetCursorPosition();
	public native void Invalidate();
	public native void Destroy();
};

methodmap PathFollower < Path
{
	public native PathFollower(Function cost = INVALID_FUNCTION, PetActorFilter ignoreActorsFilter, PetActorFilter onlyActorsFilter);
	public native void Update(INextBot bot);
};

methodmap CBaseEntity
{
	public native void SetAbsOrigin(const float pos[3]);
	public native void SetLocalAngles(const float ang[3]);
};

methodmap CBaseAnimating
{
	public native int LookupSequence(const char[] name);
	public native void ResetSequence(int sequence);
};

methodmap CNavArea
{
	public native void GetClosestPointOnArea(const float pos[3], float close[3]);
};

enum CNavMesh
{
	TheNavMesh
};

methodmap CNavMesh
{
	property Address Address
	{
		public native get();
	}
	public native bool IsLoaded();
	public native int GetNavAreaCount();
	public native CNavArea GetNavArea(const float pos[3], float beneathLimit = 120.0);
};

// Every CBaseNPC native this plugin calls. Marked optional; all must be bound before a pet walks.
char g_NpcNatives[][] = {
	"CEntityFactory.CEntityFactory",
	"CEntityFactory.DeriveFromNPC",
	"CEntityFactory.Install",
	"CNPCs.FindNPCByEntIndex",
	"CBaseNPC.GetBot",
	"CBaseNPC.GetLocomotion",
	"CBaseNPC.SetBodyMins",
	"CBaseNPC.SetBodyMaxs",
	"CBaseNPC.flStepSize.set",
	"CBaseNPC.flGravity.set",
	"CBaseNPC.flAcceleration.set",
	"CBaseNPC.flJumpHeight.set",
	"CBaseNPC.flDeathDropHeight.set",
	"CBaseNPC.flWalkSpeed.set",
	"CBaseNPC.flRunSpeed.set",
	"CBaseNPC.flMaxYawRate.set",
	"INextBot.SetPosition",
	"ILocomotion.Run",
	"ILocomotion.FaceTowards",
	"ILocomotion.Approach",
	"ILocomotion.IsOnGround",
	"ILocomotion.IsClimbingOrJumping",
	"ILocomotion.IsStuck",
	"ILocomotion.GetStuckDuration",
	"ILocomotion.ClearStuckStatus",
	"ILocomotion.GetGroundSpeed",
	"ILocomotion.GetVelocity",
	"NextBotGroundLocomotion.SetVelocity",
	"CBaseNPC_Locomotion.SetCallback",
	"Path.ComputeToPos",
	"Path.IsValid",
	"Path.GetLength",
	"Path.MoveCursorToClosestPosition",
	"Path.GetCursorPosition",
	"Path.Invalidate",
	"Path.Destroy",
	"PathFollower.PathFollower",
	"PathFollower.Update",
	"CBaseEntity.SetAbsOrigin",
	"CBaseEntity.SetLocalAngles",
	"CBaseAnimating.LookupSequence",
	"CBaseAnimating.ResetSequence",
	"CNavArea.GetClosestPointOnArea",
	"CNavMesh.Address.get",
	"CNavMesh.IsLoaded",
	"CNavMesh.GetNavAreaCount",
	"CNavMesh.GetNavArea",
};

/** AskPluginLoad2: the plugin loads without CBaseNPC; walk.sp checks that all of these are bound. */
void Npc_MarkOptional()
{
	for (int i = 0; i < sizeof g_NpcNatives; i++)
		MarkNativeAsOptional(g_NpcNatives[i]);
	MarkNativeAsOptional("ILocomotion.Jump");
}

/** Every native in g_NpcNatives is bound (the extension runs and is new enough). */
bool Npc_NativesBound()
{
	for (int i = 0; i < sizeof g_NpcNatives; i++)
	{
		if (GetFeatureStatus(FeatureType_Native, g_NpcNatives[i]) != FeatureStatus_Available)
			return false;
	}
	return true;
}
