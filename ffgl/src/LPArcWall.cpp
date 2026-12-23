// LP Arc Wall – turns the clip into what looks like a physical wall of light arcs: circles on a grid, each cut into
// curved arc pieces, and every arc lights up with the brightness (and colour) of the video right where it sits – like a
// pixel-mapped installation. Unlit arcs stay faintly visible as grooves in a dark wall, and lit ones wash the wall
// around them with coloured glow.
//  • Size (how many circles across), Layout (circles / offset rows / waves / rings), arcs per circle, gap, thickness
//  • Threshold + Contrast: from soft dimming to hard on/off like real fixtures
//  • Colour: from the clip, or one tint (hue + saturation), with a white-hot core
//  • Wall glow amount and size, wall detail (how visible the unlit grooves are), angle
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 { P_SIZE, P_LAYOUT, P_ARCS, P_GAP, P_THICK, P_THRESH, P_CONTRAST, P_COLMODE, P_HUE, P_SAT, P_CORE,
	P_GLOW, P_GLOWSIZE, P_WALL, P_ANGLE, P_RADIUS, P_IMAGE, P_COUNT };

class LPArcWall : public CFFGLPlugin
{
public:
	LPArcWall()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		SetParamInfof( P_SIZE, "Size (circles high)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_LAYOUT, "Layout", 4, p[ P_LAYOUT ] );
		const char* lay[] = { "Circles", "Offset rows", "Waves", "Rings" };
		for( int i = 0; i < 4; ++i ) SetParamElementInfo( P_LAYOUT, i, lay[ i ], (float)i );
		SetOptionParamInfo( P_ARCS, "Arcs per circle", 3, p[ P_ARCS ] );
		SetParamElementInfo( P_ARCS, 0, "3", 3.f ); SetParamElementInfo( P_ARCS, 1, "4", 4.f ); SetParamElementInfo( P_ARCS, 2, "6", 6.f );
		SetParamInfof( P_GAP, "Gap", FF_TYPE_STANDARD );
		SetParamInfof( P_THICK, "Thickness", FF_TYPE_STANDARD );
		SetParamInfof( P_THRESH, "Threshold", FF_TYPE_STANDARD );
		SetParamInfof( P_CONTRAST, "Contrast (soft - on/off)", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_COLMODE, "Colour", 2, p[ P_COLMODE ] );
		SetParamElementInfo( P_COLMODE, 0, "From the clip", 0.f ); SetParamElementInfo( P_COLMODE, 1, "Tint", 1.f );
		SetParamInfof( P_HUE, "Tint hue", FF_TYPE_STANDARD );
		SetParamInfof( P_SAT, "Saturation", FF_TYPE_STANDARD );
		SetParamInfof( P_CORE, "White core", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOW, "Wall glow", FF_TYPE_STANDARD );
		SetParamInfof( P_GLOWSIZE, "Glow size", FF_TYPE_STANDARD );
		SetParamInfof( P_WALL, "Wall detail", FF_TYPE_STANDARD );
		SetParamInfof( P_ANGLE, "Angle", FF_TYPE_STANDARD );
		SetParamInfof( P_RADIUS, "Circle size (apart - overlapping)", FF_TYPE_STANDARD );
		SetParamInfof( P_IMAGE, "Image", FF_TYPE_STANDARD );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !downSh.Compile( lp::VS, DOWN_FS.c_str() ) || !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); downSh.FreeGLResources(); quad.Release(); small.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		const float cells = std::floor( 4.f + p[ P_SIZE ] * p[ P_SIZE ] * 36.f );
		const float asp = currentViewport.height > 0 ? (float)currentViewport.width / currentViewport.height : 1.f;
		// 1. a small, softened copy of the clip: each arc reads one value from it (its own little area of the video)
		const GLsizei sw = (GLsizei)std::max( 8.f, cells * 6.f ), shh = (GLsizei)std::max( 8.f, cells * 6.f / asp );
		small.Ensure( sw, shh, GL_RGBA8 );
		{
			ScopedFBOBinding fb( small.fbo.GetGLID(), ScopedFBOBinding::RB_REVERT );
			glViewport( 0, 0, sw, shh );
			ScopedShaderBinding sb( downSh.GetGLID() );
			lp::TexUnits tu; tu.Bind( 0, in.Handle );
			downSh.Set( "InputTexture", 0 ); downSh.Set( "MaxUV", maxUV.s, maxUV.t ); downSh.Set( "Step", 1.f / sw, 1.f / shh );
			quad.Draw();
		}
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, small.Tex() ); tu.Bind( 1, in.Handle );
		sh.Set( "Small", 0 ); sh.Set( "InputTexture", 1 ); sh.Set( "MaxUV", maxUV.s, maxUV.t ); sh.Set( "Image", p[ P_IMAGE ] );
		sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		sh.Set( "Cells", cells ); sh.Set( "Layout", p[ P_LAYOUT ] ); sh.Set( "Arcs", p[ P_ARCS ] > 2.f ? p[ P_ARCS ] : 4.f );
		sh.Set( "Gap", .02f + p[ P_GAP ] * .45f ); sh.Set( "Thick", .012f + p[ P_THICK ] * p[ P_THICK ] * .12f );
		sh.Set( "Thresh", p[ P_THRESH ] ); sh.Set( "Contrast", p[ P_CONTRAST ] );
		sh.Set( "ColMode", p[ P_COLMODE ] ); sh.Set( "Hue", p[ P_HUE ] ); sh.Set( "Sat", p[ P_SAT ] ); sh.Set( "Core", p[ P_CORE ] );
		sh.Set( "Glow", p[ P_GLOW ] ); sh.Set( "GlowSize", .05f + p[ P_GLOWSIZE ] * .45f ); sh.Set( "Wall", p[ P_WALL ] );
		sh.Set( "Angle", ( p[ P_ANGLE ] - .5f ) * 3.14159265f ); sh.Set( "R", .3f + p[ P_RADIUS ] * .5f );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	float p[ P_COUNT ] = { .35f, 0.f, 4.f, .3f, .45f, .12f, .45f, 0.f, .62f, .75f, .6f, .6f, .35f, .5f, .5f, .55f, 0.f };
	lp::Target small;
	FFGLShader sh, downSh; FFGLScreenQuad quad;
	static const std::string FS, DOWN_FS;
};

const std::string LPArcWall::DOWN_FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Step;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
void main(){
  vec3 c = vec3(0.);
  for(int y = -1; y <= 1; y++) for(int x = -1; x <= 1; x++) c += unpremul(texture(InputTexture, clamp(uv + vec2(x, y) * Step * .5, 0., 1.) * MaxUV));
  fragColor = vec4(c / 9., 1.);
}
)";

const std::string LPArcWall::FS = std::string( R"(#version 410 core
uniform sampler2D Small, InputTexture; uniform vec2 Res, MaxUV; uniform float Image;
uniform float Cells, Layout, Arcs, Gap, Thick, Thresh, Contrast, ColMode, Hue, Sat, Core, Glow, GlowSize, Wall, Angle;
in vec2 uv; out vec4 fragColor;
)" ) + lp::GLSL_COMMON + R"(
const float PI = 3.14159265; uniform float R;
vec3 hue(float h, float s){ vec3 c = clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); return mix(vec3(1.), c, s); }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float asp;
// wall space (cells) <-> picture
vec2 toWall(vec2 u){ vec2 v = (u - .5) * vec2(asp, 1.) * Cells; return rot(Angle) * v; }
vec2 toPic(vec2 w){ vec2 v = rot(-Angle) * w / Cells / vec2(asp, 1.); return v + .5; }
// where a circle sits and how it is turned, for each layout
vec2 centreOf(vec2 cell){ vec2 c = cell + .5; if(Layout > .5 && Layout < 1.5) c.x += .5 * mod(cell.y, 2.); return c; }
float turnOf(vec2 cell){
  float par = mod(cell.x + cell.y, 2.);
  if(Layout < .5) return PI / Arcs * par;                       // circles: every other one turned half an arc
  if(Layout < 1.5) return PI / Arcs * mod(cell.y, 2.);
  if(Layout < 2.5) return PI / 4. * (par * 2. - 1.);            // waves
  return 0.;                                                       // rings: all the same
}
bool hasArc(vec2 cell, float k){
  if(Layout > 1.5 && Layout < 2.5) return mod(k + cell.x + cell.y, 2.) < .5;   // waves: every other arc, so they chain into S-curves
  return true;
}
void main(){
  asp = Res.x / max(Res.y, 1.);
  vec2 P = toWall(uv);
  vec2 base = floor(P);
  float px = Cells / Res.y * 1.2;                                   // one pixel in cell units
  vec3 core = vec3(0.), wash = vec3(0.); float groove = 0., grooveRim = 0., litMax = 0.;
  float seg = 2. * PI / Arcs, hw = seg * (1. - Gap) * .5;
  for(int j = -1; j <= 1; j++) for(int i = -1; i <= 1; i++){
    vec2 cell = base + vec2(i, j);
    vec2 c = centreOf(cell);
    vec2 q = P - c;
    float turn = turnOf(cell);
    float a = atan(q.y, q.x) - turn;
    for(int k = 0; k < 6; k++){
      if(float(k) >= Arcs) break;
      if(!hasArc(cell, float(k))) continue;
      float mid = (float(k) + .5) * seg;
      // nearest point on this arc
      float d = mod(a - mid + PI, 2. * PI) - PI;
      float ca = clamp(d, -hw, hw) + mid + turn;
      float dist = length(q - R * vec2(cos(ca), sin(ca)));
      // this arc's light: the video at the arc's middle
      vec2 m = c + R * .82 * vec2(cos(mid + turn), sin(mid + turn));
      vec3 v = texture(Small, clamp(toPic(m), 0., 1.)).rgb;
      float l = luma(v);
      float b = clamp((l - Thresh * .8) / max(1. - Thresh * .8, .05), 0., 1.);
      b = mix(b, smoothstep(.45, .55, b), Contrast);
      vec3 col = ColMode < .5 ? mix(vec3(1.), v / max(max(v.r, max(v.g, v.b)), .02), Sat) : hue(Hue, Sat);
      float line = 1. - smoothstep(Thick * .5, Thick * .5 + px, dist);
      core = max(core, line * b * mix(col, vec3(1.), Core));
      wash += col * b * exp(-dist / GlowSize) * .3;
      groove = max(groove, 1. - smoothstep(Thick * .5 + px * .5, Thick * .5 + px * 2., dist));
      vec2 rq = q + vec2(0., Thick * .9);                            // light from above catches the lower lip of each slot
      float rdist = length(rq - R * vec2(cos(ca), sin(ca)));
      grooveRim = max(grooveRim, (1. - smoothstep(Thick * .25, Thick * .25 + px * 1.5, rdist)) * (1. - smoothstep(Thick * .5, Thick * .5 + px, dist)) * 0. + (1. - smoothstep(Thick * .3, Thick * .3 + px * 1.5, rdist)) * step(Thick * .5 + px * .5, dist));
      litMax = max(litMax, line * b);
    }
  }
  // the wall itself: faintly lit in the tint (Wall detail), plus the glow the lit arcs throw onto it
  vec3 amb = (ColMode < .5 ? vec3(.55, .6, 1.) : hue(Hue, Sat * .8)) * .07 * Wall;
  vec3 wall = vec3(.008, .008, .014) + amb + wash * Glow;
  // unlit arcs are slots cut into the wall: a dark line with a thin lit edge on one side
  float edge = 0.;
  vec3 c = wall * (1. - groove * .75 * (1. - litMax));
  c += wall * grooveRim * 1.4 * (1. - litMax);
  c += core * (1. + Glow * .4);
  // Image: the clip itself underneath the arcs, as on the other plugins
  c += unpremul(texture(InputTexture, uv * MaxUV)) * Image * .9;
  c = 1. - exp(-c * 1.4);                                          // soft highlight roll-off, like a camera
  fragColor = vec4(c, 1.);
}
)";

static CFFGLPluginInfo PluginInfo( PluginFactory< LPArcWall >, "LPAW", "LP Arc Wall", 2, 1, 1, 0, FF_EFFECT,
	"The clip shown on a wall of curved light arcs, like a physical installation", "Lightpad by Ignition House" );
