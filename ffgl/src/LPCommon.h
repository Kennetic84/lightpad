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
// 0..1 fader -> number of columns 1..20 (20 = one per module column on a 1440-wide, 20-slot wall)
inline int Columns( float v ){ int n = 1 + (int)std::floor( v * 19.f + .5f ); return n < 1 ? 1 : n > 20 ? 20 : n; }

struct Rng
{
	uint32_t s = 0x12345678u;
	float operator()(){ s ^= s << 13; s ^= s >> 17; s ^= s << 5; return ( s & 0xFFFFFF ) / float( 0x1000000 ); }
};
}// namespace lp
