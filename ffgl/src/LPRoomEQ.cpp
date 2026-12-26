// LP Room EQ – an equaliser made for the wall of 4 + 5 + 4 modules: 1 to 8 frequencies in every module, always whole bars.
//  • Order: bass in the middle of the back wall and treble out along the sides, the other way round, or left to right
//  • Look: soft bars, frames, blocks, thin steps, only the tops, diamonds, or one line running through the room
//  • Grow from the floor, the middle or the ceiling; Fall: how slowly the bars sink; Peaks: marks that stay a while
//  • Opacity: turns the whole clip up and down, down to nothing at all. Put sound on it and the clip is gone when the music is
//  • Silence wait: fully on as long as there is sound; after this long without any (0 = never, .3 = 1.5 s, 1 = 5 s) everything
//    fades softly out. Silence fade: how long that takes. Silence level: how faint a sound may be and still count as sound
//  • Breathe: a slow swell of its own, so the wall is never dead when the music stops
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_OPACITY, P_BANDS, P_ORDER, P_LOOK, P_GROW, P_HEIGHT, P_FALL, P_PEAKS, P_BREATHE, P_HUEA, P_HUEB, P_SAT, P_COLBY, P_THICK, P_GLOW, P_GAP, P_STEPS,
	P_BRIGHT, P_BG, P_WAIT, P_FADE, P_LEVEL, P_COUNT, P_FFT = P_COUNT };
static const int MAXSLOT = 13 * 8;

class LPRoomEQ : public CFFGLPlugin
{
public:
	LPRoomEQ()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetParamInfof( P_OPACITY, "Opacity", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BANDS, "Bars per module", 6, p[ P_BANDS ] );
		const char* bn[] = { "1", "2", "3", "4", "6", "8" }; const float bv[] = { 1.f, 2.f, 3.f, 4.f, 6.f, 8.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_BANDS, i, bn[ i ], bv[ i ] );
		SetOptionParamInfo( P_ORDER, "Order", 3, p[ P_ORDER ] );
		const char* od[] = { "Bass in the middle", "Bass at the ends", "Left to right" };
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_ORDER, i, od[ i ], (float)i );
		SetOptionParamInfo( P_LOOK, "Look", 7, p[ P_LOOK ] );
		const char* lk[] = { "Soft bars", "Frames", "Blocks", "Thin steps", "Tops only", "Diamonds", "One line" };
		for( int i = 0; i < 7; ++i ) SetParamElementInfo( P_LOOK, i, lk[ i ], (float)i );
		SetOptionParamInfo( P_GROW, "Grow from", 3, p[ P_GROW ] );
		const char* gr[] = { "Floor", "Middle", "Ceiling" };
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_GROW, i, gr[ i ], (float)i );
		SetParamInfof( P_HEIGHT, "Height", FF_TYPE_STANDARD );
		SetParamInfof( P_FALL, "Fall (quick - slow)", FF_TYPE_STANDARD );
		SetParamInfof( P_PEAKS, "Peaks", FF_TYPE_STANDARD );
		SetParamInfof( P_BREATHE, "Breathe", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEA, "Colour bass", FF_TYPE_STANDARD );
		SetParamInfof( P_HUEB, "Colour treble", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLBY, "Colour by", 2, p[ P_COLBY ] );
		SetParamElementInfo( P_COLBY, 0, "Frequency", 0.f ); SetParamElementInfo( P_COLBY, 1, "Height", 1.f );
		SetParamInfof( P_THICK, "Line thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Glow", FF_TYPE_STANDARD );
		SetParamInfof( P_GAP, "Gap", FF_TYPE_STANDARD );
		SetParamInfof( P_STEPS, "Steps", FF_TYPE_STANDARD );
		SetParamInfof( P_BRIGHT, "Brightness", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetParamInfof( P_WAIT, "Silence wait", FF_TYPE_STANDARD );
		SetParamInfof( P_FADE, "Silence fade", FF_TYPE_STANDARD );
		SetParamInfof( P_LEVEL, "Silence level", FF_TYPE_STANDARD );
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
		{ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
		const float fall = .08f + p[ P_FALL ] * p[ P_FALL ] * 1.8f;
		const int nb = std::max( 1, std::min( 8, (int)( p[ P_BANDS ] + .5f ) ) ), M = 13 * nb, order = (int)( p[ P_ORDER ] + .5f );
		// exactly as many frequencies as the wall shows: half as many when the two sides mirror each other
		const int want = order == 2 ? M : ( M + 1 ) / 2;
		bands.Update( fft, want, dt, .02f + p[ P_FALL ] * .06f, fall );
		// silence: against the loudest sound of the evening, so the hum of a cable does not count as music
		float now = 0; for( float x : fft ) if( std::isfinite( x ) ) now = std::max( now, std::fabs( x ) );
		loudest = std::max( now, loudest * std::exp( -dt / 1800.f ) );
		quiet = now > std::max( loudest, .05f ) * .002f * std::pow( 100.f, p[ P_LEVEL ] ) ? 0.f : quiet + dt;
		if( p[ P_WAIT ] < .01f || quiet <= p[ P_WAIT ] * 5.f ) lit = std::min( 1.f, lit + dt / .15f );
		else lit = std::max( 0.f, lit - dt / ( .1f + p[ P_FADE ] * p[ P_FADE ] * 8.f ) );
		float L[ MAXSLOT ] = {}, F[ MAXSLOT ] = {};
		for( int i = 0; i < M; ++i )
		{
			const int last = want - 1, h = std::abs( 2 * i - ( M - 1 ) ) / 2;           // 0 in the middle of the room, far at both ends
			const int k = order == 2 ? i : order == 0 ? h : last - h;
			F[ i ] = last > 0 ? (float)k / last : 0.f;
			const float br = p[ P_BREATHE ] * .5f * (float)( .5 + .3 * std::sin( clock.t * .5 + F[ i ] * 5.0 ) + .2 * std::sin( clock.t * .31 - F[ i ] * 9.0 ) );
			L[ i ] = std::min( 1.f, std::max( bands.v[ k ], br ) * p[ P_HEIGHT ] );
			if( nb != lastNb ) peak[ i ] = L[ i ];
			hold[ i ] = L[ i ] >= peak[ i ] ? .35f : hold[ i ] - dt;
			peak[ i ] = L[ i ] >= peak[ i ] ? L[ i ] : hold[ i ] > 0.f ? peak[ i ] : std::max( L[ i ], peak[ i ] - dt * .35f );
		}
		lastNb = nb;
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		float D[ MAXSLOT * 4 ] = {};   // level, peak, frequency
		for( int i = 0; i < M; ++i ){ D[ i * 4 ] = L[ i ]; D[ i * 4 + 1 ] = peak[ i ]; D[ i * 4 + 2 ] = F[ i ]; }
		glUniform4fv( sh.FindUniform( "D" ), MAXSLOT, D );
		sh.Set( "Nb", nb ); sh.Set( "Look", (int)( p[ P_LOOK ] + .5f ) ); sh.Set( "Grow", p[ P_GROW ] ); sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Peaks", p[ P_PEAKS ] ); sh.Set( "HueA", p[ P_HUEA ] ); sh.Set( "HueB", p[ P_HUEB ] ); sh.Set( "Sat", p[ P_SAT ] ); sh.Set( "ColBy", p[ P_COLBY ] );
		sh.Set( "Thick", .6f + p[ P_THICK ] * p[ P_THICK ] * 7.f ); sh.Set( "Glow", p[ P_GLOW ] ); sh.Set( "Gap", p[ P_GAP ] ); sh.Set( "Steps", std::floor( 4.f + p[ P_STEPS ] * 32.f + .5f ) );
		sh.Set( "Bright", p[ P_BRIGHT ] * 1.4f ); sh.Set( "Bg", p[ P_BG ] ); sh.Set( "Op", p[ P_OPACITY ] * lit * lit * ( 3.f - 2.f * lit ) );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { 1.f, 3.f, 0.f, 3.f, 1.f, .95f, .32f, .5f, .2f, 0.f, .98f, .95f, 0.f, .2f, .35f, .3f, .5f, .7f, 0.f, 0.f, .4f, .5f };
	float peak[ MAXSLOT ] = {}, hold[ MAXSLOT ] = {}; int lastNb = -1; float loudest = 0, quiet = 0, lit = 1;
	std::vector< float > fft; lp::Bands bands;
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock;
	static const std::string FS;
};

const std::string LPRoomEQ::FS = std::string( R"(#version 410 core
uniform vec4 D[104]; uniform int Nb, Look; uniform vec2 Res;
uniform float Grow, Peaks, HueA, HueB, Sat, ColBy, Thick, Glow, Gap, Steps, Bright, Bg, Op;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_HUE + lp::GLSL_WALL + R"(
float lineAt(float d){ return exp(-d * d / (Thick * Thick)) + exp(-d / (1.5 + Glow * 9.)) * Glow * .35; }   // d in pixels of a 216 high wall
void main(){
  fragColor = vec4(0., 0., 0., Bg > .5 ? 0. : Op);
  float col = wallAt(uv.x); if(col < -.5) return;                    // between the modules there is no wall
  float lx = clamp((uv.x - wallX(col)) / .05 + .5, 0., .99999), b = floor(lx * float(Nb)), q = fract(lx * float(Nb));
  int s = int(col) * Nb + int(b), M = 13 * Nb;
  float bw = 72. / float(Nb), hw = bw * .5 * (1. - Gap * .8), dx = abs(q - .5) * bw;       // in pixels
  float y = Grow < .5 ? uv.y : Grow < 1.5 ? abs(uv.y - .5) * 2. : 1. - uv.y, H = Grow > .5 && Grow < 1.5 ? 108. : 216.;
  float L = D[s].x, inside = 1. - smoothstep(hw - .5, hw + .5, dx), up = L * H - y * H, v = 0.;   // up = pixels below the top of the bar
  if(Look == 0) v = inside * smoothstep(-1., 1., up) * (.12 + .88 * exp(-max(up, 0.) / (H * .28))) + inside * step(up, 0.) * exp(up / (1.5 + Glow * 9.)) * Glow * .35 * step(.004, L);
  else if(Look == 1){                                                // a thin frame round the bar
    vec2 d = vec2(dx - hw + Thick, -up); float o = length(max(d, 0.)) + min(max(d.x, d.y), 0.);
    if(Grow < .5 || Grow > 1.5) o = max(o, -1e3);
    v = lineAt(abs(o)) * step(.01, L);
  }
  else if(Look == 2 || Look == 3){                                   // blocks, or thin steps like a ladder
    float n = Grow > .5 && Grow < 1.5 ? max(2., floor(Steps * .5)) : Steps, i = floor(y * n), f = fract(y * n), h = H / n;
    float on = clamp(L * n - i, 0., 1.), lead = exp(-max(L * n - i - 1., 0.) / (n * .35));
    if(Look == 2) v = inside * (1. - smoothstep(.5 - Gap * .35 - .5 / h, .5 - Gap * .35 + .5 / h, abs(f - .5))) * on * (.2 + .8 * lead);
    else v = lineAt(abs(f - .5) * h) * smoothstep(hw + 1., hw - 1., dx) * on * (.2 + .8 * lead);
  }
  else if(Look == 4) v = lineAt(abs(up)) * inside;
  else if(Look == 5){                                                // a stack of diamonds that open one after another
    float n = max(1., floor(H / bw + .5)), i = floor(y * n), on = clamp(L * n - i, 0., 1.);
    vec2 c = vec2(dx, abs(fract(y * n) - .5) * H / n); float rad = min(hw, .5 * H / n), d = c.x / rad + c.y / (.5 * H / n);
    if(on > .02) v = (lineAt(abs(d - on * .96) * rad * .707) + .1 * (1. - smoothstep(on * .9, on, d))) * smoothstep(.02, .15, on);
  }
  else {                                                             // one line through every bar of the room
    float t = q - .5; int o = clamp(s + (t < 0. ? -1 : 1), 0, M - 1); float k = abs(t); k = 2. * k * k;
    float l0 = D[s].x, l1 = D[o].x, m = mix(l0, .5 * (l0 + l1), k * 2.), sl = (l1 - l0) * 4. * abs(t) * .5 * H / bw;
    v = lineAt(abs(m * H - y * H) / sqrt(1. + sl * sl)) + .06 * step(y, m);
  }
  if(Look != 6 && Look != 5) v += Peaks * .7 * inside * exp(-pow((D[s].y - y) * H / max(Thick, .8), 2.)) * step(.02, D[s].y);
  vec3 c = twoHues(HueA, HueB, Sat, ColBy < .5 ? D[s].z : y) * v;
  c = 1. - exp(-c * Bright * 1.5);
  fragColor = vec4(c, Bg > .5 ? max(c.r, max(c.g, c.b)) : 1.) * Op;
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPRoomEQ >, "LPEQ", "LP Room EQ", 2, 1, 1, 0, FF_SOURCE,
	"An equaliser made for the wall of 4 + 5 + 4 modules, with 1 to 8 frequencies in every module", "Lightpad by Ignition House" );
