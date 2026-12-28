// LP Mask Shapes – a source (like Resolume's Lines) that draws white shapes on black, launched from a centre point on
// every beat or kick and travelling outwards (or inwards). Made to sit on top of everything as a mask layer.
//  • Shape is a slider across 8 shapes: lines |, lines —, cross, square, diamond, circle, X, star. Between two shapes it
//    morphs; give the slider a stepped envelope in Resolume and it jumps one shape at a time. Auto can also step it on the beat.
//  • Thickness, Feather, Angle, Centre X/Y, Travel (how many hits a shape takes to reach the edge = how many on screen),
//    Ease (even – punchy), Fade, Direction (out, in, out & back, alternate), Style (line, fill/wipe, bands)
//  • Columns: snaps the picture to 2–20 columns so shapes jump from column to column on a wall of module columns
//  • Fit the room: at 1 every shape has the proportions of the picture, so a square is a wide frame that opens through the
//    whole room and reaches all four sides at once; the lines stay equally thick all the way round
//  • Fit to: what Fit the room measures by: the whole room, or the back wall (five modules, 360 x 216), where the frame fills
//    the back wall exactly and then goes on out over the sides
#include "LPCommon.h"
#include <string>
#include <deque>
using namespace ffglex;

enum : FFUInt32 {
	P_SHAPE, P_AUTO, P_RATE, P_TRAVEL, P_THICK, P_FEATHER, P_ANGLE, P_DIR, P_STYLE, P_EASE, P_FADE, P_COLS, P_CX, P_CY,
	P_BG, P_INVERT, P_TRIG, P_KSENS, P_WALL, P_FIT, P_FITTO, P_COUNT, P_FFT = P_COUNT
};
static const int NSHAPES = 8, MAXR = 24;

class LPMaskShapes : public CFFGLPlugin
{
public:
	LPMaskShapes()
	{
		SetMinInputs( 0 ); SetMaxInputs( 0 );
		SetParamInfof( P_SHAPE, "Shape", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_AUTO, "Auto shape", 4, p[ P_AUTO ] );
		const char* au[] = { "Off", "Next every hit", "Random every hit", "Next every bar" };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_AUTO, i, au[ i ], (float)i );
		SetOptionParamInfo( P_RATE, "Rate", 6, p[ P_RATE ] );
		const char* rates[] = { "2 bars", "1 bar", "1/2 bar", "1 beat", "1/2 beat", "1/4 beat" };
		const float rv[] = { .125f, .25f, .5f, 1.f, 2.f, 4.f };
		for( int i = 0; i < 6; ++i ) SetParamElementInfo( P_RATE, i, rates[ i ], rv[ i ] );
		SetParamInfof( P_TRAVEL, "Travel (1-8 hits)", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_FEATHER, "Feather", FF_TYPE_STANDARD );
		SetParamInfof( P_ANGLE, "Angle", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_DIR, "Direction", 4, p[ P_DIR ] );
		const char* dirs[] = { "Out", "In", "Out & back", "Alternate" };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_DIR, i, dirs[ i ], (float)i );
		SetOptionParamInfo( P_STYLE, "Style", 3, p[ P_STYLE ] );
		const char* st[] = { "Line", "Fill (wipe)", "Bands" };
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_STYLE, i, st[ i ], (float)i );
		SetParamInfof( P_EASE, "Ease (even - punchy)", FF_TYPE_STANDARD );
		SetParamInfof( P_FADE, "Fade out", FF_TYPE_STANDARD );
		SetParamInfof( P_COLS, "Columns (off - 20)", FF_TYPE_STANDARD );
		SetParamInfof( P_CX, "Centre X", FF_TYPE_STANDARD );
		SetParamInfof( P_CY, "Centre Y", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BG, "Background", 2, p[ P_BG ] );
		SetParamElementInfo( P_BG, 0, "Black", 0.f ); SetParamElementInfo( P_BG, 1, "Transparent", 1.f );
		SetParamInfof( P_INVERT, "Invert", FF_TYPE_BOOLEAN );
		SetOptionParamInfo( P_TRIG, "Follow", 3, p[ P_TRIG ] );
		for( int i = 0; i < 3; ++i ) SetParamElementInfo( P_TRIG, i, lp::TRIG_NAMES[ i ], (float)i );
		SetParamInfof( P_KSENS, "Kick sensitivity", FF_TYPE_STANDARD );
		LP_WALL_PARAM( P_WALL, p );
		SetParamInfof( P_FIT, "Fit the room", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_FITTO, "Fit to", 2, p[ P_FITTO ] );
		SetParamElementInfo( P_FITTO, 0, "Whole room", 0.f ); SetParamElementInfo( P_FITTO, 1, "Back wall", 1.f );
		SetBufferParamInfo( P_FFT, "Audio", 512, FF_USAGE_FFT );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	// the host also sets a default on the audio (FFT) parameter when it creates the source: accept it, or it gets dropped
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i == P_FFT ) return FF_SUCCESS; if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* ) override
	{
		const float dt = clock.Tick(); now += dt;
		float b; const double beats = beat.Update( bpm, barPhase, dt, b );
		const float rate = p[ P_RATE ] > 0.f ? p[ P_RATE ] : 1.f;
		ReadFFT(); const lp::Trigger::Out t = trig.Update( (int)( p[ P_TRIG ] + .5f ), rate, beats, b, fft, dt, p[ P_KSENS ] );
		per = t.per > .02f ? t.per : .02f;
		// a new hit launches a new shape
		const long long hit = (long long)t.hit;
		if( hit != lastHit )
		{
			lastHit = hit; ++launched;
			const int au = (int)( p[ P_AUTO ] + .5f );
			if( au == 1 ) autoOff += 1.f;
			else if( au == 2 ) autoOff = std::floor( rng() * NSHAPES );
			else if( au == 3 ){ const long long bar = (long long)std::floor( beats / 4.0 ); if( bar != lastBar ){ lastBar = bar; autoOff += 1.f; } }
			rings.push_back( { now - t.since, au ? autoOff : -1.f, (float)( launched & 1 ) } );
			if( Inward( rings.back() ) ) flips ^= 1;             // it starts by covering the whole picture
			while( (int)rings.size() > MAXR ) rings.pop_front();
		}
		const float travel = 1.f + p[ P_TRAVEL ] * 7.f;               // hits it takes a shape to reach the edge
		float A[ MAXR ] = {}, S[ MAXR ] = {}, K[ MAXR ] = {}; int n = 0;
		const float base = p[ P_SHAPE ] * ( NSHAPES - 1 );
		while( !rings.empty() && ( now - rings.front().t0 ) / ( per * travel ) > 1.f ){ if( Outward( rings.front() ) ) flips ^= 1; rings.pop_front(); }   // it ended covering the whole picture
		for( const Ring& r : rings )
		{
			const float a = (float)( ( now - r.t0 ) / ( per * travel ) ); if( a < 0.f ) continue;
			A[ n ] = a; S[ n ] = r.shape < 0.f ? base : std::fmod( std::floor( base + .5f ) + r.shape, (float)NSHAPES ); K[ n ] = r.odd; ++n;
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		glUniform1fv( sh.FindUniform( "A" ), MAXR, A );
		glUniform1fv( sh.FindUniform( "S" ), MAXR, S );
		glUniform1fv( sh.FindUniform( "K" ), MAXR, K );
		sh.Set( "NR", n ); sh.Set( "Flip", (float)flips );
		sh.Set( "Aspect", currentViewport.height > 0 ? (float)currentViewport.width / currentViewport.height : 1.f );
		sh.Set( "Thick", .002f + p[ P_THICK ] * p[ P_THICK ] * .35f );
		sh.Set( "Feather", p[ P_FEATHER ] * p[ P_FEATHER ] * .35f + .0015f );
		sh.Set( "Angle", p[ P_ANGLE ] * 3.14159265f );
		sh.Set( "Dir", p[ P_DIR ] ); sh.Set( "Style", p[ P_STYLE ] ); sh.Set( "Ease", p[ P_EASE ] ); sh.Set( "Fade", p[ P_FADE ] );
		sh.Set( "Cols", p[ P_COLS ] < .03f ? 0.f : (float)lp::Columns( p[ P_COLS ] ) ); sh.Set( "Wall", p[ P_WALL ] );
		sh.Set( "Fit", p[ P_FIT ] ); sh.Set( "Wide", p[ P_FITTO ] > .5f ? 360.f / 216.f : currentViewport.height > 0 ? (float)currentViewport.width / currentViewport.height : 1.f );   // width : height that Fit goes to
		sh.Set( "Centre", p[ P_CX ], p[ P_CY ] );
		sh.Set( "Bg", p[ P_BG ] ); sh.Set( "Invert", p[ P_INVERT ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	struct Ring { double t0; float shape, odd; };
	int flips = 0;
	int Dir() const { return (int)( p[ P_DIR ] + .5f ); }
	bool Inward( const Ring& r ) const { return Dir() == 1 || ( Dir() == 3 && r.odd < .5f ); }
	bool Outward( const Ring& r ) const { return Dir() == 0 || ( Dir() == 3 && r.odd > .5f ); }
	float p[ P_COUNT ] = { .5f, 0.f, 1.f, .3f, .2f, .15f, 0.f, 0.f, 0.f, .5f, .3f, 0.f, .5f, .5f, 0.f, 0.f, 0.f, .5f };
	std::deque< Ring > rings; double now = 0; float per = .5f, autoOff = 0; long long lastHit = -1, launched = 0, lastBar = -1;
	std::vector< float > fft;
	void ReadFFT(){ const ParamInfo* pi = FindParamInfo( P_FFT ); fft.resize( pi ? pi->elements.size() : 0 ); for( size_t i = 0; i < fft.size(); ++i ) fft[ i ] = pi->elements[ i ].value; }
	lp::Trigger trig; lp::Rng rng;
	FFGLShader sh; FFGLScreenQuad quad; lp::Clock clock; lp::Beat beat;
	static const std::string FS;
};

const std::string LPMaskShapes::FS = std::string( R"(#version 410 core
uniform float A[24], S[24], K[24]; uniform int NR;
uniform float Flip, Aspect, Thick, Feather, Angle, Dir, Style, Ease, Fade, Cols, Bg, Invert, Fit, Wide; uniform vec2 Centre;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_WALL + R"(
// "distance from the centre" for each shape – its rings are the shape
float metric(vec2 q, float s){
  vec2 a = abs(q);
  if(s < .5) return a.x;                                    // lines |  (out to the sides)
  if(s < 1.5) return a.y;                                   // lines —  (up and down)
  if(s < 2.5) return min(a.x, a.y);                         // cross +
  if(s < 3.5) return max(a.x, a.y);                         // square
  if(s < 4.5) return (a.x + a.y) * .7071;                   // diamond
  if(s < 5.5) return length(q);                             // circle
  if(s < 6.5) return min(abs(q.x + q.y), abs(q.x - q.y)) * .7071;   // X
  return min(min(a.x, a.y), min(abs(q.x + q.y), abs(q.x - q.y)) * .7071);   // star
}
vec2 rot(vec2 v){ float c = cos(Angle), s = sin(Angle); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
vec2 toQ(vec2 u){ vec2 v = (u - Centre) * 2.; v.x *= mix(Aspect, Aspect / Wide, Fit); return rot(v); }
// shape value s may sit between two shapes: then it morphs
float dist(vec2 u, float s){ float i = floor(s), f = s - i; float d0 = metric(toQ(u), i); return f < .001 ? d0 : mix(d0, metric(toQ(u), mod(i + 1., 8.)), f); }
float reach(float s){ return max(max(dist(vec2(0.), s), dist(vec2(1., 0.), s)), max(dist(vec2(0., 1.), s), dist(vec2(1.), s))); }
void main(){
  vec2 u = uv;
  if(Cols > 1.5 && Wall > .5) u.x = wallX(wallNear(u.x)); else if(Cols > 1.5) u.x = (floor(u.x * Cols) + .5) / Cols;
  float lineV = 0., bands = Flip, fill = 0.;   // Flip: shapes that already cover everything, so the bands do not swap light and dark when one comes or goes
  for(int i = 0; i < NR; i++){
    float a = clamp(A[i], 0., 1.), s = S[i];
    float x = Dir > 1.5 && Dir < 2.5 ? 1. - abs(1. - 2. * a) : a;       // out & back: there and back in one trip
    float e = mix(x, 1. - pow(1. - x, 3.), Ease);
    float pos = Dir > .5 && Dir < 1.5 ? 1. - e : Dir > 2.5 && K[i] < .5 ? 1. - e : e;
    float d = dist(u, s), R = reach(s);
    float r = mix(-(Thick + Feather), R + Thick + Feather, pos);         // starts hidden in the centre, ends past the edge
    float w = 1. - a * Fade, away = abs(d - r);
    if(Fit > 0.){                                                       // measured across the line, so the wide shape's sides are not thicker than its top
      if(abs(s - 3.) < .05){ vec2 q = (u - Centre) * 2.; q.x *= Aspect; q = abs(rot(q)) - r * vec2(mix(1., Wide, Fit), 1.); away = abs(max(q.x, q.y)); }   // a frame with sharp corners
      else {
      vec2 e = vec2(.002 / Aspect, .002); float g = length(vec2(dist(u + vec2(e.x, 0.), s) - dist(u - vec2(e.x, 0.), s), dist(u + vec2(0., e.y), s) - dist(u - vec2(0., e.y), s))) / .008;
      away /= clamp(g, .05, 1.); }
    }
    lineV = max(lineV, (1. - smoothstep(Thick, Thick + Feather, away)) * w);
    float inside = 1. - smoothstep(r - Feather, r + Feather * .5 + .0005, d);
    fill = max(fill, inside * w);
    bands += inside;
  }
  float v = Style < .5 ? lineV : Style < 1.5 ? fill : 1. - abs(mod(bands, 2.) - 1.);
  if(Invert > .5) v = 1. - v;
  v = clamp(v, 0., 1.);
  fragColor = Bg > .5 ? vec4(vec3(v), v) : vec4(vec3(v), 1.);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPMaskShapes >, "LPMS", "LP Mask Shapes", 2, 1, 1, 0, FF_SOURCE,
	"Beat-launched lines, crosses, squares, circles and more from the centre – a mask layer", "Lightpad by Ignition House" );
