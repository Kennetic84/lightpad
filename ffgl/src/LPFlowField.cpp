// LP Flow Field – a source in the TouchDesigner / Mutek spirit: up to 65 000 particles stream through a slowly changing
// noise field and leave thin glowing trails, mostly black and white. On the beat or the kick they burst out, gather in,
// swirl or scatter.
//  • Particles (amount), Speed, Field size, Field change (how fast the field itself moves), Curl (smooth – wild)
//  • Point size, Trails (short – long), Brightness, Colour (white, or a hue) and Saturation
//  • On hit: burst, gather, swirl, scatter or nothing; Hit amount, Hit decay, Rate, Follow (BPM / kick), Kick sensitivity
//  • Centre X / Y for burst, gather and swirl
// The particles live in a 256 x 256 float texture (x, y, life, seed); one pass moves them, then they are drawn as points
// into a trail buffer that fades a little every frame.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 {
	P_AMOUNT, P_SPEED, P_SCALE, P_EVOLVE, P_CURL, P_SIZE, P_TRAILS, P_BRIGHT, P_COLOUR, P_SAT,
	P_HIT, P_HITAMT, P_DECAY, P_RATE, P_CX, P_CY, P_BG, P_TRIG, P_KSENS, P_MOTION, P_FLOW, P_COUNT, P_FFT = P_COUNT
};
static const int SIDE = 256;

class LPFlowField : public CFFGLPlugin
{
public:
	LPFlowField()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetParamInfof( P_AMOUNT, "Particles", FF_TYPE_STANDARD );
		SetParamInfof( P_SPEED, "Speed", FF_TYPE_STANDARD );
		SetParamInfof( P_SCALE, "Field size", FF_TYPE_STANDARD );
		SetParamInfof( P_EVOLVE, "Field change", FF_TYPE_STANDARD );
		SetParamInfof( P_CURL, "Curl (smooth - wild)", FF_TYPE_STANDARD );
		SetParamInfof( P_SIZE, "Point size", FF_TYPE_STANDARD );
		SetParamInfof( P_TRAILS, "Trails (short - long)", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetParamInfof( P_COLOUR, "Colour (hue)", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_HIT, "On hit", 5, p[ P_HIT ] );
		const char* hits[] = { "Burst out", "Gather in", "Swirl", "Scatter", "Nothing" };
		for( int i = 0; i < 5; ++i ) SetParamElementInfo( P_HIT, i, hits[ i ], (float)i );
		SetParamInfof( P_HITAMT, "Hit amount", FF_TYPE_STANDARD );
		SetParamInfof( P_DECAY, "Hit decay", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat", "2 bars" };
		const float rv[] = { .25f, .5f, 1.f, 2.f, 4.f, .125f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_CX, "Centre X", FF_TYPE_STANDARD );
		SetParamInfof( P_CY, "Centre Y", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_MOTION, "Motion", 2, p[ P_MOTION ] );
		SetParamElementInfo( P_MOTION, 0, "Flowing", 0.f ); SetParamElementInfo( P_MOTION, 1, "Steps on hit", 1.f );
		SetParamInfof( P_FLOW, "Smooth hits", FF_TYPE_STANDARD );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !simSh.Compile( lp::VS, SIM_FS.c_str() ) || !fadeSh.Compile( lp::VS, FADE_FS.c_str() ) ||
			!ptSh.Compile( PT_VS.c_str(), PT_FS.c_str() ) || !outSh.Compile( lp::VS, OUT_FS.c_str() ) || !quad.Initialise() )
		{ DeInitGL(); return FF_FAIL; }
		glGenVertexArrays( 1, &vao );
		fresh = true;
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override
	{
		simSh.FreeGLResources(); fadeSh.FreeGLResources(); ptSh.FreeGLResources(); outSh.FreeGLResources(); quad.Release();
		for( auto& t : state ) t.Release(); for( auto& t : trail ) t.Release();
		if( vao ){ glDeleteVertexArrays( 1, &vao ); vao = 0; }
		return FF_SUCCESS;
	}
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = std::min( clock.Tick(), .1f ); t += dt;
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); const lp::Trigger::Out tr = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ] );
		const float decay = .05f + p[ P_DECAY ] * p[ P_DECAY ] * 1.5f;
		// Smooth hits: from a jolt on every hit (0) to the same push spread evenly over the time between hits (1)
		const float flow = p[ P_FLOW ], per = std::max( tr.per, .02f ), late = std::max( 0.f, tr.since - per * 2.f );
		const float even = decay / per * ( 1.f - std::exp( -per / decay ) ) * std::exp( -late );   // dies away when the kicks stop
		const float jolt = std::exp( -tr.since / decay );
		const float hit = p[ P_HIT ] > 2.5f ? jolt * ( 1.f - flow ) : jolt + ( even - jolt ) * flow;   // scatter has no push to spread: it just calms down
		if( (long long)tr.hit != lastHit ){ lastHit = (long long)tr.hit; ++hits; }
		const GLsizei W = currentViewport.width, H = currentViewport.height;
		if( state[ 0 ].Ensure( SIDE, SIDE, GL_RGBA32F ) | state[ 1 ].Ensure( SIDE, SIDE, GL_RGBA32F ) ) fresh = true;
		for( auto& tt : trail ) if( tt.Ensure( W, H, GL_RGBA16F ) ) tt.Clear();
		const float aspect = H > 0 ? (float)W / H : 1.f;

		glViewport( 0, 0, SIDE, SIDE );
		{ // 1. move the particles
			ScopedFBOBinding fb( state[ 1 - cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			ScopedShaderBinding sb( simSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, state[ cur ].Tex() );
			simSh.Set( "State", 0 ); simSh.Set( "Reset", fresh ? 1.f : 0.f );
			simSh.Set( "Time", (float)std::fmod( t, 1000.0 ) ); simSh.Set( "Dt", dt );
			// flowing, or a jerk on each hit and almost still in between
			simSh.Set( "Speed", ( .02f + p[ P_SPEED ] * p[ P_SPEED ] * .6f ) * ( p[ P_MOTION ] > .5f ? .03f + 3.f * std::exp( -tr.since / .12f ) : 1.f ) );
			simSh.Set( "Scale", .6f + p[ P_SCALE ] * p[ P_SCALE ] * 9.f );
			simSh.Set( "Evolve", p[ P_EVOLVE ] * p[ P_EVOLVE ] * .6f );
			simSh.Set( "Curl", .5f + p[ P_CURL ] * 3.5f );
			simSh.Set( "Aspect", aspect );
			simSh.Set( "Hit", hit * p[ P_HITAMT ] * 2.f ); simSh.Set( "HitMode", p[ P_HIT ] );
			simSh.Set( "HitNo", (float)( hits % 997 ) );
			simSh.Set( "Centre", p[ P_CX ], p[ P_CY ] );
			quad.Draw();
		}
		cur = 1 - cur; fresh = false;
		glViewport( 0, 0, W, H );
		{ // 2. fade the trails a little
			ScopedFBOBinding fb( trail[ 1 - tc ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			ScopedShaderBinding sb( fadeSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, trail[ tc ].Tex() );
			const float keep = std::exp( -dt / ( .01f + p[ P_TRAILS ] * p[ P_TRAILS ] * 2.5f ) );
			fadeSh.Set( "Trail", 0 ); fadeSh.Set( "Keep", keep );
			quad.Draw();
			// 3. draw the particles on top
			const int n = std::max( 256, (int)( p[ P_AMOUNT ] * p[ P_AMOUNT ] * SIDE * SIDE ) );
			ScopedShaderBinding sp( ptSh.GetGLID() );
			lp::TexUnits tp; tp.Bind( 0, state[ cur ].Tex() );
			ptSh.Set( "State", 0 ); ptSh.Set( "Side", SIDE );
			ptSh.Set( "Size", 1.f + p[ P_SIZE ] * p[ P_SIZE ] * 5.f * std::max( 1.f, H / 540.f ) );
			ptSh.Set( "Gain", .25f + p[ P_BRIGHT ] * .9f );
			glEnable( GL_BLEND ); glBlendFunc( GL_ONE, GL_ONE ); glEnable( GL_PROGRAM_POINT_SIZE );
			glBindVertexArray( vao ); glDrawArrays( GL_POINTS, 0, n ); glBindVertexArray( 0 );
			glDisable( GL_PROGRAM_POINT_SIZE ); glDisable( GL_BLEND ); glBlendFunc( GL_ONE, GL_ZERO );
		}
		tc = 1 - tc;
		glViewport( currentViewport.x, currentViewport.y, W, H );
		{ // 4. out
			ScopedShaderBinding sb( outSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, trail[ tc ].Tex() );
			outSh.Set( "Trail", 0 ); outSh.Set( "Hue", p[ P_COLOUR ] ); outSh.Set( "Sat", p[ P_SAT ] );
			outSh.Set( "Bright", .4f + p[ P_BRIGHT ] * 1.6f ); outSh.Set( "Bg", p[ P_BG ] );
			quad.Draw();
		}
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .55f, .35f, .35f, .3f, .35f, .1f, .55f, .5f, 0.f, 0.f,  0.f, .5f, .3f, 1.f, .5f, .5f, 0.f, 0.f, .5f, 0.f };
	lp::Target state[ 2 ], trail[ 2 ]; int cur = 0, tc = 0; bool fresh = true; GLuint vao = 0;
	double t = 0; long long lastHit = -1, hits = 0;
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig; FFGLShader simSh, fadeSh, ptSh, outSh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string SIM_FS, FADE_FS, PT_VS, PT_FS, OUT_FS;
};

const std::string LPFlowField::SIM_FS = std::string( R"(#version 410 core
uniform sampler2D State; uniform float Reset, Time, Dt, Speed, Scale, Evolve, Curl, Aspect, Hit, HitMode, HitNo; uniform vec2 Centre;
in vec2 uv; out vec4 fragColor;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){                      // smooth value noise in 3D (x, y, time)
  vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6. - 15.) + 10.);   // quintic: no seams in the flow
  float a = mix(mix(h31(i), h31(i + vec3(1, 0, 0)), f.x), mix(h31(i + vec3(0, 1, 0)), h31(i + vec3(1, 1, 0)), f.x), f.y);
  float b = mix(mix(h31(i + vec3(0, 0, 1)), h31(i + vec3(1, 0, 1)), f.x), mix(h31(i + vec3(0, 1, 1)), h31(i + vec3(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
float field(vec2 q){ vec3 p = vec3(q * Scale, Time * Evolve); return vnoise(p) + .5 * vnoise(p * 2.03 + 7.1); }
void main(){
  ivec2 id = ivec2(gl_FragCoord.xy);
  vec4 s = texelFetch(State, id, 0);
  vec2 seed = vec2(id) + .5;
  if(Reset > .5 || s.w == 0.){ fragColor = vec4(h21(seed), h21(seed + 17.7), h21(seed + 3.1) * 6., .1 + .9 * h21(seed + 9.9)); return; }
  vec2 pos = s.xy; float life = s.z - Dt;
  // curl of the noise field: particles flow along its lines and never pile up
  vec2 q = vec2(pos.x * Aspect, pos.y), e = vec2(.002, 0.);
  float dx = field(q + e.xy) - field(q - e.xy), dy = field(q + e.yx) - field(q - e.yx);
  vec2 v = vec2(dy, -dx) / (2. * e.x);
  float a = atan(v.y, v.x) * Curl;                      // more curl = tighter swirls
  vec2 vel = vec2(cos(a), sin(a)) * length(v) * .35;
  vel = normalize(vel + 1e-5) * Speed * (.6 + .8 * s.w);
  // the hit
  vec2 d = vec2((pos.x - Centre.x) * Aspect, pos.y - Centre.y); float r = length(d) + 1e-4; vec2 n = d / r;
  if(HitMode < .5) vel += n * Hit * .8;                 // burst out
  else if(HitMode < 1.5) vel -= n * Hit * .8 * min(r * 3., 1.);   // gather in
  else if(HitMode < 2.5) vel += vec2(-n.y, n.x) * Hit * .9;       // swirl
  vel.x /= Aspect;
  pos += vel * Dt;
  bool scatter = HitMode > 2.5 && HitMode < 3.5 && Hit > .6 && h21(seed + HitNo) < Hit * .35;
  bool gone = any(lessThan(pos, vec2(0.))) || any(greaterThan(pos, vec2(1.)));
  // leaving the picture, dying or scattered: start again somewhere random (wrapping would pile them up on the edges)
  if(life < 0. || scatter || gone){ pos = vec2(h21(seed + Time), h21(seed - Time * 1.3)); life = 2. + h21(seed + Time * .7) * 6.; }
  fragColor = vec4(pos, life, s.w);
}
)" );

const std::string LPFlowField::FADE_FS = std::string( R"(#version 410 core
uniform sampler2D Trail; uniform float Keep;
in vec2 uv; out vec4 fragColor;
void main(){ fragColor = texture(Trail, uv) * Keep; }
)" );

const std::string LPFlowField::PT_VS = std::string( R"(#version 410 core
uniform sampler2D State; uniform int Side; uniform float Size, Gain;
out float vA;
void main(){
  ivec2 id = ivec2(gl_VertexID % Side, gl_VertexID / Side);
  vec4 s = texelFetch(State, id, 0);
  gl_Position = vec4(s.xy * 2. - 1., 0., 1.);
  gl_PointSize = Size * (.6 + .8 * s.w);
  vA = Gain * min(1., s.z * 2.) * (.35 + .65 * s.w);      // fade in after a respawn
}
)" );

const std::string LPFlowField::PT_FS = std::string( R"(#version 410 core
in float vA; out vec4 fragColor;
void main(){ vec2 c = gl_PointCoord - .5; float m = 1. - smoothstep(.3, .5, length(c)); fragColor = vec4(vec3(vA * m * .18), vA * m * .18); }
)" );

const std::string LPFlowField::OUT_FS = std::string( R"(#version 410 core
uniform sampler2D Trail; uniform float Hue, Sat, Bright, Bg;
in vec2 uv; out vec4 fragColor;
void main(){
  float v = texture(Trail, uv).r * Bright;
  v = 1. - exp(-v * 1.6);                              // soft tone map: dense streams glow, never clip hard
  vec3 tint = clamp(abs(fract(Hue + vec3(0., 2. / 3., 1. / 3.)) * 6. - 3.) - 1., 0., 1.);
  vec3 c = v * mix(vec3(1.), tint, Sat);
  fragColor = Bg > .5 ? vec4(c, v) : vec4(c, 1.);
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPFlowField >, "LPFF", "LP Flow Field", 2, 1, 1, 0, FF_SOURCE,
	"Thousands of particles stream through a noise field and leave glowing trails – they burst, gather or swirl on the beat", "Lightpad by Ignition House" );
