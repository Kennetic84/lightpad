// LP Wire Room – a perspective grid room (floor, ceiling, side walls and a back wall) drawn over or into the clip,
// with pulses of light that run through the room on every beat or kick. Own build for Lightpad, made from scratch:
//  • depth, grid density, depth spacing, line thickness, glow, depth fade, vanishing point (Centre X/Y)
//  • travel: the room scrolls towards you or away (free speed, or locked to the BPM)
//  • pulses: launched on each hit and run into (or out of) the room; "Reveal" shows only what a pulse lights up
//  • beam: a band of depth that is visible – put an envelope on Beam position in Resolume to sweep it
//  • line glide: every line is a piece of light that slides softly along its own path, all alike or at random
//  • checkerboard cells in colour A/B, colour swap on each hit
//  • blend: room only, added over the clip, the clip mapped onto the walls, or the clip only inside the lines
#include "LPCommon.h"
#include <string>
#include <deque>
using namespace ffglex;

enum : FFUInt32 {
	P_DEPTH, P_GRID, P_SPACING, P_THICK, P_GLOW, P_FOG, P_SPEED, P_SYNC,
	P_PULSE, P_PMODE, P_RATE, P_TRAVEL, P_PDIR, P_PWIDTH,
	P_BEAM, P_BEAMPOS, P_BEAMW,
	P_CHECK, P_HUEA, P_HUEB, P_SAT, P_SWAP,
	P_CX, P_CY, P_BLEND,
	P_LAYOUT, P_BACKL, P_BACKR, P_SIDELEN, P_BACKWALL, P_INF, P_CLIPAMT, P_TRIG, P_KSENS, P_BEAMN,
	P_GLIDE, P_GLEN, P_GSPEED, P_GRANDOM, P_GHIT, P_COUNT, P_FFT = P_COUNT
};
static const int MAXP = 16;

class LPWireRoom : public CFFGLPlugin
{
public:
	LPWireRoom()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_DEPTH, "Room depth", FF_TYPE_STANDARD );
		SetParamInfof( P_GRID, "Grid lines", FF_TYPE_STANDARD );
		SetParamInfof( P_SPACING, "Depth spacing", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Line thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Glow", FF_TYPE_STANDARD );
		SetParamInfof( P_FOG, "Depth fade", FF_TYPE_STANDARD );
		SetParamInfof( P_SPEED, "Travel (back - stop - in)", FF_TYPE_STANDARD );
		SetParamInfof( P_SYNC, "Travel on the beat", FF_TYPE_BOOLEAN );
		SetParamInfof( P_PULSE, "Pulse amount", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_PMODE, "Pulse mode", 3, p[ P_PMODE ] );
		SetParamElementInfo( P_PMODE, 0, "Light up lines", 0.f ); SetParamElementInfo( P_PMODE, 1, "Reveal (only pulses)", 1.f ); SetParamElementInfo( P_PMODE, 2, "Flash cells", 2.f );
		SetOptionParamInfo( P_RATE, "Pulse rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" };
		const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_TRAVEL, "Pulse travel (1-8 hits)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_PDIR, "Pulse direction", 3, p[ P_PDIR ] );
		SetParamElementInfo( P_PDIR, 0, "Into the room", 0.f ); SetParamElementInfo( P_PDIR, 1, "Out of the room", 1.f ); SetParamElementInfo( P_PDIR, 2, "Alternate", 2.f );
		SetParamInfof( P_PWIDTH, "Pulse width", FF_TYPE_STANDARD );
		SetParamInfof( P_BEAM, "Beam reveal", FF_TYPE_BOOLEAN );
		SetParamInfof( P_BEAMPOS, "Beam position", FF_TYPE_STANDARD );
		SetParamInfof( P_BEAMW, "Beam width", FF_TYPE_STANDARD );
		SetParamInfof( P_CHECK, "Checkerboard", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEA, "Colour A", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEB, "Colour B", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetParamInfof( P_SWAP, "Swap colours on hit", FF_TYPE_BOOLEAN );
		SetParamInfof( P_CX, "Centre X", FF_TYPE_STANDARD );
		SetParamInfof( P_CY, "Centre Y", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BLEND, "Blend", 4, p[ P_BLEND ] );
		SetParamElementInfo( P_BLEND, 0, "Room only", 0.f ); SetParamElementInfo( P_BLEND, 1, "Add over clip", 1.f );
		SetParamElementInfo( P_BLEND, 2, "Clip on the walls", 2.f ); SetParamElementInfo( P_BLEND, 3, "Clip in the lines", 3.f );
		SetOptionParamInfo( P_LAYOUT, "Layout", 2, p[ P_LAYOUT ] );
		SetParamElementInfo( P_LAYOUT, 0, "Whole screen", 0.f ); SetParamElementInfo( P_LAYOUT, 1, "Back wall + side columns", 1.f );
		SetParamInfof( P_BACKL, "Back wall: left edge", FF_TYPE_STANDARD );
		SetParamInfof( P_BACKR, "Back wall: right edge", FF_TYPE_STANDARD );
		SetParamInfof( P_SIDELEN, "Side columns: length", FF_TYPE_STANDARD );
		SetParamInfof( P_BACKWALL, "Show the back wall", FF_TYPE_BOOLEAN );
		SetParamInfof( P_INF, "Endless depth", FF_TYPE_BOOLEAN );
		SetParamInfof( P_CLIPAMT, "Clip amount", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BEAMN, "Beam count", 2, p[ P_BEAMN ] );
		SetParamElementInfo( P_BEAMN, 0, "One", 0.f ); SetParamElementInfo( P_BEAMN, 1, "Two", 1.f );
		SetParamInfof( P_GLIDE, "Line glide", FF_TYPE_STANDARD );
		SetParamInfof( P_GLEN, "Glide length", FF_TYPE_STANDARD );
		SetParamInfof( P_GSPEED, "Glide speed", FF_TYPE_STANDARD );
		SetParamInfof( P_GRANDOM, "Glide random (alike - random)", FF_TYPE_STANDARD );
		SetParamInfof( P_GHIT, "Glide push on hit", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	// the host also sets a default on the audio (FFT) parameter when it creates the effect: accept it, or it gets dropped
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		const float dt = clock.Tick(); now += dt;
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ] );
		const float per = t.per > .02f ? t.per : .02f;
		if( (long long)t.hit != lastHit )
		{
			if( lastHit >= 0 ) push = 1.f;
			lastHit = (long long)t.hit; ++launched;
			pulses.push_back( { now - t.since, (float)( launched & 1 ) } );
			while( (int)pulses.size() > MAXP ) pulses.pop_front();
		}
		const float travel = 1.f + p[ P_TRAVEL ] * 7.f;
		while( !pulses.empty() && ( now - pulses.front().t0 ) / ( per * travel ) > 1.15 ) pulses.pop_front();
		float A[ MAXP ] = {}, K[ MAXP ] = {}; int n = 0;
		for( const Pulse& q : pulses ){ const float a = (float)( ( now - q.t0 ) / ( per * travel ) ); if( a < 0.f ) continue; A[ n ] = a; K[ n ] = q.odd; ++n; }
		// travel through the room: free speed, or a whole depth step per beat
		const float sp = ( p[ P_SPEED ] - .5f ) * 2.f; const float spd = std::fabs( sp ) < .04f ? 0.f : sp;
		if( p[ P_SYNC ] > .5f ) scroll = (float)std::fmod( beats * spd, 1000.0 ); else scroll = (float)std::fmod( scroll + dt * spd * 1.5f, 1000.0 );

		// the glide: a steady slide, and a soft shove on every hit that dies away again
		push *= std::exp( -dt / .35f ); shove += ( push - shove ) * ( 1.f - std::exp( -dt / .06f ) );
		glide = std::fmod( glide + dt * ( p[ P_GSPEED ] * p[ P_GSPEED ] * .9 + shove * p[ P_GHIT ] * .8 ), 1024.0 );

		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
		glUniform1fv( sh.FindUniform( "PA" ), MAXP, A );
		glUniform1fv( sh.FindUniform( "PK" ), MAXP, K );
		sh.Set( "NP", n );
		sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Depth", .4f + p[ P_DEPTH ] * p[ P_DEPTH ] * 9.f );
		sh.Set( "Grid", std::floor( 1.f + p[ P_GRID ] * 23.f + .001f ) );   // 0 = just the room's edges, no cross in the middle
		sh.Set( "Spacing", .08f + p[ P_SPACING ] * .9f );
		// 0 = no lines at all, up to .2 they fade in, .2 - .8 looks as it always did, the top fifth gets much thicker
		const float th = p[ P_THICK ], fat = std::max( 0.f, ( th - .8f ) / .2f );
		sh.Set( "Thick", .35f + th * 4.5f + fat * fat * 9.f );
		sh.Set( "LineAmt", std::min( 1.f, std::max( 0.f, th / .2f ) ) );
		sh.Set( "Glow", p[ P_GLOW ] ); sh.Set( "Fog", p[ P_FOG ] ); sh.Set( "Scroll", scroll );
		sh.Set( "Pulse", p[ P_PULSE ] ); sh.Set( "PMode", p[ P_PMODE ] ); sh.Set( "PDir", p[ P_PDIR ] ); sh.Set( "PWidth", .03f + p[ P_PWIDTH ] * .5f );
		sh.Set( "Beam", p[ P_BEAM ] ); sh.Set( "Beam2", p[ P_BEAMN ] ); sh.Set( "BeamPos", p[ P_BEAMPOS ] ); sh.Set( "BeamW", .02f + p[ P_BEAMW ] * .6f );
		sh.Set( "Check", p[ P_CHECK ] );
		const bool sw = p[ P_SWAP ] > .5f && ( lastHit & 1 );
		sh.Set( "HueA", sw ? p[ P_HUEB ] : p[ P_HUEA ] ); sh.Set( "HueB", sw ? p[ P_HUEA ] : p[ P_HUEB ] ); sh.Set( "Sat", p[ P_SAT ] );
		sh.Set( "Centre", p[ P_CX ], p[ P_CY ] ); sh.Set( "Blend", p[ P_BLEND ] );
		const float bl = std::min( p[ P_BACKL ], p[ P_BACKR ] - .02f ), br = std::max( p[ P_BACKR ], bl + .02f );
		sh.Set( "Layout", p[ P_LAYOUT ] ); sh.Set( "BackLR", bl, br );
		sh.Set( "SideLen", .3f + p[ P_SIDELEN ] * p[ P_SIDELEN ] * 8.f ); sh.Set( "BackOn", p[ P_BACKWALL ] ); sh.Set( "Inf", p[ P_INF ] ); sh.Set( "ClipAmt", p[ P_CLIPAMT ] );
		sh.Set( "GAmt", p[ P_GLIDE ] ); sh.Set( "GLen", .08f + p[ P_GLEN ] * p[ P_GLEN ] * 1.6f ); sh.Set( "GPhase", (float)glide ); sh.Set( "GRnd", p[ P_GRANDOM ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	struct Pulse { double t0; float odd; };
	float p[ P_COUNT ] = { .45f, .35f, .3f, .2f, .25f, .5f, .5f, 0.f,  .8f, 0.f, .25f, .3f, 0.f, .25f,  0.f, .5f, .25f,
		0.f, .38f, .8f, .8f, 0.f,  .5f, .5f, 0.f,  0.f, .35f, .65f, .35f, 1.f, 0.f, 1.f,  0.f, .5f,  0.f,  0.f, .5f, .4f, .7f, .3f };
	std::deque< Pulse > pulses; double now = 0; float scroll = 0; long long lastHit = -1, launched = 0;
	double glide = 0; float push = 0, shove = 0;
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig;
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPWireRoom::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Res, Centre;
uniform float PA[16], PK[16]; uniform int NP;
uniform vec2 BackLR; uniform float Layout, SideLen, BackOn, Inf, ClipAmt;
uniform float Depth, Grid, Spacing, Thick, LineAmt, Glow, Fog, Scroll, Pulse, PMode, PDir, PWidth, Beam, Beam2, BeamPos, BeamW, Check, HueA, HueB, Sat, Blend;
uniform float GAmt, GLen, GPhase, GRnd;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
vec3 hue(float h, float s){ vec3 c = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), c, s); }
// anti-aliased line on a coordinate: lines at whole numbers, about Thick pixels wide
float lineOf(float u, float T){ float w = fwidth(u); float d = abs(fract(u + .5) - .5) / max(w, 1e-5); float l = 1. - smoothstep(T * .5, T * .5 + 1., d);
  return l * (1. - smoothstep(.25, .6, w)); }                     // fade lines out where they get denser than the pixels
float gridLine(float u){ return lineOf(u, Thick); }
float glowLine(float u){ float w = fwidth(u); float d = abs(fract(u + .5) - .5) / max(w, 1e-5); return exp(-d / (3. + Thick * 3.)) * (1. - smoothstep(.15, .5, w)); }
float gh(float n){ return fract(sin(n * 12.9898) * 43758.5453); }
// alike: every other line half a turn later, so the room never goes dark
// line glide: which part of a line is lit. u = 0..1 along the line, id = which line. x = lit, y = the bright front end
vec2 glideOn(float u, float id){
  float ph = GPhase * (1. + GRnd * (gh(id) - .5) * 1.3) + GRnd * gh(id + 17.3) + (1. - GRnd) * .5 * mod(id, 2.), n = floor(ph), x = ph - n;
  if(gh(id * 1.7 + n * 7.1) < GRnd * .5) u = 1. - u;               // at random, up to half of them run the other way
  float len = GLen * (1. - GRnd * .75 * gh(id * 2.3 + n * 3.7)), soft = min(.35, len * .8);
  float head = x * (1. + len + soft + .04) - .02;                   // starts and ends outside the line, so it never pops
  float on = smoothstep(head - len - soft, head - len * .5, u) * (1. - smoothstep(head - .012, head + .012, u));
  float d = (head - u) / .07;
  return vec2(mix(1., on, GAmt), on * exp(-max(d, 0.)) * GAmt);
}
void main(){
  float asp0 = Res.x / max(Res.y, 1.);
  // layout: the whole screen is the room, or the room sits on the back wall and the side columns carry its walls
  bool sides = Layout > .5;
  float bw0 = BackLR.y - BackLR.x;
  vec2 luv = sides ? vec2((uv.x - BackLR.x) / bw0, uv.y) : uv;
  float asp = sides ? asp0 * bw0 : asp0;
  int region = !sides ? 0 : uv.x < BackLR.x ? 1 : uv.x > BackLR.y ? 2 : 0;
  vec2 P = (luv - .5) * 2.; P.x *= asp;
  vec2 V = (Centre - .5) * 2. * vec2(asp, 1.) * .8;               // vanishing point
  vec2 q = P - V;
  vec2 W = vec2(q.x > 0. ? asp - V.x : asp + V.x, q.y > 0. ? 1. - V.y : 1. + V.y);   // the near frame is the screen edge
  vec2 r = abs(q) / W;
  float s = max(max(r.x, r.y), 1e-4);                             // how big the room's cross-section is here (1 = screen edge)
  float D = Inf > .5 ? 400. : Depth;                              // endless: the room runs into the vanishing point
  float back = 1. / (1. + D);
  bool onBack = s < back;
  float zr = onBack ? D : 1. / s - 1.;                            // depth into the room: 0 at the screen edge
  // side columns: flat walls along the room, from the audience (outer edge, -SideLen) to the back wall (0)
  float zs = uv.x < BackLR.x ? -(BackLR.x - uv.x) / max(BackLR.x, 1e-3) * SideLen : -(uv.x - BackLR.y) / max(1. - BackLR.y, 1e-3) * SideLen;
  float z = region == 0 ? zr : zs;
  // across the surface, -1..1
  float across = onBack ? 0. : (r.x > r.y ? q.y / (s * W.y) : q.x / (s * W.x));
  vec2 bw = q / (back * W);                                         // back wall, -1..1
  // lines
  float uDepth = (z + Scroll) / Spacing;
  float uAcross = region == 0 ? (across * .5 + .5) * Grid : uv.y * Grid;
  // every line value is worked out for every pixel (derivatives must not sit inside a branch), then the right one is
  // picked. The across-lines are measured on walls and floor/ceiling separately – one shared coordinate would jump at
  // the room's corners and draw a false diagonal
  vec2 g = (bw * .5 + .5) * Grid;
  float aW = (q.y / (s * W.y) * .5 + .5) * Grid, aF = (q.x / (s * W.x) * .5 + .5) * Grid, aS = uv.y * Grid;
  float lGx = gridLine(g.x), lGy = gridLine(g.y), gGx = glowLine(g.x), gGy = glowLine(g.y);
  float lDepth = gridLine(uDepth), gDepth = glowLine(uDepth);
  float thin = Thick * mix(1., min(.25 + s, 1.), smoothstep(0., .5, Fog));
  float lW = lineOf(aW, thin), lF = lineOf(aF, thin), gW = glowLine(aW), gF = glowLine(aF), lS = gridLine(aS), gS = glowLine(aS);
  bool wall = r.x > r.y;
  // the lines that run into the room follow the depth lines: with Depth fade they get thinner and darker on the way in,
  // and are gone where the depth lines get too dense to see
  float inw = 1. - smoothstep(.12, .5, fwidth(uDepth));
  float far = mix(1., inw * smoothstep(.0, .55, s), smoothstep(0., .5, Fog));
  lW *= far; lF *= far; gW *= far * far; gF *= far * far;
  float tip = 0.;                                                   // light at the front end of a gliding line
  if(GAmt > 0.){
    float into = clamp((1. - s) / max(1. - back, 1e-3), 0., 1.), ring = floor(uDepth + .5), side = wall ? (q.x > 0. ? 100. : 200.) : (q.y > 0. ? 300. : 400.);
    vec2 a1, a2;                                                    // a1: lines across the room, a2: lines into the room
    if(region != 0){ a1 = glideOn(uv.y, ring + 500. * float(region)); a2 = glideOn((zs + SideLen) / SideLen, floor(aS + .5) + 37. * float(region)); lDepth *= a1.x; gDepth *= a1.x; lS *= a2.x; gS *= a2.x; tip = max(lDepth * a1.y, lS * a2.y); }
    else if(onBack){ a1 = glideOn(bw.y * .5 + .5, floor(g.x + .5) + 610.); a2 = glideOn(bw.x * .5 + .5, floor(g.y + .5) + 710.); lGx *= a1.x; gGx *= a1.x; lGy *= a2.x; gGy *= a2.x; tip = max(lGx * a1.y, lGy * a2.y); }
    else { a1 = glideOn(across * .5 + .5, ring + side); a2 = glideOn(into, floor((wall ? aW : aF) + .5) + side * 1.37); lDepth *= a1.x; gDepth *= a1.x; lW *= a2.x; gW *= a2.x; lF *= a2.x; gF *= a2.x; tip = max(lDepth * a1.y, (wall ? lW : lF) * a2.y); }
  }
  float lBack = max(lGx, lGy), gBack = max(gGx, gGy);
  float showBack = BackOn > .5 && Inf < .5 ? 1. : 0.;
  float line = region != 0 ? max(lDepth, lS) : onBack ? lBack * showBack : max(lDepth, wall ? lW : lF);
  float glow = region != 0 ? max(gDepth, gS) : onBack ? gBack * showBack : max(gDepth, wall ? gW : gF);
  if(region == 0 && onBack) tip *= showBack;
  line *= LineAmt; glow *= LineAmt; tip *= LineAmt;                                 // thickness 0: lines and their glow are gone
  // checkerboard cells
  float cell = onBack && region == 0 ? showBack * mod(floor((bw.x * .5 + .5) * Grid) + floor((bw.y * .5 + .5) * Grid), 2.) : mod(floor(uDepth) + floor(uAcross), 2.);
  // pulses: bands of light that run through the depth of the room
  // 0..1 through the whole room (side columns first, then into the screen) – for pulses, beam and fade
  float znR = Inf > .5 ? zr / (zr + 2.5) : zr / D;
  float f = sides ? SideLen / (SideLen + (Inf > .5 ? 2.5 : D)) : 0.;
  float zn = region != 0 ? (zs + SideLen) / SideLen * f : f + (1. - f) * znR, pl = 0.;
  for(int i = 0; i < NP; i++){
    float a = PA[i]; bool outw = PDir > .5 && (PDir < 1.5 || PK[i] > .5);
    float zp = (outw ? 1. - a : a) * 1.1 - .05;
    float d = (zn - zp) / PWidth;
    pl = max(pl, exp(-d * d) * (1. - smoothstep(.85, 1.15, a)));
  }
  float vis = 1.;
  if(PMode > .5 && PMode < 1.5) vis = pl;                          // reveal: only what a pulse lights
  if(Beam > .5){ float d = (zn - BeamPos) / BeamW, on = exp(-d * d * 2.);
    // two: the other one runs half a room behind, and starts and ends outside the room so it never pops in
    if(Beam2 > .5){ float e = (zn - mix(-BeamW * 1.6, 1. + BeamW * 1.6, fract(BeamPos + .5))) / BeamW; on = max(on, exp(-e * e * 2.)); }
    vis *= on; }
  float fog = mix(1., exp(-zn * 2.6), Fog);
  vec3 cA = hue(HueA, Sat), cB = hue(HueB, Sat);
  float boost = 1. + Pulse * pl * 2.5 * (PMode < .5 ? 1. : .4);
  vec3 lineCol = cA * (line + glow * Glow * .8) * boost + mix(cB, vec3(1.), .5) * tip * .9;
  vec3 cellCol = (cell > .5 ? cA : cB) * Check * .55;
  if(PMode > 1.5) cellCol += (cell > .5 ? cB : cA) * pl * Pulse * .9;   // flash cells
  vec3 room = (lineCol + cellCol) * fog * vis;
  float roomA = clamp(max(line + glow * Glow * .6, Check * .9 + (PMode > 1.5 ? pl * Pulse : 0.)) * fog * vis, 0., 1.);
  vec4 cin = texture(InputTexture, uv * MaxUV); vec3 clip = unpremul(cin) * ClipAmt;   // Clip amount fades the clip in every blend
  vec3 outc; float outa = 1.;
  if(Blend < .5) outc = room;                                      // room only
  else if(Blend < 1.5){ outc = clip + room; outa = max(cin.a, roomA); }   // added over the clip
  else if(Blend < 2.5){                                            // the clip mapped onto the walls, tiling into the depth
    vec2 tuv = region != 0 ? vec2(fract(uDepth / max(Grid * .25, 1.)), uv.y) : onBack ? bw * .5 + .5 : vec2(across * .5 + .5, fract(uDepth / max(Grid * .25, 1.)));
    vec3 tc = unpremul(texture(InputTexture, clamp(tuv, 0., 1.) * MaxUV)) * ClipAmt;
    outc = tc * fog * mix(1., vis, .85) * (.6 + .4 * boost) + lineCol * fog * vis * .6;
  } else { outc = clip * clamp((line + glow * Glow) * boost, 0., 1.6) * fog * vis; outa = cin.a; }   // the clip only inside the lines
  outc = min(outc, vec3(1.));
  fragColor = vec4(outc * outa, outa);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPWireRoom >, "LPWR", "LP Wire Room", 2, 1, 1, 0, FF_EFFECT,
	"Perspective grid room with beat pulses running through the lines", "Lightpad by Ignition House" );
