// Lightpad FFGL plugins – shared helpers (Resolume FFGL 2 SDK)
#pragma once
#ifndef NOMINMAX
#define NOMINMAX   // keep windows.h from turning std::max / std::min into macros
#endif
#include <FFGLSDK.h>
#include <ffglex/FFGLScopedFBOBinding.h>
#include <chrono>
#include <cmath>
#include <cstdint>
#include <algorithm>
#include <vector>
#include <climits>

namespace lp
{
// full-screen quad vertex shader: uv runs 0..1 over the target
static const char VS[] = R"(#version 410 core
layout( location = 0 ) in vec4 vPosition;
layout( location = 1 ) in vec2 vUV;
out vec2 uv;
void main(){ gl_Position = vPosition; uv = vUV; }
)";

// noise + helpers shared by the fragment shaders
static const char GLSL_COMMON[] = R"(
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h11(float x){ return fract(sin(x * 127.1) * 43758.5453); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for(int i = 0; i < 4; i++){ s += a * vnoise(p); p = p * 2.03 + 7.1; a *= .5; } return s; }
float luma(vec3 c){ return dot(c, vec3(.299, .587, .114)); }
vec3 unpremul(vec4 c){ return c.a > 0. ? c.rgb / c.a : vec3(0.); }
)";

// a float texture we render into; (re)made when the size changes
struct Target
{
	ffglex::FFGLFBO fbo;
	bool Ensure( GLsizei w, GLsizei h, GLint fmt )
	{
		if( w < 1 ) w = 1; if( h < 1 ) h = 1;
		if( (GLsizei)fbo.GetWidth() == w && (GLsizei)fbo.GetHeight() == h ) return false;
		fbo.Release();
		fbo.Initialise( w, h, fmt );
		return true;// fresh (contents undefined: caller clears)
	}
	GLuint Tex() const { return fbo.GetTextureInfo().Handle; }
	void Clear()
	{
		ffglex::ScopedFBOBinding b( fbo.GetGLID(), ffglex::ScopedFBOBinding::RB_REVERT );
		glClearColor( 0, 0, 0, 0 ); glClear( GL_COLOR_BUFFER_BIT );
	}
	void Release() { fbo.Release(); }
};

// bind textures to units 0..n-1, and put everything back afterwards (FFGL wants a clean context on return)
struct TexUnits
{
	int n = 0;
	void Bind( int unit, GLuint tex )
	{
		glActiveTexture( GL_TEXTURE0 + unit ); glBindTexture( GL_TEXTURE_2D, tex );
		if( unit + 1 > n ) n = unit + 1;
	}
	~TexUnits()
	{
		for( int i = n - 1; i >= 0; --i ){ glActiveTexture( GL_TEXTURE0 + i ); glBindTexture( GL_TEXTURE_2D, 0 ); }
		glActiveTexture( GL_TEXTURE0 );
	}
};

// seconds since the last frame, from a steady clock (clamped, so a hiccup never makes things jump)
struct Clock
{
	std::chrono::steady_clock::time_point last = std::chrono::steady_clock::now();
	double t = 0;
	float Tick()
	{
		auto now = std::chrono::steady_clock::now();
		double dt = std::chrono::duration< double >( now - last ).count(); last = now;
		if( dt > 0.1 ) dt = 0.1; if( dt < 0 ) dt = 0;
		t += dt; return (float)dt;
	}
};

// Resolume's beat clock: barPhase runs 0..1 over each bar. We count the bars ourselves so the beat position keeps
// climbing (beats = bars * 4). If the host doesn't move the phase (no clock sent), we run on at its BPM (or 120).
struct Beat
{
	long long bars = 0; float last = -1.f; double own = 0; float still = 0;
	double Update( float bpm, float barPhase, float dt, float& bpmOut )
	{
		const float B = bpm > 1.f ? bpm : 120.f; bpmOut = B;
		if( barPhase != last )
		{
			if( last >= 0.f && barPhase < last - .5f ) ++bars;      // the bar wrapped round
			last = barPhase; still = 0;
			return own = ( (double)bars + barPhase ) * 4.0;
		}
		still += dt;
		if( still < .25f ) return own;                           // the host may simply not have ticked this frame
		return own += dt * B / 60.0;                             // no clock from the host: free-run
	}
};
// Kick detector on Resolume's audio spectrum (an FFT buffer parameter). It looks only at the lowest bins and listens
// for a sudden jump in energy there (spectral flux) above what has been usual for the last second or so – a kick, not
// a steady bass line. After a hit it waits a moment so one kick can't fire twice.
struct Kick
{
	std::vector< float > prev;
	float mean = 0, dev = 1e-4f, since = 10, interval = .5f, quiet = 100, level = 0;
	bool Update( const std::vector< float >& v, float dt, float sens )
	{
		const int n = (int)v.size(); if( n < 4 ){ since += dt; quiet += dt; return false; }
		if( (int)prev.size() != n ) prev.assign( n, 0.f );
		const int b = std::max( 6, std::min( n - 1, n * 6 / 100 ) );     // the bass end of the spectrum
		float flux = 0, energy = 0;
		for( int i = 1; i <= b; ++i ){ const float x = v[ i ], d = x - prev[ i ]; if( d > 0 ) flux += d; energy += x; }
		std::copy( v.begin(), v.end(), prev.begin() );
		flux /= b; level = energy / b; since += dt; quiet += dt;
		const float k = 1.3f + ( 1.f - sens ) * 3.f;
		const bool hit = since > .14f && flux > mean + k * dev && flux > 1e-4f;
		const float a = std::min( 1.f, dt * 1.5f );
		mean += ( flux - mean ) * a; dev += ( std::fabs( flux - mean ) - dev ) * a; if( dev < mean * .15f + 1e-5f ) dev = mean * .15f + 1e-5f;   // works whatever scale the host's spectrum has
		if( hit ){ if( since < 2.f ) interval = interval * .7f + since * .3f; since = 0; quiet = 0; }
		return hit;
	}
};

// What drives a beat effect: Resolume's BPM, the kick in the audio, or the kick with the BPM taking over in breaks.
// Gives the effect a hit counter, the seconds since the current hit and the usual seconds between hits.
// Beat patterns: hit only on chosen beats of an 8- or 16-step loop (2 & 4, the ones, 3-3-2 …) or on your own steps.
// p = position in beats inside the loop, len = the loop's length in beats.
static const int PAT_N = 10;
static const char* const PAT_NAMES[ PAT_N ] = { "Every hit", "2 & 4", "1 & 3", "Every beat", "Ones (bar start)",
	"One every 2 bars", "3-3-2", "Last beat of 8", "Fill: last bar", "Custom (steps)" };
static const char* const PSTEP_NAMES[ 3 ] = { "8 beats", "16 beats", "16 x half beat" };
inline bool PatOn( int pat, int i, int sp, int N, unsigned bits )
{
	if( pat == 9 ) return ( bits >> i ) & 1u;
	const double p = (double)i / sp, len = (double)N / sp;
	const bool whole = std::fmod( p, 1.0 ) == 0.0; const int b = (int)p;
	switch( pat )
	{
	case 1: return whole && b % 2 == 1;
	case 2: return whole && b % 2 == 0;
	case 3: return whole;
	case 4: return whole && b % 4 == 0;
	case 5: return whole && b % 8 == 0;
	case 6: return whole && ( b % 8 == 0 || b % 8 == 3 || b % 8 == 6 );
	case 7: return whole && b % 8 == 7;
	case 8: return p >= len - 4.0;
	}
	return true;
}
struct Trigger
{
	Kick kick; long long kicks = 0, hitIdx = 0, offset = 0; float since = 10; bool usingKick = false;
	struct Out { float hit, since, per; };
	// pat 0 = every hit (Rate decides); else hits only on the pattern's steps. psteps: 0 = 8 beats, 1 = 16 beats, 2 = 16 half beats
	Out Update( int mode, float rate, double beats, float bpm, const std::vector< float >& fft, float dt, float sens,
		int pat = 0, int psteps = 0, unsigned bits = 0 )
	{
		const bool k = kick.Update( fft, dt, sens );
		const float spb = 60.f / bpm;
		const int sp = psteps == 2 ? 2 : 1, N = psteps == 0 ? 8 : 16;
		const bool kickAlive = kick.quiet < spb * 4.f;                   // a kick within the last bar
		const bool useKick = mode == 1 || ( mode == 2 && kickAlive );
		if( !useKick )
		{
			usingKick = false;
			if( pat <= 0 )
			{
				const double bh = beats * rate;                          // the BPM way
				return Out{ (float)std::fmod( std::floor( bh ), 100000.0 ), (float)( bh - std::floor( bh ) ) * spb / rate, spb / rate };
			}
			const long long s = (long long)std::floor( beats * sp + 1e-6 );
			const auto on = [&]( long long st ){ return PatOn( pat, (int)( ( ( st % N ) + N ) % N ), sp, N, bits ); };
			long long last = LLONG_MIN, next = LLONG_MIN;
			for( int j = 0; j < N; ++j ) if( on( s - j ) ){ last = s - j; break; }
			if( last == LLONG_MIN ) return Out{ 0.f, 1000.f, spb };       // nothing ticked: stay dark
			for( int j = 1; j <= N; ++j ) if( on( last + j ) ){ next = last + j; break; }
			const float stepT = spb / sp;
			return Out{ (float)( ( ( last % 100000 ) + 100000 ) % 100000 ), (float)( beats * sp - (double)last ) * stepT,
				( next == LLONG_MIN ? N : (float)( next - last ) ) * stepT };
		}
		usingKick = true;
		if( pat <= 0 )
		{
			const int every = rate < .99f ? std::max( 1, (int)std::lround( 1.f / rate ) ) : 1;   // 1/2 bar = every 2nd kick ...
			if( k && ( ++kicks % every ) == 0 ){ ++hitIdx; since = 0; } else since += dt;
			return Out{ (float)( hitIdx % 100000 ), since, kick.interval * every };
		}
		// kicks count through the pattern; after a break the next kick is step 1 again
		if( kick.quiet > spb * 8.f && !k ) kicks = 0;
		if( k ){ const int i = (int)( kicks % N ) * sp % N; ++kicks; if( PatOn( pat, i, sp, N, bits ) ){ ++hitIdx; since = 0; } else since += dt; }
		else since += dt;
		return Out{ (float)( hitIdx % 100000 ), since, kick.interval };
	}
};
// Registers the pattern parameters (call in a plugin's constructor): base = Pattern, base+1 = Steps, base+2.. = Step 1-16
#define LP_PATTERN_PARAMS( base, vals ) \
	SetOptionParamInfo( base, "Beat pattern", lp::PAT_N, vals[ base ] ); \
	for( int i_ = 0; i_ < lp::PAT_N; ++i_ ) SetParamElementInfo( base, i_, lp::PAT_NAMES[ i_ ], (float)i_ ); \
	SetOptionParamInfo( base + 1, "Beat pattern length", 3, vals[ base + 1 ] ); \
	for( int i_ = 0; i_ < 3; ++i_ ) SetParamElementInfo( base + 1, i_, lp::PSTEP_NAMES[ i_ ], (float)i_ ); \
	for( int i_ = 0; i_ < 16; ++i_ ){ static const char* const nm_[ 16 ] = { "Step 1", "Step 2", "Step 3", "Step 4", "Step 5", "Step 6", "Step 7", "Step 8", \
		"Step 9", "Step 10", "Step 11", "Step 12", "Step 13", "Step 14", "Step 15", "Step 16" }; SetParamInfof( base + 2 + i_, nm_[ i_ ], FF_TYPE_BOOLEAN ); }
inline unsigned PatBits( const float* v ){ unsigned b = 0; for( int i = 0; i < 16; ++i ) if( v[ i ] > .5f ) b |= 1u << i; return b; }
static const char* const TRIG_NAMES[ 3 ] = { "BPM", "Kick (audio)", "Kick, BPM in breaks" };

// 0..1 fader -> number of columns 1..20 (20 = one per module column on a 1440-wide, 20-slot wall)
// Wall layout: even columns, or a wall of 13 module columns on a 20-column wide picture (1440 px, 72 px a module):
// 4 a side with a module's gap between them, half a module's gap, and 5 close together in the middle.
#define LP_WALL_PARAM( idx, vals ) \
	SetOptionParamInfo( idx, "Wall layout", 2, vals[ idx ] ); \
	SetParamElementInfo( idx, 0, "Even columns", 0.f ); SetParamElementInfo( idx, 1, "4 + 5 + 4 modules", 1.f )
static const int WALL_N = 13;
static const char GLSL_WALL[] = R"(
uniform float Wall;
float wallX(float i){ return i < 3.5 ? .025 + .1 * i : i < 8.5 ? .4 + .05 * (i - 4.) : .675 + .1 * (i - 9.); }   // a module's centre
float wallNear(float x){ float b = 0., d = 9.; for(int k = 0; k < 13; k++){ float e = abs(x - wallX(float(k))); if(e < d){ d = e; b = float(k); } } return b; }
float wallAt(float x){ float c = wallNear(x); return abs(x - wallX(c)) <= .025 ? c : -1.; }                      // -1 = a gap
)";
inline int Columns( float v ){ int n = 1 + (int)std::floor( v * 19.f + .5f ); return n < 1 ? 1 : n > 20 ? 20 : n; }

// Resolume's audio spectrum turned into any number of bands from bass to treble, each 0..1 whatever scale the host uses:
// every band is measured against its own loudest moment lately, so the treble moves as much as the bass.
struct Bands
{
	std::vector< float > v, top; float all = 0, peak = 0, loud = 0;   // loud: 0 = silence, 1 = as loud as it has been the last minutes
	// n bands; rise and fall = seconds to follow the music up and down
	void Update( const std::vector< float >& fft, int n, float dt, float rise, float fall )
	{
		if( (int)v.size() != n ){ v.assign( n, 0.f ); top.assign( n, 0.f ); }
		const int N = (int)fft.size(); if( N < 8 || n < 1 ){ loud *= std::exp( -dt / .4f ); for( float& x : v ) x *= std::exp( -dt / fall ); return; }
		const float lo = N * .002f, hi = N * .55f, ku = 1.f - std::exp( -dt / rise ), kd = 1.f - std::exp( -dt / fall ), kt = std::exp( -dt / 8.f );
		std::vector< float > raw( n ); float mx = 0;
		for( int i = 0; i < n; ++i )
		{
			const float a = lo * std::pow( hi / lo, (float)i / n ), b = lo * std::pow( hi / lo, (float)( i + 1 ) / n );
			float s = 0; int c = 0;
			for( int k = (int)std::ceil( a ); k <= (int)b && k < N; ++k ){ s += std::fabs( fft[ k ] ); ++c; }
			if( c ) s /= c;
			else { const float m = ( a + b ) * .5f; const int k = std::min( N - 2, (int)m ); s = std::fabs( fft[ k ] ) + ( std::fabs( fft[ k + 1 ] ) - std::fabs( fft[ k ] ) ) * ( m - k ); }
			raw[ i ] = std::isfinite( s ) ? s : 0.f; mx = std::max( mx, raw[ i ] );
		}
		all = std::max( mx, all * kt );
		peak = std::max( { mx, peak * std::exp( -dt / 120.f ), 1e-3f } );      // forgets slowly, so a quiet part stays quiet
		{ const float l = std::pow( std::min( 1.f, mx / peak ), .35f ); loud += ( l - loud ) * ( 1.f - std::exp( -dt / ( l > loud ? .05f : .5f ) ) ); }
		for( int i = 0; i < n; ++i )
		{
			top[ i ] = std::max( raw[ i ], top[ i ] * kt );
			const float ref = std::max( top[ i ], all * .06f ), x = ref > 1e-5f ? std::pow( std::min( 1.f, raw[ i ] / ref ), 1.4f ) : 0.f;   // the curve makes hits stand out
			v[ i ] += ( x - v[ i ] ) * ( x > v[ i ] ? ku : kd );
		}
	}
	float At( float f ) const { const int n = (int)v.size(); if( !n ) return 0.f; const float p = std::min( std::max( f, 0.f ), 1.f ) * ( n - 1 ); const int i = std::min( n - 1, (int)p ), j = std::min( n - 1, i + 1 ); return v[ i ] + ( v[ j ] - v[ i ] ) * ( p - i ); }
};
// hue 0..1 to colour; s = 0 is white
static const char GLSL_HUE[] = R"(
vec3 hue(float h, float s){ vec3 c = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), c, s); }
// from colour a straight over to colour b: only the two of them, never the whole rainbow in between
vec3 twoHues(float a, float b, float s, float t){ vec3 c = mix(hue(a, s), hue(b, s), t); return c / max(max(c.r, max(c.g, c.b)), .2); }
)";
// LP Fire 2's colours: how hot -> which light (use after GLSL_HUE)
static const char GLSL_FIRE[] = R"(
uniform float Mode, Hue, Core;
// how strongly each colour of light builds up with the heat: the weak ones only show where it is hottest
vec3 build(){ return Mode < .5 ? vec3(3.3, .82, .1) : Mode < 1.5 ? vec3(.2, .75, 3.4) : Mode < 2.5 ? vec3(3., .1, .05) : Mode < 3.5 ? vec3(1.7, 1.75, 1.9) : pow(hue(Hue, 1.), vec3(2.)) * 3. + .08; }
vec3 fire(float h){ float e = pow(max(h, 0.), 1.7); return 1. - exp(-e * (build() + Core * Core * 5. * h * h)); }
)";

struct Rng
{
	uint32_t s = 0x12345678u;
	float operator()(){ s ^= s << 13; s ^= s >> 17; s ^= s << 5; return ( s & 0xFFFFFF ) / float( 0x1000000 ); }
};
}// namespace lp
