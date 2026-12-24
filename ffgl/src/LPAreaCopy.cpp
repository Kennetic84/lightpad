// LP Area Copy – a small StageFlow-like effect: take one area of the picture (e.g. the LED back wall) and show it,
// scaled, in another area (e.g. the projector's part of the composition), with a fader to fade between that area's own
// content and the copy. Two copies (A and B), each with its own fader, so you can play them live or put them on a
// beat-synced envelope. Put it on the composition or on a group.
//  • Areas are 0–1 of the picture, measured from the top left: X, Y, width, height
//  • Fit: stretch, fit inside (black bars) or fill (crop)
//  • Edge feather: soft edges on the copied area
// A plugin can't read Resolume's slices, so the areas are set here once – after that it works like a live slice switch.
#include "LPCommon.h"
#include <string>
using namespace ffglex;

enum : FFUInt32 {
	P_A_AMT, P_A_SX, P_A_SY, P_A_SW, P_A_SH, P_A_TX, P_A_TY, P_A_TW, P_A_TH, P_A_FIT,
	P_B_AMT, P_B_SX, P_B_SY, P_B_SW, P_B_SH, P_B_TX, P_B_TY, P_B_TW, P_B_TH, P_B_FIT,
	P_FEATHER, P_BEHIND, P_COUNT
};

class LPAreaCopy : public CFFGLPlugin
{
public:
	LPAreaCopy()
	{
		SetMinInputs( 1 ); SetMaxInputs( 1 );
		static const char* const nm[ 2 ][ 10 ] = {
			{ "A: amount", "A: from X", "A: from Y", "A: from width", "A: from height", "A: to X", "A: to Y", "A: to width", "A: to height", "A: fit" },
			{ "B: amount", "B: from X", "B: from Y", "B: from width", "B: from height", "B: to X", "B: to Y", "B: to width", "B: to height", "B: fit" } };
		for( int c = 0; c < 2; ++c )
		{
			const int o = c * 10;
			for( int i = 0; i < 9; ++i ) SetParamInfof( o + i, nm[ c ][ i ], FF_TYPE_STANDARD );
			SetOptionParamInfo( o + 9, nm[ c ][ 9 ], 3, p[ o + 9 ] );
			SetParamElementInfo( o + 9, 0, "Stretch", 0.f ); SetParamElementInfo( o + 9, 1, "Fit inside", 1.f ); SetParamElementInfo( o + 9, 2, "Fill (crop)", 2.f );
		}
		SetParamInfof( P_FEATHER, "Edge feather", FF_TYPE_STANDARD );
		SetOptionParamInfo( P_BEHIND, "Under the copy", 2, p[ P_BEHIND ] );
		SetParamElementInfo( P_BEHIND, 0, "Fade from the area's own content", 0.f ); SetParamElementInfo( P_BEHIND, 1, "Black", 1.f );
	}
	FFResult InitGL( const FFGLViewportStruct* vp ) override
	{
		if( !sh.Compile( lp::VS, FS.c_str() ) || !quad.Initialise() ){ DeInitGL(); return FF_FAIL; }
		return CFFGLPlugin::InitGL( vp );
	}
	FFResult DeInitGL() override { sh.FreeGLResources(); quad.Release(); return FF_SUCCESS; }
	FFResult SetFloatParameter( unsigned int i, float v ) override { if( i >= P_COUNT ) return FF_FAIL; p[ i ] = v; return FF_SUCCESS; }
	float GetFloatParameter( unsigned int i ) override { return i < P_COUNT ? p[ i ] : 0.f; }
	FFResult ProcessOpenGL( ProcessOpenGLStruct* pGL ) override
	{
		if( pGL->numInputTextures < 1 || pGL->inputTextures[ 0 ] == NULL ) return FF_FAIL;
		const FFGLTextureStruct& in = *pGL->inputTextures[ 0 ];
		const FFGLTexCoords maxUV = GetMaxGLTexCoords( in );
		glViewport( currentViewport.x, currentViewport.y, currentViewport.width, currentViewport.height );
		ScopedShaderBinding sb( sh.GetGLID() );
		lp::TexUnits tu; tu.Bind( 0, in.Handle );
		sh.Set( "InputTexture", 0 ); sh.Set( "MaxUV", maxUV.s, maxUV.t );
		sh.Set( "Res", (float)currentViewport.width, (float)currentViewport.height );
		float S[ 8 ], T[ 8 ], A[ 2 ], F[ 2 ];
		for( int c = 0; c < 2; ++c )
		{
			const int o = c * 10;
			S[ c * 4 ] = p[ o + 1 ]; S[ c * 4 + 1 ] = p[ o + 2 ]; S[ c * 4 + 2 ] = std::max( p[ o + 3 ], .002f ); S[ c * 4 + 3 ] = std::max( p[ o + 4 ], .002f );
			T[ c * 4 ] = p[ o + 5 ]; T[ c * 4 + 1 ] = p[ o + 6 ]; T[ c * 4 + 2 ] = std::max( p[ o + 7 ], .002f ); T[ c * 4 + 3 ] = std::max( p[ o + 8 ], .002f );
			A[ c ] = p[ o ]; F[ c ] = p[ o + 9 ];
		}
		glUniform4fv( sh.FindUniform( "Src" ), 2, S );
		glUniform4fv( sh.FindUniform( "Dst" ), 2, T );
		glUniform1fv( sh.FindUniform( "Amt" ), 2, A );
		glUniform1fv( sh.FindUniform( "Fit" ), 2, F );
		sh.Set( "Feather", p[ P_FEATHER ] * p[ P_FEATHER ] * .2f ); sh.Set( "Behind", p[ P_BEHIND ] );
		quad.Draw();
		return FF_SUCCESS;
	}

private:
	// A: the back wall of the LED strip (whole picture height) onto the whole picture, faded out. B: off
	float p[ P_COUNT ] = { 0.f, .375f, 0.f, .25f, 1.f, 0.f, 0.f, 1.f, 1.f, 0.f,
	                       0.f, 0.f, 0.f, .5f, 1.f, .5f, 0.f, .5f, 1.f, 0.f,  .1f, 0.f };
	FFGLShader sh; FFGLScreenQuad quad;
	static const std::string FS;
};

const std::string LPAreaCopy::FS = std::string( R"(#version 410 core
uniform sampler2D InputTexture; uniform vec2 MaxUV, Res;
uniform vec4 Src[2], Dst[2]; uniform float Amt[2], Fit[2]; uniform float Feather, Behind;
in vec2 uv; out vec4 fragColor;
vec4 inTex(vec2 tl){ return texture(InputTexture, vec2(tl.x, 1. - tl.y) * MaxUV); }   // top-left coordinates
void main(){
  vec2 p = vec2(uv.x, 1. - uv.y);
  vec4 c = inTex(p);
  for(int k = 0; k < 2; k++){
    if(Amt[k] <= 0.) continue;
    vec4 d = Dst[k], s = Src[k];
    vec2 l = (p - d.xy) / d.zw;                                     // 0..1 inside the target area
    if(any(lessThan(l, vec2(0.))) || any(greaterThan(l, vec2(1.)))) continue;
    // soft edge, the same width in pixels on every side
    vec2 px = min(l, 1. - l) * d.zw * Res; float fw = Feather * min(d.z * Res.x, d.w * Res.y);
    float edge = fw < .5 ? 1. : smoothstep(0., fw, min(px.x, px.y));
    // fit: compare the areas' shapes in pixels
    float ra = (s.z * Res.x) / (s.w * Res.y), rb = (d.z * Res.x) / (d.w * Res.y);
    vec2 q = l; float inside = 1.;
    if(Fit[k] > .5 && Fit[k] < 1.5){                              // fit inside: black bars
      if(ra > rb) q.y = (l.y - .5) * (ra / rb) + .5; else q.x = (l.x - .5) * (rb / ra) + .5;
      if(any(lessThan(q, vec2(0.))) || any(greaterThan(q, vec2(1.)))) inside = 0.;
    } else if(Fit[k] > 1.5){                                      // fill: crop the source
      if(ra > rb) q.x = (l.x - .5) * (rb / ra) + .5; else q.y = (l.y - .5) * (ra / rb) + .5;
    }
    vec4 copy = inTex(s.xy + clamp(q, 0., 1.) * s.zw) * inside;
    vec4 under = Behind > .5 ? vec4(0., 0., 0., c.a) : c;
    c = mix(under, copy, Amt[k] * edge);
  }
  fragColor = c;
}
)" );

static CFFGLPluginInfo PluginInfo( PluginFactory< LPAreaCopy >, "LPAC", "LP Area Copy", 2, 1, 1, 0, FF_EFFECT,
	"Copies one area of the picture (e.g. the LED back wall) into another (e.g. the projector), scaled, with a fader – a small StageFlow", "Lightpad by Ignition House" );
