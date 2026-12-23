// Coordinates and joint centres come from the festival's own five silhouettes.
// Everything, including the individual sparks, is evaluated from the same clock.
// Rewinding a gesture therefore puts the ball, stick and athlete back in sync.
export const vertex = `#version 300 es
precision highp float;
layout(location=0) in vec2 here;
layout(location=1) in vec4 sourceInfo;
layout(location=2) in vec2 there;
layout(location=3) in vec4 nextBind;
uniform vec2 viewport;
uniform vec3 frameA,frameB;
uniform vec2 cursor,look;
uniform float time,action,travel,exitMix,density,still,radiance;
uniform int chapter,pass;
uniform vec4 joints[16];
out vec4 light;
out vec2 streak;
const float PI=3.14159265;
vec3 random3(float p){
  vec3 a=fract(vec3(p)*vec3(.1031,.11369,.13787));
  a+=dot(a,a.yzx+19.19);
  return fract((a.xxy+a.yzz)*a.zyx);
}
vec3 unpackPoint(vec2 p,vec4 info){
  return vec3(p/20600.,info.x/255.-.5);
}
vec3 skin(vec2 p,vec4 info){
  vec3 q=unpackPoint(p,info);
  int pair=int(info.z);
  vec4 m=mix(joints[pair>>4],joints[pair&15],info.w/255.);
  q.xy=mat2(m.x,m.y,-m.y,m.x)*q.xy+m.zw;
  return q;
}
vec3 color(int i, float power){
  vec3 dim,lit;
  if(i==0){dim=vec3(.96,.182,.025);lit=vec3(1.,.63,.206);}
  else if(i==1){dim=vec3(.92,.204,.039);lit=vec3(1.,.728,.304);}
  else if(i==2){dim=vec3(.042,.364,.98);lit=vec3(.26,.864,1.);}
  else if(i==3){dim=vec3(.047,.319,.85);lit=vec3(.491,.758,1.);}
  else {dim=vec3(.958,.368,.021);lit=vec3(1.,.799,.32);}
  return mix(mix(dim,lit,smoothstep(.12,.77,power)),vec3(1.,.966,.861),smoothstep(.78,1.09,power));
}
vec2 project(vec3 p,vec3 frame,float t){
  vec2 parallax=(look*vec2(.069,.049)+vec2(.036*sin(time*.47)*(1.-still)+.133*t,-.052*t))*p.z;
  return frame.xy+(p.xy+parallax)*frame.z;
}
void main(){
  float id=float(gl_VertexID+1);
  vec3 rnd=random3(id+37.);
  vec3 seed=random3(id+301.);

  int nextEra=min(4,chapter+1);
  // The destination is always the unposed bind cloud. Most frames don't
  // need to sample its coordinates or evaluate the four transition lanes.
  float mixT=0., free=0., bend=0., pace=frameA.z;
  vec3 point=skin(here,sourceInfo);
  vec2 p=project(point,frameA,action);
  if(travel>0.){
    float phase=clamp(.42-.144*point.x+.109*point.y+rnd.y*.236,0.,1.);
    mixT=travel>=.999?1.:smoothstep(0.,.62,travel*1.04-.414*(1.-phase));
    free=4.*mixT*(1.-mixT);
    vec3 b=unpackPoint(there,nextBind);
    point=mix(point,b,mixT);
    p=mix(p,project(b,frameB,0.),mixT);
    pace=mix(frameA.z,frameB.z,mixT);
    float arc=floor(rnd.x*4.)-1.5;
    float along=seed.x*2.46-1.23+.24*point.x;
    bend=along*2.48+travel*4.73+arc*.649;
    float thickness=.009+.207*rnd.y*rnd.y*rnd.y;
    float curve=.44*sin(bend)-.18*along+arc*.055+(rnd.z-.5)*thickness;
    vec2 path=mix(frameA.xy,frameB.xy,travel)+pace*vec2(along,curve);
    p=mix(p,path,free*free*(.965-.41*pow(seed.z,7.)));
    p.x+=.45*pace*free*cos(travel*PI);
  }
  float intensity=mix(sourceInfo.y,nextBind.y,mixT)/255.;
  float drift=.42*time+seed.y*6.283;
  int bone=int(sourceInfo.z)&15;
  int nextBone=int(nextBind.z)&15;
  // Blend rigidity too, so the shaft and stand don't snap into focus
  // at the very end of a transition, or bend around the pointer.
  float javelin=mix(float(chapter==4&&bone==8),float(nextEra==4&&nextBone==8),mixT);
  float target=mix(float(chapter==1&&(bone==12||bone==13)),
                   float(nextEra==1&&(nextBone==12||nextBone==13)),mixT);
  float ball=mix(float(chapter==2&&bone==15),float(nextEra==2&&nextBone==15),mixT);
  float loose=1.-javelin-.88*target-ball;
  // The final 5,400 points trace the skinned silhouette and clothing seams
  // in every era. They join the same transition lanes as the volume.
  bool rim=gl_VertexID>=25600;
  float wave=sin(3.8*point.x+2.7*point.y+time*1.46);
  float twinkle=sin(time*(1.4+rnd.y*3.1)+seed.x*38.);
  float speck=smoothstep(.945,1.,twinkle)*step(.79,rnd.z);
  float size=pace*(.0049+.0048*rnd.x+.0031*intensity);
  float fade=1.;
  float brightness=.41+.62*intensity+.16*wave;
  float power=.84*intensity+.24*seed.y+.076*wave;
  vec3 pigment=color(chapter,power);
  if(travel>0.)pigment=mix(pigment,color(nextEra,power),mixT);
  p+=pace*(1.-still)*loose*vec2(sin(drift*1.17),cos(drift*.846))*(rim?.0006:.0029+.0033*seed.x);
  vec2 delta=(p-cursor)/pace;
  float mouse=exp(-dot(delta,delta)*46.)*(1.-still)*loose;
  p+=delta*(mouse*.307)*pace;
  brightness+=mouse*.42;
  float alpha=(.311+.52*intensity+.256*rnd.x)*(.76+.228*twinkle+.18*wave);
  alpha*=density;
  streak=vec2(0.);
  if(pass==0){
    // Lower frequency radiance extends beyond the edge without a full-screen blur.
    size*=7.+5.*seed.y;
    alpha*=(.043+.023*seed.x)*(6500./4096.)*radiance;
    pigment*=vec3(1.,.84,.731);
  }else if(pass==1){
    size*=1.+.89*speck;
    brightness+=.618*speck;
    if(rim){
      // Keep the rim legible when a phone's drawing buffer is small.
      // The wave lights the whole contour while individual points shimmer.
      float edge=smoothstep(.49,.81,intensity);
      size=mix(max(2.45,pace*(.008+.004*intensity)),size,free);
      alpha=mix((.28+.49*edge)*(.96+.09*twinkle+.08*wave),alpha,free);
    }
    alpha*=1.-free*.61;
  }else if(pass==2){
    // Loose fragments shear off in the wind. Velocity increases toward the
    // lens, with short streaks along the tangent of each eddy.
    float age=fract(seed.x+time*(.155+.254*rnd.z)*(1.-still));
    float d=.021+age*age*(1.53+.45*action);
    float breeze=1.441*point.y+1.17*point.x+sin(2.53*point.y+time*.59);
    p+=pace*vec2(d*(1.09+.51*rnd.x),d*(.185+.37*(seed.z-.5))+.089*sin(4.*d+breeze)+.141*age*sin(drift));
    size*=.61+1.394*seed.y;
    streak=vec2(1.6+6.*seed.y,.25+.34*cos(4.*d+breeze));
    alpha*=.97*pow(1.-age,1.61)*radiance;
    brightness+=.21;
  }else if(pass==3){
    float age=fract(seed.z+.049*time*(1.-still));
    p=vec2(.143+.93*rnd.x,fract(rnd.y+.088*sin(drift)+age*.36))*viewport;
    size=pace*(.002+pow(seed.x,4.)*.0129);
    alpha=.051+.61*rnd.z*pow(sin(age*PI),2.)*(.7+.3*twinkle);
    streak=vec2(seed.x*1.93,.68+seed.y*.8);
  }else if(pass==4){
    // Fine strands unwind from the contour. Only the tips are scattered.
    float lane=floor(id/192.);
    vec3 strand=random3(lane+74.);
    float s=fract(mod(id,192.)/192.+time*.17*(1.-still));
    float y0=-.55+1.22*strand.z;
    float river=sin(4.*s+1.9*strand.x+time*.47);
    float f=y0+river*(.11+s*.15)+s*.165;
    vec2 tail=vec2(.019+s*1.644+.05*strand.y,f);
    tail.y+=.022*s*sin(13.*s+strand.y+time)+.064*rnd.x*s*s;
    p=mix(frameA.xy,frameB.xy,mixT)+pace*(tail+vec2(.15*free,-.21*free));
    size=pace*(.0028+.0036*rnd.z);
    alpha=(.32+.53*seed.y)*pow(sin(PI*s),1.71);
    streak=vec2(3.+rnd.z*2.,.095+.52*cos(4.*s+1.9*strand.x+time*.47));
  }
  float eruption=exitMix*exitMix;
  p+=pace*vec2((rnd.x-.54)*2.5,1.14*seed.y+.31)*eruption;
  fade*=1.-smoothstep(.075,.985,exitMix);
  if(pass<3){
    // Don't blow fragments from the blade through the space between the arms.
    if(pass==2&&chapter==3){
      float gap=(1.-smoothstep(.20,.37,abs((p.x-frameA.x)/pace+.39)))*
                (1.-smoothstep(.15,.32,abs((p.y-frameA.y)/pace-.32)));
      alpha*=1.-gap*(1.-mixT);
    }
    if(free>.1)streak=vec2(free*free*2.28,1.09*cos(bend)-.18);
    if(bone==15){
      brightness+=.24;
      if(chapter==3)fade*=max(mixT,smoothstep(.07,.19,action));
      if(chapter==2){
        float goal=smoothstep(.77,.86,action)*(1.-smoothstep(.86,.97,action));
        fade*=max(mixT,1.-smoothstep(.932,1.,action));
        brightness+=goal*.72;
      }
    }
    if(nextEra==3&&int(nextBind.z)==15)fade*=1.-mixT;
    if(pass==2)alpha*=1.-target-javelin-ball;
    if(ball>0.)pigment=mix(pigment,vec3(.87,.97,1.),ball);
    if(target>0.){
      float hit=chapter==1&&bone==12?max(0.,1.-abs(action-.653)*12.):0.;
      brightness+=target*(.145+hit*.84);
      pigment=mix(pigment,vec3(1.,.39,.062),.43*target);
    }
    if(javelin>0.){
      // The shaft passes behind the temple in the wind-up.
      vec4 m=chapter==4?joints[9]:vec4(1.,0.,0.,0.);
      vec2 head=mat2(m.x,m.y,-m.y,m.x)*vec2(-.177,.711)+m.zw;
      float outside=smoothstep(.094,.126,length(point.xy-head));
      // Finish the implement in its own coordinates, so the steel tip,
      // lacquer bands and cord wrap stay registered throughout the throw.
      float along=(chapter==4?here.x:there.x)/20600.;
      float grip=abs(along-.454);
      vec3 coat=along<-.41?vec3(.84,.91,1.):vec3(1.,.74,.29);
      if(grip<.083)coat=vec3(.94,.32,.063);
      if(abs(grip-.106)<.015||abs(along-.92)<.022||abs(along+.39)<.018)
        coat=vec3(.96,.21,.027);
      pigment=mix(pigment,coat,javelin);
      brightness=mix(brightness,.85+.36*intensity,javelin);
      if(pass==1)alpha=mix(alpha,.43+.29*intensity,javelin);
      alpha*=mix(1.,outside,javelin);
    }
    if(chapter==2&&bone==8)alpha*=.76+.24*mixT;
    if(chapter==0&&bone==13)brightness+=.12*(1.-mixT);
  }
  light=vec4(pigment*brightness,1.)*alpha*fade;
  gl_Position=vec4(p/viewport*2.-1.,0.,1.);
  gl_PointSize=clamp(size*(1.+streak.x*.57),1.,pass==0?46.:23.);
}`

export const fragment = `#version 300 es
precision mediump float;
in vec4 light;
in vec2 streak;
out vec4 rgba;
void main(){
  vec2 p=gl_PointCoord-.5;
  p.y+=p.x*streak.y;
  p.y*=1.+streak.x;
  float d=dot(p,p);
  float hot=exp2(-21.*d);
  rgba=vec4(light.rgb*hot,light.a*hot*.73);
}`
