// LP Wall Chase – a source made for the LED wall at DYNAMO (1440 x 216: 4 side columns, a 5-column back wall, 4 side
// columns, 72 px a module). The wall's pieces light up and fade out on the beat or the kick, like a chaser:
//  • How many on: how much of the wall is lit at a time (one piece – all of them)
//  • Chase pattern: random, chase left to right, mirror chase (outside in), ping-pong, or all together
//  • Fade (hard – soft): how slowly pieces fade in and out; Edge feather softens each piece's edges
//  • Back wall: left out, one big slice, or its five columns
//  • Cells: whole columns, or squares (each column split in three: one 1.2 x 1.2 m cabinet, 72 x 72 px)
//  • Shape: each cell lights as a full block, circle, diamond, frame, cross – or a mix that changes every hit
//  • Follow BPM or kick, Rate, and the same beat patterns as Strobe/Beams/Glitch (2 & 4, ones, custom steps …)
#include "LPCommon.h"
#include <string>
#include <vector>
#include <algorithm>
using namespace ffglex;

enum : FFUInt32 {
	P_AMOUNT, P_CHASE, P_RATE, P_FADE, P_FEATHER, P_BACK, P_CELLS, P_SHAPE, P_BG, P_TRIG, P_KSENS,
	P_BPAT, P_BLEN, P_S1, P_SLAST = P_S1 + 15, P_COUNT, P_FFT = P_COUNT
};
static const int MAXSEG = 48;

class LPWallChase : public CFFGLPlugin
{
public:
	LPWallChase()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetParamInfof( P_AMOUNT, "How many on", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_CHASE, "Chase pattern", 5, p[ P_CHASE ] );
		const char* ch[] = { "Random", "Chase left to right", "Mirror (outside in)", "Ping-pong", "All together" };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_CHASE, i, ch[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" };
		const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_FADE, "Fade (hard - soft)", FF_TYPE_STANDARD );
		SetParamInfof( P_FEATHER, "Edge feather", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BACK, "Back wall", 3, p[ P_BACK ] );
		SetParamElementInfo( P_BACK, 0, "Off", 0.f ); SetParamElementInfo( P_BACK, 1, "One slice", 1.f ); SetParamElementInfo( P_BACK, 2, "Five slices", 2.f );
		SetOptionParamInfo( P_CELLS, "Cells", 2, p[ P_CELLS ] );
		SetParamElementInfo( P_CELLS, 0, "Columns", 0.f ); SetParamElementInfo( P_CELLS, 1, "Squares (3 per column)", 1.f );
		SetOptionParamInfo( P_SHAPE, "Shape", 6, p[ P_SHAPE ] );
		const char* shp[] = { "Full", "Circle", "Diamond", "Frame", "Cross", "Mix (changes every hit)" };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_SHAPE, i, shp[ i ], (float)i );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		LP_PATTERN_PARAMS( P_BPAT, p );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = clock.Tick();
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT();
		const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ],
			(int)( p[ P_BPAT ] + .5f ), (int)( p[ P_BLEN ] + .5f ), lp::PatBits( p + P_S1 ) );
		const float per = t.per > .02f ? t.per : .02f;
		Build();
		const int n = (int)segs.size();
		if( (long long)t.hit != lastHit ){ lastHit = (long long)t.hit; ++step; Pick( n ); }
		// fade towards the target: Fade 0 = instant, 1 = takes about a whole hit
		const float f = p[ P_FADE ], tau = .004f + f * f * per * .9f;
		const float k = 1.f - std::exp( -dt / tau );
		float R[ MAXSEG * 4 ] = {}, L[ MAXSEG ] = {}, S[ MAXSEG ] = {};
		const int sm = (int)( p[ P_SHAPE ] + .5f );
		for( int i = 0; i < n; ++i )
		{
			lvl[ i ] += ( tgt[ i ] - lvl[ i ] ) * k;
			L[ i ] = lvl[ i ]; S[ i ] = sm < 5 ? (float)sm : shp[ i ];
			R[ i * 4 ] = segs[ i ].x0; R[ i * 4 + 1 ] = segs[ i ].y0; R[ i * 4 + 2 ] = segs[ i ].x1; R[ i * 4 + 3 ] = segs[ i ].y1;
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		glUniform4fv( sh.FindUniform( "Rect" ), MAXSEG, R );
		glUniform1fv( sh.FindUniform( "Lv" ), MAXSEG, L );
		glUniform1fv( sh.FindUniform( "Sh" ), MAXSEG, S );
		sh.Set( "N", n );
		sh.Set( "Feather", p[ P_FEATHER ] * p[ P_FEATHER ] * .5f );
		sh.Set( "Bg", p[ P_BG ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	struct Seg { float x0, y0, x1, y1, cx; };
	float p[ P_COUNT ] = { .3f, 0.f, 1.f, .4f, .15f, 2.f, 0.f, 0.f, 0.f, 0.f, .5f,  0.f, 0.f };
	std::vector< Seg > segs; float lvl[ MAXSEG ] = {}, tgt[ MAXSEG ] = {}, shp[ MAXSEG ] = {}; int built = -1;
	long long lastHit = -1, step = 0;
	std::vector< float > fft;
	lp::Trigger trig; lp::Rng rng;
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;

	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	// the wall's pieces, left to right (72 px = .05 of 1440): 4 side columns with gaps, the 5-column back wall, 4 side columns
	void Build()
	{
		const int back = (int)( p[ P_BACK ] + .5f ), sq = p[ P_CELLS ] > .5f ? 1 : 0, key = back * 2 + sq;
		if( key == built ) return;
		built = key; segs.clear();
		const int rows = sq ? 3 : 1;
		auto col = [&]( float x0, float x1 ){ for( int r = 0; r < rows; ++r ) segs.push_back( { x0, (float)r / rows, x1, (float)( r + 1 ) / rows, ( x0 + x1 ) * .5f } ); };
		for( int i = 0; i < 4; ++i ) col( .1f * i, .1f * i + .05f );
		if( back == 1 ) col( .375f, .625f );
		else if( back == 2 ) for( int i = 0; i < 5; ++i ) col( .375f + .05f * i, .425f + .05f * i );
		for( int i = 0; i < 4; ++i ) col( .65f + .1f * i, .7f + .1f * i );
		for( int i = 0; i < MAXSEG; ++i ){ lvl[ i ] = 0.f; tgt[ i ] = 0.f; }
	}
	// a new hit: choose which pieces are on
	void Pick( int n )
	{
		if( n <= 0 ) return;
		const int on = std::max( 1, std::min( n, (int)std::lround( p[ P_AMOUNT ] * n ) ) );
		const int mode = (int)( p[ P_CHASE ] + .5f );
		for( int i = 0; i < n; ++i ){ if( lvl[ i ] < .05f ) shp[ i ] = (float)( (int)( rng() * 5.f ) % 5 ); tgt[ i ] = 0.f; }
		// column order (pieces in the same column go together in the chases)
		std::vector< float > xs; for( auto& s : segs ) if( std::find( xs.begin(), xs.end(), s.cx ) == xs.end() ) xs.push_back( s.cx );
		const int nc = (int)xs.size(), rows = n / std::max( nc, 1 );
		const int onCols = std::max( 1, (int)std::lround( (float)on / std::max( rows, 1 ) ) );
		auto lightCol = [&]( int c ){ for( int i = 0; i < n; ++i ) if( segs[ i ].cx == xs[ ( ( c % nc ) + nc ) % nc ] ) tgt[ i ] = 1.f; };
		if( mode == 0 )                                     // random pieces
		{
			std::vector< int > idx( n ); for( int i = 0; i < n; ++i ) idx[ i ] = i;
			for( int i = n - 1; i > 0; --i ){ const int j = (int)( rng() * ( i + 1 ) ) % ( i + 1 ); std::swap( idx[ i ], idx[ j ] ); }
			for( int i = 0; i < on; ++i ) tgt[ idx[ i ] ] = 1.f;
		}
		else if( mode == 1 ) for( int c = 0; c < onCols; ++c ) lightCol( (int)( step % nc ) + c );
		else if( mode == 2 )                                // from both edges towards the middle
		{
			const int half = ( nc + 1 ) / 2, s = (int)( step % half );
			for( int c = 0; c < ( onCols + 1 ) / 2; ++c ){ const int a = ( s + c ) % half; lightCol( a ); lightCol( nc - 1 - a ); }
		}
		else if( mode == 3 )                                // back and forth
		{
			const int span = std::max( 1, 2 * ( nc - 1 ) ), s = (int)( step % span ), c0 = s < nc ? s : span - s;
			for( int c = 0; c < onCols; ++c ) lightCol( std::min( nc - 1, c0 + c ) );
		}
		else for( int i = 0; i < n; ++i ) tgt[ i ] = ( step & 1 ) || on >= n ? 1.f : ( i % std::max( 1, n / on ) == 0 ? 1.f : 0.f );
	}
};

const std::string LPWallChase::FS = std::string( R"(#version 410 core
uniform vec4 Rect[48]; uniform float Lv[48], Sh[48]; uniform int N;
uniform float Feather, Bg;
in vec2 uv; out vec4 fragColor;
void main(){
  float v = 0.;
  for(int i = 0; i < N; i++){
    vec4 r = Rect[i];
    vec2 c = (r.xy + r.zw) * .5, h = (r.zw - r.xy) * .5;
    // feather scales with the piece's narrow side, so a column and a square soften the same way
    float m = min(h.x * 1440., h.y * 216.), f = Feather * m;
    vec2 d = (h - abs(uv - c)) * vec2(1440., 216.);          // pixels inside the edge
    float e = clamp(min(d.x, d.y) / max(f, .5), 0., 1.);
    // the shape, drawn in each square (a column holds three of them); q = -1..1 across the square
    float sq = m * 2.;
    vec2 pp = (uv - r.xy) * vec2(1440., 216.);
    vec2 q = (mod(pp, sq) - m) / m;
    float s = Sh[i], g = 1., fw = max(Feather * 1.2, 1.5 / m);
    if(s > .5 && s < 1.5) g = 1. - smoothstep(.9 - fw, .9, length(q));
    else if(s < 2.5 && s > 1.5) g = 1. - smoothstep(1. - fw, 1., abs(q.x) + abs(q.y));
    else if(s < 3.5 && s > 2.5){ float b = max(abs(q.x), abs(q.y)); g = smoothstep(.62 - fw, .62, b); }
    else if(s > 3.5){ float b = min(abs(q.x), abs(q.y)); g = 1. - smoothstep(.22, .22 + fw, b); }
    v = max(v, e * e * (3. - 2. * e) * g * Lv[i]);
  }
  fragColor = Bg > .5 ? vec4(vec3(v), v) : vec4(vec3(v), 1.);
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPWallChase >, "LPWC", "LP Wall Chase", 2, 1, 1, 0, FF_SOURCE,
	"The LED wall's columns, back wall or squares fade in and out on the beat or kick – a chaser for the 4 + 5 + 4 wall", "Lightpad by Ignition House" );
