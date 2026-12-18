import { TAU, scale } from './math.js';
import { rgb } from './mesh.js';

const coal='#172138', seal='#304664', cream='#fff0c9', brass='#edaf59', amber='#ffd478';

// Rounded octagonal shell with contrasting facets and a bevel at either end.
function shell(m,x,y,z,r,h,base,cap=base,n=10) {
  m.post(x,y-h*.39,z,r*.69,r,h*.22,base,0,n);
  m.post(x,y,z,r,r,h*.56,base,0,n);
  m.post(x,y+h*.39,z,r,r*.65,h*.22,cap,0,n);
}

function companion(m,a,t) {
  const c=a.tint, dark=scale(rgb(c),.46);
  const wing=Math.sin(t*5)*.22;
  m.yaw([.78+Math.sin(t*.9)*.055,1.37+Math.sin(t*2.7)*.075,-.06],-.22+Math.sin(t*1.4)*.18,()=>{
    m.post(0,-.083,0,.078,.2,.15,dark);
    m.post(0,-.12,0,.088,.10,.035,c,1);
    m.post(0,0,0,.20,.193,.10,coal);
    m.post(0,.09,0,.203,.125,.10,c);
    m.post(0,.157,0,.125,.055,.035,cream);
    m.ring(0,.047,0,.202,.016,.022,brass,0,12);
    m.gem(0,-.009,.204,.06,.11,cream,1,8);
    m.halo(0,0,.235,.44,c,.76);
    m.halo(0,-.18,0,.60,c,.54);
    for(const side of [-1,1]) {
      if(a.shell==='Kite'){
        m.roll([side*.19,0,0],side*(-.8+wing),()=>{
          m.post(0,.097,0,.075,.016,.25,c,0,5);
          m.post(0,.225,0,.024,0,.106,cream,1,5);
          m.post(0,-.045,0,.019,.076,.108,brass,0,5);
        });
      }else if(a.shell==='Moth'){
        for(const [dy,s,l] of [[.07,1,.29],[-.015,-1,.20]]) {
          m.roll([side*.13,dy,0],-side*(1.04+wing*s),()=>{
            m.gem(0,l*.56*s,0,l*.30,l*1.25,brass,0,5);
            m.gem(0,l*.63*s,.026,l*.26,l,c,.68,5);
            m.gem(0,l*.78*s,.081,.022,.065,cream,1,5);
          });
        }
        m.rod([0,.13,0],[side*.107,.26,0],.009,brass);
        m.gem(side*.107,.26,0,.024,.06,amber,1);
      }
    }
    if(a.shell==='Orb'){
      m.roll([0,.02,0],.4+Math.sin(t)*.35,()=>{
        m.ring(0,0,0,.29,.022,.022,brass);
        m.gem(.29,0,0,.034,.067,c,1);
      });
      m.pitch([0,0,0],1.25,()=>m.ring(0,0,0,.233,.018,.018,c,.7));
    }
  });
}

export function drawOperator(m,a,t,hero=false) {
  if(!a.online) return;
  const c=a.tint, dark=scale(rgb(c),.48), mid=scale(rgb(c),.78);
  const pilot=a.suit==='Pilot', keeper=a.suit==='Keeper';
  const phase=t*11+a.seat*1.6;
  const step=a.moving ? Math.sin(phase) : 0;
  const breath=(Math.sin(t*2.5)*.013 + (a.moving ? .046*Math.abs(step) : 0));
  const z=a.z, x=a.x;
  const body=pilot?'#eee4c8':keeper?'#49415c':'#22455d';
  const edge=keeper ? brass : mid;
  // A contact disk under each character anchors their feet to the platform.
  m.post(x,.042,z,.34,.34,.007,'#17283d',0,14);
  m.yaw([x,.06,z],hero?.23:a.heading,()=>{
    companion(m,a,t);
    for(const side of [-1,1]){
      const stride=side*step*.53;
      m.pitch([side*.12,.57+breath,0],stride,()=>{
        m.post(0,-.145,0,.094,.116,.29,coal);
        m.pitch([0,-.28,0],.12+Math.max(0,-stride)*.68,()=>{
          m.post(0,-.085,0,.094,.10,.21,body);
          m.box(0,-.164,.04,.196,.143,.293,coal);
          m.box(0,-.213,.051,.21,.052,.305,seal);
          m.box(0,-.145,.176,.17,.051,.035,edge);
          m.box(0,-.07,.094,.112,.063,.031,brass);
        });
      });
    }
    m.yaw([0,breath,0],step*.08,()=>{
      // Satchel, mantle and belt.
      m.box(0,.826,-.205,.456,.44,.22,coal);
      m.box(0,.814,-.328,.393,.35,.045,seal);
      m.box(0,.859,-.361,.263,.032,.024,c,.85);
      m.post(0,.78,0,.234,.288,.52,body,0,10);
      m.post(0,.567,0,.262,.258,.088,coal,0,10);
      m.box(0,.57,.255,.109,.068,.029,brass);
      for(const side of [-1,1]){
        m.box(.17*side,.591,.176,.092,.111,.065,seal);
        m.box(.17*side,.619,.214,.081,.022,.019,brass);
        m.box(side*.129,.806,.215,.062,.352,.058,coal);
        m.box(side*.128,.834,.25,.041,.067,.02,edge);
        m.pitch([side*.302,.952,0],side*step*.42-.08,()=>{
          m.roll([0,0,0],side*.14,()=>{
            m.post(0,-.09,0,.083,.11,.265,body);
            shell(m,0,.005,0,.138,.164,dark,edge,8);
            m.post(0,-.183,0,.087,.093,.035,brass);
            m.pitch([0,-.21,0],-.19,()=>{
              m.post(0,-.072,0,.089,.085,.172,body);
              m.post(0,-.146,0,.094,.097,.06,edge);
              shell(m,0,-.219,.007,.088,.132,coal,seal,7);
              m.box(-side*.04,-.206,.07,.053,.073,.063,seal);
            });
          });
        });
      }
      // A double scarf and a brass enamel compass.
      m.post(0,1.035,0,.334,.293,.096,mid,0,12);
      m.post(0,1.096,0,.295,.342,.082,c,0,12);
      m.gem(0,.907,.287,.061,.155,brass);
      m.gem(0,.91,.329,.032,.076,c,.9);
      const flutter=Math.sin(t*2.8)*.043;
      m.quad([-.23,1.07,-.15],[-.43,.997,-.28],[-.84,.81+flutter,-.34],[-.45,.847,-.27],dark);
      m.quad([-.23,1.08,-.15],[-.43,1.12,-.28],[-.74,1.06+flutter,-.29],[-.28,.95,-.18],mid);
      if(keeper) {
        m.post(0,.71,0,.349,.266,.42,'#544c73',0,10);
        m.post(0,.516,0,.356,.349,.042,brass,0,10);
      }
      m.yaw([0,1.382,0],hero?-.045+Math.sin(t*.85)*.09:.0,()=>{
        m.pitch([0,0,0],hero?-.045:.06,()=>{
          shell(m,0,0,0,.359,.547,body,pilot ? cream : mid,12);
          m.post(0,.091,0,.366,.368,.103,edge,0,12);
          // Brass inset visor and luminous eyes.
          m.box(0,-.029,.309,.51,.248,.10,brass);
          m.box(0,-.031,.338,.478,.216,.08,'#0e1b32');
          m.box(0,.057,.379,.376,.014,.007,'#5a7b93');
          for(const side of [-1,1]){
            const blink=(t%4.8)>4.65;
            m.box(.093*side,-.034,.385,.047,blink?.014:.073,.016,c,1.15);
            m.halo(.093*side,-.034,.394,.18,c,.52);
            m.rod([side*.306,-.022,0],[side*.383,-.022,0],.105,coal,0,10);
            m.rod([side*.379,-.022,0],[side*.411,-.022,0],.08,brass,0,10);
            m.rod([side*.411,-.022,0],[side*.425,-.022,0],.041,c,1,10);
          }
          if(pilot) {
            m.rod([.34,.04,0],[.39,.37,-.02],.017,coal);
            m.gem(.39,.38,-.02,.043,.095,c,1);
            m.post(0,.249,0,.245,.14,.11,cream);
            m.box(0,.207,.22,.074,.139,.117,brass);
          }else if(keeper){
            m.post(0,.17,0,.487,.398,.10,coal,0,12);
            m.post(0,.153,0,.486,.492,.029,brass,0,12);
            m.post(0,.306,0,.321,.244,.212,body,0,12);
            m.post(0,.245,0,.305,.302,.06,mid,0,12);
            m.gem(0,.246,.316,.055,.105,amber,.85);
          }else{
            m.post(0,.17,0,.376,.344,.126,mid,0,12);
            m.post(0,.247,0,.345,.208,.078,mid,0,12);
            m.box(0,.127,.294,.536,.037,.24,coal);
            m.box(0,.142,.395,.514,.024,.053,edge);
            m.gem(0,.21,.335,.051,.10,brass);
          }
        });
      });
    });
  });
}

export function fireflies(m,t,rand) {
  for(let i=0;i<68;i++){
    const x=(rand()-.5)*22, y=.6+rand()*4, z=(rand()-.5)*16;
    const p=t*.46+rand()*TAU;
    const size=.008+rand()*.015;
    const px=x+Math.sin(p)*.47, py=y+Math.sin(p*2.3)*.33;
    m.gem(px,py,z,size,size*2.3,amber,.84,4);
    m.halo(px,py,z,size*16,amber,(.56+.37*Math.sin(p)));
  }
}
