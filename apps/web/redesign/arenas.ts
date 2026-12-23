import * as T from 'three'
import {Mould,group,tau,PI,sin,cos,gilt,gold,bronze,enamel,ink,red,ivory,blue,chrome,sky,type Craft,type Point} from './forge'

export const archery:Craft=(parent,material)=>{
  const shield=new Mould(parent)
  const base=group(shield.root)
  base.rotation.x=PI/2
  shield.lathe(base,[[0,-.09],[.66,-.09],[.681,-.05],[.677,.02],[.644,.062],[.46,.133],[.19,.172],[0,.18]],enamel)
  for(const [r,w,z] of [[.674,.025,.012],[.628,.008,.071],[.538,.013,.11],[.492,.004,.131],[.388,.007,.15],[.197,.013,.18],[.139,.011,.183]]){
    shield.ring(base,r,w,z,gold)
  }
  for(let i=0;i<36;i++){
    const petal=group(shield.root)
    petal.rotation.z=i*tau/36
    const plate=group(petal,0,.58,.095)
    plate.rotation.x=-.37
    shield.plate(plate,[[0,.043],[.026,0],[0,-.035],[-.026,0]],.007,i%2?bronze:gold)
    const ray=group(petal,0,.284,.157)
    ray.rotation.x=-.14
    shield.plate(ray,[[-.018,-.085],[0,i%2?.086:.181],[.018,-.085]],.008,i%2?gold:gilt,.001)
    shield.orb(petal,0,.649,.057,.013,gilt,6)
  }
  shield.orb(shield.root,0,0,.174,.134,gold,28).scale.z=.36
  shield.orb(shield.root,0,0,.224,.06,red,16).scale.z=.43
  shield.finish(material)
  const bow=new Mould(parent)
  const shaft=group(bow.root)
  bow.cyl(shaft,.044,.39,0,enamel)
  for(let i=-8;i<=8;i++)bow.ring(shaft,.043,.004,i*.019,i%2?gold:bronze,24)
  for(const s of [-1,1]){
    const arm=group(shaft)
    arm.scale.y=s
    const curve:Point[]=[[0,.158,0],[-.012,.256,0],[-.128,.372,0],[-.33,.5,0],[-.465,.695,0],[-.454,.843,0],[-.387,1.016,0],[-.411,1.093,0]]
    bow.tube(arm,curve,.043,gold,54,12)
    bow.tube(arm,curve.map(([x,y])=>[x,y,.034]),.018,enamel,54,8)
    bow.tube(arm,curve.map(([x,y])=>[x,y,.052]),.004,gilt,54,5)
    bow.orb(arm,-.41,1.085,0,.034,gilt).scale.y=1.56
    bow.cyl(arm,.072,.031,.172,gold)
    bow.cyl(arm,.062,.074,.21,bronze,.045)
    bow.ring(arm,.055,.01,.24,gilt)
    for(let i=0;i<5;i++){
      bow.orb(arm,-.443-.027*sin(i*.7),.706+i*.032,.043,.014,gilt,7)
    }
    bow.tube(arm,[[-.4,1.043,0],[-1.009,0,0]],.0047,ivory,1,6)
    // Folded feathers and three engraved barbs on the nocked arrow.
    bow.plate(arm,[[-1.049,.005],[-1.111,.082],[-.932,.078],[-.734,.008]],.011,bronze)
    for(let i=0;i<6;i++)bow.tube(arm,[[-1.08+i*.037,.067,.012],[-1.028+i*.037,.01,.012]],.004,gilt,1,6)
  }
  bow.tube(shaft,[[-1.06,0,.03],[.525,0,.03]],.018,gilt,1,12)
  bow.plate(group(shaft,0,0,.028),[[.457,0],[.405,.109],[.736,0],[.405,-.109]],.021,gold,.008)
  bow.tube(shaft,[[.418,0,.067],[.723,0,.059]],.008,gilt,1,6)
  bow.finish(material)
  return(t,u)=>{
    shield.root.position.set(-.149-u*.61,.055,-.31)
    shield.root.rotation.set(.12,-.28+u,.082*t+u*1.7)
    bow.root.position.set(.22+u*.39,.094,.25)
    bow.root.rotation.set(-.18+.044*sin(t),-.08+u*.6,.45+.059*sin(1.4*t)+u*.85)
  }
}

export const hockey:Craft=(parent,material)=>{
  const sticks=[-1,1].map(s=>{
    const m=new Mould(parent),g=m.root
    const shaft=group(g)
    shaft.scale.x=s
    m.cyl(shaft,.072,1.58,.229,ink,.049)
    m.cyl(shaft,.073,.413,-.358,blue,.068)
    const hook:Point[]=[[0,-.539,0],[.012,-.704,.009],[.084,-.862,.025],[.184,-.92,.039],[.317,-.914,.04],[.409,-.828,.032],[.418,-.734,.023]]
    const face=m.tube(shaft,hook,.092,blue,40,14)
    face.scale.z=.64
    m.orb(shaft,.418,-.734,.018,.092,blue).scale.z=.64
    for(const [d,f] of [[0,sky],[-.045,chrome],[.044,ink]] as const){
      m.tube(shaft,hook.map(([x,y,z],i)=>[x-d*cos(i*.55),y+d*sin(i*.55),z+.045]),.011,f)
    }
    m.cyl(shaft,.06,.56,.774,ivory,.054)
    m.cyl(shaft,.065,.049,1.045,ink)
    m.cyl(shaft,.065,.038,.496,chrome)
    const grip=Array.from({length:337},(_,i):Point=>{
      const r=.0615-i*.000017
      return [r*cos(i*tau/16),.507+i*.00152,r*sin(i*tau/16)]
    })
    m.tube(shaft,grip,.0032,[0x929186,.28],336,4)
    for(let i=0;i<6;i++){
      const h=-.513+i*.057
      m.cyl(shaft,.075,.026,h,i%2?chrome:sky,.075,26).rotation.z=.48
    }
    for(const y of [.285,.344,.41])m.cyl(shaft,.066,.028,y,sky,.066,32).rotation.z=-.52
    const label=group(g,0,.04,.066)
    label.rotation.z=PI/2
    m.text(label,'INDIA',.336,0,0,ivory)
    return m.finish(material)
  })
  const ball=new Mould(parent), q=ball.root
  // A regulation field hockey ball's shallow dimples, cut into the surface normals.
  const radius=.322,geo=new T.SphereGeometry(radius,196,112)
  const p=geo.attributes.position
  for(let i=0;i<p.count;i++){
    const v=new T.Vector3().fromBufferAttribute(p,i)
    const lat=Math.asin(v.y/radius), row=Math.round(lat*8), n=Math.max(1,Math.round(cos(row/8)*tau*8))
    const u=Math.atan2(v.z,v.x)/tau*n+row*.5
    const d=Math.hypot(u-Math.round(u),lat*8-row)
    v.multiplyScalar(1-.024*Math.max(0,1-d*d*7)**2)
    p.setXYZ(i,v.x,v.y,v.z)
  }
  geo.computeVertexNormals()
  ball.put(q,geo,[0xe5f5ff,.24])
  ball.finish(material)
  return (t,u)=>{
    sticks.forEach((g,i)=>{
      const s=i?1:-1
      g.position.set(-.02*s,-.02,s*.13)
      g.rotation.set(.03*s,.095*s,-s*(.696+.033*sin(t*1.2)+u*.87))
    })
    q.position.set(.087+u*.75,-.485+.042*sin(t*1.38)+Math.abs(u)*.3,.331)
    q.rotation.set(.29*t,u*3-.2*t,.4)
  }
}

export const cricket:Craft=(parent,material)=>{
  const willow:[number,number]=[0xeeb478,.29]
  const stumps=[-1,0,1].map(i=>{
    const st=new Mould(parent),g=st.root
    st.lathe(g,[[0,-1.004],[.075,-.998],[.082,-.893],[.082,.843],[.077,.883],[.064,.904],[0,.904]],willow,42)
    st.cyl(g,.084,.74,-.13,ink)
    for(const y of [.768,.713,.657,.292,-.59,-.648])st.cyl(g,.084,.039,y,i===0?blue:bronze)
    const label=group(g,0,-.117,.086)
    label.rotation.z=PI/2
    st.text(label,'URJA',.504,0,0,gilt)
    return st.finish(material)
  })
  const bails=[0,1].map(()=>{
    const bail=new Mould(parent)
    bail.lathe(bail.root,[[0,-.237],[.024,-.237],[.024,-.152],[.052,-.135],[.052,-.101],[.047,-.095],[.047,.09],[.052,.1],[.052,.138],[.027,.143],[.027,.235],[0,.235]],willow,32)
    for(const y of [-.104,.1])bail.ring(bail.root,.049,.005,y,bronze,28)
    return bail.finish(material)
  })
  const ball=new Mould(parent),q=ball.root
  ball.orb(q,0,0,0,.415,red,64)
  ball.ring(q,.415,.008,0,enamel)
  // Two rows of hand stitching on either side of the raised seam
  for(const side of [-1,1]){
    ball.ring(q,.415,.004,.023*side,bronze)
    for(let row=0;row<3;row++)for(let i=0;i<72;i++){
      const a=tau*(i+(row%2)*.5)/72, y=side*(.011+.019*row)
      const r=Math.sqrt(.415*.415-y*y)
      const dot=ball.orb(q,sin(a)*r,y,cos(a)*r,1,ivory,6)
      dot.rotation.order='YXZ'
      dot.rotation.y=a;dot.rotation.z=.28
      dot.scale.set(.015,.0055,.004)
    }
  }
  ball.finish(material)
  return(t,u)=>{
    stumps.forEach((g,i)=>{
      const s=i-1
      g.position.set(s*(.409+Math.abs(u)*.29),-.076,-.12)
      g.rotation.set(-.25+.19*s,.09,-.23*s+.08+s*u*.52)
    })
    bails.forEach((g,i)=>{
      const s=i?1:-1
      g.position.set(s*.446,.93+.068*sin(1.5*t+i*2.4),.23)
      g.rotation.set(.18,-.28,.76*s+.202*sin(t*.84)+u*3)
    })
    q.position.set(-.093+u*.84,.055+sin(t*1.4)*.035,.69+u*.98)
    q.rotation.order='ZXY'
    q.rotation.set(-.27+.28*sin(t*.79),t*.42+u*2.1,.91+.19*t+u)
  }
}
