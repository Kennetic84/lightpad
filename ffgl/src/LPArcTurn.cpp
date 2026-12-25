// LP Arc Turn – a wall of a few large light arcs that each turn on a pivot, lit along one edge, like a kinetic
// installation. The picture is made by where the arcs point: they turn to follow the edges of shapes in the clip (so
// they trace outlines), or follow its brightness, or run patterns on the beat (spin, ripple, flip on every hit).
// The arcs turn at motor speed – they ease towards where they should point instead of jumping.
//  • Arcs high (3-48), arc length, arc size, thickness, lit edge (outer / inner / both)
//  • Turn by: clip edges, clip brightness, spin, ripple, flip on hit, follow the lines (each arc takes the angle of the
//    line under it), follow the movement, spin only where there is picture / only on edges. Motion: flowing or in steps.
//  Turn speed. Follow BPM / kick for the beat patterns
//  • Light by: clip brightness, clip edges (only the outlines light, flat areas stay dark) or always on; threshold; colour from the clip or a tint, white core; wall glow; wall detail
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_GRID, P_LEN, P_SIZE, P_THICK, P_EDGE, P_MODE, P_SPEED, P_LIGHT, P_THRESH, P_COLMODE, P_HUE, P_SAT,
	P_CORE, P_GLOW, P_WALL, P_RATE, P_TRIG, P_KSENS, P_LIGHTBY, P_EDGEMIN, P_IMAGE, P_MOTION, P_COUNT, P_FFT = P_COUNT };

class LPArcTurn : public CFFGLPlugin
{
public:
	LPArcTurn()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_GRID, "Arcs high (3-48)", FF_TYPE_STANDARD );
		SetParamInfof( P_LEN, "Arc length", FF_TYPE_STANDARD );
		SetParamInfof( P_SIZE, "Arc size", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Thickness", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_EDGE, "Lit edge", 3, p[ P_EDGE ] );
		SetParamElementInfo( P_EDGE, 0, "Outer", 0.f ); SetParamElementInfo( P_EDGE, 1, "Inner", 1.f ); SetParamElementInfo( P_EDGE, 2, "Both", 2.f );
		SetOptionParamInfo( P_MODE, "Turn by", 9, p[ P_MODE ] );
		const char* md[] = { "Clip edges (outlines)", "Clip brightness", "Spin", "Ripple", "Flip on hit",
			"Follow lines (angle)", "Follow movement", "Spin where picture", "Spin on edges" };
		for( int i = 0; i < 9; ++i ) SetParamElementInfo( P_MODE, i, md[ i ], (float)i );
		SetParamInfof( P_SPEED, "Turn speed", FF_TYPE_STANDARD );
		SetParamInfof( P_LIGHT, "Light from clip (always - clip)", FF_TYPE_STANDARD );
		SetParamInfof( P_THRESH, "Threshold", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLMODE, "Colour", 2, p[ P_COLMODE ] );
		SetParamElementInfo( P_COLMODE, 0, "From the clip", 0.f ); SetParamElementInfo( P_COLMODE, 1, "Tint", 1.f );
		SetParamInfof( P_HUE, "Tint hue", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetParamInfof( P_CORE, "White core", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Wall glow", FF_TYPE_STANDARD );
		SetParamInfof( P_WALL, "Wall detail", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_RATE, "Beat rate", 5, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat" };
		const float rv[] = { .125f, .25f, .5f, 1.f, 2.f };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_LIGHTBY, "Light by", 3, p[ P_LIGHTBY ] );
		SetParamElementInfo( P_LIGHTBY, 0, "Clip brightness", 0.f ); SetParamElementInfo( P_LIGHTBY, 1, "Clip edges (outlines only)", 1.f ); SetParamElementInfo( P_LIGHTBY, 2, "Always on", 2.f );
		SetParamInfof( P_EDGEMIN, "Edge threshold", FF_TYPE_STANDARD );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_MOTION, "Motion", 2, p[ P_MOTION ] );
		SetParamElementInfo( P_MOTION, 0, "Flowing", 0.f ); SetParamElementInfo( P_MOTION, 1, "Steps on hit", 1.f );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !downSh.Compile( lp::VS, DOWN_FS.c_str() ) || !stSh.Compile( lp::VS, STATE_FS.c_str() ) || !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() )
		{ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override
	{
		sh.FreeGLResources(); stSh.FreeGLResources(); downSh.FreeGLResources(); quad.Release();
		for( auto& s : small ) s.Release(); for( auto& s : state ) s.Release();
		return FF_SUCCESS;
	}
	// the host also sets a default on the audio (FFT) parameter when it creates the effect: accept it, or it gets dropped
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		const float dt = std::min( clock.Tick(), .1f );
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ] );
		const float asp = currentViewport.height > 0 ? (float)currentViewport.width / currentViewport.height : 1.f;
		const float rows = std::floor( 3.f + p[ P_GRID ] * p[ P_GRID ] * 45.f );
		const float cols = std::floor( rows * asp + .5f );
		// 1. a small soft copy of the clip (brightness and edges are read from it)
		const GLsizei sw = (GLsizei)( cols * 8.f ), shh = (GLsizei)( rows * 8.f );
		sc = 1 - sc; bool still = false;                             // the other one is the last frame (for movement)
		for( auto& s : small ) if( s.Ensure( sw, shh, GL_RGBA8 ) ) still = true;
		{
			ScopedFBOBinding fb( small[ sc ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			glViewport( 0, 0, sw, shh );
			ScopedShaderBinding sb( downSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle );
			downSh.Set( "InputTexture", 0 ); downSh.Set( "MaxUV", maxUV.s, maxUV.t ); downSh.Set( "Step", 1.f / sw, 1.f / shh );
			quad.Draw();
		}
		// 2. every arc's state, one pixel each: where it points (as a direction, so turning never jumps) and how lit it is
		bool fresh = false;
		for( auto& s : state ) if( s.Ensure( (GLsizei)cols, (GLsizei)rows, GL_RGBA16F ) ){ s.Clear(); fresh = true; }
		{
			ScopedFBOBinding fb( state[ 1 - cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			glViewport( 0, 0, (GLsizei)cols, (GLsizei)rows );
			ScopedShaderBinding sb( stSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, small[ sc ].Tex() ); tu.Bind( 1, state[ cur ].Tex() ); tu.Bind( 2, small[ still ? sc : 1 - sc ].Tex() );
			stSh.Set( "Small", 0 ); stSh.Set( "State", 1 ); stSh.Set( "Before", 2 );
			stSh.Set( "Grid", cols, rows ); stSh.Set( "Mode", p[ P_MODE ] );
			stSh.Set( "Ease", fresh ? 1.f : 1.f - std::exp( -dt * ( .6f + p[ P_SPEED ] * p[ P_SPEED ] * 14.f ) ) );
			stSh.Set( "LightEase", fresh ? 1.f : 1.f - std::exp( -dt * 12.f ) );
			// flowing, or a quick quarter turn on each hit and still in between
			const bool steps = p[ P_MOTION ] > .5f; const float since = std::max( 0.f, t.since );
			const float at = std::fmod( t.hit, 4096.f ) - std::exp( -since * 9.f );
			stSh.Set( "Beats", steps ? at : (float)std::fmod( beats * rate, 4096.0 ) );
			stSh.Set( "Spin", ( steps ? std::exp( -std::max( 0.f, since - dt ) * 9.f ) - std::exp( -since * 9.f ) : dt * b / 60.f * rate ) * 1.5707963f * ( .5f + p[ P_SPEED ] * 5.f ) ); stSh.Set( "Hit", t.hit );
			stSh.Set( "Light", p[ P_LIGHT ] ); stSh.Set( "Thresh", p[ P_THRESH ] ); stSh.Set( "LightBy", p[ P_LIGHTBY ] ); stSh.Set( "EdgeMin", .01f + p[ P_EDGEMIN ] * .3f );
			quad.Draw();
			cur = 1 - cur;
		}
		// 3. draw the wall
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, small[ sc ].Tex() ); tu.Bind( 1, state[ cur ].Tex() ); tu.Bind( 2, in.Handle );
		sh.Set( "Small", 0 ); sh.Set( "State", 1 ); sh.Set( "InputTexture", 2 ); sh.Set( "MaxUV", maxUV.s, maxUV.t ); sh.Set( "Image", p[ P_IMAGE ] );
		sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height ); sh.Set( "Grid", cols, rows );
		sh.Set( "Len", .11f + p[ P_LEN ] * .39f ); sh.Set( "Rad", .28f + p[ P_SIZE ] * .4f );
		sh.Set( "Thick", .02f + p[ P_THICK ] * p[ P_THICK ] * .16f ); sh.Set( "Edge", p[ P_EDGE ] );
		sh.Set( "ColMode", p[ P_COLMODE ] ); sh.Set( "Hue", p[ P_HUE ] ); sh.Set( "Sat", p[ P_SAT ] ); sh.Set( "Core", p[ P_CORE ] );
		sh.Set( "Glow", p[ P_GLOW ] ); sh.Set( "Wall", p[ P_WALL ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .5f, .45f, .55f, .4f, 0.f, 0.f, .45f, 1.f, .15f, 1.f, .62f, .8f, .6f, .6f, .5f, .25f, 0.f, .5f, 1.f, .25f, 0.f, 0.f };
	lp::Target small[ 2 ], state[ 2 ]; int cur = 0, sc = 0;
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig; lp::Clock clock; lp::Beat beat;
	FFGLShader sh, stSh, downSh; FFGLScreenQuad quad;
	static const std::string FS, STATE_FS, DOWN_FS;
};

const std::string LPArcTurn::DOWN_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Step;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){
  vec3 c = vec3(0.);
  for(int y = -2; y <= 2; y++) for(int x = -2; x <= 2; x++) c += unpremul(texture(InputTexture, clamp(uv + vec2(x, y) * Step * .6, 0., 1.) * MaxUV));
  fragColor = vec4(c / 25., 1.);
}
)";

const std::string LPArcTurn::STATE_FS = std::string( R"(#version 410 core
uniform sampler2D Small, State, Before; uniform vec2 Grid;
uniform float Spin, Mode, Ease, LightEase, Beats, Hit, Light, Thresh, LightBy, EdgeMin;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
const float PI = 3.14159265;
float lum(vec2 p){ return luma(texture(Small, clamp(p, 0., 1.)).rgb); }
float h1(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 cell = floor(uv * Grid), c = (cell + .5) / Grid;
  vec2 e = max(1. / Grid * .45, vec2(.025));                       // look far enough to find edges, also with many small arcs
  float l = lum(c);
  vec2 g = vec2(lum(c + vec2(e.x, 0.)) - lum(c - vec2(e.x, 0.)), lum(c + vec2(0., e.y)) - lum(c - vec2(0., e.y)));
  // the lines around the arc: how the picture changes in a neighbourhood a little bigger than the arc (structure tensor),
  // so the middle of a thin line counts too – and how it has moved since the last frame
  float edge = length(g); vec3 J = vec3(0.); vec2 M = vec2(0.);
  if(Mode > 4.5){
    vec2 st1 = .25 / Grid; float sum = 0.;
    for(int y = -3; y <= 3; y++) for(int x = -3; x <= 3; x++){
      vec2 o = vec2(x, y); float w = exp(-dot(o, o) * .16); vec2 at = c + o * st1;
      vec2 k = vec2(lum(at + vec2(st1.x, 0.)) - lum(at - vec2(st1.x, 0.)), lum(at + vec2(0., st1.y)) - lum(at - vec2(0., st1.y)));
      float dt = lum(at) - luma(texture(Before, clamp(at, 0., 1.)).rgb);
      J += w * vec3(k.x * k.x, k.y * k.y, k.x * k.y); M += w * k * dt; sum += w;
    }
    J /= sum; M /= sum; edge = max(edge, sqrt(J.x + J.y) * 1.6);
  }
  float target;
  if(Mode < .5) target = atan(g.y, g.x) + PI;                       // face the dark side of an edge: arcs trace the outlines
  else if(Mode < 1.5) target = l * PI * 2.;                          // brightness turns them
  else if(Mode < 2.5) target = Beats * PI * .5 + (cell.x + cell.y) * .35;   // spin
  else if(Mode < 3.5) target = length(cell - Grid * .5 + .5) * .9 - Beats * PI * .5;   // ripple from the centre
  else if(Mode > 4.5) target = 0.;
  else target = floor(Hit) * PI * .5 + floor(h1(cell + floor(Hit)) * 2.) * PI;   // flip on every hit
  if(Mode < .5 && length(g) < .015) target = atan(c.y - .5, c.x - .5); // flat areas: point outwards, calmly
  vec2 want = vec2(cos(target), sin(target));
  vec4 st = texture(State, uv);
  float ease = Ease;
  vec2 dir = length(st.xy) < .01 ? want : st.xy;
  if(Mode > 4.5 && Mode < 5.5){                                     // lie along the line; where there is none, stay as you are
    float a = .5 * atan(2. * J.z, J.x - J.y + 1e-7), tot = J.x + J.y;
    float sure = length(vec2(J.x - J.y, 2. * J.z)) / (tot + 1e-6);    // 1 = one clear direction, 0 = a blob or noise
    want = vec2(cos(a), sin(a)); if(dot(want, dir) < 0.) want = -want;   // the shortest way round
    ease *= smoothstep(EdgeMin * .5, EdgeMin + .02, edge) * smoothstep(.1, .5, sure);
  } else if(Mode > 5.5 && Mode < 6.5){                              // point the way the picture moves
    float r = 2e-4, det = (J.x + r) * (J.y + r) - J.z * J.z;
    vec2 v = -vec2((J.y + r) * M.x - J.z * M.y, (J.x + r) * M.y - J.z * M.x) / max(det, 1e-9);
    float sp = length(v); want = sp > 1e-4 ? v / sp : dir; ease *= smoothstep(.02, .12, sp);
  } else if(Mode > 6.5){                                            // spin only where there is something underneath
    float on = Mode < 7.5 ? smoothstep(Thresh * .8 + .02, Thresh * .8 + .3, l) : smoothstep(EdgeMin, EdgeMin * 1.6 + .02, edge);
    float a = Spin * on * (mod(cell.x + cell.y, 2.) < .5 ? 1. : -1.); want = mat2(cos(a), sin(a), -sin(a), cos(a)) * dir; ease = 1.;
  }
  dir = normalize(mix(dir, want, ease) + vec2(1e-5, 0.));            // ease towards it – arcs turn at motor speed
  // how lit: by the clip's brightness, only where there is an edge (so flat areas stay dark and the outlines draw), or always
  float src = LightBy < .5 ? smoothstep(Thresh * .8, Thresh * .8 + .25, l)
            : LightBy < 1.5 ? smoothstep(EdgeMin, EdgeMin * 1.6 + .02, edge) * smoothstep(Thresh * .5, Thresh * .5 + .1, max(l, lum(c + normalize(g + 1e-5) * e)))
            : 1.;
  float lit = mix(1., src, Light);
  fragColor = vec4(dir, mix(st.z, lit, LightEase), 1.);
}
)";

const std::string LPArcTurn::FS = std::string( R"(#version 410 core
uniform sampler2D Small, State, InputTexture; uniform vec2 Res, Grid, MaxUV; uniform float Image;
uniform float Len, Rad, Thick, Edge, ColMode, Hue, Sat, Core, Glow, Wall;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
const float PI = 3.14159265;
vec3 hue(float h, float s){ vec3 c = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), c, s); }
void main(){
  vec2 P = uv * Grid;                                                // in arc cells
  vec2 base = floor(P);
  float px = Grid.y / Res.y * 1.2;
  vec3 core = vec3(0.), wash = vec3(0.); float body = 0., rim = 0., pivot = 0., litMax = 0.;
  float hw = Len * PI;                                               // half the arc's angle (about 40-180 degrees in all)
  for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){
    vec2 cell = base + vec2(i, j);
    if(cell.x < 0. || cell.y < 0. || cell.x >= Grid.x || cell.y >= Grid.y) continue;
    vec2 tuv = (cell + .5) / Grid;
    vec4 st = texture(State, tuv);
    vec2 dir = length(st.xy) > .01 ? normalize(st.xy) : vec2(1., 0.);
    float lit = st.z;
    vec2 q = P - (cell + .5);
    // the arc piece: a curved band on a circle of radius Rad around the pivot, centred on the direction it points
    float a = atan(q.y, q.x) - atan(dir.y, dir.x);
    a = mod(a + PI, 2. * PI) - PI;
    float r = length(q);
    float ca = clamp(a, -hw, hw);
    vec2 np = Rad * vec2(cos(ca), sin(ca));
    vec2 qr = vec2(dot(q, dir), dot(q, vec2(-dir.y, dir.x)));         // q in the arc's own frame
    float dist = length(qr - np);
    float inBand = 1. - smoothstep(Thick * .5, Thick * .5 + px, dist);
    // the lit edge: the outer or inner rim of the band
    float side = r - Rad;                                              // + outside, - inside
    float edgeD = Edge < .5 ? abs(side - Thick * .35) : Edge < 1.5 ? abs(side + Thick * .35) : abs(abs(side) - Thick * .35);
    float along = 1. - smoothstep(hw - .02, hw, abs(a));
    float edge = (1. - smoothstep(Thick * .12, Thick * .12 + px, edgeD)) * along;
    vec3 v = texture(Small, tuv).rgb;
    vec3 col = ColMode < .5 ? mix(vec3(1.), v / max(max(v.r, max(v.g, v.b)), .02), Sat) : hue(Hue, Sat);
    core = max(core, edge * lit * mix(col, vec3(1.), Core));
    // glow thrown onto the wall from the lit edge – mostly on the side it faces
    float facing = Edge < .5 ? smoothstep(-.1, .3, side) : Edge < 1.5 ? smoothstep(.1, -.3, side) : 1.;
    wash += col * lit * exp(-dist / .22) * mix(.35, 1., facing) * .32;
    body = max(body, inBand);
    rim = max(rim, (1. - smoothstep(Thick * .5, Thick * .5 + px, dist)) * (1. - smoothstep(Thick * .5 - px * 1.5, Thick * .5, dist)));
    pivot = max(pivot, 1. - smoothstep(.035, .035 + px, length(q)));
    litMax = max(litMax, edge * lit);
  }
  vec3 amb = (ColMode < .5 ? vec3(.55, .6, 1.) : hue(Hue, Sat * .8)) * .06 * Wall;
  vec3 wall = vec3(.008, .008, .014) + amb + wash * Glow;
  // the arc pieces themselves: a little darker than the wall, with a faint lip
  vec3 c = mix(wall, wall * .35 + amb * .25, body * min(Wall * 1.5, 1.));
  c += vec3(.08) * rim * Wall;
  c = mix(c, wall * .4, pivot * Wall);
  c += core * (1. + Glow * .4);
  // Image: the clip itself underneath the arcs, as on the other plugins
  c += unpremul(texture(InputTexture, uv * MaxUV)) * Image * .9;
  c = 1. - exp(-c * 1.4);
  fragColor = vec4(c, 1.);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPArcTurn >, "LPAT", "LP Arc Turn", 2, 1, 1, 0, FF_EFFECT,
	"A few big light arcs on pivots that turn to draw the clip – a kinetic installation", "Lightpad by Ignition House" );
