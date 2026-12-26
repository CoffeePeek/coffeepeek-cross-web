#version 300 es
precision highp float; precision highp int;
uniform vec2 uRes; uniform int uFrame; uniform int uObj; uniform vec4 uCam; /* yaw, pitch, dist, targetY */
uniform sampler2D uLabel; out vec4 o;
uint S; float rnd(){ S=S*747796405u+2891336453u; uint w=((S>>((S>>28u)+4u))^S)*277803737u; return float((w>>22u)^w)/4294967296.; }
const float PI=3.14159265;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h1(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float noise(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); vec2 e=vec2(0,1); vec3 k=vec3(1,57,113);
  #define H(q) fract(sin(dot(i+q,k))*43758.5453)
  return mix(mix(mix(H(e.xxx),H(e.yxx),f.x),mix(H(e.xyx),H(e.yyx),f.x),f.y),mix(mix(H(e.xxy),H(e.yxy),f.x),mix(H(e.xyy),H(e.yyy),f.x),f.y),f.z); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float box(vec3 p,vec3 b,float r){ vec3 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float rect(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float seg(vec2 p,vec2 a,vec2 b){ vec2 q=p-a,d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.)); }
float cap(vec3 p,vec3 a,vec3 b,float ra,float rb){ vec3 q=p-a,d=b-a; float h=clamp(dot(q,d)/dot(d,d),0.,1.); return length(q-d*h)-mix(ra,rb,h); }
/* solid of revolution: cone frustum, y in [a.y,b.y] */
float frus(vec2 q,float r0,float r1,float y0,float y1,float r){ float t=clamp((q.y-y0)/(y1-y0),0.,1.); float R=mix(r0,r1,t); float k=(y1-y0)/length(vec2(y1-y0,r1-r0));
  vec2 d=vec2((q.x-R)*k+r,abs(q.y-(y0+y1)*.5)-(y1-y0)*.5+r); return length(max(d,0.))+min(max(d.x,d.y),0.)-r; }
float crease(float x){ return .085*sin(x*2.6+.2)-.01; }
/* the cup's bowl: a rounded, slightly squared-off profile */
float bowl(vec2 q){ vec2 k=vec2(q.x/.86,min(q.y-.42,0.)/.95); return (pow(pow(k.x,2.5)+pow(-k.y,2.5),.4)-1.)*.86+max(q.y-.42,0.)*.0; }
vec2 U(vec2 a,vec2 b){ return a.x<b.x?a:b; }

/* ids: 1 bean 2 white paper 3 lid black 4 sleeve 5 ceramic 6 coffee 7 copper 8 wood 9 steel 10 black plastic 11 GLASS 12 smoke GLASS 13 bag 14 crema 15 gold 16 label 17 leather */
/* balloon letters, drawn as fat tubes: 0 C, 1 O, 2 F, 3 E, 4 P, 5 K */
const float TR=.325;
float tube(vec2 p,vec2 a,vec2 b){ return seg(p,a,b); }
float arc(vec2 p,vec2 r,float open){ float k=min(r.x,r.y); vec2 e=p/r; float a=atan(e.y,e.x); a=abs(a)<open?sign(a+1e-6)*open:a; return length(p-r*vec2(cos(a),sin(a))); }
float letter(int g,vec3 p){ const float K=.10; float h=.74; vec2 q=p.xy; float bulge=.03*cos(q.x*1.7)*cos(q.y*1.5); float d;
  #define T(x) (length(vec2(x,p.z*.92))-TR-bulge)
  if(g==0) d=T(arc(q,vec2(.60,.72),.80));
  else if(g==1) d=T(arc(q,vec2(.60,.72),0.));
  else if(g==2){ d=T(seg(q,vec2(-.42,-.76),vec2(-.42,h))); d=smin(d,T(seg(q,vec2(-.42,h),vec2(.44,h))),K); d=smin(d,T(seg(q,vec2(-.42,-.04),vec2(.30,-.04))),K); }
  else if(g==3){ d=T(seg(q,vec2(-.42,-h),vec2(-.42,h))); d=smin(d,T(seg(q,vec2(-.42,h),vec2(.42,h))),K); d=smin(d,T(seg(q,vec2(-.42,0.),vec2(.32,0.))),K); d=smin(d,T(seg(q,vec2(-.42,-h),vec2(.44,-h))),K); }
  else if(g==4){ d=T(seg(q,vec2(-.42,-.76),vec2(-.42,h))); d=smin(d,T(arc(q-vec2(-.02,.28),vec2(.46,.46),0.)),K); }
  else { d=T(seg(q,vec2(-.42,-.76),vec2(-.42,h))); d=smin(d,T(seg(q,vec2(-.30,-.02),vec2(.44,.74))),K); d=smin(d,T(seg(q,vec2(-.18,.02),vec2(.50,-.74))),K); }
  #undef T
  return d; }
float word(vec3 p){ float d=1e5; const int G[10]=int[10](0,1,2,2,3,3,4,3,3,5);
  const float X[10]=float[10](-4.14,-2.17,-.41,1.18,2.76,4.34,-3.06,-1.06,.98,3.00); const float Y[10]=float[10](1.42,1.36,1.46,1.40,1.45,1.38,-1.20,-1.30,-1.22,-1.30); const float A[10]=float[10](.10,-.06,.05,-.08,.06,-.09,.08,-.05,.07,-.08);
  for(int i=0;i<10;i++){ float s=i<6?1.:1.24; vec3 q=(p-vec3(X[i],Y[i],i<6?0.:.25))/s; float b=length(q)-1.45; if(b*s>d) continue; if(b>.25){ d=min(d,b*s+.1); continue; } q.xy*=rot(A[i]); q.xz*=rot(A[(i+3)%10]*1.6); d=min(d,letter(G[i],q)*s); }
  return d; }
/* lower-case balloon letters: 0 c, 1 o, 2 f, 3 e, 4 p, 5 k, 6 full stop. G is the hit point in its letter's own space, GI the letter's place in the name */
vec3 G; int GI;
float ring(vec2 p,float r,float mid,float open){ p*=rot(mid); return arc(p,vec2(r),open); }
float small(int g,vec3 p){ const float K=.13; vec2 q=p.xy; float bulge=.022*cos(q.x*2.1)*cos(q.y*1.9); float d;
  #define T(x,w) (length(vec2(x,p.z*.90))-(w)-bulge)
  if(g==0) d=T(ring(q,.68,0.,.78),.30);
  else if(g==1) d=T(ring(q,.68,0.,0.),.30);
  else if(g==2){ d=T(seg(q,vec2(-.14,-.68),vec2(-.14,.80)),.29); d=smin(d,T(ring(q-vec2(.25,.80),.39,1.35,1.72),.27),K); d=smin(d,T(seg(q,vec2(-.52,.26),vec2(.34,.26)),.235),K); }
  else if(g==3){ d=T(ring(q,.70,.46,.40),.275); d=smin(d,T(seg(q,vec2(-.62,-.06),vec2(.66,-.06)),.20),.09); }
  else if(g==4){ d=T(seg(q,vec2(-.66,.66),vec2(-.66,-1.22)),.29); d=smin(d,T(ring(q,.68,0.,0.),.285),K); }
  else if(g==5){ d=T(seg(q,vec2(-.52,-.68),vec2(-.52,1.16)),.29); d=smin(d,T(seg(q,vec2(-.36,-.04),vec2(.46,.62)),.27),K); d=smin(d,T(seg(q,vec2(-.10,.10),vec2(.54,-.68)),.28),K); }
  else d=length(q)<9.?length(p-vec3(0,-.60,0))-.37:1e3;
  #undef T
  return d; }
float drip(vec3 q,int i){ float k=float(i)*2.4; return .12-.30*pow(.5+.5*sin(q.x*7.4+k),1.7)-.16*pow(.5+.5*sin(q.x*3.1+k*1.7),2.)+.03*sin(q.x*2.+k); }
vec2 cafe(vec3 p);
vec2 name(vec3 p){ vec2 r=vec2(1e5,0); int st=uObj-12; vec3 bg; int bi=0;
  const int L[11]=int[11](0,1,2,2,3,3,4,3,3,5,6);
  const float X[11]=float[11](-4.12,-2.14,-.42,.94,2.50,4.36,-3.62,-1.46,.66,2.70,4.32);
  const float Y[11]=float[11](1.46,1.40,1.50,1.44,1.48,1.40,-1.14,-1.20,-1.12,-1.18,-1.16); const float A[11]=float[11](.08,-.05,.05,-.07,.06,-.08,.05,-.05,.06,-.06,0.);
  for(int i=0;i<11;i++){ float s=i<6?1.:1.20; vec3 q=(p-vec3(X[i],Y[i],i<6?0.:.28))/s; float b=length(q)-1.95; if(b*s>r.x) continue; if(b>.25){ if(b*s+.1<r.x) r=vec2(b*s+.1,0.); continue; }
    q.xy*=rot(A[i]); q.xz*=rot(A[(i+3)%11]*1.4); vec2 h;
    if(st==3&&i==1){ vec3 c=q*mat3(1,0,0,0,1,0,0,0,1); c.yz*=rot(-1.36); c.xz*=rot(-.62); h=cafe(c/1.10); h.x*=1.10; if(h.x*s<r.x){ r=vec2(h.x*s,h.y); bg=c/1.10; bi=i; } continue; }
    if(st==0&&i==10){ /* the full stop is a green bean */ vec3 c=(q-vec3(.02,-.56,.1)); c.xy*=rot(.9); c/=.46; float w=length(c/vec3(1.,.76,.6)); float d=(w-1.)*w/length(c/vec3(1.,.58,.36)+1e-5); d+=.16*exp(-abs(c.y-.06*sin(c.x*2.6))/.07)*smoothstep(0.,.14,c.z); h=vec2(d*.46*.4,24); }
    else { float d=small(L[i],q); if(st==2){ d-=.05*smoothstep(-.03,.05,q.y-drip(q,i)); d*=.8; } h=vec2(d,st==0?23.:st==1?(i==10?15.:25.):st==2?26.:27.); }
    if(h.x*s<r.x){ r=vec2(h.x*s,h.y); bg=q; bi=i; }
    if(st<2&&(i==7||i==8)){ /* eyes in the double e */ vec3 e=q-vec3(0.,.33,.20); float d=length(e)-.335; if(d*s<r.x){ r=vec2(d*s,28); bg=e; bi=i; } } }
  G=bg; GI=bi; return r; }
vec2 mObj(vec3 p){
  vec2 q=vec2(length(p.xz),p.y); vec2 r=vec2(1e5,0);
  if(uObj==0){ /* bean: domed back, flatter face, lips rolling into a deep crease */
    vec3 e=p; float cy=crease(p.x); float dy=abs(p.y-cy); float end=smoothstep(1.02,.72,abs(p.x));
    float zr=mix(.60,.30,smoothstep(-.12,.12,p.z)); e.y*=1.+.10*p.x; float w=length(e/vec3(1.,.735,zr)); float d=(w-1.)*w/length(e/vec3(1.,.54,zr*zr)+1e-5);
    float face=smoothstep(.0,.14,p.z)*end; d+=face*(.15*exp(-dy/.075)+.06*exp(-dy/.26));
    d+=.010*noise(p*vec3(3.,5.,4.)+3.)+.0045*noise(p*vec3(9.,26.,14.))+.0022*noise(p*52.); r=vec2(d*.2,1); }
  else if(uObj==1){ /* takeaway cup */
    r=U(r,vec2(frus(q,.56,.78,-1.25,.8,.03),2)); r=U(r,vec2(frus(q,.655,.775,-.62,.42,.015)-.012,4));
    float l=frus(q,.84,.82,.76,.9,.04); l=min(l,frus(q,.76,.7,.88,1.08,.05)); l=smax(l,-frus(q,.6,.6,1.0,1.3,.03),.05);
    l=max(l,-(length(vec3(p.x*.55,p.y-1.0,p.z-.62)*vec3(1,1,1))-.05)); r=U(r,vec2(l,3)); }
  else if(uObj==2){ /* V60 dripper */
    float a=atan(p.z,p.x); float wall=.045; float cone=abs(seg(q,vec2(.2,-.35),vec2(1.,.85)))-wall;
    float in_=.012*smoothstep(-.2,.2,sin(a*12.+q.y*3.)); cone-=in_*step(0.,(q.x-(.2+(q.y+.35)*.667))*-1.);
    float d=smin(cone,length(q-vec2(1.02,.87))-.06,.05); d=smin(d,rect(q-vec2(.36,-.38),vec2(.45,.045),.04),.1); d=min(d,abs(rect(q-vec2(.27,-.52),vec2(.03,.12),.02)));
    vec3 h=p-vec3(.86,.26,0); float hd=length(vec2(length(h.xy*vec2(1.1,1.))-.33,h.z))-.075; hd=max(hd,-(q.x-.2-(q.y+.35)*.667)); d=smin(d,hd,.06); r=vec2(d*.8,5); }
  else if(uObj==3){ /* aeropress */
    float b=abs(frus(q,.44,.44,-1.0,.62,.02))-.022; b=max(b,-frus(q,.43,.43,.5,.9,.0)); b=max(b,-frus(q,.4,.4,-1.3,-.9,.0)); r=U(r,vec2(b,12));
    float a=atan(p.z,p.x); float hx=q.x*cos(mod(a+PI/6.,PI/3.)-PI/6.); r=U(r,vec2(rect(vec2(hx-.0,p.y+.78),vec2(.72,.05),.04),12));
    r=U(r,vec2(rect(q-vec2(0,.62),vec2(.6,.045),.03),12));
    r=U(r,vec2(frus(q,.36,.36,-.1,1.38,.02),18)); r=U(r,vec2(rect(q-vec2(0,-.18),vec2(.4,.1),.04),10)); r=U(r,vec2(rect(q-vec2(0,1.4),vec2(.52,.05),.04),18));
    r=U(r,vec2(rect(q-vec2(0,-.62),vec2(.4,.34),.01),6)); float kn=.008*sin(a*28.); r=U(r,vec2(rect(q-vec2(0,-1.07),vec2(.53+kn,.09),.03),10)); r.x*=.85; }
  else if(uObj==4){ /* chemex */
    float d=min(seg(q,vec2(.0,-1.2),vec2(.72,-1.2)),seg(q,vec2(.86,-1.02),vec2(.22,.1))); float cr=length(q-vec2(.70,-1.04))-.16; d=min(d,q.x>.7&&q.y<-1.0?abs(cr):1e5);
    d=min(d,seg(q,vec2(.22,.1),vec2(.78,1.3))); r=U(r,vec2(d-.022,11));
    float cf=max(frus(q,.8,.38,-1.15,-.35,.04),q.x-(.86-(q.y+1.02)*.571-.05)); cf=max(cf,q.y+.52); r=U(r,vec2(cf,6));
    float w=abs(seg(q,vec2(.42,-.22),vec2(.24,.09)))-.05; w=min(w,abs(seg(q,vec2(.24,.09),vec2(.39,.4)))-.05); w=max(w,-(abs(p.x)-.018)); r=U(r,vec2(w,8));
    float tie=length(vec2(q.x-.33,p.y-.09))-.035; tie=min(tie,length(vec3(p.x*1.,p.y-.09,p.z-.38))-.075); tie=min(tie,cap(p,vec3(0,.09,.38),vec3(.1,-.2,.5),.025,.02)); tie=min(tie,cap(p,vec3(0,.09,.38),vec3(-.12,-.16,.5),.025,.02)); r=U(r,vec2(tie,17));
    /* paper filter with grounds */
    float f=abs(seg(q,vec2(.2,.16),vec2(.77,1.38)))-.012; r=U(r,vec2(max(f,-(q.y-.45)),2)); r=U(r,vec2(max(frus(q,.3,.6,.42,1.,.02),q.y-.95),6)); r.x*=.9; }
  else if(uObj==5){ /* cezve */
    float d=min(seg(q,vec2(0,-.85),vec2(.72,-.85)),seg(q,vec2(.82,-.72),vec2(.44,.3))); d=min(d,q.x>.68&&q.y<-.7?abs(length(q-vec2(.70,-.73))-.12):1e5); d=min(d,seg(q,vec2(.44,.3),vec2(.6,.62)));
    d-=.035; float hm=.012*noise(vec3(atan(p.z,p.x)*7.,p.y*9.,1.)); d-=hm; float sp=cap(p,vec3(-.45,.52,0),vec3(-.74,.68,0),.1,.05); d=smin(d,max(sp,-(length(p-vec3(-.6,.74,0))-.12)),.08);
    r=vec2(d*.85,7); r=U(r,vec2(rect(q-vec2(0,.42),vec2(.47,.03),.01),14));
    r=U(r,vec2(cap(p,vec3(.5,.42,0),vec3(.95,.62,0),.055,.05),15)); r=U(r,vec2(cap(p,vec3(.95,.62,0),vec3(2.1,1.12,0),.065,.1),8)); }
  else if(uObj==6){ /* moka pot */
    float a=atan(p.z,p.x),k=PI/8.; float oc=q.x*cos(mod(a,2.*k)-k); vec2 w=vec2(oc,p.y);
    float d=frus(w,.72,.5,-1.2,-.22,.02); d=min(d,frus(q,.56,.56,-.24,-.08,.03)); d=min(d,frus(w,.48,.72,-.1,.95,.02));
    float sp=max(frus(vec2(length(vec2(p.x+.68,p.z)),p.y),.02,.22,.45,.95,.01),p.x+.3); d=min(d,sp); r=vec2(d*.9,9);
    float l=frus(w,.74,.2,.96,1.18,.02); r=U(r,vec2(l*.9,9)); r=U(r,vec2(min(length(p-vec3(0,1.34,0))-.11,frus(q,.07,.05,1.15,1.3,.01)),10));
    float hd=min(cap(p,vec3(.6,.82,0),vec3(1.22,.78,0),.075,.085),cap(p,vec3(1.22,.78,0),vec3(1.12,-.28,0),.085,.065)); r=U(r,vec2(hd,10)); r=U(r,vec2(length(p-vec3(-.02,-.7,.66))-.06,15)); }
  else if(uObj==7){ /* coffee bag */
    float t=smoothstep(-1.2,1.15,p.y); float th=mix(.36,.035,pow(t,1.6)); th*=1.-.25*pow(abs(p.x)/.85,3.); float d=box(p,vec3(.82-.02*cos(p.y*5.),1.25,th),.05); d-=.012*noise(vec3(p.x*3.5,p.y*3.,p.z))*(1.+t); d=d*.7;
    r=vec2(d,13); r=U(r,vec2(max(box(p-vec3(0,1.0,0),vec3(.845,.03,.14),.02),-1.),15)); }
  else if(uObj==8){ /* portafilter */
    float d=abs(frus(q,.62,.7,-.18,.2,.03))-.03; d=max(d,-(q.y-.25)*-1.); d=min(d,frus(q,.62,.62,-.2,-.12,.03)); d=max(d,-frus(q,.6,.62,-.1,.6,.01)); d=min(d,length(vec2(q.x-.71,q.y-.2))-.055);
    d=smin(d,cap(p,vec3(0,-.2,0),vec3(0,-.42,0),.13,.11),.1); d=smin(d,cap(p,vec3(0,-.38,0),vec3(-.0,-.55,.24),.08,.07),.06); d=smin(d,cap(p,vec3(0,-.38,0),vec3(-.0,-.55,-.24),.08,.07),.06);
    d=smin(d,cap(p,vec3(.62,-.02,0),vec3(1.1,-.05,0),.1,.09),.06); r=vec2(d*.9,9); r=U(r,vec2(cap(p,vec3(1.12,-.05,0),vec3(2.2,-.16,0),.12,.165)*.95,8)); r=U(r,vec2(length(vec3(p.x-1.13,p.y+.05,p.z))-.13,15));
    r=U(r,vec2((frus(q,.6,.6,-.1,.14,.02)-.03*noise(p*26.))*.7,6)); }
  else if(uObj>=12) r=name(p);
  else if(uObj==9) r=cafe(p);
  else if(uObj==11){ /* COFFEE / PEEK in foil balloons */ r=vec2(word(p)*.8,23); }
  else if(uObj==10){ /* library: rhombicuboctahedron disco ball */
    vec3 a=abs(p); float d=max(max(a.x,max(a.y,a.z)),max(max(a.x+a.y,a.y+a.z),a.x+a.z)*.70711)-1.; d=max(d,(a.x+a.y+a.z)*.57735-1.056); r=vec2(d-.015,20); }
  return r;
}
/* cappuccino in a glazed café cup */
vec2 cafe(vec3 p){ vec2 q=vec2(length(p.xz),p.y); vec2 r=vec2(1e5,0);
    float f=bowl(q); float d=smax(abs(f+.042)-.042,q.y-.44,.075); d=smin(d,rect(q-vec2(.36,-.545),vec2(.05,.05),.03),.07);
    vec3 h=p-vec3(.985,.10,0); h.xy*=rot(-.12); float ring=abs(rect(h.xy,vec2(.255,.265),.21)); float ear=rect(vec2(ring,h.z),vec2(.04,.082),.036); ear=max(ear,-(f+.05)); d=smin(d,ear,.07); r=vec2(d*.8,21);
    r=U(r,vec2(max(f+.075,q.y-.315-.02*smoothstep(.62,.8,q.x))*.8,19));
    if(uObj>=12) return r;
    float s=min(seg(q,vec2(0,-.63),vec2(.50,-.63)),seg(q,vec2(.98,-.55),vec2(1.36,-.40))); s=smin(s,seg(q,vec2(.50,-.63),vec2(.98,-.55)),.05); s=smin(s-.034,rect(q-vec2(.62,-.70),vec2(.03,.04),.02),.05); s=smin(s,length(q-vec2(1.36,-.40))-.044,.03); r=U(r,vec2(s,22));  return r; }
vec2 map(vec3 p){ return mObj(p); }
vec3 nrm(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }

mat3 C;
vec3 dusk(vec3 d){ /* what the balloons reflect: an evening sky over a dark skyline */
  d.xy*=rot(.10); float y=d.y+.05*(noise(d*4.+3.)-.5); vec3 c;
  if(y>-.04){ c=mix(vec3(2.1,1.15,.42),vec3(.62,.34,.18),smoothstep(-.04,.26,y)); c=mix(c,vec3(.30,.20,.16),smoothstep(.22,.48,y)); c=mix(c,vec3(1.45,1.32,1.18),smoothstep(.45,.80,y+.18*(noise(d*3.)-.5))); }
  else { c=mix(vec3(.085,.048,.028),vec3(.24,.125,.055),smoothstep(-.08,-.42,y)); if(uObj==12) c=max(c,vec3(.34,.185,.07)); c=mix(c,vec3(1.35,.78,.26),smoothstep(-.42,-.86,y)); }
  c+=vec3(7.,6.6,6.)*smoothstep(.90,.95,dot(d,normalize(vec3(-.55,.68,.52)))); c+=vec3(3.6,3.2,2.7)*smoothstep(.955,.975,dot(d,normalize(vec3(.62,.50,.55))));
  return c; }
vec3 env(vec3 d){ d=transpose(C)*d; if(uObj==11||uObj==12) return dusk(d); /* camera space studio */
  vec3 c=mix(vec3(.09,.06,.045),vec3(.34,.32,.31),smoothstep(-.7,.8,d.y));
  float k=smoothstep(.62,.72,dot(d,normalize(vec3(-.65,.75,.55)))); c+=k*vec3(5.6,5.2,4.6);
  float s=smoothstep(.1,.02,abs(dot(d,normalize(vec3(.78,0,.62)))-.0+0.)-.02)*0.; c+=s;
  c+=vec3(7.,5.6,3.6)*smoothstep(.86,.93,dot(d,normalize(vec3(.95,.15,-.12))));
  c+=vec3(3.2,3.1,3.)*smoothstep(.9,.95,dot(d,normalize(vec3(-.95,-.05,-.2))));
  c+=vec3(1.9,1.1,.3)*smoothstep(.6,1.,dot(d,normalize(vec3(.35,-.9,.35))));
  c+=vec3(.42,.40,.38)*smoothstep(.2,1.,d.z); return c; }
const vec3 AMBER=vec3(.57,.268,.004);
struct M{ vec3 a; float ro; float me; float sp; vec3 em; };
vec3 wood(vec3 p){ float g=noise(vec3(p.x*2.,p.y*14.,p.z*14.)+noise(p*3.)*2.); return mix(vec3(.23,.095,.035),vec3(.5,.25,.1),g); }
M mat(float id,vec3 p,vec3 n){ if(uObj>=12){ map(p); if(id<23.||id==28.) p=G; } M m=M(vec3(.8),.5,0.,.04,vec3(0)); float a=atan(p.x,p.z);
  if(id==1.){ float g=noise(p*vec3(4.,11.,7.)),f=noise(p*vec3(16.,40.,30.)); float dy=abs(p.y-crease(p.x)); float in_=smoothstep(.050,.012,dy+.03*(f-.5))*smoothstep(.02,.12,p.z)*smoothstep(1.,.8,abs(p.x));
    m.a=mix(vec3(.044,.0155,.0062),vec3(.098,.037,.0145),g*.75+f*.25); m.a=mix(m.a,mix(vec3(.22,.115,.05),vec3(.42,.26,.135),f),in_*.85); m.ro=.42; m.sp=.032; }
  else if(id==2.){ m.a=vec3(.86,.83,.78); m.ro=.55; }
  else if(id==3.){ m.a=vec3(.018,.015,.014); m.ro=.28; m.sp=.05; }
  else if(id==4.){ m.a=vec3(.80,.37,.012); m.ro=.7; m.sp=.02; vec2 uv=vec2(a/1.7+.5,(p.y+.62)/1.04); if(uv.x>0.&&uv.x<1.) m.a=mix(m.a,vec3(.035,.022,.016),texture(uLabel,uv).r); float rib=sin(p.y*0.+a*110.); m.a*=.95+.05*rib; }
  else if(id==5.){ m.a=vec3(.87,.84,.79); m.ro=.09; m.sp=.05; }
  else if(id==6.){ m.a=mix(vec3(.05,.02,.009),vec3(.12,.05,.022),noise(p*30.)); m.ro=.5; if(uObj==4&&p.y<.2||uObj==3){ m.a=vec3(.05,.017,.006); m.ro=.08; } }
  else if(id==7.){ m.a=vec3(.93,.50,.30)*(.9+.1*noise(p*6.)); m.me=1.; m.ro=.17; }
  else if(id==8.){ m.a=wood(uObj==4?p.yxz:p); m.ro=.3; }
  else if(id==9.){ m.a=vec3(.82,.81,.79); m.me=1.; m.ro=.16; }
  else if(id==10.){ m.a=vec3(.02,.017,.016); m.ro=.33; }
  else if(id==13.){ m.a=vec3(.03,.018,.013); m.ro=.4; m.sp=.05; vec2 uv=p.xy/vec2(1.16,1.16)+vec2(.5,.62); if(p.z>0.&&uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ m.a=vec3(.80,.37,.012); m.ro=.55; m.a=mix(m.a,vec3(.035,.022,.016),texture(uLabel,uv).g); } }
  else if(id==14.){ float s=noise(p*9.+noise(p*5.)*3.); m.a=mix(vec3(.28,.12,.035),vec3(.55,.3,.11),s); m.ro=.4; }
  else if(id==15.){ m.a=vec3(.93,.53,.11); m.me=1.; m.ro=.2; }
  else if(id==17.){ m.a=vec3(.2,.085,.03); m.ro=.6; }
  else if(id==18.){ m.a=vec3(.05,.045,.042); m.ro=.2; }
  else if(id==19.){ /* crema with a poured rosetta */
    vec2 u=p.xz/.80; float y=uCam.x-.22; vec2 v=vec2(dot(u,vec2(cos(y),-sin(y))),-dot(u,vec2(sin(y),cos(y)))); v+=.035*(vec2(noise(p*5.),noise(p*5.+9.))-.5); float x=abs(v.x);
    float t=clamp((v.y+.70)/1.30,0.,1.); float wd=.60*pow(sin(PI*pow(t,.72)),.75); float leaf=smoothstep(.0,.05,wd-x)*step(-.70,v.y)*step(v.y,.60);
    float ph=(v.y-.95*x+.55*x*x)*27.; float st=smoothstep(-.62,-.30,sin(ph)-.45*smoothstep(.12,.0,wd-x)); float art=leaf*st;
    vec2 hv=v-vec2(0,.44); float heart=length(vec2(hv.x*1.05,hv.y-.55*sqrt(abs(hv.x)*.32+.002)+.10))-.205; art=max(art*smoothstep(-.01,.05,heart),smoothstep(.012,-.012,heart));
    art*=mix(1.,smoothstep(.004,.022,x),step(v.y,.30)); art=max(art,smoothstep(.02,.0,abs(length(u)-1.02)-.02)*.35); float n1=noise(p*7.),n2=noise(p*60.);
    vec3 cr=mix(vec3(.235,.082,.020),vec3(.40,.165,.045),n1*.6+.25*n2); cr=mix(cr,vec3(.17,.055,.014),smoothstep(.72,1.,length(u))*.6); m.a=mix(cr,vec3(.90,.79,.62),clamp(art,0.,1.)); m.ro=.33; m.sp=.04; }
  else if(id==20.){ /* facets split into small mirror triangles */ vec3 t=normalize(cross(n,abs(n.y)>.9?vec3(1,0,0):vec3(0,1,0))),b=cross(n,t); vec2 u=vec2(dot(p,t),dot(p,b))*4.83; vec2 f=fract(u),i=floor(u); float side=step(f.x+f.y,1.); float ln=min(min(min(f.x,1.-f.x),min(f.y,1.-f.y)),abs(f.x+f.y-1.)*.7); float h=h1(i+side*17.+floor(n.xy*9.)); m.me=1.; m.a=ln<.035?vec3(.06,.04,.03):mix(vec3(.95,.72,.34),vec3(.95,.9,.82),h); m.ro=ln<.035?.5:.05; m.sp=h; }
  else if(id==21.){ vec2 q=vec2(length(p.xz),p.y); bool in_=bowl(q)<-.030&&p.y>-.4; m.a=in_?vec3(.88,.85,.80):uObj==15?AMBER:vec3(.80,.385,.018); m.ro=.16; m.sp=.045; }
  else if(id==23.){ m.a=vec3(.96,.94,.91); m.me=1.; m.ro=.05; }
  else if(id==24.){ m.a=mix(vec3(.22,.30,.06),vec3(.36,.44,.12),noise(p*6.)); m.ro=.3; m.sp=.05; }
  else if(id==25.){ m.a=vec3(.165,.215,.042); m.ro=.10; m.sp=.055; }
  else if(id==26.){ float k=smoothstep(-.008,.012,G.y-drip(G,GI)); m.a=mix(mix(vec3(.40,.165,.045),vec3(.50,.23,.075),noise(p*3.)),vec3(.88,.82,.72),k); m.ro=mix(.10,.16,k); m.sp=.05; }
  else if(id==27.){ m.a=AMBER; m.ro=.10; m.sp=.045; }
  else if(id==28.){ /* eye: white, brown iris, pupil and a glint */ vec3 e=normalize(p); vec3 look=normalize(vec3(-.16,-.10,1.)); float k=acos(clamp(dot(e,look),-1.,1.)); m.a=vec3(.90,.88,.84); m.a=mix(m.a,vec3(.10,.038,.012),smoothstep(.74,.70,k)); m.a=mix(m.a,vec3(.006),smoothstep(.50,.46,k)); if(acos(dot(e,normalize(vec3(-.36,.22,1.))))<.15) m.em=vec3(1.7); m.ro=.04; m.sp=.05; }
  else if(id==22.){ m.a=vec3(.80,.385,.018); m.ro=.18; m.sp=.045; }
  return m; }
bool march(vec3 ro,vec3 rd,float tm,out float t,out float id){ t=0.; for(int i=0;i<420;i++){ vec3 p=ro+rd*t; vec2 h=map(p); float d=abs(h.x); if(d<.0006&&h.y>0.){ id=h.y; return true; } t+=max(d,.0004)*.92; if(t>tm) break; } return false; }
vec3 cosd(vec3 n){ float a=2.*PI*rnd(),z=2.*rnd()-1.; return normalize(n+vec3(sqrt(1.-z*z)*vec2(cos(a),sin(a)),z)*.999); }
vec4 trace(vec3 ro,vec3 rd){ vec3 T=vec3(1),L=vec3(0); float far=22.; bool pure=true; bool glassRef=false;
  for(int b=0;b<12;b++){ float t,id; bool hit=march(ro,rd,far,t,id);
    if(!hit){ vec3 e=env(rd); if(pure) return vec4(0,0,0,1.-T.g); L+=T*min(e,vec3(12)); if(glassRef) return vec4(L,clamp(max(L.r,L.g)*.8,0.,1.)); break; }
    vec3 p=ro+rd*t; vec3 n=nrm(p,.0012); if(dot(n,rd)>0.) n=-n;
    if(id==11.||id==12.){ float c=abs(dot(n,rd)); float F=.05+.95*pow(1.-c,5.); if(rnd()<F){ rd=reflect(rd,n); ro=p+n*.004; if(pure) glassRef=true; pure=false; } else { T*=id==11.?mix(vec3(.80,.80,.78),vec3(.965),smoothstep(0.,.6,c)):mix(vec3(.34,.30,.27),vec3(.74,.70,.66),c); ro=p+rd*.003; float dd=abs(map(ro).x); for(int k=0;k<40&&map(ro).x<.0012;k++) ro+=rd*.004; } continue; }
    glassRef=false; pure=false; M m=mat(id,p,n);
    if(id==20.){ float j=.10; n=normalize(n+j*(vec3(m.sp,fract(m.sp*13.7),fract(m.sp*71.3))-.5)); m.sp=.04; }
    L+=T*m.em*(b==0?1.:.7); float F=m.sp+(1.-m.sp)*pow(1.-max(dot(n,-rd),0.),5.)*(1.-m.ro); ro=p+n*.003;
    if(rnd()<mix(F,1.,m.me)){ vec3 r=reflect(rd,n); vec3 g=cosd(r); rd=normalize(mix(r,g,m.ro*m.ro*1.6)); if(dot(rd,n)<0.) rd=reflect(rd,n); if(m.me>.5) T*=m.a; }
    else { T*=m.a; rd=cosd(n); }
    if(b>3){ float q=max(T.r,max(T.g,T.b)); if(rnd()>q) break; T/=q; }
  }
  return vec4(L,1); }
void main(){ S=uint(gl_FragCoord.x)*1973u+uint(gl_FragCoord.y)*9277u+uint(uFrame)*26699u+1u; rnd();rnd();
  vec4 acc=vec4(0); for(int s=0;s<4;s++){ vec2 u=(gl_FragCoord.xy+vec2(rnd(),rnd())-.5)*2./uRes-1.; u.x*=uRes.x/uRes.y; vec3 ro,f; float zoom;
    float y=uCam.x,p=uCam.y; f=-vec3(sin(y)*cos(p),sin(p),cos(y)*cos(p)); ro=-f*uCam.z; zoom=6.5;
    vec3 r=normalize(cross(f,vec3(0,1,0))),q=cross(r,f); C=mat3(r,q,-f); ro+=vec3(0,uCam.w,0);
    vec4 c=trace(ro,normalize(r*u.x+q*u.y+f*zoom)); if(any(isnan(c))||any(isinf(c))) c=vec4(0); acc+=vec4(min(c.rgb,vec3(9)),c.a); }
  o=acc/4.; }
