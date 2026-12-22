// Minimal FFGL host, behaving like Resolume: instantiate with defaults, set beat info + FFT, process frames, read pixels.
#include <ffgl/FFGL.h>
#include <dlfcn.h>
#include <cstdio>
#include <cstdlib>
#include <cmath>
#include <vector>
#include <algorithm>
#include <cstring>
#include <string>
typedef void* EGLDisplay; typedef void* EGLConfig; typedef void* EGLContext; typedef int EGLint; typedef unsigned EGLenum; typedef unsigned EGLBoolean;
static void* (*gp)(const char*);
int main(int argc, char** argv){
  void* e = dlopen("libEGL.so.1", RTLD_NOW); gp = (void*(*)(const char*))dlsym(e, "eglGetProcAddress");
  auto getPlat = (EGLDisplay(*)(EGLenum, void*, const EGLint*))gp("eglGetPlatformDisplayEXT");
  auto init = (EGLBoolean(*)(EGLDisplay, EGLint*, EGLint*))dlsym(e, "eglInitialize");
  auto bind = (EGLBoolean(*)(EGLenum))dlsym(e, "eglBindAPI");
  auto choose = (EGLBoolean(*)(EGLDisplay, const EGLint*, EGLConfig*, EGLint, EGLint*))dlsym(e, "eglChooseConfig");
  auto cc = (EGLContext(*)(EGLDisplay, EGLConfig, EGLContext, const EGLint*))dlsym(e, "eglCreateContext");
  auto mc = (EGLBoolean(*)(EGLDisplay, void*, void*, EGLContext))dlsym(e, "eglMakeCurrent");
  EGLDisplay dpy = getPlat(0x31DD, 0, 0); EGLint a, b; init(dpy, &a, &b); bind(0x30A2);
  EGLint ca[] = { 0x3040, 8, 0x3038 }; EGLConfig cfg; EGLint n = 0; choose(dpy, ca, &cfg, 1, &n);
  EGLint ctxa[] = { 0x3098, 4, 0x30FB, 1, 0x30FD, 1, 0x3038 };
  EGLContext ctx = cc(dpy, n ? cfg : 0, 0, ctxa); mc(dpy, 0, 0, ctx);

  void* pl = dlopen(argv[1], RTLD_NOW); if(!pl){ printf("dlopen: %s\n", dlerror()); return 1; }
  ((void(*)(void*(*)(const char*)))dlsym(pl, "shim_load"))(gp);
  auto PM = (FF_Main_FuncPtr)dlsym(pl, "plugMain");
  // GL entry points for the host itself
  #define L(T, name) auto name = (T)gp(#name)
  L(void(*)(GLsizei, GLuint*), glGenFramebuffers); L(void(*)(GLenum, GLuint), glBindFramebuffer); L(void(*)(GLenum, GLenum, GLenum, GLuint, GLint), glFramebufferTexture2D);
  L(void(*)(GLsizei, GLuint*), glGenVertexArrays); L(void(*)(GLuint), glBindVertexArray);
  FFMixed in; in.UIntValue = 0;
  PluginInfoStruct* info = (PluginInfoStruct*)PM(FF_GET_INFO, in, 0).PointerValue;
  printf("plugin %.16s\n", info->PluginName); const bool source = info->PluginType == FF_SOURCE;
  if(PM(FF_INITIALISE_V2, in, 0).UIntValue != FF_SUCCESS){ puts("initialise FAIL"); return 1; }
  unsigned np = PM(FF_GET_NUM_PARAMETERS, in, 0).UIntValue; int fftIdx = -1;
  for(unsigned i = 0; i < np; i++){ in.UIntValue = i; unsigned t = PM(FF_GET_PARAMETER_TYPE, in, 0).UIntValue; const char* nm = (const char*)PM(FF_GET_PARAMETER_NAME, in, 0).PointerValue;
    if(t == FF_TYPE_BUFFER) fftIdx = i; printf("  param %u type %u %.16s\n", i, t, nm); }
  const int W = 640, H = 360;
  // input: coloured bars + moving box
  std::vector<unsigned char> px(W * H * 4);
  for(int y = 0; y < H; y++) for(int x = 0; x < W; x++){ unsigned char* p = &px[(y * W + x) * 4]; p[0] = (x * 255) / W; p[1] = (y * 255) / H; p[2] = ((x / 40 + y / 40) & 1) ? 200 : 60; p[3] = 255; }
  GLuint tin, tout, fbo; glGenTextures(1, &tin); glBindTexture(GL_TEXTURE_2D, tin);
  glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, px.data()); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR); glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, GL_LINEAR);
  glGenTextures(1, &tout); glBindTexture(GL_TEXTURE_2D, tout); glTexImage2D(GL_TEXTURE_2D, 0, GL_RGBA8, W, H, 0, GL_RGBA, GL_UNSIGNED_BYTE, 0);
  glBindTexture(GL_TEXTURE_2D, 0);
  glGenFramebuffers(1, &fbo); glBindFramebuffer(GL_FRAMEBUFFER, fbo); glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, tout, 0);
  GLuint vao; glGenVertexArrays(1, &vao); glBindVertexArray(vao);   // hosts keep a VAO bound in core profile
  glViewport(0, 0, W, H);
  FFGLViewportStruct vp = { 0, 0, W, H }; in.PointerValue = &vp;
  FFInstanceID inst = (FFInstanceID)PM(FF_INSTANTIATE_GL, in, 0).PointerValue;
  if(!inst || inst == (FFInstanceID)(size_t)FF_FAIL){ puts("INSTANTIATE_GL FAIL"); return 2; }
  puts("instantiated OK");
  // optional param overrides: idx=value
  for(int i = 3; i < argc; i++){ unsigned idx; float v; if(sscanf(argv[i], "%u=%f", &idx, &v) == 2){ SetParameterStruct s; s.ParameterNumber = idx; memcpy(&s.NewParameterValue.UIntValue, &v, 4); in.PointerValue = &s; PM(FF_SET_PARAMETER, in, inst); } }
  FFGLTextureStruct ts = { W, H, W, H, tin }; FFGLTextureStruct* tsp = &ts;
  ProcessOpenGLStruct pgl = { source ? 0u : 1u, source ? nullptr : &tsp, fbo };
  if(source) std::fill(px.begin(), px.end(), 0);   // a source is compared with black
  const float bpm = 128; const int frames = 120; double avgDiff = 0; std::vector<unsigned char> out(W * H * 4);
  for(int f = 0; f < frames; f++){
    double t = f / 60.0; SetBeatinfoStruct bi = { bpm, (float)fmod(t * bpm / 60 / 4, 1.0) }; in.PointerValue = &bi; PM(FF_SET_BEATINFO, in, inst);
    double kickPh = fmod(t, 60.0 / bpm);
    if(fftIdx >= 0) for(int k = 0; k < 512; k++){ float v = 0.02f + (k < 30 ? 0.6f * (float)exp(-kickPh * 18) + .1f : 0); SetParameterElementValueStruct sv; sv.ParameterNumber = fftIdx; sv.ElementNumber = k; memcpy(&sv.NewParameterValue.UIntValue, &v, 4); in.PointerValue = &sv; PM(FF_SET_PARAMETER_ELEMENT_VALUE, in, inst); }
    { // a white box moves across the input, so effects that react to motion have something to see
      std::vector<unsigned char> fr(px); const char* seq = getenv("LP_INPUT");
      if(seq && !source){ char fn[512]; snprintf(fn, sizeof fn, seq, f); FILE* fi = fopen(fn, "rb"); int iw, ih, mx;   // a picture sequence (P6, W x H)
        if(fi && fscanf(fi, "P6 %d %d %d", &iw, &ih, &mx) == 3 && iw == W && ih == H){ fgetc(fi);
          for(int y = 0; y < H; y++) for(int x = 0; x < W; x++){ unsigned char* q = &fr[((H - 1 - y) * W + x) * 4]; fread(q, 1, 3, fi); q[3] = 255; } }
        if(fi) fclose(fi); }
      int bx = 40 + (f * 4) % (W - 140), by = H / 2 - 50;
      if(!source && !seq) for(int y = by; y < by + 100; y++) for(int x = bx; x < bx + 80; x++){ unsigned char* q = &fr[(y * W + x) * 4]; q[0] = q[1] = q[2] = 255; }
      glBindTexture(GL_TEXTURE_2D, tin); glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, W, H, GL_RGBA, GL_UNSIGNED_BYTE, fr.data()); glBindTexture(GL_TEXTURE_2D, 0); }
    glBindFramebuffer(GL_FRAMEBUFFER, fbo); glClearColor(0, 0, 0, 0); glClear(GL_COLOR_BUFFER_BIT);
    in.PointerValue = &pgl; unsigned r = PM(FF_PROCESS_OPENGL, in, inst).UIntValue;
    if(r != FF_SUCCESS){ printf("process FAIL frame %d\n", f); return 3; }
    glBindFramebuffer(GL_FRAMEBUFFER, fbo); glReadPixels(0, 0, W, H, GL_RGBA, GL_UNSIGNED_BYTE, out.data());
    double d = 0; for(int i = 0; i < W * H * 4; i += 4) for(int c = 0; c < 3; c++) d += fabs((double)out[i + c] - px[i + c]);
    d /= W * H * 3; avgDiff += d;
    if(f % 15 == 0){ char fn[256]; snprintf(fn, sizeof fn, "%s_%03d.ppm", argv[2], f); FILE* o = fopen(fn, "wb"); fprintf(o, "P6 %d %d 255\n", W, H);
      for(int y = H - 1; y >= 0; y--) for(int x = 0; x < W; x++) fwrite(&out[(y * W + x) * 4], 1, 3, o); fclose(o); printf("  frame %3d diff %.1f\n", f, d); }
  }
  printf("RESULT avg diff from input: %.1f (0 = no visible effect)\n", avgDiff / frames);
  in.UIntValue = 0; PM(FF_DEINSTANTIATE_GL, in, inst); PM(FF_DEINITIALISE, in, 0);
}
