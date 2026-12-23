import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import glyphs from './letters.json'

export const { sin, cos, PI } = Math
export const tau = 2 * PI
export type Point = [number,number,number]
export type Finish = [number, number] // pigment and polish
export const gold:Finish=[0xffba59,.93], gilt:Finish=[0xffdb85,.96], bronze:Finish=[0xae5825,.91],
  ink:Finish=[0x17151b,.68], enamel:Finish=[0x241315,.52], chrome:Finish=[0xc0daf1,.94],
  blue:Finish=[0x086193,.57], sky:Finish=[0x15c8e4,.42], silk:Finish=[0xab1025,.25],
  ivory:Finish=[0xffedcd,.2], red:Finish=[0xc70919,.38]
export function group(p:T.Object3D,x=0,y=0,z=0){
  const o=new T.Group()
  p.add(o)
  o.position.set(x,y,z)
  return o
}

// An analytic strip-light studio. Reflection vectors stay locked to the camera while
// the engraving, brushed finish and tiny imperfections move with the metal.
export function studio(){
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{ timeLight:{value:0} },
    vertexShader:`
      attribute vec4 finish;
      varying vec3 N,P,S;
      varying vec4 paint;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        N=normalMatrix*normal;
        P=p.xyz;
        S=position;
        paint=finish;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      uniform float timeLight;
      varying vec3 N,P,S;
      varying vec4 paint;
      float grain(vec3 a){
        vec3 p=fract(a*.1031);
        p+=dot(p,p.yzx+33.33);
        return fract((p.x+p.y)*p.z)-.5;
      }
      float band(float x, float w){return exp2(-x*x/(w*w));}
      void main(){
        vec3 v=normalize(-P);
        vec3 n=normalize(N);
        if(dot(n,v)<0.)n=-n;
        float g=grain(floor(S*1280.));
        float brush=grain(floor(S*vec3(6.,1520.,6.)));
        float m=paint.w;
        n=normalize(n+vec3(g,brush,-g)*(.004+.038*(1.-m)));
        vec3 r=reflect(-v,n);
        float rim=pow(max(0.,1.-dot(n,v)),3.);
        float x=r.x+timeLight;
        float f=1.-m;
        float broad=band(x+.57,.38)*.42+band(x-.74,.24)*.66;
        float lights=band(x+.54,.05+.12*f)*1.35+band(x+.43,.012+.03*f)*.79
                    + band(x-.33,.095+.09*f)*.70+band(x-.86,.055+.06*f)*1.17;
        float hood=.27+smoothstep(-.65,.12,r.y)*.66;
        float edge=band(r.y-.74,.1)*1.4+band(r.y-.28,.018)*.55;
        float env=.126+hood*(broad+lights)+edge+band(r.y+.63,.13)*.54;
        env*=.68+.32*smoothstep(-.7,.4,r.z);
        float key=dot(n,normalize(vec3(-.58,.75,.62)));
        float diff=.22+.78*max(0.,key)+.16*n.y+.22*max(0.,dot(n,vec3(.98,.12,.2)));
        float glow=pow(max(0.,dot(r,normalize(vec3(.8,.48,-.34)))),16.)+
                   pow(max(0.,dot(r,normalize(vec3(-.72,.60,.51)))),33.);
        vec3 base=paint.rgb;
        float metal=smoothstep(.4,.92,m);
        vec3 col=base*mix(max(.1,diff),env,metal);
        col+=mix(vec3(.87,.88,1.),base,.69)*m*(glow*1.64+rim*.68);
        col+=vec3(1.,.92,.76)*(glow*.46+max(0.,env-1.1)*metal*.65);
        col+=vec3(1.,.94,.88)*(rim*.13+pow(max(0.,key),16.)*.24+lights*m*.26*(1.-metal));
        col+=base*.43*smoothstep(.975,1.,m);
        col*=1.+.098*g+.04*brush;
        col+=g*.024;
        gl_FragColor=vec4(col,1.);
      }`
  })
}

// Compose in mould-local coordinates, then bake each independently moving
// piece down to a single draw call, retaining normals and per-face finishes.
export class Mould {
  root:T.Group
  private parts:{geo:T.BufferGeometry; parent:T.Object3D; finish:Finish}[]=[]
  constructor(parent:T.Object3D){ this.root=group(parent) }
  put(at:T.Object3D,geo:T.BufferGeometry,finish:Finish,x=0,y=0,z=0){
    const parent=group(at,x,y,z)
    this.parts.push({geo,parent,finish})
    return parent
  }
  lathe(at:T.Object3D,profile:number[][],finish:Finish,steps=80){
    return this.put(at,new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),steps),finish)
  }
  cyl(at:T.Object3D,r:number,h:number,y:number,finish:Finish,top=r,steps=64){
    return this.put(at,new T.CylinderGeometry(top,r,h,steps),finish,0,y)
  }
  ring(at:T.Object3D,r:number,w:number,y:number,finish:Finish,steps=72){
    const o=this.put(at,new T.TorusGeometry(r,w,8,steps),finish,0,y)
    o.rotation.x=PI/2
    return o
  }
  orb(at:T.Object3D,x:number,y:number,z:number,r:number,finish:Finish,n=14){
    return this.put(at,new T.SphereGeometry(r,n,Math.ceil(n*.69)),finish,x,y,z)
  }
  box(at:T.Object3D,x:number,y:number,z:number,a:number,b:number,c:number,finish:Finish,bevel=.01){
    return this.put(at,new RoundedBoxGeometry(a,b,c,2,bevel),finish,x,y,z)
  }
  tube(at:T.Object3D,points:Point[],r:number,finish:Finish,steps=36,sides=8){
    const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
    return this.put(at,new T.TubeGeometry(path,steps,r,sides,false),finish)
  }
  plate(at:T.Object3D,points:number[][],d:number,finish:Finish,b=.004){
    const shape=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    return this.put(at,new T.ExtrudeGeometry(shape,{depth:d,bevelSegments:2,bevelThickness:b,bevelSize:b}),finish,0,0,-d/2)
  }
  text(at:T.Object3D,word:keyof typeof glyphs,width:number,y:number,z:number,finish:Finish,curve=0){
    const path=new T.ShapePath()
    for(const c of glyphs[word]){
      const [op,a,b,d,e,h,j]=c as [string,number,number,number,number,number,number]
      if(op==='M') path.moveTo(a,-b)
      if(op==='L') path.lineTo(a,-b)
      if(op==='Q') path.quadraticCurveTo(a,-b,d,-e)
      if(op==='C') path.bezierCurveTo(a,-b,d,-e,h,-j)
      if(op==='Z') path.currentPath?.closePath()
    }
    const geo=new T.ExtrudeGeometry(path.toShapes(),{depth:3,curveSegments:6,bevelSize:.8,bevelThickness:1.5,bevelSegments:2})
    geo.center();geo.computeBoundingBox()
    const k=width/(geo.boundingBox!.max.x-geo.boundingBox!.min.x)
    geo.scale(k,k,k)
    if(curve){
      const p=geo.attributes.position
      for(let i=0;i<p.count;i++){
        const a=p.getX(i)/curve, r=curve+p.getZ(i)
        p.setXYZ(i,r*sin(a),p.getY(i),r*cos(a)-curve)
      }
      geo.computeVertexNormals()
    }
    return this.put(at,geo,finish===gilt ? [gilt[0],1] : finish,0,y,z)
  }
  finish(material:T.Material){
    this.root.updateMatrixWorld(true)
    const inv=this.root.matrixWorld.clone().invert()
    const surfaces=this.parts.map(({geo,parent,finish:[hex,polish]})=>{
      const g=geo.index?geo.toNonIndexed():geo
      g.deleteAttribute('uv')
      g.applyMatrix4(new T.Matrix4().multiplyMatrices(inv,parent.matrixWorld))
      const t=new Uint8Array(g.attributes.position.count*4)
      for(let i=0;i<t.length;i+=4) {
        t[i]=hex>>16; t[i+1]=(hex>>8)&255; t[i+2]=hex&255; t[i+3]=Math.round(polish*255)
      }
      g.setAttribute('finish',new T.BufferAttribute(t,4,true))
      return g
    })
    this.root.clear()
    this.root.add(new T.Mesh(mergeGeometries(surfaces),material))
    this.parts=[]
    return this.root
  }
}
export type Motion=(time:number,phase:number)=>void
export type Craft=(parent:T.Object3D,material:T.Material)=>Motion
