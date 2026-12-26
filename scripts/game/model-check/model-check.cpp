// Loads a wearable's model with the TF2 client's own parts and draws it on the class models (titantf/titan#368).
// The parts are the engine's model, material and drawing DLLs from the free dedicated server: the same files a player's
// game has, so what they refuse, the game refuses. No Steam account, no game window, no map. What is not here: the
// client's own code (cloak, burning, Jarate), sounds and the network. Build and run: run.sh.
//
//   model-check <folder with our files> <model> <folder for pictures> <stock model>...
//
// Every line of the result starts with "ok", "BAD", "engine" (a message of the game's own) or "note".
#include "scene.h"

static void CheckMaterials( const Model &model )
{
	IMaterial *list[32];
	const int count = s_render->GetMaterialList( model.hdr, 32, list );
	Check( count > 0, "%s uses %d material(s)", model.name.c_str(), count );
	for ( int i = 0; i < count; i++ )
	{
		Check( !list[i]->IsErrorMaterial(), "material %s is a real one", list[i]->GetName() );
		list[i]->Refresh();
		Say( "note", "its shader: %s", list[i]->GetShaderName() );
		IMaterialVar **vars = list[i]->GetShaderParams();
		for ( int v = 0; v < list[i]->ShaderParamCount(); v++ )
		{
			if ( !vars[v] || vars[v]->GetType() != MATERIAL_VAR_TYPE_TEXTURE )
				continue;
			ITexture *texture = vars[v]->GetTextureValue();
			// The torch is the shader's own, in every material, and no file of the free server.
			if ( texture && stricmp( vars[v]->GetName(), "$flashlighttexture" ) )
				Check( !texture->IsError(), "%s = %s, %dx%d", vars[v]->GetName(), texture->GetName(),
					texture->GetActualWidth(), texture->GetActualHeight() );
		}
	}
}

static bool Sound( const std::vector<matrix3x4_t> &bones )
{
	for ( const matrix3x4_t &m : bones )
		for ( int r = 0; r < 3; r++ )
			for ( int c = 0; c < 4; c++ )
				if ( !_finite( m[r][c] ) || fabsf( m[r][c] ) > 100000 )
					return false;
	return true;
}

// Four seconds of moving at 66 frames a second: stand, run, stop, turn around, jump. The tail must stay whole.
static void CheckSwing( const Model &ours, const Model &body, const std::string &pictures )
{
	CJiggleBones swing;
	const float step = 1.0f / 66;
	float most = 0, atRest = 0, moved = 0;
	bool whole = true;
	Vector place( 0, 0, 0 ), speed( 0, 0, 0 );
	float yaw = 0;
	int shot = 0;
	for ( int frame = 0; frame < 264; frame++ )
	{
		const float t = frame * step;
		speed.x = t > 0.7f && t < 1.7f ? 400.0f : 0;
		yaw = t > 2.2f && t < 2.5f ? ( t - 2.2f ) / 0.3f * 180 : t >= 2.5f ? 180.0f : 0;
		if ( frame == 185 )
			speed.z = 289;
		place += speed * step;
		if ( frame >= 185 )
			speed.z -= 800 * step;
		if ( place.z < 0 )
			place.z = speed.z = 0;
		const std::vector<matrix3x4_t> on = Body( body.hdr, Standing( place, yaw ) );
		const std::vector<matrix3x4_t> stiff = Worn( ours.hdr, body.hdr, on, nullptr, 0, nullptr );
		const std::vector<matrix3x4_t> worn = Worn( ours.hdr, body.hdr, on, &swing, 10 + t, nullptr );
		whole = whole && Sound( worn );
		Vector a, b;
		MatrixPosition( stiff.back(), a );
		MatrixPosition( worn.back(), b );
		const float off = ( a - b ).Length();
		most = max( most, off );
		if ( frame == 40 )
			atRest = off;
		if ( t > 0.7f )
			moved = max( moved, off );
		if ( frame == 40 || frame == 52 || frame == 100 || frame == 116 || frame == 158 || frame == 196 )
		{
			Vector hip;
			MatrixPosition( on[0], hip );
			const Shot from = { hip, yaw + 90, 190, 36 };
			char name[64];
			snprintf( name, sizeof( name ), "/swing-%d.ppm", ++shot );
			Save( pictures + name, Picture( from, [&] {
				Draw( body, on, s_materials->FindMaterial( "titan_check/grey", TEXTURE_GROUP_MODEL ) );
				Draw( ours, worn, nullptr );
			} ) );
		}
	}
	Check( whole, "the swing stays whole while standing, running, stopping, turning and jumping" );
	Check( moved > 0.5f, "the last bone swings: %.1f inches at most, %.1f standing still", most, atRest );
	Check( most < 40, "and never flies off" );
}

int main( int argc, char **argv )
{
	if ( argc < 5 )
	{
		printf( "usage: model-check <our files> <model> <pictures> <stock model>...\n" );
		return 2;
	}
	const std::string folder = argv[1], model = argv[2], pictures = argv[3];
	s_ours = model.substr( model.find( '/' ) + 1 );
	s_ours = s_ours.substr( 0, s_ours.rfind( '.' ) );

	SpewOutputFunc( Heard );
	SpewActivate( "developer", 2 );
	MathLib_Init( 2.2f, 2.2f, 0.0f, 2.0f );
	CommandLine()->CreateCmdLine( "model-check -game tf -windowed -dxlevel 95 -nosound" );

	for ( const char *dll : { "vstdlib.dll", "filesystem_stdio.dll", "materialsystem.dll", "studiorender.dll",
			  "vphysics.dll", "datacache.dll" } )
		Load( dll );

	ICvar *cvar = Part<ICvar>( CVAR_INTERFACE_VERSION );
	s_files = Part<IFileSystem>( FILESYSTEM_INTERFACE_VERSION );
	s_materials = Part<IMaterialSystem>( MATERIAL_SYSTEM_INTERFACE_VERSION );
	s_render = Part<IStudioRender>( STUDIO_RENDER_INTERFACE_VERSION );
	s_models = Part<IMDLCache>( MDLCACHE_INTERFACE_VERSION );
	s_systems = { cvar, s_files, s_materials, s_render, Part<IPhysics>( VPHYSICS_INTERFACE_VERSION ),
		Part<IDataCache>( DATACACHE_INTERFACE_VERSION ), s_models,
		Part<IAppSystem>( STUDIO_DATA_CACHE_INTERFACE_VERSION ) };
	const char *names[] = { "settings", "files", "materials", "drawing", "physics", "cache", "models", "model data" };

	s_materials->SetShaderAPI( "shaderapidx9.dll" );
	for ( size_t i = 0; i < s_systems.size(); i++ )
		if ( !Check( s_systems[i]->Connect( Factory ), "the game's part for %s connects", names[i] ) )
			return 2;

	char here[MAX_PATH];
	GetModuleFileNameA( nullptr, here, sizeof( here ) );
	*strrchr( here, '\\' ) = 0;
	s_files->AddSearchPath( here, "EXECUTABLE_PATH" );
	for ( const char *path : { folder.c_str(), "tf/tf2_misc.vpk", "hl2/hl2_misc.vpk", "platform/platform_misc.vpk" } )
	{
		s_files->AddSearchPath( path, "GAME" );
		s_files->AddSearchPath( path, "MOD" );
	}
	for ( const std::string &file : { model, std::string( argv[4] ), std::string( "models/error.mdl" ),
			  std::string( "shaders/fxc/vertexlit_and_unlit_generic_vs30.vcs" ) } )
		Check( s_files->FileExists( file.c_str(), "GAME" ), "found %s", file.c_str() );

	s_materials->SetAdapter( 0, MATERIAL_INIT_ALLOCATE_FULLSCREEN_TEXTURE );
	for ( size_t i = 0; i < s_systems.size(); i++ )
		if ( !Check( s_systems[i]->Init() == INIT_OK, "the game's part for %s starts", names[i] ) )
			return 2;
	s_materials->ModInit();

	WNDCLASSA kind = {};
	kind.lpfnWndProc = DefWindowProcA;
	kind.hInstance = GetModuleHandleA( nullptr );
	kind.lpszClassName = "model-check";
	RegisterClassA( &kind );
	RECT size = { 0, 0, WIDE, TALL };
	AdjustWindowRect( &size, WS_OVERLAPPEDWINDOW, FALSE );
	HWND window = CreateWindowA( "model-check", "model-check", WS_OVERLAPPEDWINDOW | WS_VISIBLE, 0, 0,
		size.right - size.left, size.bottom - size.top, nullptr, nullptr, kind.hInstance, nullptr );

	MaterialAdapterInfo_t card;
	s_materials->GetDisplayAdapterInfo( s_materials->GetCurrentAdapter(), card );
	Say( "note", "graphics: %s, highest level %d", card.m_pDriverName, card.m_nMaxDXSupportLevel );

	MaterialSystem_Config_t config = s_materials->GetCurrentConfigForVideoCard();
	config.SetFlag( MATSYS_VIDCFG_FLAGS_WINDOWED, true );
	config.SetFlag( MATSYS_VIDCFG_FLAGS_RESIZING, false );
	config.SetFlag( MATSYS_VIDCFG_FLAGS_NO_WAIT_FOR_VSYNC, true );
	config.SetFlag( MATSYS_VIDCFG_FLAGS_STENCIL, true );
	config.m_VideoMode.m_Width = WIDE;
	config.m_VideoMode.m_Height = TALL;
	config.m_VideoMode.m_Format = IMAGE_FORMAT_BGRX8888;
	config.m_VideoMode.m_RefreshRate = 0;
	config.m_nAASamples = 0;
	config.m_nAAQuality = 0;
	config.dxSupportLevel = 95;
	config.bAllowCheats = true;
	if ( !Check( s_materials->SetMode( window, config ), "the game's renderer opens a window" ) )
		return 2;
	s_materials->OverrideConfig( config, false );
	int back[2] = { 0, 0 };
	s_materials->GetBackBufferDimensions( back[0], back[1] );
	Say( "note", "drawing at level %d, %dx%d", s_materials->GetCurrentConfigForVideoCard().dxSupportLevel, back[0], back[1] );

	StudioRenderConfig_t studio;
	memset( (void *)&studio, 0, sizeof( studio ) );
	studio.bEyeMove = studio.bTeeth = studio.bEyes = studio.bFlex = true;
	studio.drawEntities = 1;
	studio.fEyeGlintPixelWidthLODThreshold = 20;
	studio.maxDecalsPerModel = 1;
	s_render->UpdateConfig( studio );
	s_models->SetAsyncLoad( MDLCACHE_STUDIOHWDATA, false );
	s_models->SetAsyncLoad( MDLCACHE_VERTEXES, false );
	s_models->SetAsyncLoad( MDLCACHE_ANIMBLOCK, false );

	// The controls: a stock model passes, a damaged copy of ours is refused. Without them "ok" says nothing.
	std::vector<Model> bodies( argc - 4 );
	for ( int i = 4; i < argc; i++ )
		if ( !Check( Open( argv[i], bodies[i - 4] ), "the game loads the stock model %s", argv[i] ) )
			return 1;
	Model broken;
	const std::string damaged = model.substr( 0, model.rfind( '.' ) ) + "_damaged.mdl";
	const bool opened = Open( damaged.c_str(), broken );
	Check( !opened && s_refusals > 0, "the game refuses a damaged copy (%d message(s) about it)", s_refusals );

	Model ours;
	if ( !Check( Open( model.c_str(), ours ), "the game loads %s", model.c_str() ) )
		return 1;
	Say( "note", "%d bones, %d level(s) of detail, version %d", ours.hdr->numbones, ours.hw->m_NumLODs, ours.hdr->version );
	CheckMaterials( ours );

	IMaterial *grey = s_materials->FindMaterial( "titan_check/grey", TEXTURE_GROUP_MODEL );
	grey->IncrementReferenceCount();
	grey->Refresh();
	ITexture *plain = grey->FindVar( "$basetexture", nullptr )->GetTextureValue();
	Say( "note", "the bodies are drawn in %s, %dx%d%s", plain->GetName(), plain->GetActualWidth(),
		plain->GetActualHeight(), plain->IsError() ? ", missing" : "" );
	for ( const Model &body : bodies )
	{
		const std::vector<matrix3x4_t> on = Body( body.hdr, Standing( Vector( 0, 0, 0 ), 0 ) );
		int merged = 0;
		const std::vector<matrix3x4_t> worn = Worn( ours.hdr, body.hdr, on, nullptr, 0, &merged );
		std::string name = body.name.substr( body.name.rfind( '/' ) + 1 );
		name = name.substr( 0, name.rfind( '.' ) );
		Check( merged == 1, "it hangs on one bone of the %s", name.c_str() );
		Vector hip( 0, 0, 40 );
		for ( int j = 0; j < body.hdr->numbones; j++ )
			if ( !stricmp( body.hdr->pBone( j )->pszName(), "bip_pelvis" ) )
				MatrixPosition( on[j], hip );
		int side = 0;
		for ( float yaw : { 0.0f, 55.0f } )
		{
			const Shot shot = { hip, yaw, 190, 36 };
			const std::vector<unsigned char> without = Picture( shot, [&] { Draw( body, on, grey ); } );
			const std::vector<unsigned char> with = Picture( shot, [&] {
				Draw( body, on, grey );
				Draw( ours, worn, nullptr );
			} );
			const int changed = Different( without, with );
			Check( changed > 1500, "it shows on the %s, camera at %.0f degrees: %d pixels", name.c_str(), yaw, changed );
			Save( pictures + "/" + name + ( side++ ? "-side" : "-back" ) + ".ppm", with );
		}
	}
	CheckSwing( ours, bodies[0], pictures );

	Say( s_bad ? "BAD" : "ok", "result: %d failed", s_bad );
	fflush( stdout );
	// The parts are not shut down one by one: the process ends here.
	TerminateProcess( GetCurrentProcess(), s_bad ? 1 : 0 );
}
