import * as T from 'three'
import {Mould, group, PI, tau, sin, cos, gold, gilt, bronze, ink, enamel, silk, ivory, type Craft, type Point, type Finish} from './forge'

// Brocade ribbons with folded edges and a woven gold selvedge. The centreline
// defines the drape and the cross section twists progressively down its length.
function sash(m:Mould,parent:T.Object3D,points:Point[],width:number,twist:number,dye:Finish,flag=false){
  const path=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  const strips=[-1,-.93,-.86,-.8,-.45,-.33,0,.33,.45,.8,.86,.93,1]
  const cols:number[]=[],indices:number[]=[]
  const rows=76
  for(let i=0;i<=rows;i++){
    const t=i/rows, p=path.getPoint(t), d=path.getTangent(t)
    const side=new T.Vector3(-d.y,d.x,0).normalize()
    side.applyAxisAngle(d,(sin(t*7+.35)*.9+.24)*twist)
    const n=new T.Vector3().crossVectors(side,d)
    for(const x of strips){
      const v=p.clone().addScaledVector(side,width*x*.5).addScaledVector(n,(1-x*x)*.012+sin(x*10+t*4)*.003)
      cols.push(v.x,v.y,v.z)
    }
  }
  for(let j=1;j<strips.length;j++){
    indices.length=0
    for(let i=0;i<rows;i++){
      const k=i*strips.length+j, l=k+strips.length
      indices.push(k-1,k,l,l,l-1,k-1)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(cols,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    const u=(strips[j]+strips[j-1])/2
    const color:Finish=flag ? u<-.33?[0xf66e1a,.2]:u>.33?[0x039354,.27]:ivory : dye
    m.put(parent,geo,Math.abs(Math.abs(u)-.9)<.04 ? gold : color)
  }
}
function petals(m:Mould,p:T.Object3D,n:number,r:number,y:number,reach:number,dy:number,thickness:number,f:Finish,tilt=0){
  for(let i=0;i<n;i++){
    const a=i*tau/n
    const g=group(p)
    g.rotation.y=a
    const q=m.orb(g,0,y,r,1,f,10)
    q.scale.set(thickness,dy,reach)
    q.rotation.x=tilt
  }
}
function coin(m:Mould,p:T.Object3D,r:number,d:number,f:Finish){
  const g=group(p)
  g.rotation.x=PI/2
  return m.cyl(g,r,d,0,f,r,100)
}
function beadRim(m:Mould,p:T.Object3D,n:number,r:number,z:number,d:number,f:Finish){
  for(let i=0;i<n;i++) m.orb(p,r*cos(tau*i/n),r*sin(tau*i/n),z,d,f,7)
}

export const trophy:Craft=(parent,mat)=>{
  const body=new Mould(parent), b=body.root
  // Hammered bowl, lining, rolled lip and fluted stem
  body.lathe(b,[[0,-.72],[.27,-.72],[.32,-.69],[.315,-.65],[.27,-.64],[.225,-.60],[.148,-.55],[.12,-.48],[.089,-.37],[.082,-.27],[.11,-.205],[.18,-.167],[.235,-.135],[.31,-.077],[.388,.025],[.457,.159],[.51,.363],[.539,.58],[.56,.69],[.56,.716],[.535,.716],[.504,.6],[.47,.39],[.407,.175],[.34,.06],[.25,-.035],[.1,-.065],[0,-.07]],gold,112)
  body.lathe(b,[[.526,.68],[.49,.55],[.447,.29],[.29,.045],[0,-.02]],bronze)
  for(const [y,r,w] of [[.718,.561,.023],[.684,.554,.009],[.564,.533,.012],[.532,.532,.005],[.036,.396,.009],[-.17,.18,.021],[-.206,.123,.012],[-.464,.12,.015],[-.62,.255,.009],[-.673,.327,.011]])
    body.ring(b,r,w,y,gilt)
  body.cyl(b,.533,.093,.624,enamel,.56)
  // Raised diamond frieze
  for(let i=0;i<52;i++){
    const g=group(b)
    g.rotation.y=tau*i/52
    const plaque=group(g,0,.62,.55)
    plaque.rotation.x=.24
    const mark=body.plate(plaque,[[-.027,0],[0,.034],[.027,0],[0,-.034]],.005,gold,.001)
    body.orb(mark,0,0,.006,.009,gilt,6)
  }
  petals(body,b,36,.308,-.054,.113,.026,.019,bronze,-.86)
  petals(body,b,24,.139,-.528,.133,.022,.015,gilt,.94)
  body.orb(b,0,-.263,0,.132,enamel,32).scale.y=.62
  body.ring(b,.132,.009,-.263,gold)
  body.ring(b,.101,.014,-.335,gilt)
  for(let i=0;i<36;i++){
    const g=group(b)
    g.rotation.y=i*tau/36
    if(cos(i*tau/36)<.73)
      body.tube(g,[[0,.064,.411],[0,.19,.468],[0,.37,.517],[0,.51,.531]],.006,gilt,11,5)
  }
  // Central black enamel seal
  const face=group(b,0,.295,.493)
  face.rotation.x=.23
  coin(body,face,.248,.052,bronze)
  const seal=group(face,0,0,.03)
  coin(body,seal,.23,.016,ink)
  for(const [r,t] of [[.24,.014],[.21,.004],[.177,.002]]) body.put(seal,new T.TorusGeometry(r,t,7,80),gilt,0,0,.013)
  beadRim(body,seal,54,.195,.012,.004,gold)
  body.text(seal,'URJA',.324,.015,.016,gilt)
  body.text(seal,'2027',.14,-.073,.016,gold)
  for(const x of [-.05,0,.05]){
    const star=group(seal,x,.111-Math.abs(x)*.24,.014)
    body.plate(star,[[0,.031],[.008,.009],[.023,0],[.008,-.009],[0,-.031],[-.008,-.009],[-.023,0],[-.008,.009]],.002,gilt,.0008)
    if(x)star.scale.setScalar(.57)
  }
  // Twin scrolled handles and pennants
  const flags:T.Group[]=[]
  for(const s of [-1,1]){
    const g=group(b)
    g.scale.x=s
    const points:Point[]=[[.47,.21,0],[.64,.26,0],[.83,.416,0],[.894,.635,0],[.858,.756,0],[.766,.811,0],[.674,.78,0],[.646,.71,0],[.69,.665,0],[.743,.702,0]]
    body.tube(g,points,.044,gold,70,12)
    body.tube(g,points.map(([x,y])=>[x,y,.042]),.007,gilt,70,6)
    body.tube(g,[[.52,.56,0],[.68,.56,0],[.78,.493,0],[.772,.391,0]],.028,gold)
    body.tube(g,[[.419,.109,0],[.56,.148,0],[.697,.233,0],[.832,.405,0]],.018,bronze)
    body.orb(g,.742,.702,0,.053,gilt)
    body.orb(g,.5,.565,0,.081,gold).scale.y=.85
    const f=new Mould(parent), a=group(f.root)
    a.scale.x=s
    sash(f,a,[[.823,.48,0],[.9,.327,-.03],[1.01,.08,-.064],[.979,-.094,.018],[.8,-.235,.068],[.79,-.413,.102],[.96,-.52,-.025],[1.07,-.6,-.124]],.135,s*1.13,silk)
    sash(f,a,[[.797,.468,-.03],[.745,.283,-.081],[.619,.012,-.11],[.605,-.155,-.2],[.712,-.306,-.18]],.113,.9,silk)
    f.orb(a,.83,.48,0,.075,silk).scale.set(1,.7,1)
    flags.push(f.finish(mat))
  }
  body.finish(mat)
  const base=new Mould(parent)
  base.lathe(base.root,[[0,-.966],[.413,-.966],[.417,-.93],[.399,-.89],[.38,-.885],[.374,-.72],[.34,-.682],[0,-.68]],ink,48)
  for(const [y,r,w] of [[-.955,.415,.011],[-.914,.414,.006],[-.885,.38,.008],[-.714,.369,.009]])
    base.ring(base.root,r,w,y,gold)
  base.text(base.root,'CHAMPIONS',.449,-.806,.381,gilt,.38)
  const foot=base.finish(mat)
  return (t,u)=>{
    b.rotation.y=.07*sin(.87*t)+u*.75
    foot.position.y=-Math.abs(u)*.52
    foot.rotation.y=-u*.65
    flags.forEach((flag,i)=>{
      flag.rotation.y=b.rotation.y+.04*sin(t*1.3+i)
      flag.position.x=(i===0?-1:1)*Math.abs(u)*.45
      flag.rotation.z=(i===0?1:-1)*.025*sin(t*1.8+i)
    })
  }
}

export const medal:Craft=(parent,mat)=>{
  const disc=new Mould(parent),p=disc.root
  coin(disc,p,.741,.12,gold)
  coin(disc,group(p,0,0,.063),.654,.018,bronze)
  coin(disc,group(p,0,0,.079),.512,.025,gold)
  coin(disc,group(p,0,0,.095),.459,.012,enamel)
  for(const [r,d] of [[.738,.009],[.693,.025],[.652,.007],[.519,.012],[.467,.013],[.399,.004]])
    disc.put(p,new T.TorusGeometry(r,d,8,104),gilt,0,0,r<.52?.105:.073)
  beadRim(disc,p,80,.426,.108,.007,gold)
  for(let i=0;i<112;i++){
    const g=group(p);g.rotation.z=i*tau/112
    disc.orb(g,0,.586,.077,1,i%2?gold:gilt,7).scale.set(.011,i%2?.055:.032,.011)
    disc.tube(g,[[0,.741,-.05],[0,.741,.05]],.005,bronze,1,5)
  }
  for(let i=0;i<11;i++) for(const d of [-1,1]){
    const a=group(p,0,0,.105)
    a.rotation.z=d*(.18+i*.154)
    const leaf=disc.orb(a,0,-.344,.004,1,gilt,9)
    leaf.scale.set(.018,.054,.011);leaf.rotation.z=-d*.82
  }
  disc.text(p,'URJA',.56,.042,.116,gilt)
  disc.text(p,'2027',.28,-.112,.116,gold)
  const star=Array.from({length:10},(_,i)=>[sin(i*PI/5)*(i%2?.031:.073),.223+cos(i*PI/5)*(i%2?.031:.073)])
  disc.plate(group(p,0,0,.115),star,.012,gilt,.002)
  disc.put(p,new T.TorusGeometry(.089,.023,10,48),gold,0,.784,0)
  disc.box(p,0,.876,0,.47,.067,.05,gilt)
  disc.finish(mat)
  const tie=new Mould(parent)
  for(const s of [-1,1]){
    sash(tie,tie.root,[[s*.06,.874,0],[s*.21,1.11,-.031],[s*.47,1.38,-.113],[s*.67,1.469,-.154],[s*.94,1.28,-.233],[s*1.08,.72,-.315],[s*.88,.26,-.41],[s*.74,-.16,-.4],[s*.919,-.52,-.25]],.302,-s*1.24,ivory,true)
  }
  const ribbons=tie.finish(mat)
  return (t,u)=>{
    p.position.y=ribbons.position.y=-.28
    p.rotation.y=.29*sin(t*.89)+u*1.25
    p.rotation.z=ribbons.rotation.z=.032*sin(t*1.3)
    ribbons.rotation.y=.105*sin(t*.89)-.49*u
  }
}
