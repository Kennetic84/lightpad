// LP Fireworks – Lightpad's fireworks for Resolume. Where the clip moves (or shines), fireworks go off: the picture is
// scanned at low resolution every frame, hot spots fire shells (optionally with a rocket first), and the shells are drawn
// with the same sparks, gravity and trails as Lightpad's New Year effect.
#include "LPCommon.h"
#include <string>
#include <vector>
#include <algorithm>
using namespace ffglex;

enum : FFUInt32 { P_SOURCE, P_SENS, P_AMOUNT, P_SIZE, P_TRAILS, P_GRAVITY, P_COLOUR, P_LAUNCH, P_IMAGE, P_COUNT };
static const int MAXB = 32;         // shells in the air at once
static const int GW = 48;           // scan grid width (height follows the clip's shape)

class LPFireworks : public CFFGLPlugin
{
public:
	LPFireworks()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_SOURCE, "Source (shapes - motion)", FF_TYPE_STANDARD );
		SetParamInfof( P_SENS, "Sensitivity", FF_TYPE_STANDARD );
		SetParamInfof( P_AMOUNT, "Amount", FF_TYPE_STANDARD );
		SetParamInfof( P_SIZE, "Size", FF_TYPE_STANDARD );
		SetParamInfof( P_TRAILS, "Trails", FF_TYPE_STANDARD );
		SetParamInfof( P_GRAVITY, "Gravity", FF_TYPE_STANDARD );
		SetParamInfof( P_COLOUR, "Colour (clip - gold)", FF_TYPE_STANDARD );
		SetParamInfof( P_LAUNCH, "Rockets", FF_TYPE_STANDARD );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
		SetParamDisplayName( P_SOURCE, "Shape - Movement", true ); SetParamDisplayName( P_SENS, "Ignite easily", true );   // shown names only
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override;
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override;
	FFResult DeInitGL() override;
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }

private:
	struct Shell { float x, y, t, R, r, g, b, seed, launch; };
	float p[ P_COUNT ] = { .85f, .5f, .5f, .5f, .5f, .5f, .3f, 0.f, .8f };
	FFGLShader lumaSh, scanSh, outSh;
	FFGLScreenQuad quad;
	lp::Target luma[ 2 ], scan;
	int cur = 0;
	lp::Clock clock;
	lp::Rng rng;
	std::vector< Shell > shells;
	std::vector< float > cool;              // per scan cell: seconds until it may fire again
	std::vector< unsigned char > px;
};

static CFFGLPluginInfo PluginInfo( PluginFactory< LPFireworks >, "LPFW", "LP Fireworks", 2, 1, 1, 0, FF_EFFECT,
	"Fireworks go off where the clip moves or shines", "Lightpad by Ignition House" );

// 1. brightness of the clip at a medium resolution (kept for two frames: now and before)
static const std::string LUMA_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){ fragColor = vec4(luma(unpremul(texture(InputTexture, uv * MaxUV))), 0., 0., 1.); }
)";

// 2. scan: one pixel per grid cell = how hot the cell is (alpha) and the colour that's there (rgb)
static const std::string SCAN_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform sampler2D LumaNow; uniform sampler2D LumaBefore;
uniform vec2 MaxUV, Cell; uniform float Source, Sens;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){
  float th = 1. - Sens, e = 0.; vec3 col = vec3(0.); float w = 0.;
  for(int j = 0; j < 4; j++) for(int i = 0; i < 4; i++){
    vec2 q = uv + (vec2(i, j) - 1.5) / 4. * Cell;
    float a = texture(LumaNow, q).r, b = texture(LumaBefore, q).r;
    float shape = smoothstep(.45 + th * .5, .65 + th * .35, a);
    float mot = smoothstep(.03 + th * .15, .1 + th * .3, abs(a - b));
    float k = mix(shape, mot, Source); e += k;
    vec3 c = unpremul(texture(InputTexture, q * MaxUV)); col += c * (k + .02); w += k + .02; }
  fragColor = vec4(col / w, e / 16.);
}
)";

// 3. the picture + every shell in the air
static const std::string OUT_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV;
uniform float Aspect, Time, Trails, Gravity, Image; uniform int N;
uniform vec4 B[32];   // x, y, age, R
uniform vec4 C[32];   // r, g, b, seed
uniform float Lx[32]; // seconds the rocket takes before the burst (0 = bursts in place)
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
const float TAU = 6.28318;
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.)); }
float reachAt(float t, float R){ return R * (1. - exp(-3.2 * max(t, 0.))); }
vec2 gravAt(float t){ return vec2(0., -(.03 + Gravity * .14) * t * t); }
float trailT(){ return .06 + Trails * .7 + Trails * Trails * 1.6; }
vec3 rocket(vec2 p, vec2 c, float t, float L, float s){        // t runs -L .. 0
  if(p.y > c.y + .06) return vec3(0.);
  float tr = (.08 + Trails * .4) / L; vec2 P0 = vec2(0.); float o = 0.;
  for(int i = 0; i <= 4; i++){ float u = (t + L) / L - tr * float(i) / 4.; if(u < 0.) break;
    float e = 1. - (1. - u) * (1. - u); vec2 P = vec2(c.x + (1. - u) * (h11(s * 3.3) - .5) * .1, mix(-.05, c.y, e));
    if(i == 0) o += exp(-length(p - P) / .005) * 2.; else o += exp(-sdSeg(p, P0, P) / .004) * (1. - float(i) / 5.) * .8;
    P0 = P; }
  return vec3(1., .82, .55) * o; }
vec3 shell(vec2 p, vec2 c, float t, float s, float R, vec3 col){
  vec2 d = p - c; float tau = trailT();
  if(length(d - gravAt(t) * .5) > R * 1.3 + .1 + .5 * length(gravAt(t))) return vec3(0.);
  float NS = 24. + floor(h11(s * 7.1) * 14.);
  float ka = floor(atan(d.y, d.x) / TAU * NS + .5); vec2 g = gravAt(t);
  float kb = floor(atan(d.y - g.y, d.x) / TAU * NS + .5); kb -= NS * floor((kb - ka) / NS + .5);
  float klo = min(ka, kb) - 1., khi = max(ka, kb) + 1.;
  if(khi - klo > NS * .35){ klo = 0.; khi = NS - 1.; }   // close to the burst any spoke can reach (leaving some out made dark holes there)
  float w = .003 + R * .007, life = 1. - t / 2.6; life *= life;
  float o = 0., tro = 0.;
  for(int j = 0; j < 39; j++){ float k = klo + float(j); if(k > khi) break; k = mod(k, NS); float hk = h11(k * 1.37 + s * 11.);
    float ang = (k + (hk - .5) * .35) / NS * TAU; vec2 dir = vec2(cos(ang), sin(ang)); float m = .7 + .45 * hk;
    float tw = t > 1.1 ? step(.35, h11(k + floor(Time * 24.) * .73 + s)) : 1.;
    vec2 P0 = dir * reachAt(t, R) * m + gravAt(t);
    o += exp(-length(d - P0) / w) * 2. * tw;
    float tl = 0.;   // the streak: eight short pieces, so it bends softly; the brightest piece counts, so the joints do not show
    for(int i = 1; i <= 8; i++){ float tk = max(t - tau * float(i) / 8., 0.);
      vec2 P = dir * reachAt(tk, R) * m + gravAt(tk);
      tl = max(tl, exp(-sdSeg(d, P0, P) / (w * (.7 + Trails * .5))) * (1.15 - float(i) * .1 * (1. - .6 * Trails))); P0 = P; if(tk <= 0.) break; }
    tro += tl * tw; }
  vec3 hot = mix(vec3(1., .97, .9), col, smoothstep(0., .45, t));
  return hot * (o * life + tro * (1. + Trails * Trails * 1.5) * pow(max(life, 0.), 1. - .6 * Trails))
       + vec3(1., .9, .7) * exp(-t * 14.) * exp(-length(d) / (.03 + R * .06)) * 1.2; }
void main(){
  vec4 c = texture(InputTexture, uv * MaxUV);
  vec2 p = vec2(uv.x * Aspect, uv.y); vec3 fw = vec3(0.);
  for(int i = 0; i < 32; i++){ if(i >= N) break;
    vec2 cc = vec2(B[i].x * Aspect, B[i].y); float age = B[i].z - Lx[i];
    fw += age < 0. ? rocket(p, cc, age, Lx[i], C[i].w) : (age < 2.6 ? shell(p, cc, age, C[i].w, B[i].w, C[i].rgb) : vec3(0.)); }
  vec3 rgb = min(c.rgb * Image + fw, vec3(1.));
  fragColor = vec4(rgb, max(c.a, max(rgb.r, max(rgb.g, rgb.b))));
}
)";

FFResult LPFireworks::InitGL( const FFGLViewportStruct* vp )
{
	if( !lumaSh.Compile( lp::VS, LUMA_FS.c_str() ) || !scanSh.Compile( lp::VS, SCAN_FS.c_str() ) || !outSh.Compile( lp::VS, OUT_FS.c_str() ) || !quad.Initialise() )
	{
		DeInitGL(); return FF_FAIL;
	}
	return CFFGLPlugin::InitGL( vp );
}

FFResult LPFireworks::ProcessOpenGL( ProcessOpenGLStruct* pGL )
{
	if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
	const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
	FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
	const float dt = clock.Tick();
	const float aspect = in.Height ? (float)in.Width / in.Height : 1.f;
	const GLsizei lw = 192, lh = std::max( 4, (int)( 192 / aspect ) );
	const GLsizei gw = GW, gh = std::max( 2, (int)( GW / aspect + .5f ) );
	for( auto& t : luma ) if( t.Ensure( lw, lh, GL_RGBA16F ) ) t.Clear();
	if( scan.Ensure( gw, gh, GL_RGBA8 ) ) scan.Clear();
	if( (int)cool.size() != gw * gh ) cool.assign( gw * gh, 0.f );
	px.resize( gw * gh * 4 );

	{ // 1. brightness now
		glViewport( 0, 0, lw, lh );
		ScopedFBOBinding fb( luma[ cur ].fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
		ScopedShaderBinding sb( lumaSh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		lumaSh.Set( "InputTexture", 0 ); lumaSh.Set( "MaxUV", maxUV.s, maxUV.t );
		quad.Draw();
	}
	{ // 2. scan the grid and read it back (48 x ~8 pixels – tiny)
		glViewport( 0, 0, gw, gh );
		ScopedFBOBinding fb( scan.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
		{
			ScopedShaderBinding sb( scanSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle ); tu.Bind( 1, luma[ cur ].Tex() ); tu.Bind( 2, luma[ 1 - cur ].Tex() );
			scanSh.Set( "InputTexture", 0 ); scanSh.Set( "LumaNow", 1 ); scanSh.Set( "LumaBefore", 2 );
			scanSh.Set( "MaxUV", maxUV.s, maxUV.t ); scanSh.Set( "Cell", 1.f / gw, 1.f / gh );
			scanSh.Set( "Source", p[ P_SOURCE ] ); scanSh.Set( "Sens", p[ P_SENS ] );
			quad.Draw();
		}
		glPixelStorei( GL_PACK_ALIGNMENT, 1 );
		glReadPixels( 0, 0, gw, gh, GL_RGBA, GL_UNSIGNED_BYTE, px.data() );
	}
	cur = 1 - cur;

	// 3. age the shells, fire new ones from the hot cells
	for( auto& s : shells ) s.t += dt;
	shells.erase( std::remove_if( shells.begin(), shells.end(), []( const Shell& s ){ return s.t - s.launch > 2.6f; } ), shells.end() );
	const float rate = .15f + p[ P_AMOUNT ] * p[ P_AMOUNT ] * 6.f;       // shells per second from a fully hot cell
	for( int y = 0; y < gh; ++y ) for( int x = 0; x < gw; ++x )
	{
		const int i = y * gw + x; cool[ i ] = std::max( 0.f, cool[ i ] - dt );
		const float e = px[ i * 4 + 3 ] / 255.f;
		if( e < .08f || cool[ i ] > 0 || (int)shells.size() >= MAXB ) continue;
		if( rng() > e * e * rate * dt * 4.f ) continue;
		Shell s;
		s.x = ( x + rng() ) / gw; s.y = ( y + rng() ) / gh;
		s.R = ( .06f + p[ P_SIZE ] * .3f ) * ( .7f + .6f * rng() );
		// colour: the clip's own colour there (made bright and saturated) ... gold
		float r = px[ i * 4 ] / 255.f, g = px[ i * 4 + 1 ] / 255.f, b = px[ i * 4 + 2 ] / 255.f, mx = std::max( r, std::max( g, b ) ), mn = std::min( r, std::min( g, b ) );
		if( mx > .02f ){ const float sat = 1.6f; r = mn + ( r - mn ) * sat; g = mn + ( g - mn ) * sat; b = mn + ( b - mn ) * sat; mx = std::max( r, std::max( g, b ) ); r /= mx; g /= mx; b /= mx; }
		else { r = g = b = 1.f; }
		const float k = p[ P_COLOUR ]; s.r = r + ( 1.f - r ) * k; s.g = g + ( .72f - g ) * k; s.b = b + ( .32f - b ) * k;
		s.seed = rng() * 100.f; s.launch = p[ P_LAUNCH ] > .02f ? .35f + p[ P_LAUNCH ] * .6f : 0.f; s.t = 0;
		shells.push_back( s );
		cool[ i ] = .35f + rng() * .4f;
	}

	// 4. out to Resolume
	glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
	{
		ScopedShaderBinding sb( outSh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		outSh.Set( "InputTexture", 0 ); outSh.Set( "MaxUV", maxUV.s, maxUV.t );
		outSh.Set( "Aspect", aspect ); outSh.Set( "Time", (float)fmod( clock.t, 1000.0 ) );
		outSh.Set( "Trails", p[ P_TRAILS ] ); outSh.Set( "Gravity", p[ P_GRAVITY ] ); outSh.Set( "Image", p[ P_IMAGE ] );
		float bv[ MAXB * 4 ] = {}, cv[ MAXB * 4 ] = {}, lv[ MAXB ] = {};
		const int n = (int)shells.size();
		for( int i = 0; i < n; ++i )
		{
			const Shell& s = shells[ i ];
			bv[ i * 4 ] = s.x; bv[ i * 4 + 1 ] = s.y; bv[ i * 4 + 2 ] = s.t; bv[ i * 4 + 3 ] = s.R;
			cv[ i * 4 ] = s.r; cv[ i * 4 + 1 ] = s.g; cv[ i * 4 + 2 ] = s.b; cv[ i * 4 + 3 ] = s.seed; lv[ i ] = s.launch;
		}
		outSh.Set( "N", n );
		glUniform4fv( outSh.FindUniform( "B" ), MAXB, bv );
		glUniform4fv( outSh.FindUniform( "C" ), MAXB, cv );
		glUniform1fv( outSh.FindUniform( "Lx" ), MAXB, lv );
		quad.Draw();
	}
	return FF_SUCCESS;
}

FFResult LPFireworks::DeInitGL()
{
	lumaSh.FreeGLResources(); scanSh.FreeGLResources(); outSh.FreeGLResources(); quad.Release();
	for( auto& t : luma ) t.Release(); scan.Release();
	shells.clear();
	return FF_SUCCESS;
}
