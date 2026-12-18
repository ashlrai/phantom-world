import { stations } from '../map.js';
import { random, mix, TAU } from './math.js';
import { track } from './rail.js';

const iron='#36465b', coal='#1c2a40', abyss='#142235', gold='#d79854', brass='#f0bd78', cream='#ffdf9d';
const tiles=['#536273','#566677','#637380','#56667a','#4b5d73','#697884'];
const steel='#8a9aa4', bronze='#875843', jade='#287275', moss='#355c69', mint='#69f6d1';
const orange='#f89455', violet='#b59bce';

function base(m) {
  const rand=random(181);
  m.box(0,-.63,0,16.45,1.16,12.5,iron);
  m.box(0,-.91,0,16.67,.12,12.7,gold);
  m.box(0,-1.35,0,15.89,.62,12.1,coal);
  m.box(0,-1.9,0,14.6,.74,11.56,iron);
  m.box(0,-2.66,0,13.66,.97,10.61,abyss);
  for(let i=-8;i<8;i++)for(let j=-6;j<6;j++) {
    const color = tiles[Math.floor(rand()*tiles.length)];
    m.box(i+.5,-.049,j+.5,.982,.097,.982,color);
    if(rand()>.56) {
      m.box(i+.08,.005,j+.5,.023,.004,.75,iron);
      m.box(i+.22,.006,j+.15,.31,.006,.02,iron);
      m.box(i+.33,.006,j+.21,.083,.006,.02,steel);
    }
  }
  for(let side of [-1,1]){
    m.box(0,-.126,side*6.09,16.53,.31,.29,steel);
    m.box(0,-.205,side*6.26,16.44,.064,.04,cream,.73);
    m.box(side*8.12,-.1,0,.28,.29,12.44,steel);
    for(let j=-3;j<=3;j++) {
      const x=j*2.35;
      m.box(x,-1.12,side*6.25,.33,1.72,.21,coal);
      m.box(x,-.44,side*6.38,.43,.133,.27,gold);
      m.box(x,-2.2,side*5.721,.322,1.554,.477,iron);
      m.box(x,-2.1,side*6.001,.096,1.176,.037,cream,.75);
    }
    for(let j=-3;j<=3;j++) {
      const z=j*1.81;
      m.box(side*8.239,-1.29,z,.243,2.1,.291,coal);
      m.box(side*8.37,-.64,z,.036,.67,.093,orange,.85);
    }
    for(let x=-7.5;x<8;x+=.5) {
      m.box(x,.009,side*5.658,.41,.012,.084,brass,.17);
    }
    for(const z of [-4,-1,1,4]){
      m.box(side*7.72,.013,z,.107,.018,1.85,brass,.14);
    }
  }
  for(const side of [-1,1]){
    for(const z of [-4,4]) {
      m.post(side*5.7,-6,z,1.04,.83,9,iron,0,8);
      m.post(side*5.7,-3.5,z,.88,.91,.31,gold,0,8);
    }
  }
  m.post(0,.007,0,2.37,2.37,.015,iron,0,48);
  for(const [r,w,c] of [[2.37,.039,gold],[2.21,.073,steel],[2.02,.038,gold],[1.17,.019,steel],[.54,.058,brass]]) {
    m.ring(0,.024,0,r,w,.012,c,.12,52);
  }
  for(let i=0;i<32;i++){
    m.yaw([0,0,0],TAU*i/32,()=>{
      m.box(0,.028,1.84,.049,.012,i%4?.19:.35,gold,.18);
      if(i%4===0) {
        m.tri([-.17,.027,.49],[.17,.027,.49],[0,.027,1.59],steel,.25);
        m.tri([0,.031,.49],[.17,.031,.49],[0,.031,1.59],brass,.25);
      }
    });
  }
  m.gem(0,.02,0,.39,.045,gold,.25,8);
}

function lamp(m,x,z,h,lit=cream) {
  m.post(x,.145,z,.211,.169,.31,coal);
  m.post(x,.354,z,.123,.117,.135,gold);
  m.post(x,h*.5,z,.069,.046,h,iron);
  m.post(x,h-.2,z,.114,.168,.122,gold);
  m.post(x,h+.031,z,.137,.13,.34,lit,1,6);
  m.post(x,h+.239,z,.221,.074,.119,jade,0,6);
  m.post(x,h+.354,z,.058,0,.153,gold);
  m.halo(x,h+.075,z+.12,2.03,lit,.58);
}

function fence(m,x1,x2,z) {
  m.box((x1+x2)/2,.147,z,x2-x1,.251,.15,coal);
  m.box((x1+x2)/2,.644,z,x2-x1,.06,.088,gold);
  const n=Math.ceil((x2-x1)/.64);
  for(let i=0;i<=n;i++) m.box(mix(x1,x2,i/n),.344,z,.05,.62,.07,iron);
}
function tree(m,x,z,h,seed,warm=false) {
  const rng=random(seed);
  m.post(x,.21,z,.513,.582,.45,iron,0,8);
  m.post(x,.418,z,.616,.614,.088,gold);
  m.post(x,.484,z,.54,.52,.084,moss);
  m.post(x,h*.49,z,.158,.044,h*.92,bronze,0,6);
  const palette=warm?['#f19a52','#da5645','#e77850','#f3af5f']:['#3b8a76','#27726c','#56a47e','#3a977f'];
  for(let i=0;i<9;i++){
    const a=i*2.41, k=.25+.50*rng(), r=h*(.17+.105*rng());
    const px=x+Math.cos(a)*k, pz=z+Math.sin(a)*k, py=h*(.67+.43*rng());
    m.rod([x,h*.58,z],[px,py,pz],.062,bronze,0,5,.015);
    const col=palette[Math.floor(rng()*4)];
    m.post(px,py-r*.16,pz,r*.61,r,r*.61,col,0,6,a);
    m.post(px,py+r*.48,pz,r,r*.48,r*.72,col,0,6,a);
  }
}
function bridge(m,s) {
  m.box(s*20,-.324,2.55,24,.565,1.84,iron);
  m.box(s*20,-.534,3.49,24,.082,.054,brass);
  for(let i=0;i<6;i++){
    const x=s*(8.36+i*4.04);
    m.post(x,-6.11,2.55,.88,.496,11.25,coal,0,6);
    m.box(x,-1,2.55,1.28,.85,1.91,iron);
    m.box(x,-1.16,2.55,1.37,.14,2,gold);
    m.rod([x,-3.64,2.55],[x+s*1.98,-.624,2.55],.207,iron,0,4);
    m.rod([x,-3.64,2.55],[x-s*1.98,-.624,2.55],.207,iron,0,4);
    if(i!==0) lamp(m,x,1.783,1.31);
  }
  for(let i=0;i<3;i++){
    const x=s*(8.66+i*1.67);
    for(const z of [1.57,3.53]) {
      m.post(x,1.45,z,.123,.092,2.94,jade);
      m.post(x,2.833,z,.162,.146,.25,gold);
      m.gem(x,3.102,z,.141,.336,cream,.85);
    }
    m.box(x,2.766,2.55,.196,.112,2.178,gold);
  }
}

function house(m,x,z,w,h,d,col,roofColor=jade) {
  m.box(x,h/2,z,w,h,d,col);
  m.box(x,h-.1,z,w+.18,.211,d+.124,gold);
  m.box(x,h+.125,z,w+.301,.236,d+.27,coal);
  const top=h+w*.329;
  const front=z+d*.57, back=z-d*.57;
  m.quad([x-w*.568,h+.23,front],[x+w*.568,h+.23,front],[x+w*.296,top,z],[x-w*.296,top,z],roofColor);
  m.quad([x+w*.568,h+.23,back],[x-w*.568,h+.23,back],[x-w*.296,top,z],[x+w*.296,top,z],roofColor);
  for(const side of [-1,1]) {
    m.tri([x+side*w*.568,h+.23,back],[x+side*w*.568,h+.23,front],[x+side*w*.296,top,z],roofColor);
    m.rod([x+side*w*.565,h+.251,front],[x+side*w*.295,top+.022,z],.048,gold,0,5);
    for(let i=0;i<3;i++){
      const dx=side*w*(.086+i*.158);
      m.box(x+dx,h*.55,z+d*.506,w*.105,h*.55,.092,coal);
      m.box(x+dx,h*.55,z+d*.536,w*.073,h*.434,.036,cream,.71);
      m.box(x+dx,h*.55,z+d*.556,w*.105,.093,.068,iron);
    }
  }
  m.box(x,top+.04,z,w*.68,.099,.103,gold);
}

function terminal(m) {
  house(m,0,-8.58,7.886,3.37,3.76,iron);
  for(const s of [-1,1]) {
    house(m,s*5.96,-8.533,3.68,2.21,3.12,bronze);
    m.post(s*3.583,2.981,-7.336,.267,.218,5.962,coal);
    m.post(s*3.583,5.678,-7.336,.31,.326,.475,gold);
    m.post(s*3.583,6.364,-7.336,.271,.15,1.021,iron);
    for(let i=0;i<3;i++){
      const p=s*(1.347+.95*i);
      m.box(p,1.256,-6.126,.105,2.7,.1,jade);
      m.box(p,2.265,-6.126,.166,.165,.16,gold);
      m.rod([p,1.912,-6.126],[p+s*.442,2.598,-6.126],.045,gold);
    }
    m.box(s*2.521,2.614,-6.566,3.12,.155,1.305,jade);
    m.box(s*2.521,2.523,-5.926,3.12,.057,.049,cream,.81);
  }
  m.box(0,3.568,-7.311,2.58,7.216,2.446,coal);
  m.box(0,2.445,-6.047,2.798,.215,.263,gold);
  for(const s of [-1,1]) {
    m.box(s*1.164,3.5,-6.039,.172,7.216,.237,steel);
    m.box(s*1.165,3.5,-5.908,.07,7.22,.035,gold);
  }
  for(const x of [-.65,0,.65]) {
    m.box(x,1.154,-6.054,.516,2.213,.135,jade);
    m.box(x,1.554,-5.964,.352,1.169,.059,cream,.82);
    m.box(x,1.55,-5.905,.052,1.174,.058,bronze);
  }
  m.post(0,7.174,-7.311,2.053,2.053,.29,gold,0,4,Math.PI/4);
  m.post(0,7.672,-7.311,2.21,1.288,.771,jade,0,4,Math.PI/4);
  m.post(0,8.438,-7.311,1.288,1.226,.794,iron,0,4,Math.PI/4);
  for(const x of [-.48,0,.48]) m.box(x,8.436,-6.413,.225,.644,.084,cream,.95);
  m.post(0,9.748,-7.311,1.51,.108,1.944,jade,0,4,Math.PI/4);
  m.post(0,10.696,-7.311,.158,.033,1.549,gold);
  m.gem(0,11.612,-7.311,.256,.728,cream,1);
  m.halo(0,11.615,-7.311,2.47,cream,.7);
  m.pitch([0,5.26,-5.831],Math.PI/2,()=>{
    m.post(0,0,0,1.192,1.192,.225,gold,0,32);
    m.post(0,.117,0,1.088,1.088,.098,coal,0,32);
    m.ring(0,.182,0,.979,.048,.035,cream,.88);
    for(let i=0;i<12;i++) m.yaw([0,.182,0],i*TAU/12,()=>{
      m.box(0,.014,.821,.052,.052,i%3?.125:.224,brass,.85);
    });
    for(const [a,l] of [[-2.66,.493],[.888,.683]]) m.yaw([0,.236,0],a,()=>{
      m.box(0,0,l/2,.067,.059,l,cream,.91);
    });
    m.gem(0,.266,0,.16,.192,brass);
  });
  m.box(0,3.372,-5.876,1.537,.071,.066,mint,.98);
  m.box(0,3.118,-5.876,1.137,.071,.066,mint,.98);
}

function skyline(m) {
  const rand=random(7188);
  for(let i=0;i<104;i++) {
    const a=TAU*i/104, r=15+rand()*33;
    const x=r*Math.sin(a), z=-r*Math.cos(a);
    const w=1.04+rand()*4.4, top=-2.4+rand()*11.5;
    if(z>3 && Math.abs(x)<11) continue;
    const col=[coal,iron,'#534461','#25334b'][i%4];
    m.box(x,(top-16)*.5,z,w,top+16,w*.78,col);
    m.box(x,top-.69,z,w+.245,.201,w*.78+.211,steel);
    m.box(x,top+.588,z,w*.6,1.17,w*.544,col);
    if(i%3===0) {
      m.post(x,top+2.18,z,.32,.06,3.84,coal,0,5);
      m.gem(x,top+4.14,z,.152,.516,cream,.87);
    }
    for(let k=0;k<4;k++){
      const y=top-1.469-k*1.373;
      for(let j=-1;j<=1;j++){
        if(rand()<.46) continue;
        m.box(x+w*j*.276,y,z+w*.399,w*.135,.516,.146,rand()>.31?cream:mint,.85);
      }
    }
  }
}

function cable(m,a,b,sag,n=12) {
  let previous=a;
  for(let i=1;i<=n;i++){
    const t=i/n, p=a.map((v,k)=>mix(v,b[k],t));
    p[1]-=sag*4*t*(1-t);
    m.rod(previous,p,.024,coal,0,4);
    if(i!==n && i%2===1){
      m.post(p[0],p[1]-.083,p[2],.054,.061,.154,cream,.97,6);
      m.halo(p[0],p[1]-.125,p[2],.928,cream,.45);
    }
    previous=p;
  }
}

function fixtures(m) {
  for(const [i,s] of stations.entries()){
    m.post(s.x,.054,s.z,.831,.801,.064,iron,0,24);
    m.ring(s.x,.098,s.z,.816,.068,.046,gold,0,24);
    const x=s.x+(i===0?-.66:i===4?.66:0), z=s.z-(i===2?.793:1.074);
    m.post(x,.22,z,.364,.319,.453,coal);
    m.post(x,.48,z,.315,.325,.097,gold);
    m.post(x,.832,z,.232,.204,.69,jade);
    m.post(x,1.176,z,.316,.329,.092,brass);
    if(i===1||i===3) {
      m.pitch([x,1.826,z],1.57,()=>{
        m.ring(0,0,0,.647,.083,.146,gold);
        m.ring(0,0,0,.749,.042,.075,iron);
      });
    } else {
      for(const side of [-1,1]) m.rod([x+side*.24,1.204,z],[x+side*.394,1.956,z],.049,brass,0,5,.027);
    }
  }
}

export function populate(m) {
  base(m); track(m); terminal(m); skyline(m); fixtures(m);
  for(const side of [-1,1]) {
    bridge(m,side);
    fence(m,side<0?-7.8:1.65,side<0?-1.65:7.8,5.892);
    lamp(m,side*7.67,5.79,2.21);
    lamp(m,side*1.621,5.849,1.331);
    lamp(m,side*7.629,-1.263,2.618);
    lamp(m,side*3.621,-5.41,2.102);
    tree(m,side*7.433,-4.988,2.97,145+side,true);
    tree(m,side*4.837,5.351,1.876,476+side,false);
    tree(m,side*7.554,.485,1.428,152+side,true);
    cable(m,[side*3.583,6.38,-7.336],[side*12.841,4.157,1.611],2.436);
    cable(m,[side*3.583,6.38,-7.336],[side*15.162,3.831,-9.11],1.682);
  }
  cable(m,[-12.841,4.157,1.611],[12.841,4.157,1.611],.691,30);
}

export function drawSignals(m,step,time) {
  for(const [i,s] of stations.entries()){
    const x=s.x+(i===0?-.66:i===4?.66:0), z=s.z-(i===2?.793:1.074);
    const hue=i===step?cream:i<step?mint:violet;
    const glow=i<=step?1.06:.27;
    const y=1.76+.047*Math.sin(time*2.1+i);
    m.yaw([x,y,z],time*(i===step?1:.24),()=>{
      m.gem(0,0,0,.216,.717,hue,glow,5);
      if(i===1) for(let j=0;j<4;j++) m.yaw([0,0,0],j*TAU/4,()=>m.gem(0,0,.365,.086,.251,hue,glow,4));
      if(i===3) m.roll([0,0,0],.67,()=>m.ring(0,0,0,.443,.039,.044,gold));
    });
    m.halo(x,y,z+.193,i===step?2.43:1.46,hue,i<=step?.7:.19);
    if(i<=step){
      m.ring(s.x,.109,s.z,.82,.033,.029,hue,.92,24);
      if(i===step){
        const phase=(time*.63)%1;
        m.ring(s.x,.096,s.z,.89+phase*.432,.022,.027,hue,(1.-phase)*.78,32);
      }
    }
  }
}

// Separate from the track. Only bounded node aggregates drive these two
// towers. A dark diamond is unknown, never spare compute.
export function drawNodes(m,observer,time) {
  if(!observer) return;
  for(const node of observer.nodes) {
    const side=node.slot===1?-1:1;
    const color={ ready:mint, degraded:cream, blocked:orange, unknown:steel }[node.status];
    m.yaw([side*3.36,0,.38],-.16*side,()=>{
      m.post(0,.14,0,.456,.394,.29,coal,0,8);
      m.post(0,.308,0,.427,.427,.065,gold,0,8);
      m.box(0,.723,0,.633,.741,.454,iron);
      m.box(0,.726,.232,.521,.632,.032,abyss);
      const c=node.capacity;
      if(c && c.lanes>0) {
        const n=Math.min(c.lanes,6);
        for(let i=0;i<n;i++) {
          const filled=i*c.lanes<n*c.busy;
          m.box(0,.496+i*.517/n,.263,.402,.321/n,.021,filled?color:steel,filled?.89:0);
        }
      }
      m.post(0,1.139,0,.413,.36,.094,coal);
      m.gem(0,1.408+Math.sin(time*2)*.032,0,.141,.374,color,c?.lanes?.74:.08);
      if(c) m.halo(0,1.471,0,1.153,color,.47);
    });
  }
}

// Cosmetic feedback is keyed solely to game outcomes. These sparks and the
// co-op link are distinct from the observer's node towers.
export function drawCelebration(m,frame) {
  const { support,actors,step,time,elapsed,paired }=frame;
  if (support?.ready && actors.length===2) {
    const a=actors[step%2], b=actors[1-step%2];
    for (let i=0;i<16;i++) {
      const u=(i/16+time*.19)%1;
      const x=mix(a.x,b.x,u), z=mix(a.z,b.z,u), y=1.48+Math.sin(u*Math.PI)*.76;
      m.gem(x,y,z,.03,.084,mint,.91,4);
      m.halo(x,y,z,.36,mint,.5);
    }
  }
  if(step!==stations.length) return;
  const rand=random(941);
  for (let i=0;i<5;i++) {
    const x=(i-2)*3.52;
    const hue=paired.includes(i)?mint:cream;
    const a=time*.9+i*2;
    const height=3.48+.14*Math.sin(a);
    m.yaw([x,height,-4.36],a,()=>m.gem(0,0,0,.147,.641,hue,1,5));
    m.halo(x,height,-4.36,1.79,hue,.81);
  }
  if(time===0 || elapsed>9) return;
  for(let i=0;i<132;i++){
    const t=(elapsed*.29+rand())%1;
    const x=(rand()-.5)*15, y=(1-t)*7, z=(rand()-.5)*10;
    const col=[cream,mint,'#ffa6aa','#aaa6e8'][i%4];
    m.roll([x+Math.sin(6*t+i)*.541,y,z],time*3+i,()=>{
      m.box(0,0,0,.057,.152,.017,col,.79);
    });
  }
}
