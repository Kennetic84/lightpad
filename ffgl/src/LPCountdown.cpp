// LP Countdown – Lightpad's New Year countdown as a Resolume source. It counts down to the next midnight on this
// computer's clock (H:MM:SS, then M:SS, then the last seconds big), and at 00:00 the year and HAPPY NEW YEAR take turns
// with fireworks – optionally ones that burst into the owl logo. The look is Lightpad's own shader, generated from the app
// (ffgl/tools/gen_newyear.mjs); the letters are Barlow Condensed Bold baked in (ffgl/tools/make_font.py).
//  • Text size, text left/right and up/down, gold – palette colours, palette, HAPPY NEW YEAR on 1/2/3 lines
//  • Fireworks amount, firework trails, owl logo amount and style (burst into owl, peony, gold rain, mix)
//  • Clock offset (to match the DJ's or the venue's clock to the second) and test runs: 10 s or 1 min to midnight, or just after
#include "LPCommon.h"
#include "LPNewYearGLSL.h"
#include "LPCountdownFont.h"
#include <string>
#include <vector>
#include <ctime>
#include <chrono>
using namespace ffglex;

enum : FFUInt32 { P_SIZE, P_X, P_Y, P_HEAT, P_PAL, P_LINES, P_FW, P_TRAILS, P_OWL, P_OWLSTYLE, P_OFFSET, P_TEST, P_TARGET, P_HOURS, P_SHOW, P_COUNT };

static const float PALS[][9] = {   // a few of Lightpad's palettes: low, mid, high
	{ .10f,.05f,0.f,  .70f,.42f,0.f,  1.f,.94f,.69f },     // Gold
	{ .23f,.01f,0.f,  1.f,.24f,0.f,  1.f,.82f,.48f },      // Fire
	{ 0.f,.10f,.25f,  0.f,.55f,1.f,  .85f,.96f,1.f },      // Ice
	{ .17f,0.f,.25f,  1.f,0.f,.66f,  0.f,.94f,1.f },       // Neon
	{ .16f,0.f,.22f,  1.f,.18f,.36f,  1.f,.69f,0.f },      // Sunset
	{ .04f,0.f,.19f,  .35f,0.f,1.f,  1.f,.30f,1.f },       // Ultraviolet
	{ .13f,.10f,.08f,  1.f,.71f,.42f,  1.f,1.f,1.f },      // White
	{ 1.f,0.f,.25f,  0.f,1.f,.38f,  .25f,0.f,1.f },        // Rainbow
};
static const char* PAL_NAMES[] = { "Gold", "Fire", "Ice", "Neon", "Sunset", "Ultraviolet", "White", "Rainbow" };

class LPCountdown : public CFFGLPlugin
{
public:
	LPCountdown()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetParamInfof( P_SIZE, "Text size", FF_TYPE_STANDARD );
		SetParamInfof( P_X, "Text left/right", FF_TYPE_STANDARD );
		SetParamInfof( P_Y, "Text up/down", FF_TYPE_STANDARD );
		SetParamInfof( P_HEAT, "Gold - palette colours", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_PAL, "Palette", 8, p[ P_PAL ] );
		for( int i = 0; i < 8; ++i ) SetParamElementInfo( P_PAL, i, PAL_NAMES[ i ], (float)i );
		SetOptionParamInfo( P_LINES, "HAPPY NEW YEAR on", 3, p[ P_LINES ] );
		SetParamElementInfo( P_LINES, 0, "1 line", 1.f ); SetParamElementInfo( P_LINES, 1, "2 lines", 2.f ); SetParamElementInfo( P_LINES, 2, "3 lines", 3.f );
		SetParamInfof( P_FW, "Fireworks", FF_TYPE_STANDARD );
		SetParamInfof( P_TRAILS, "Firework trails", FF_TYPE_STANDARD );
		SetParamInfof( P_OWL, "Owl logo", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_OWLSTYLE, "Owl style", 4, p[ P_OWLSTYLE ] );
		const char* os[] = { "Burst into owl", "Peony", "Gold rain", "Mix" };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_OWLSTYLE, i, os[ i ], (float)i );
		SetParamInfof( P_OFFSET, "Clock offset (-60 - +60 s)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TEST, "Run", 5, p[ P_TEST ] );
		SetParamElementInfo( P_TEST, 0, "Real clock", 0.f ); SetParamElementInfo( P_TEST, 1, "Test: 10 s to midnight", 1.f );
		SetParamElementInfo( P_TEST, 2, "Test: 1 min to midnight", 2.f ); SetParamElementInfo( P_TEST, 3, "Test: just after midnight", 3.f );
		SetParamElementInfo( P_TEST, 4, "Check: show the PC's clock", 4.f );
		SetOptionParamInfo( P_TARGET, "Count down to", 2, p[ P_TARGET ] );
		SetParamElementInfo( P_TARGET, 0, "New Year (1 January)", 0.f ); SetParamElementInfo( P_TARGET, 1, "Next midnight", 1.f );
		SetParamInfof( P_HOURS, "Clock offset hours (-12 - +12)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_SHOW, "Show", 4, p[ P_SHOW ] );
		SetParamElementInfo( P_SHOW, 0, "Time left", 0.f ); SetParamElementInfo( P_SHOW, 1, "Clock (time of day)", 1.f );
		SetParamElementInfo( P_SHOW, 2, "Clock, countdown last 10 min", 2.f ); SetParamElementInfo( P_SHOW, 3, "Clock, countdown last 1 min", 3.f );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		std::string fs; for( int i = 0; i < LP_NEWYEAR_GLSL_N; ++i ) fs += LP_NEWYEAR_GLSL[ i ];
		if( !sh.Compile( lp::VS, fs.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		glGenTextures( 1, &tex ); cdStr.clear();
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); if( tex ){ glDeleteTextures( 1, &tex ); tex = 0; } return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = clock.Tick(); time += dt;
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		// ── what to show (Lightpad's cdInfo) ──
		Info c = info();
		if( c.str != cdStr ){ cdStr = c.str; buildText( c.str ); }
		// ── Lightpad's per-layer clocks: time integrated with the faders, so nothing jumps ──
		const float speed = p[ P_OWL ], flow = p[ P_Y ];
		const float rate = .25f + speed * 1.75f;
		tS += dt * rate; fT += dt * rate * ( flow - .5f ); f1 += dt * rate * flow; fr += dt * ( flow - .5f ); sp += dt * ( speed - .5f ) * 2.f;
		const float* pal = PALS[ std::max( 0, std::min( 7, (int)( p[ P_PAL ] + .5f ) ) ) ];

		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, tex );
		sh.Set( "uCdTex", 0 );
		sh.Set( "uRes", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "uTime", (float)std::fmod( time, 10000.0 ) );
		sh.Set( "uBeat", (float)( beats - std::floor( beats ) ) ); sh.Set( "uBar", (float)std::fmod( beats / 4.0, 1.0 ) );
		sh.Set( "uBpm", b ); sh.Set( "uBeatCount", (float)std::floor( std::fmod( beats, 100000.0 ) ) );
		sh.Set( "uPulse", 1.f ); sh.Set( "uTS", tS ); sh.Set( "uFT", fT ); sh.Set( "uF1", f1 ); sh.Set( "uGB", (float)std::fmod( beats, 100000.0 ) ); sh.Set( "uFR", fr ); sh.Set( "uSP", sp );
		sh.Set( "uTN", 0 );
		sh.Set( "uLow", pal[ 0 ], pal[ 1 ], pal[ 2 ] ); sh.Set( "uMid", pal[ 3 ], pal[ 4 ], pal[ 5 ] ); sh.Set( "uHigh", pal[ 6 ], pal[ 7 ], pal[ 8 ] );
		sh.Set( "uSize", p[ P_SIZE ] ); sh.Set( "uHeat", p[ P_HEAT ] ); sh.Set( "uFlow", flow ); sh.Set( "uSpeed", speed ); sh.Set( "uDensity", p[ P_FW ] );
		sh.Set( "uOpacity", 1.f ); sh.Set( "uSeed", 0.f ); sh.Set( "uClamp", 0.f );
		sh.Set( "uCdAspect", cdAspect ); sh.Set( "uCdLeft", c.left ); sh.Set( "uCdFade", c.fade ); sh.Set( "uCdLines", (float)cdLines );
		sh.Set( "uNU", 0 ); sh.Set( "uOwlStyle", p[ P_OWLSTYLE ] ); sh.Set( "uCdTouch", 0.f ); sh.Set( "uCdX", p[ P_X ] ); sh.Set( "uFwTrail", p[ P_TRAILS ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .4f, .5f, .5f, .5f, 0.f, 2.f, .5f, .55f, 0.f, 0.f, .5f, 0.f, 0.f, .5f, 0.f };
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	GLuint tex = 0; std::string cdStr; float cdAspect = 4.f; int cdLines = 1;
	double time = 0; float tS = 0, fT = 0, f1 = 0, fr = 0, sp = 0;
	int testMode = 0; std::chrono::system_clock::time_point testStart;

	struct Info { float left, fade; std::string str; };
	static std::string pad2( int n ){ char b[ 8 ]; snprintf( b, sizeof b, "%02d", n ); return b; }
	static std::tm local( std::time_t t ){ std::tm m{};
#ifdef _WIN32
		localtime_s( &m, &t );
#else
		localtime_r( &t, &m );
#endif
		return m; }
	// seconds since the last local midnight, the year that starts at the next one, and how long until it
	Info info()
	{
		using namespace std::chrono;
		const auto realNow = system_clock::now();
		const int tm = (int)( p[ P_TEST ] + .5f );
		if( tm != testMode ){ testMode = tm; testStart = realNow; }
		const double off = ( p[ P_OFFSET ] - .5f ) * 120.0                 // ±60 s to match another clock
			+ std::floor( ( p[ P_HOURS ] - .5f ) * 24.f + .5f ) * 3600.0;  // and whole hours, if the PC's time zone is wrong
		const double nowS = duration< double >( realNow.time_since_epoch() ).count() + off;   // seconds since 1970 (UTC)
		const std::time_t nowT = (std::time_t)std::floor( nowS ); const double sub = nowS - (double)nowT;
		const std::tm now = local( nowT );
		const auto mid = []( int y, int mon, int d ){ std::tm t{}; t.tm_year = y - 1900; t.tm_mon = mon; t.tm_mday = d; t.tm_isdst = -1; return (double)std::mktime( &t ); };
		if( testMode == 4 )                                            // check: the time the plugin is using
			return { 1e5f, 1.f, pad2( now.tm_hour ) + ":" + pad2( now.tm_min ) + ":" + pad2( now.tm_sec ) };
		const int year = now.tm_year + 1900;
		const double lastMid = mid( year, now.tm_mon, now.tm_mday );
		double since = (double)nowT - lastMid + sub;                    // since the last local midnight
		int nextYear = year + 1;
		bool newYear = now.tm_mon == 0 && now.tm_mday == 1 && since < 6 * 3600.0;   // the first hours of 1 January
		if( newYear ) nextYear = year;
		double left = 0;
		if( testMode )
		{
			const double run = duration< double >( realNow - testStart ).count();
			const double lead = testMode == 1 ? 10.0 : testMode == 2 ? 60.0 : 0.0;
			since = run - lead;                                        // negative = before midnight
			newYear = since >= 0; nextYear = year + ( now.tm_mon == 0 ? 0 : 1 );
			left = -since;
		}
		else if( !newYear )
		{
			const bool toNewYear = p[ P_TARGET ] < .5f;
			const double target = toNewYear ? mid( year + 1, 0, 1 ) : lastMid + 24 * 3600.0;   // mktime handles summer time
			left = target - (double)nowT - sub;
		}
		const int lines = std::max( 1, std::min( 3, (int)( p[ P_LINES ] + .5f ) ) );
		if( newYear )
		{
			const std::string yr = std::to_string( nextYear );
			std::string str; double u, len;
			if( since < 5 ){ str = yr; u = since; len = 5; }
			else { const double ph = std::fmod( since - 5, 9.0 );
				if( ph < 5 ){ const char* hny[] = { "HAPPY NEW YEAR", "HAPPY\nNEW YEAR", "HAPPY\nNEW\nYEAR" }; str = hny[ lines - 1 ]; u = ph; len = 5; }
				else { str = yr; u = ph - 5; len = 4; } }
			const double fade = std::max( 0.0, std::min( { 1.0, since < 5 ? 1.0 : u / .4, ( len - u ) / .4 } ) );
			return { (float)-since, (float)fade, str };
		}
		const int show = (int)( p[ P_SHOW ] + .5f );
		if( show == 1 || ( show == 2 && left > 600.0 ) || ( show == 3 && left > 60.0 ) )   // the time of day instead of time left
			return { 1e5f, 1.f, pad2( now.tm_hour ) + ":" + pad2( now.tm_min ) + ":" + pad2( now.tm_sec ) };
		const int n = std::max( 0, (int)std::ceil( left ) );          // more than a day shows as hours, e.g. 193:13:00
		std::string str = n > 3600 ? std::to_string( n / 3600 ) + ":" + pad2( n % 3600 / 60 ) + ":" + pad2( n % 60 )
		                : n > 60 ? std::to_string( n / 60 ) + ":" + pad2( n % 60 ) : std::to_string( n );
		return { (float)left, 1.f, str };
	}

	// the text picture, like Lightpad's canvas: red = sharp letters, green = soft glow
	static const LPGlyph* glyph( char ch ){ for( int i = 0; i < LP_NGLYPHS; ++i ) if( LP_GLYPHS[ i ].c == ch ) return &LP_GLYPHS[ i ]; return &LP_GLYPHS[ LP_NGLYPHS - 1 ]; }
	void buildText( const std::string& s )
	{
		std::vector< std::string > lines; { std::string cur; for( char ch : s ){ if( ch == '\n' ){ lines.push_back( cur ); cur.clear(); } else cur += ch; } lines.push_back( cur ); }
		const int n = (int)lines.size(), h = LP_FONT_H, lh = (int)std::lround( h * .92 ), pad = (int)std::lround( h * .3 );
		float dw = 0; for( char d = '0'; d <= '9'; ++d ) dw = std::max( dw, glyph( d )->adv );
		auto adv = [&]( char ch ){ return ( ch >= '0' && ch <= '9' ) ? dw : glyph( ch )->adv; };
		std::vector< float > lw; float tw = 0; for( auto& l : lines ){ float w = 0; for( char ch : l ) w += adv( ch ); lw.push_back( w ); tw = std::max( tw, w ); }
		const int W = std::min( 8192, (int)std::ceil( tw + pad * 2 ) ), H = h + lh * ( n - 1 );
		std::vector< float > mask( (size_t)W * H, 0.f );
		std::vector< uint8_t > g;
		for( int k = 0; k < n; ++k )
		{
			float px = ( W - lw[ k ] ) / 2.f;
			for( char ch : lines[ k ] )
			{
				const float a = adv( ch ); const LPGlyph* G = glyph( ch );
				// unpack this glyph's run-length coverage
				g.assign( (size_t)G->w * h, 0 ); size_t o = 0;
				for( int i = 0; i < G->len; i += 2 ){ const int cnt = LP_FONT_RLE[ G->off + i ]; const uint8_t v = LP_FONT_RLE[ G->off + i + 1 ]; for( int r = 0; r < cnt && o < g.size(); ++r ) g[ o++ ] = v; }
				const int x0 = (int)std::lround( px + a / 2.f - ( LP_FONT_M + G->adv / 2.f ) ), y0 = lh * k;
				for( int y = 0; y < h; ++y ){ const int Y = y0 + y; if( Y < 0 || Y >= H ) continue;
					for( int x = 0; x < G->w; ++x ){ const int X = x0 + x; if( X < 0 || X >= W ) continue; const float v = g[ (size_t)y * G->w + x ] / 255.f;
						float& m = mask[ (size_t)Y * W + X ]; m = std::max( m, v ); } }
				px += a;
			}
		}
		// glow: a soft blur of the letters (three box blurs ~ Gaussian, like the canvas shadow), drawn twice
		std::vector< float > blur( mask ), tmp( blur.size() );
		const int r = std::max( 1, (int)std::lround( h * .12 * .5 * 1.15 ) );
		for( int pass = 0; pass < 3; ++pass )
		{
			for( int y = 0; y < H; ++y ){ float acc = 0; const float* row = &blur[ (size_t)y * W ]; float* out = &tmp[ (size_t)y * W ];
				for( int x = -r; x <= r; ++x ) acc += row[ std::max( 0, std::min( W - 1, x ) ) ];
				for( int x = 0; x < W; ++x ){ out[ x ] = acc / ( 2 * r + 1 ); acc += row[ std::min( W - 1, x + r + 1 ) ] - row[ std::max( 0, x - r ) ]; } }
			for( int x = 0; x < W; ++x ){ float acc = 0;
				for( int y = -r; y <= r; ++y ) acc += tmp[ (size_t)std::max( 0, std::min( H - 1, y ) ) * W + x ];
				for( int y = 0; y < H; ++y ){ blur[ (size_t)y * W + x ] = acc / ( 2 * r + 1 ); acc += tmp[ (size_t)std::min( H - 1, y + r + 1 ) * W + x ] - tmp[ (size_t)std::max( 0, y - r ) * W + x ]; } }
		}
		std::vector< uint8_t > rgba( (size_t)W * H * 4 );
		for( int y = 0; y < H; ++y ) for( int x = 0; x < W; ++x )
		{
			const size_t si = (size_t)y * W + x, di = ( (size_t)( H - 1 - y ) * W + x ) * 4;   // upside down: GL's rows start at the bottom
			const float m = mask[ si ], gl = std::min( 1.f, blur[ si ] * 2.f );
			const float G = m + gl * ( 1.f - m );
			rgba[ di ] = (uint8_t)( m * 255.f + .5f ); rgba[ di + 1 ] = (uint8_t)( G * 255.f + .5f ); rgba[ di + 2 ] = 0; rgba[ di + 3 ] = 255;
		}
		glBindTexture( GL_TEXTURE_2D, tex );
		glPixelStorei( GL_UNPACK_ALIGNMENT, 1 );
		glTexImage2D( GL_TEXTURE_2D, 0, GL_RGBA8, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, rgba.data() );
		glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR ); glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR );
		glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE ); glTexParameteri( GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE );
		glPixelStorei( GL_UNPACK_ALIGNMENT, 4 );
		glBindTexture( GL_TEXTURE_2D, 0 );
		cdAspect = (float)W / H; cdLines = n;
	}
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPCountdown >, "LPCD", "LP Countdown", 2, 1, 1, 0, FF_SOURCE,
	"New Year countdown to midnight with fireworks – Lightpad's countdown for Resolume", "Lightpad by Ignition House" );
