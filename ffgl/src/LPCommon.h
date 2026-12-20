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
struct Trigger
{
	Kick kick; long long kicks = 0, hitIdx = 0, offset = 0; float since = 10; bool usingKick = false;
	struct Out { float hit, since, per; };
	Out Update( int mode, float rate, double beats, float bpm, const std::vector< float >& fft, float dt, float sens )
	{
		const bool k = kick.Update( fft, dt, sens );
		const float spb = 60.f / bpm;
		const double bh = beats * rate;                                  // the BPM way
		Out bpmOut{ (float)std::fmod( std::floor( bh ), 100000.0 ), (float)( bh - std::floor( bh ) ) * spb / rate, spb / rate };
		const bool kickAlive = kick.quiet < spb * 4.f;                   // a kick within the last bar
		const bool useKick = mode == 1 || ( mode == 2 && kickAlive );
		if( !useKick ){ usingKick = false; return bpmOut; }
		const int every = rate < .99f ? std::max( 1, (int)std::lround( 1.f / rate ) ) : 1;   // 1/2 bar = every 2nd kick ...
		if( k && ( ++kicks % every ) == 0 ){ ++hitIdx; since = 0; } else since += dt;
		usingKick = true;
		return Out{ (float)( hitIdx % 100000 ), since, kick.interval * every };
	}
};
static const char* const TRIG_NAMES[ 3 ] = { "BPM", "Kick (audio)", "Kick, BPM in breaks" };

// 0..1 fader -> number of columns 1..20 (20 = one per module column on a 1440-wide, 20-slot wall)
inline int Columns( float v ){ int n = 1 + (int)std::floor( v * 19.f + .5f ); return n < 1 ? 1 : n > 20 ? 20 : n; }

struct Rng
{
	uint32_t s = 0x12345678u;
	float operator()(){ s ^= s << 13; s ^= s >> 17; s ^= s << 5; return ( s & 0xFFFFFF ) / float( 0x1000000 ); }
};
}// namespace lp
