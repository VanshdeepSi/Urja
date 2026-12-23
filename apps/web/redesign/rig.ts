// The bind pose is the untransformed silhouette. A joint is a 2D rotation
// (cos, sin) followed by a translation. The cloud retains its depth for parallax.
// Slots: root, trunk, two shoulder/elbow/grip chains, implement, scene-specific
// joints (e.g. knees or bow tips), ball. See tools/embers.py for the weights.
import { clamp01, smoothstep } from '../src/core/math.ts'

const { sin, cos, sqrt, atan2, PI } = Math
export const HIT = .43
export const RELEASE = .565
export const IMPACT = .638
const defaultGoal = {x:-1.71,y:-.36}

export class Rig {
  readonly joints = new Float32Array(16 * 4)
  private lastEra = -1
  private lastTime = -1
  private lastGoal = defaultGoal

  x(i:number, x:number, y:number) {
    const m = this.joints, k = i * 4
    return m[k]*x - m[k+1]*y + m[k+2]
  }

  y(i:number, x:number, y:number) {
    const m = this.joints, k = i * 4
    return m[k+1]*x + m[k]*y + m[k+3]
  }

  // Map a pivot in the source cloud to a posed joint, then turn about it.
  private put(i:number, x:number, y:number, angle:number, px=x, py=y, scale=1) {
    const m = this.joints, k = i * 4, c = cos(angle)*scale, s = sin(angle)*scale
    m[k] = c
    m[k+1] = s
    m[k+2] = px - c*x + s*y
    m[k+3] = py - s*x - c*y
  }

  private hinge(i:number, parent:number, x:number, y:number, turn:number) {
    const a = this.joints, k = parent * 4
    this.put(i,x,y,turn+atan2(a[k+1],a[k]),this.x(parent,x,y),this.y(parent,x,y))
  }

  // Intersect the upper-arm and forearm circles. The cross product in the
  // reference pose selects a fixed side of the elbow, even at full extension.
  private grip(i:number, sx:number, sy:number, ex:number, ey:number, hx:number, hy:number) {
    const ax = this.x(1,sx,sy), ay = this.y(1,sx,sy)
    const bx = this.x(8,hx,hy), by = this.y(8,hx,hy)
    const dx = bx-ax, dy = by-ay, d2 = Math.max(1e-8,dx*dx+dy*dy)
    const ux = ex-sx, uy = ey-sy, vx = hx-ex, vy = hy-ey
    const upper = ux*ux+uy*uy, lower = vx*vx+vy*vy
    const f = .5 + .5*(upper-lower)/d2
    const h = Math.sign(ux*vy-uy*vx)*sqrt(Math.max(0,upper/d2-f*f))
    const px = ax+dx*f+dy*h, py = ay+dy*f-dx*h
    const elbow = atan2(by-py,bx-px)-atan2(vy,vx)
    this.put(i,sx,sy,atan2(py-ay,px-ax)-atan2(uy,ux),ax,ay)
    this.put(i+1,ex,ey,elbow,px,py)
    // Pronation happens around the grip. Never rotate an entire arm around the tool.
    this.put(i+2,hx,hy,elbow,bx,by)
  }

  private sprint(t:number) {
    const stride = sin(PI*smoothstep(0,1,t))
    const drive = sin(PI*smoothstep(.04,1,t))
    this.put(0,0,0,0,0,.061*stride)
    this.hinge(2,0,-.465,.423,-.231*drive)
    this.hinge(3,2,-.622,.147,-.113*stride)
    this.hinge(5,0,-.193,.674,.212*drive)
    this.hinge(6,5,.173,.795,-.164*stride)
    this.hinge(8,0,.157,.012,-.222*stride)
    this.hinge(9,8,-.171,-.244,-.465*drive)
    this.hinge(10,9,.348,-.557,.146*stride)
    this.hinge(11,0,.243,.047,.262*stride)
    this.hinge(12,11,.442,-.361,-.102*drive)
    this.hinge(13,12,.874,-.656,-.191*stride)
  }

  private archery(t:number) {
    const draw = smoothstep(0,.34,t)
    const shot = smoothstep(.375,.541,t)
    const relax = smoothstep(.38,.83,t)
    const flight = clamp01((t-.375)/(IMPACT-.375))
    const wobble = Math.max(0,t-.584)
    const flex = .047*draw-.157*shot + .021*sin(77*wobble)*Math.exp(-10*wobble)
    const hand = .059*draw+.055*relax
    this.put(2,0,0,0,-.012*draw+.022*relax,-.019*relax)
    // Rear elbow moves back along the line of the arrow. The forearm rotates
    // around the drawing hand as the fingers slip past the jaw.
    this.put(7,0,0,0,hand,.014*relax)
    this.hinge(6,7,.052,.417,.074*draw-.193*relax)
    this.put(5,.48,.42,.08*draw-.27*relax,this.x(6,.48,.42),this.y(6,.48,.42))
    this.put(9,0,0,0,flex,-.019*relax)
    const arrow = .059*draw-.751*flight*flight
    const loose = Math.max(0,t-IMPACT)
    const vibration = .018*sin(85*loose)*Math.exp(-15*loose)
    this.put(8,-.704,.417,vibration,-.704+arrow,.417)
    // The arrow and string move together up to brace height.
    const stop = -.306+flex
    this.put(10,0,0,0,Math.max(arrow,stop)+.025*sin(102*wobble)*Math.exp(-14*wobble),-.019*relax*smoothstep(.584,.66,t))
    this.put(12,-1.396,.417,vibration*.6)
  }

  private hockey(t:number, goal:typeof defaultGoal) {
    // Ease back from the ball, sweep through it at speed and lift the toe.
    const load = smoothstep(0,.239,t)
    const sweep = smoothstep(.207,.653,t)
    const follow = smoothstep(HIT,.91,t)
    const wind = load-2*sweep
    this.put(1,.359,.064,-.029*wind+.074*follow,.359+.019*wind-.028*follow,.064+.049*follow)
    this.put(8,-.442,-.348,-.097*wind-.615*follow,-.442+.076*wind,-.348+.012*wind+.236*follow)
    this.grip(2,-.134,.226,-.169,-.088,-.442,-.348)
    this.grip(5,.172,.275,.112,-.082,-.079,-.258)
    // The ball leaves the toe at HIT. Foreshorten towards the far net,
    // drop into the goal and hold there until the scene dissolves.
    const flight = clamp01((t-HIT)/.429)
    const f = flight*(1.34-.34*flight)
    const x = -1.066+(goal.x+1.066)*f
    const y = -.466+(goal.y+.466)*f+.32*f*(1-f)
    this.put(15,-1.066,-.466,0,x,y,1-.43*f)
  }

  private cricket(t:number) {
    const load = smoothstep(0,.22,t)
    const drive = smoothstep(.2,.66,t)
    const lift = smoothstep(.334,.91,t)
    const wind = load-2*drive
    const arc = lift-smoothstep(.334,.91,HIT)*load
    this.put(1,.309,.073,-.054*wind-.032*arc,.309+.02*wind-.022*arc,.073+.037*arc)
    this.put(8,-.574,.152,.241*wind-1.22*arc,-.574+.042*wind+.026*arc,.152+.027*wind+.36*arc)
    this.grip(2,-.184,.477,-.473,.365,-.502,.252)
    this.grip(5,-.03,.431,-.236,.157,-.574,.152)
    const d = t-HIT
    this.put(15,-1.032,-.251,0,-1.032-Math.abs(d)*(d<0?1.96:2.76),-.251+Math.abs(d)*(d<0?.84:1.76)-d*d*.96)
  }

  private throwArm(t:number) {
    const wind = smoothstep(0,.205,t), drive = smoothstep(.198,.662,t)
    const finish = smoothstep(.547,.92,t)
    this.put(1,-.275,.04,-.078*wind+.29*drive+.092*finish)
    const tuck = smoothstep(.374,.681,t)
    this.hinge(9,1,-.196,.516,.18*tuck)
    this.joints[9*4+2]-=.048*tuck
    this.joints[9*4+3]-=.05*tuck
    this.hinge(2,1,-.371,.528,.71*drive)
    this.hinge(3,2,-.665,.627,-.55*drive-.16*finish)
    this.hinge(4,3,-.899,.731,.075*drive)
    // Lead with the elbow, extend overhead, then finish high with a short
    // wrist flick. Keep the throwing arm clear of the chest and guide arm.
    const upper = .333*wind+1.163*smoothstep(.185,.555,t)-.20*finish
    const lower = -.178*wind+1.62*smoothstep(.348,.617,t)+.32*finish
    this.hinge(5,1,-.061,.418,upper)
    this.hinge(6,5,.164,.347,lower-upper)
    this.hinge(7,6,.394,.412,-.184*drive+.52*finish)
  }

  private javelin(t:number) {
    // Freeze the release transform even when scrubbing backwards across it.
    this.throwArm(Math.min(t,RELEASE))
    const f = Math.max(0,t-RELEASE)
    const angle = .246*smoothstep(.161,RELEASE,t)+.46*f
    this.put(8,.454,.427,angle,this.x(7,.454,.427)-4.32*f,this.y(7,.454,.427)+.863*f-1.72*f*f)
    if(f>0)this.throwArm(t)
  }

  update(era:number, t:number, goal=defaultGoal) {
    if(era===this.lastEra && t===this.lastTime &&
       goal.x===this.lastGoal.x && goal.y===this.lastGoal.y)return false
    this.lastGoal=goal
    if(era!==this.lastEra) {
      this.joints.fill(0)
      for(let j=0;j<16;j++)this.joints[4*j]=1
    }
    this.lastEra=era
    this.lastTime=t
    if(era===0)this.sprint(t)
    else if(era===1)this.archery(t)
    else if(era===2)this.hockey(t,goal)
    else if(era===3)this.cricket(t)
    else this.javelin(t)
    return true
  }
}
