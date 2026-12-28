// LP Wall Chase – a source made for the LED wall at DYNAMO (1440 x 216: 4 side columns, a 5-column back wall, 4 side
// columns, 72 px a module). The wall's pieces light up and fade out on the beat or the kick, like a chaser:
//  • How many on: how much of the wall is lit at a time (one piece – all of them)
//  • Pattern chase (saved as "Chase pattern"): random, chase left to right, mirror chase (outside in), ping-pong, or all together
//  • Fade (hard – soft): how slowly pieces fade in and out
//  • Edge feather: part of the fade – a piece that is fully on has no feather, one on its way out goes dark from the
//    edges in, and lit and dark pieces that touch (the back wall, squares) blend into each other
//  • Back wall: left out, one big slice, or its five columns
//  • Cells: whole columns, or squares (each column split in three: one 1.2 x 1.2 m cabinet, 72 x 72 px)
//  • Shape: each cell lights as a full block, circle, diamond, frame, cross – or a mix that changes every hit
//  • Sound opens: the music decides how many are on (How many on = the most there can be). Open on hit: more pieces open on
//    the beat or the kick and close again
//  • Beat pattern: the 16 step buttons only show when it stands on "Custom (steps)"
//  • Phase (saved as "Offset"): the pieces change one after another instead of all on the hit, each on its own quarter of a beat
//  • Follow BPM or kick, Rate, and the same beat patterns as Strobe/Beams/Glitch (2 & 4, ones, custom steps …)
#include "LPCommon.h"
#include <string>
#include <vector>
#include <algorithm>
#include <cmath>
using namespace ffglex;

enum : FFUInt32 {
	P_AMOUNT, P_CHASE, P_RATE, P_FADE, P_FEATHER, P_BACK, P_CELLS, P_SHAPE, P_BG, P_TRIG, P_KSENS,
	P_BPAT, P_BLEN, P_S1, P_SLAST = P_S1 + 15, P_OFFSET, P_SOUND, P_HIT, P_COUNT, P_FFT = P_COUNT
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
		SetParamDisplayName( P_CHASE, "Pattern chase", true );   // shown name only: saved clips find it as "Chase pattern"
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
		SetParamInfof( P_OFFSET, "Offset", FF_TYPE_STANDARD ); SetParamDisplayName( P_OFFSET, "Phase", true );   // shown name only: saved clips find it as "Offset"
		SetParamInfof( P_SOUND, "Sound opens", FF_TYPE_STANDARD );
		SetParamInfof( P_HIT, "Open on hit", FF_TYPE_STANDARD );
		ShowSteps( false );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; if( i == P_BPAT ) ShowSteps( true ); return FF_SUCCESS; }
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
		bands.Update( fft, 6, dt, .05f, .45f );
		if( (long long)t.hit != lastHit ){ lastHit = (long long)t.hit; ++step; Finish( n ); Pick( n ); kick = 1.f; }
		kick *= std::exp( -dt / .35f );
		Open( n, dt );
		// Offset: each piece waits its own part of the hit, rounded to quarters of a beat (or of a short hit) so it stays in time
		const float q = std::min( 60.f / b, per ) * .25f;
		for( int i = 0; i < n; ++i ) if( tgt[ i ] != next[ i ] )
			if( t.since >= std::min( std::floor( wait[ i ] * p[ P_OFFSET ] * per / q + .5f ) * q, per - q ) - .002f ) tgt[ i ] = next[ i ];
		// fade towards the target: Fade 0 = instant. Towards the top it becomes an even ramp with a slow start and a slow end,
		// the same in and out, that takes the whole hit (never longer, or the pieces would stop reaching fully on and off)
		const float f = p[ P_FADE ], tau = .004f + f * f * per * .9f;
		const float k = 1.f - std::exp( -dt / tau );
		float g = std::min( 1.f, std::max( 0.f, f * 2.f - 1.f ) ); g = g * g * ( 3.f - 2.f * g );
		const float stepUp = dt / ( per * ( .6f + .37f * g ) );
		float R[ MAXSEG * 4 ] = {}, L[ MAXSEG ] = {}, S[ MAXSEG ] = {};
		const int sm = (int)( p[ P_SHAPE ] + .5f );
		for( int i = 0; i < n; ++i )
		{
			lvl[ i ] += ( tgt[ i ] - lvl[ i ] ) * k;
			ramp[ i ] = tgt[ i ] > ramp[ i ] ? std::min( tgt[ i ], ramp[ i ] + stepUp ) : std::max( tgt[ i ], ramp[ i ] - stepUp );
			const float soft = ramp[ i ] * ramp[ i ] * ( 3.f - 2.f * ramp[ i ] );
			L[ i ] = lvl[ i ] + ( soft - lvl[ i ] ) * g; L[ i ] = L[ i ] * keep[ i ] + ( 1.f - L[ i ] * keep[ i ] ) * more[ i ]; S[ i ] = sm < 5 ? (float)sm : shp[ i ];
			R[ i * 4 ] = segs[ i ].x0; R[ i * 4 + 1 ] = segs[ i ].y0; R[ i * 4 + 2 ] = segs[ i ].x1; R[ i * 4 + 3 ] = segs[ i ].y1;
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		glUniform4fv( sh.FindUniform( "Rect" ), MAXSEG, R );
		glUniform1fv( sh.FindUniform( "Lv" ), MAXSEG, L );
		glUniform1fv( sh.FindUniform( "Sh" ), MAXSEG, S );
		float E[ MAXSEG * 4 ] = {};
		for( int i = 0; i < n * 4; ++i ) E[ i ] = (float)nb[ i ];
		glUniform4fv( sh.FindUniform( "Nb" ), MAXSEG, E );
		sh.Set( "N", n );
		sh.Set( "Feather", p[ P_FEATHER ] );
		sh.Set( "Bg", p[ P_BG ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	struct Seg { float x0, y0, x1, y1, cx; };
	float p[ P_COUNT ] = { .3f, 0.f, 1.f, .4f, .15f, 2.f, 0.f, 0.f, 0.f, 0.f, .5f,  0.f, 0.f };
	std::vector< Seg > segs; float lvl[ MAXSEG ] = {}, ramp[ MAXSEG ] = {}, tgt[ MAXSEG ] = {}, shp[ MAXSEG ] = {}; int built = -1;
	float next[ MAXSEG ] = {}, wait[ MAXSEG ] = {};   // where each piece is going, and when in the hit it goes (0..1, times Offset)
	std::vector< int > slot;                          // Random: the lit pieces, one per slot; a slot always changes at the same time in the hit
	int nb[ MAXSEG * 4 ] = {};   // each piece's neighbour left, right, below, above: its number, -1 = open edge, -2 = the wall's top/bottom on a whole column
	long long lastHit = -1, step = 0;
	std::vector< float > fft; lp::Rng luck;
	lp::Trigger trig; lp::Rng rng; lp::Bands bands; float kick = 0;
	float keep[ MAXSEG ], more[ MAXSEG ] = {}, dice[ MAXSEG ] = {};   // Sound opens closes pieces (keep), Open on hit adds some (more); dice: who goes first, new every hit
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
		for( int i = 0; i < MAXSEG; ++i ){ lvl[ i ] = 0.f; ramp[ i ] = 0.f; tgt[ i ] = next[ i ] = wait[ i ] = 0.f; keep[ i ] = 1.f; more[ i ] = 0.f; }
		slot.clear();
		auto same = []( float a, float b ){ return std::fabs( a - b ) < 1e-4f; };
		for( int i = 0; i < (int)segs.size(); ++i )
		{
			int* e = nb + i * 4; const Seg& s = segs[ i ];
			e[ 0 ] = e[ 1 ] = -1; e[ 2 ] = e[ 3 ] = sq ? -1 : -2;
			for( int j = 0; j < (int)segs.size(); ++j )
			{
				const Seg& o = segs[ j ];
				if( same( o.y0, s.y0 ) ){ if( same( o.x1, s.x0 ) ) e[ 0 ] = j; if( same( o.x0, s.x1 ) ) e[ 1 ] = j; }
				if( same( o.x0, s.x0 ) ){ if( same( o.y1, s.y0 ) ) e[ 2 ] = j; if( same( o.y0, s.y1 ) ) e[ 3 ] = j; }
			}
		}
	}
	void ShowSteps( bool tell ){ const bool on = p[ P_BPAT ] > 8.5f; for( FFUInt32 i = P_S1; i <= P_SLAST; ++i ) SetParamVisibility( i, on, tell ); }
	// how much of what the pattern has chosen the music lets through, and what a hit opens on top; both 0 = the pattern alone
	void Open( int n, float dt )
	{
		const float level = std::min( 1.f, bands.loud * ( .25f + .75f * std::max( bands.v[ 0 ], bands.v[ 1 ] ) ) ), open = 1.f - p[ P_SOUND ] * ( 1.f - level );
		int lit = 0, dark = 0; for( int i = 0; i < n; ++i ) ( next[ i ] > .5f ? lit : dark )++;
		const float s = 1.f - std::exp( -dt / .06f );
		for( int i = 0; i < n; ++i )
		{
			int before = 0; for( int j = 0; j < n; ++j ) before += ( next[ j ] > .5f ) == ( next[ i ] > .5f ) && ( dice[ j ] < dice[ i ] || ( dice[ j ] == dice[ i ] && j < i ) );   // its place in the row
			const float a = std::min( 1.f, std::max( 0.f, open * lit - before ) ), b = std::min( 1.f, std::max( 0.f, kick * p[ P_HIT ] * dark - before ) );
			if( p[ P_SOUND ] <= 0.f ) keep[ i ] = 1.f;
			else if( next[ i ] > .5f ) keep[ i ] += ( a - keep[ i ] ) * s;
			else if( lvl[ i ] < .01f && ramp[ i ] < .01f ) keep[ i ] = 0.f;   // one on its way out keeps what it had, so a closed piece never flashes when it is let go
			more[ i ] = next[ i ] > .5f ? more[ i ] * ( 1.f - s ) : more[ i ] + ( b - more[ i ] ) * s;
			if( p[ P_HIT ] <= 0.f && more[ i ] < .002f ) more[ i ] = 0.f;
		}
	}
	void Finish( int n ){ for( int i = 0; i < n; ++i ) tgt[ i ] = next[ i ]; }   // the hit came early: nothing is left behind
	// a new hit: choose which pieces are on
	void Pick( int n )
	{
		if( n <= 0 ) return;
		if( p[ P_SOUND ] > 0.f || p[ P_HIT ] > 0.f ) for( int i = 0; i < n; ++i ) dice[ i ] = luck();   // its own dice, so the pattern itself draws the same as always
		const int on = std::max( 1, std::min( n, (int)std::lround( p[ P_AMOUNT ] * n ) ) );
		const int mode = (int)( p[ P_CHASE ] + .5f );
		for( int i = 0; i < n; ++i ){ if( lvl[ i ] < .05f ) shp[ i ] = (float)( (int)( rng() * 5.f ) % 5 ); next[ i ] = wait[ i ] = 0.f; }
		// column order (pieces in the same column go together in the chases)
		std::vector< float > xs; for( auto& s : segs ) if( std::find( xs.begin(), xs.end(), s.cx ) == xs.end() ) xs.push_back( s.cx );
		const int nc = (int)xs.size(), rows = n / std::max( nc, 1 );
		const int onCols = std::max( 1, (int)std::lround( (float)on / std::max( rows, 1 ) ) );
		auto lightCol = [&]( int c ){ for( int i = 0; i < n; ++i ) if( segs[ i ].cx == xs[ ( ( c % nc ) + nc ) % nc ] ) next[ i ] = 1.f; };
		if( mode != 0 ) slot.clear();
		if( mode == 0 )                                     // random pieces
		{
			std::vector< int > idx( n ); for( int i = 0; i < n; ++i ) idx[ i ] = i;
			for( int i = n - 1; i > 0; --i ){ const int j = (int)( rng() * ( i + 1 ) ) % ( i + 1 ); std::swap( idx[ i ], idx[ j ] ); }
			for( int i = 0; i < on; ++i ) next[ idx[ i ] ] = 1.f;
			// every lit piece has a slot; when it goes out, the piece that takes over comes on at the same moment, so there
			// are always equally many on, and each stays on for a whole hit however far they are spread
			std::vector< int > now( on, -1 ); std::vector< char > has( n, 0 );
			for( int k = 0; k < (int)slot.size(); ++k ){ wait[ slot[ k ] ] = (float)std::min( k, on - 1 ) / on; if( k < on && next[ slot[ k ] ] > .5f ){ now[ k ] = slot[ k ]; has[ slot[ k ] ] = 1; } }
			for( int k = 0, j = 0; k < on; ++k ) if( now[ k ] < 0 ){ while( has[ idx[ j ] ] ) ++j; now[ k ] = idx[ j++ ]; wait[ now[ k ] ] = (float)k / on; }
			slot = now;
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
		else for( int i = 0; i < n; ++i ) next[ i ] = ( step & 1 ) || on >= n ? 1.f : ( i % std::max( 1, n / on ) == 0 ? 1.f : 0.f );
		// the other patterns: squares follow each other up the column; whole columns leave a tail; Mirror's right side answers
		// the left; All together runs as a wave from left to right
		if( mode != 0 ) for( int i = 0; i < n; ++i )
		{
			const int c = i / rows, r = i % rows;
			if( mode == 4 ) wait[ i ] = ( c + (float)r / rows ) / nc;
			else if( mode == 2 ) wait[ i ] = ( r + ( c > ( nc - 1 ) / 2 ? .5f : 0.f ) ) / rows;
			else wait[ i ] = rows > 1 ? (float)r / rows : next[ i ] > .5f ? 0.f : .75f;
		}
	}
};

const std::string LPWallChase::FS = std::string( R"(#version 410 core
uniform vec4 Rect[48], Nb[48]; uniform float Lv[48], Sh[48]; uniform int N;
uniform float Feather, Bg;
in vec2 uv; out vec4 fragColor;
// how bright a piece at level l is here; drop = 0 in its middle .. 1 at its edge, so the edges go out first and come in last
float at(vec4 n, int k, int me){ return n[k] > -.5 ? Lv[int(n[k] + .5)] : Lv[me]; }   // the neighbour's level, or our own where there is none
float lit(float l, float drop){ return clamp(l * (1. + Feather) - Feather * drop, 0., 1.); }
void main(){
  float v = 0.;
  for(int i = 0; i < N; i++){
    vec4 r = Rect[i];
    vec2 size = (r.zw - r.xy) * vec2(1440., 216.), pp = (uv - r.xy) * vec2(1440., 216.);
    if(pp.x < 0. || pp.y < 0. || pp.x >= size.x || pp.y >= size.y) continue;
    float m = min(size.x, size.y) * .5, s = Sh[i], L = Lv[i], g = 1., a;
    // the shape, drawn in each square (a column holds three of them); q = -1..1 across the square
    vec2 q = (mod(pp, m * 2.) - m) / m;
    float fw = 1.5 / m;
    if(s < .5){
      // full block: open edges drop away, edges against another piece blend with it
      vec4 e = 1. - smoothstep(0., 1., vec4(pp.x, size.x - pp.x, pp.y, size.y - pp.y) / m);
      float keep = 1.;
      for(int k = 0; k < 4; k++) if(Nb[i][k] > -1.5 && Nb[i][k] < -.5) keep *= 1. - e[k];
      // half way to the neighbour at the shared edge, from both sides; in a corner all four pieces meet
      int kx = pp.x < size.x * .5 ? 0 : 1, ky = pp.y < size.y * .5 ? 2 : 3, up = Nb[i][ky] > -.5 ? int(Nb[i][ky] + .5) : i;
      vec2 t = .5 * min(Feather * 2., 1.) * vec2(e[kx], e[ky]);
      float d = 1. - keep;
      a = mix(mix(lit(L, d), lit(at(Nb[i], kx, i), d), t.x), mix(lit(Lv[up], d), lit(at(Nb[up], kx, up), d), t.x), t.y);
    }
    else if(s < 1.5){ float d = length(q); g = 1. - smoothstep(.9 - fw, .9, d); a = lit(L, min(d / .9, 1.)); }
    else if(s < 2.5){ float d = abs(q.x) + abs(q.y); g = 1. - smoothstep(1. - fw, 1., d); a = lit(L, min(d, 1.)); }
    else if(s < 3.5){ g = smoothstep(.62 - fw, .62, max(abs(q.x), abs(q.y))); a = L; }
    else { g = 1. - smoothstep(.22, .22 + fw, min(abs(q.x), abs(q.y))); a = L; }
    v = max(v, mix(a, a * a * (3. - 2. * a), Feather) * g);
  }
  fragColor = Bg > .5 ? vec4(vec3(v), v) : vec4(vec3(v), 1.);
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPWallChase >, "LPWC", "LP Wall Chase", 2, 1, 1, 0, FF_SOURCE,
	"The LED wall's columns, back wall or squares fade in and out on the beat or kick – a chaser for the 4 + 5 + 4 wall", "Lightpad by Ignition House" );
