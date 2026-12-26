// The models as the client poses them, and pictures of them (model-check.cpp).
#pragma once
#include "engine.h"

static const int WIDE = 420, TALL = 560;

struct Model
{
	std::string name;
	MDLHandle_t handle;
	studiohdr_t *hdr;
	studiohwdata_t *hw;
};

static bool Open( const char *name, Model &out )
{
	out.name = name;
	out.hdr = nullptr;
	out.hw = nullptr;
	out.handle = s_models->FindMDL( name );
	if ( out.handle == MDLHANDLE_INVALID )
		return false;
	out.hdr = s_models->GetStudioHdr( out.handle );
	if ( !out.hdr || s_models->IsErrorModel( out.handle ) )
		return false;
	if ( !s_models->GetVertexData( out.handle ) )
		return false;
	out.hw = s_models->GetHardwareData( out.handle );
	return out.hw && out.hw->m_NumLODs > 0 && !s_models->IsErrorModel( out.handle );
}

static matrix3x4_t Local( const mstudiobone_t *bone )
{
	matrix3x4_t m;
	QuaternionMatrix( bone->quat, bone->pos, m );
	return m;
}

// Where a class stands and which way it looks. The class models and ours lie on their backs in their files (y is up there);
// the stock animations stand them up, and so does this.
static matrix3x4_t Standing( const Vector &place, float yaw )
{
	const matrix3x4_t up( 0, 0, 1, 0, 1, 0, 0, 0, 0, 1, 0, 0 );
	matrix3x4_t turn, out;
	AngleMatrix( QAngle( 0, yaw, 0 ), place, turn );
	ConcatTransforms( turn, up, out );
	return out;
}

// The body in the pose it was made in, moved by `root`.
static std::vector<matrix3x4_t> Body( const studiohdr_t *hdr, const matrix3x4_t &root )
{
	std::vector<matrix3x4_t> bones( hdr->numbones );
	for ( int i = 0; i < hdr->numbones; i++ )
	{
		const mstudiobone_t *bone = hdr->pBone( i );
		ConcatTransforms( bone->parent < 0 ? root : bones[bone->parent], Local( bone ), bones[i] );
	}
	return bones;
}

// The wearable on the body, as the client does it (C_BaseAnimating): a bone with the name of a body bone sits on that
// one, a swinging bone goes through Valve's own swing code, the others hang on their parent.
static std::vector<matrix3x4_t> Worn( const studiohdr_t *hdr, const studiohdr_t *body,
	const std::vector<matrix3x4_t> &on, CJiggleBones *swing, float now, int *merged )
{
	std::vector<matrix3x4_t> bones( hdr->numbones );
	if ( merged )
		*merged = 0;
	for ( int i = 0; i < hdr->numbones; i++ )
	{
		const mstudiobone_t *bone = hdr->pBone( i );
		int same = -1;
		for ( int j = 0; j < body->numbones && same < 0; j++ )
			if ( !stricmp( body->pBone( j )->pszName(), bone->pszName() ) )
				same = j;
		if ( same >= 0 )
		{
			bones[i] = on[same];
			if ( merged )
				( *merged )++;
			continue;
		}
		matrix3x4_t goal, identity;
		SetIdentityMatrix( identity );
		ConcatTransforms( bone->parent < 0 ? identity : bones[bone->parent], Local( bone ), goal );
		if ( swing && bone->proctype == STUDIO_PROC_JIGGLE )
			swing->BuildJiggleTransformations( i, now, (const mstudiojigglebone_t *)bone->pProcedure(), goal, bones[i] );
		else
			bones[i] = goal;
	}
	return bones;
}

static void Draw( const Model &model, const std::vector<matrix3x4_t> &bones, IMaterial *instead )
{
	matrix3x4_t *spot = s_render->LockBoneMatrices( (int)bones.size() );
	std::copy( bones.begin(), bones.end(), spot );
	s_render->UnlockBoneMatrices();
	DrawModelInfo_t info;
	memset( (void *)&info, 0, sizeof( info ) );
	info.m_pStudioHdr = model.hdr;
	info.m_pHardwareData = model.hw;
	info.m_Decals = STUDIORENDER_DECAL_INVALID;
	Vector origin;
	MatrixPosition( bones[0], origin );
	s_render->ForcedMaterialOverride( instead );
	DrawModelResults_t results;
	memset( (void *)&results, 0, sizeof( results ) );
	s_render->DrawModel( &results, info, spot, nullptr, nullptr, origin );
	s_render->ForcedMaterialOverride( nullptr );
}

struct Shot
{
	Vector look;
	float yaw;   // where the camera looks: 0 is along x, the way the class faces
	float away;
	float fov;
};

// One picture; `draw` puts the models in it. Returns the pixels, red green blue, top row first.
template <class F> static std::vector<unsigned char> Picture( const Shot &shot, F draw )
{
	std::vector<unsigned char> pixels( WIDE * TALL * 3 );
	const float turn = DEG2RAD( shot.yaw );
	const Vector forward( cosf( turn ), sinf( turn ), 0 ), right( sinf( turn ), -cosf( turn ), 0 ), up( 0, 0, 1 );
	const Vector camera = shot.look - forward * shot.away;

	s_materials->BeginFrame( 0 );
	s_render->BeginFrame();
	{
		CMatRenderContextPtr context( s_materials );
		context->Viewport( 0, 0, WIDE, TALL );
		context->ClearColor3ub( 96, 104, 112 );
		context->ClearBuffers( true, true, true );
		context->CullMode( MATERIAL_CULLMODE_CCW );
		context->SetNumBoneWeights( 0 );
		context->FogMode( MATERIAL_FOG_NONE );
		context->MatrixMode( MATERIAL_PROJECTION );
		context->PushMatrix();
		context->LoadIdentity();
		context->PerspectiveX( shot.fov, (float)WIDE / TALL, 4, 1000 );
		context->MatrixMode( MATERIAL_VIEW );
		context->PushMatrix();
		context->LoadIdentity();
		context->Rotate( -90, 1, 0, 0 );
		context->Rotate( 90 - shot.yaw, 0, 0, 1 );
		context->Translate( -camera.x, -camera.y, -camera.z );
		context->MatrixMode( MATERIAL_MODEL );
		context->PushMatrix();
		context->LoadIdentity();

		s_render->SetViewState( camera, right, up, forward );
		Vector ambient[6];
		for ( Vector &side : ambient )
			side.Init( 0.28f, 0.29f, 0.32f );
		ambient[4].Init( 0.42f, 0.43f, 0.46f );
		s_render->SetAmbientLightColors( ambient );
		LightDesc_t sun;
		memset( (void *)&sun, 0, sizeof( sun ) );
		sun.m_Type = MATERIAL_LIGHT_DIRECTIONAL;
		sun.m_Color.Init( 1.1f, 1.05f, 0.95f );
		sun.m_Direction = forward * 0.6f + right * 0.45f - up * 0.65f;
		VectorNormalize( sun.m_Direction );
		sun.m_Attenuation0 = 1;
		sun.m_Flags = LIGHTTYPE_OPTIMIZATIONFLAGS_HAS_ATTENUATION0;
		s_render->SetLocalLights( 1, &sun );

		draw();

		context->Flush( true );
		context->ReadPixels( 0, 0, WIDE, TALL, pixels.data(), IMAGE_FORMAT_RGB888 );
		context->MatrixMode( MATERIAL_MODEL );
		context->PopMatrix();
		context->MatrixMode( MATERIAL_VIEW );
		context->PopMatrix();
		context->MatrixMode( MATERIAL_PROJECTION );
		context->PopMatrix();
	}
	s_render->EndFrame();
	s_materials->EndFrame();
	s_materials->SwapBuffers();
	return pixels;
}

static void Save( const std::string &path, const std::vector<unsigned char> &pixels )
{
	FILE *f = fopen( path.c_str(), "wb" );
	if ( !f )
		return;
	fprintf( f, "P6\n%d %d\n255\n", WIDE, TALL );
	fwrite( pixels.data(), 1, pixels.size(), f );
	fclose( f );
}

static int Different( const std::vector<unsigned char> &a, const std::vector<unsigned char> &b )
{
	int count = 0;
	for ( size_t i = 0; i < a.size(); i += 3 )
		if ( abs( a[i] - b[i] ) + abs( a[i + 1] - b[i + 1] ) + abs( a[i + 2] - b[i + 2] ) > 24 )
			count++;
	return count;
}
