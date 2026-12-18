'use strict';
// Original orthographic miniatures. A local point (x, z, elevation) is
// projected to (x - z, (x + z) / 2 - elevation) on each island.
const HarborArt = (() => {
  let ctx;
  const ink = '#0b192d', steel = '#496579', mint = '#71e9d2', lamp = '#ffde8a';
  const tau = Math.PI * 2;
  const iso = (x, z, h) => [x - z, (x + z) * 0.5 - h];

  function at(x, y, draw, rotation = 0, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    draw();
    ctx.restore();
  }
  function path(points, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(...points[i]);
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (stroke) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }
  }
  const line = (color, width, ...points) => path(points, null, color, width);
  const poly = (color, ...points) => path(points, color, null);
  function oval(x, y, w, h, color, stroke, width = 1) {
    ctx.beginPath();
    ctx.ellipse(x, y, w, h, 0, 0, tau);
    if (color) { ctx.fillStyle = color; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke(); }
  }
  function rect(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  function gradient(x, y, a, b, ...colors) {
    const g = ctx.createLinearGradient(x, y, a, b);
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
    return g;
  }
  function glow(x, y, r, color, alpha = '77') {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color + alpha);
    g.addColorStop(1, color + '00');
    rect(x - r, y - r, 2*r, 2*r, g);
  }
  function box(x, z, h, w, d, rise, top = '#7892a0', front = '#456278', side = '#253e53') {
    const a = x - w/2, b = z - d/2, u = a + w, v = b + d, t = h + rise;
    poly(front, iso(a,v,h), iso(u,v,h), iso(u,v,t), iso(a,v,t));
    poly(side, iso(u,v,h), iso(u,b,h), iso(u,b,t), iso(u,v,t));
    poly(top, iso(a,b,t), iso(u,b,t), iso(u,v,t), iso(a,v,t));
  }
  function column(x, y, r, h, base, highlight, top) {
    const g = gradient(x-r, y, x+r, y, base, highlight, highlight, base, ink);
    oval(x, y, r, .39*r, g);
    rect(x-r, y-h, 2*r, h, g);
    oval(x, y-h, r, .39*r, top ?? highlight);
  }
  function windows(x, y, count, slope, color = lamp) {
    for (let i = 0; i < count; i++) {
      const u = x + i*8, v = y + i*8*slope;
      line(ink, 6, [u,v], [u,v+9]);
      line(color, 3.5, [u,v+1], [u,v+8]);
    }
  }
  function pennant(x, y, color) {
    line('#aac7d4', 2, [x,y], [x,y-29]);
    poly(color, [x,y-29],[x+19,y-25],[x,y-18]);
    oval(x,y-30,2,2,lamp);
  }
  function conifer(x, y, size) {
    at(x, y, () => {
      oval(1,0,11,4,'#0b192d88');
      rect(-2,-13,4,14,'#a16945');
      for (let i = 0; i < 3; i++) {
        const w = 13-i*2, b = -6-i*10;
        poly('#123e47', [-w,b],[0,b-24],[w,b],[0,b+5]);
        poly(i === 2 ? '#51a690' : '#24766e', [-w,b],[0,b-24],[0,b+5]);
        line('#80c29d',1.4,[-w,b],[0,b-24]);
      }
    }, 0, size);
  }
  function hatch(x, y, r, color, spokes) {
    oval(x+4,y+2,r+4,r+4,ink);
    oval(x,y,r,r,'#183446',color,5);
    oval(x,y,r*.79,r*.79,null,'#6b899a',2);
    for (let i = 0; i < spokes; i++) {
      at(x,y,() => {
        line(color,4,[0,0],[0,-r*.78]);
        rect(-3,-r-5,6,7,color);
      }, tau*i/spokes);
    }
    oval(x,y,r*.34,r*.34,ink,color,3);
    oval(x,y,r*.14,r*.14,lamp);
  }
  function engine() {
    for (const [x,y,h] of [[-41,-13,98],[-17,-23,112]]) {
      column(x,y,10,h,'#7a3641','#db6e42','#ffd798');
      column(x,y-h+28,11,12,'#9a8771','#ffdc9e','#ffecc1');
      column(x,y-h+4,13,6,'#724332','#ffaf4c',lamp);
      oval(x,y-h-2,9,3.4,ink);
      for(let i=0;i<4;i++) oval(x+4*i,y-h-10-i*6,4+i,4+i,'#a7d9dd4f');
    }
    box(0,0,0,74,60,48,'#b18369','#a55238','#713b3c');
    box(0,0,47,78,65,6,'#e5964e','#ffbd61','#d17735');
    box(0,0,53,67,55,2,'#435970');
    box(0,-8,55,38,30,20,'#ffb05c','#ae4d35','#7c4137');
    box(0,-8,75,42,34,4,'#ffc165','#eb7943','#a84932');
    windows(-19,-65,4,.5);
    windows(32,-62,3,-.5);
    windows(-58,-37,3,.5);
    windows(37,-24,4,-.5);
    hatch(1,-32,29,'#ffb356',9);
    glow(1,-32,42,'#ff963c','40');
    pennant(22,-83,'#fd7246');
  }
  function vault() {
    box(0,0,0,65,65,14,'#55878a');
    box(-3,-3,13,54,54,54,'#72bdb4','#216265','#12424e');
    box(-3,-3,67,59,59,6,'#8adccd','#4a9386','#316d6e');
    for (const x of [-43,43]) {
      column(x,0,9,68,'#173a48','#689aa6','#98d7d7');
      column(x,-60,10,6,'#2c8689',mint,'#b0ffea');
    }
    line('#092737',19,[-26,-65],[-26,-94],[-17,-106],[0,-112],[17,-106],[26,-94],[26,-65]);
    line(mint,10,[-26,-65],[-26,-94],[-17,-106],[0,-112],[17,-106],[26,-94],[26,-65]);
    oval(0,-42,39,39,ink,'#5a8b99',5);
    oval(0,-42,31,31,'#216361',mint,3);
    for(let i=0;i<12;i++) at(0,-42,()=>rect(-1.5,-36,3,4,mint),i*tau/12);
    oval(0,-48,10,10,ink);
    poly(ink,[-4,-45],[4,-45],[8,-24],[-8,-24]);
    glow(0,-42,50,mint,'44');
  }
  function light() {
    box(0,0,0,48,48,12);
    for (let i=0;i<4;i++) {
      const y=-7-i*21, r=31-i*3;
      const col = i%2 ? ['#74363e','#ff7351'] : ['#798394','#ffedd1'];
      column(0,y,r,22,...col);
    }
    column(0,-88,32,7,ink,'#46687e','#c6d7d5');
    column(0,-96,20,23,'#e97140','#ffea8e',lamp);
    for (const x of [-18,-8,8,18]) rect(x,-120,3,24,ink);
    oval(0,-120,26,10,'#813748');
    poly('#ff6f48',[-26,-120],[0,-142],[26,-120],[4,-112]);
    poly('#ae3440',[4,-112],[0,-142],[26,-120]);
    line(lamp,3,[0,-143],[0,-148]);
    glow(0,-106,56,lamp,'bd');
    windows(-9,-73,2,0);
    box(-20,23,0,22,20,19,'#c5533f','#ffe4ac','#ab7975');
    windows(-55,-13,2,.5);
  }
  function horn() {
    box(0,0,0,56,54,28,'#9e5140','#7f4140','#503343');
    box(0,0,28,61,59,6,'#ffd583','#ea8854','#955838');
    windows(-45,-17,5,.5);
    oval(0,-36,39,15,ink,'#c57944',4);
    oval(0,-36,26,10,null,'#63778b',2);
    oval(0,-36,11,4,'#fe9670');
    line('#844d30',16,[23,-39],[33,-67],[22,-82],[9,-83]);
    line('#fdb858',8,[21,-40],[30,-67],[22,-82],[9,-83]);
    at(-15,-89,()=>{
      poly('#ee8f36',[-23,-36],[45,-7],[45,7],[-23,36]);
      for (let j=-2;j<=2;j++) line('#ac562a',3,[-22,j*14],[43,j*3]);
      oval(-22,0,29,43,'#fbba47','#ffe99d',4);
      oval(-21,0,24,36,gradient(-40,0,2,0,'#fda447','#a84d29','#632632'));
      oval(-13,0,10,17,'#371e32');
      for (let i=0;i<3;i++) line(lamp,3,[-68+i*7,-15+i*3],[-68+i*7,13-i*3]);
    },.52);
    for (const [x,y] of [[40,-103],[57,-116]]) {
      oval(x,y,6,4,lamp);
      line(lamp,3,[x+4,y],[x+4,y-16],[x+10,y-12]);
    }
  }
  function coil() {
    box(0,0,0,68,55,24,'#9278b8','#644389','#352e5d');
    for(const x of [-36,36]) {
      column(x,-12,18,79,'#36264c','#aa85e8','#e3b7ff');
      for(let i=0;i<6;i++) column(x,-22-i*12,22,4,'#503e7e','#cc99ff','#885cc5');
      column(x,-90,6,15,'#527386','#eee1ff');
      oval(x,-109,10,10,'#eed9ff','#966aff',3);
      glow(x,-108,27,'#c589ff');
    }
    path([[-36,-109],[-24,-123],[-8,-109],[10,-121],[22,-108],[36,-109]],null,'#b16cff',7);
    line('#fff8ff',2,[-36,-109],[-24,-123],[-8,-109],[10,-121],[22,-108],[36,-109]);
    const bolt=[[9,-92],[-25,-40],[-5,-42],[-14,-10],[24,-61],[4,-58]];
    path(bolt,'#ffe79e','#643674',5);
    poly('#ffef9e',...bolt);
    glow(1,-53,48,'#ff96ff','4a');
  }
  function book() {
    box(0,0,0,72,62,36,'#507562','#315458','#29404a');
    windows(-58,-28,7,.5); windows(12,-9,7,-.5);
    for(const sign of [-1,1]) {
      ctx.save();
      ctx.scale(sign,1);
      poly('#1a694e',[0,-62],[74,-79],[74,-53],[0,-27]);
      for(let i=0;i<4;i++) {
        const y=-60-i*5;
        ctx.beginPath();
        ctx.moveTo(0,y);
        ctx.quadraticCurveTo(27,y-37,68,y-25);
        ctx.lineTo(68,y+12);
        ctx.quadraticCurveTo(38,y+3,0,y+31);
        ctx.closePath();
        ctx.fillStyle=i===3?'#ffefb9':i%2?'#deb67e':'#fff0cc';
        ctx.fill();
      }
      poly('#fff5d1',[0,-43],[0,-78],[11,-103],[41,-122],[47,-106],[61,-102],[64,-70]);
      for(let i=0;i<4;i++) line('#a37c56',2.5,[11,-75+i*6],[31,-86+i*6],[53,-88+i*6]);
      ctx.restore();
    }
    poly('#e56542',[6,-55],[17,-65],[17,-21],[11,-27],[6,-19]);
    line('#ce9a59',2,[0,-43],[0,-85]);
  }
  function crane() {
    for(const x of [-36,-25]) {
      line(ink,11,[x,0],[x,-111]);
      line('#f49936',7,[x,0],[x,-111]);
    }
    for(let i=0;i<5;i++) line('#ffbe43',3,[-36,-108+i*20],[-25,-98+i*20],[-36,-88+i*20]);
    line('#a8824a',3,[-68,-100],[-31,-135],[80,-111]);
    line('#ffc764',6,[-31,-111],[-31,-135]);
    poly('#ad5726',[-70,-103],[81,-117],[81,-104],[-70,-90]);
    line('#ffc45b',5,[-70,-103],[81,-117]);
    for(let i=0;i<9;i++) {
      const x=-68+i*16,y=-101-i*1.48;
      line('#ffc45b',2,[x,y],[x+8,y+8],[x+16,y-1.5]);
    }
    rect(-70,-92,22,16,'#467487');
    rect(-46,-95,31,26,'#e98032');
    rect(-42,-91,23,13,'#8ce9e6');
    line(ink,3,[40,-105],[40,-64],[66,-105],[66,-64]);
    line(lamp,2,[40,-105],[40,-64],[66,-105],[66,-64]);
    at(52,-41,()=>box(0,0,0,37,21,22,'#f79d5d','#bf5431','#823d2a'));
    box(8,33,1,41,21,27,'#7fdad4','#28848a','#24616b');
    box(38,9,0,31,22,19,'#ffb568','#c25437','#7f392d');
    windows(-41,-7,4,.5,'#75d6c4');
    pennant(-31,-108,'#ec5846');
  }
  function shield() {
    box(-8,-8,0,55,55,58,'#968299','#704764','#422f4a');
    for(const x of [-44,44]) {
      column(x,2,19,66,'#533557','#ab7183','#fba083');
      column(x,-60,23,12,'#632f46','#c35b70','#6a485d');
      for(let j=0;j<6;j++) rect(x+Math.cos(j*tau/6)*17-4,-83+Math.sin(j*tau/6)*7,9,12,'#ed8a82');
      rect(x-3,-45,5,15,ink);
    }
    pennant(44,-85,'#ff655e');
    const crest=[[0,-87],[37,-73],[31,-31],[17,-12],[0,0],[-17,-12],[-31,-31],[-37,-73]];
    path(crest,'#c44360','#ffdb89',6);
    poly('#8c2e4d',[0,-85],[34,-72],[27,-32],[16,-14],[0,-3]);
    line('#fff3be',8,[-17,-46],[-5,-34],[18,-58]);
  }
  function scope() {
    column(0,4,51,33,'#245277','#5795aa','#abe5ec');
    column(0,-18,54,8,'#375569','#cde4cf');
    oval(0,-38,49,42,gradient(-52,-35,46,-35,'#335488','#75cdec','#4779b1','#243857'));
    oval(0,-32,49,16,null,'#91b8dd',3);
    line(ink,13,[3,-37],[6,-79],[2,-82]);
    at(14,-78,()=>{
      rect(-57,-11,55,22,'#df914c');
      rect(-52,-14,10,28,'#153844');
      rect(-25,-23,73,46,gradient(0,-23,0,23,'#316986','#bcecf9','#5397bb','#25506d'));
      for(const x of [-22,2,38]) rect(x,-25,8,50,'#244366');
      oval(50,0,15,26,ink,'#97d7fc',4);
      oval(51,0,11,20,'#149dc4');
      oval(54,-7,5,9,'#d9fdff');
    },-.53);
    glow(59,-104,29,'#7dfbff');
    for(const x of [-29,-17,-5,7,19]) rect(x,-13,6,11,lamp);
  }
  function mill() {
    box(-12,-12,0,49,56,82,'#426c78','#40767b','#1b5262');
    for(let j=0;j<3;j++) {
      box(-12,-12,78-j*25,62,65,9,'#8bbbb1','#369c95','#236f70');
      box(-14,-14,87-j*25,52,52,3,'#267981','#59ded2','#3d939a');
    }
    for(const x of [-40,-29,-18]) {
      line('#1e94ae',12,[x,-72],[x,-8],[x-28,9]);
      line(mint,3,[x,-72],[x,-8],[x-28,9]);
    }
    hatch(23,-28,32,'#eca158',10);
    box(-9,-16,90,22,20,17,'#eab965','#98543e','#724553');
    pennant(10,-108,mint);
    for (let i=0;i<6;i++) oval(-62+i*6,10-i,7,3,'#a0ffef');
  }
  const models = [engine,vault,light,horn,coil,book,crane,shield,scope,mill];
function water() {
    rect(0,0,1200,800,gradient(0,0,190,800,'#11273d','#114357','#12344c','#081d33'));
    let seed = 38;
    function unit() {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i=0;i<2900;i++) {
      const x=unit()*1200, y=unit()*800, width=3+unit()*24;
      rect(x,y,width,unit()*2+1, i%3 ? '#54c4d023' : '#07192d33');
      if (i%21===0) line('#82ebdf61',1.2,[x,y],[x+5,y-2],[x+9,y],[x+16,y-1]);
    }
    for (const [x,y,s] of [[47,68,1.45],[112,108,.7],[1101,242,1.1],[1186,210,1.6],
      [86,696,1],[18,725,1.55],[1144,625,1],[1058,688,.6],[505,286,.5],[682,540,.5]]) {
      at(x,y,() => {
        oval(0,0,55,23,'#28728699','#98d7d280',1);
        oval(0,-3,44,21,'#15314a');
        poly('#3b6674',[-44,-3],[-28,-22],[-12,-12],[11,-22],[43,1],[8,11]);
        conifer(-12,-8,1.23);
        conifer(8,-12,1.75);
        conifer(25,0,.83);
        conifer(-3,4,.85);
      },0,s);
    }
    for (const [x,y,s] of [[1122,112,1.3],[122,221,.87],[1091,555,.87],[167,589,.7]]) {
      at(x,y,() => {
        oval(0,0,38,10,'#88f0ec45');
        poly(ink,[-32,-7],[25,-7],[17,5],[-18,5]);
        line('#cb8857',4,[-30,-6],[23,-6]);
        line('#cc8650',3,[0,-7],[0,-54]);
        poly('#ffdd9e',[-26,-11],[-3,-49],[-3,-15]);
        poly('#f7805f',[3,-14],[3,-40],[20,-9]);
        glow(-20,-8,15,lamp);
      },0,s);
    }
  }

  function bridge(a,b) {
    const dx=b.x-a.x, dy=b.y-a.y, d=Math.hypot(dx,dy);
    at(a.x,a.y,() => {
      rect(0,-15,d,36,'#081e30bb');
      rect(0,-13,d,26,'#102034');
      for (let i=0;i<d;i+=10) rect(i,-10,8,20,'#98684e');
      for (const side of [-1,1]) {
        rect(0,side*10-2,d,3,'#e2b677');
        for (let i=d/2-60;i<=d/2+60;i+=30) {
          oval(i,side*12,4,4,ink);
          oval(i,side*12,2.4,2.4,lamp);
        }
      }
    },Math.atan2(dy,dx));
  }

  function rim(y) {
    return [[-120,y-8],[-17,y-61],[17,y-61],[120,y-8],
      [120,y+8],[17,y+61],[-17,y+61],[-120,y+8]];
  }
  function island(i) {
    const {color} = Harbor.sites[i];
    glow(0,-36,154,color,'39');
    path(rim(22),'#0a223ccc','#378e9b',3);
    path(rim(15),gradient(-100,0,110,0,'#345670','#213751',ink),ink,3);
    for (const s of [-1,1]) {
      for (let j=1;j<9;j++) rect(s*(18+11*j),65-5.5*j,5,6,j%4===0 ? lamp : '#10182d');
    }
    path(rim(4),'#535361','#b38457',2);
    path(rim(0),gradient(-85,0,95,0,'#688d8c','#476878','#253d58'),'#97ada0',2.5);
    for (let j=-4;j<5;j++) {
      const p=j*12;
      for (const s of [-1,1]) line('#192e494f',1.2,[p-60,s*(-30-p/2)],[p+60,s*(30-p/2)]);
    }
    conifer(-83,-10,1.1);
    conifer(-99,-2,.74);
    conifer(74,-13,.98);
    oval(0,2,74,27,'#0b1a3280');
    models[i]();
    box(-17,52,0,14,13,13,'#efb470','#ac693d','#794d40');
    box(-28,53,0,11,11,9,'#dba264','#9b654e','#624751');
    column(86,7,5,33,ink,'#536375','#ffca76');
    oval(86,-30,8,9,ink,'#cbaa72',2);
    poly('#f2b36a',[75,-38],[86,-45],[97,-38]);
  }

  function courier() {
    oval(0,1,21,8,'#08152599',mint,2.5);
    line(ink,7,[-6,-9],[-6,0],[-10,0]);
    line(ink,7,[6,-9],[6,0],[10,0]);
    line('#ff7157',7,[0,-21],[-19,-24],[-26,-18]);
    oval(0,-15,12,13,'#fd763d',ink,3);
    rect(-9,-13,19,4,lamp);
    oval(0,-32,16,16,'#ffae40',ink,3);
    oval(0,-29,13,9,ink);
    rect(-6,-33,4,7,'#baffff');
    rect(3,-33,4,7,'#baffff');
    oval(0,-45,5,5,lamp,ink,2);
    glow(0,-44,18,lamp);
  }
  function walk(a,b) {
    if (a.y>b.y) return walk(b,a).reverse();
    const start=[a.x,a.y+47], end=[b.x,b.y+47], s=Math.sign(b.x-a.x);
    if (a.y===b.y) return [start,[a.x+s*113,a.y],[b.x-s*113,b.y],end];
    return [start,[a.x+s*31,a.y+54],[b.x-s*30,b.y-53],[b.x-s*108,b.y],end];
  }
  function sample(points,t) {
    const scaled=Math.min(1,t)* (points.length-1), i=Math.min(points.length-2,Math.floor(scaled));
    return points[i].map((v,k)=>v+(points[i+1][k]-v)*(scaled-i));
  }
  function select(canvas) {
    ctx=canvas.getContext('2d');
    ctx.setTransform(2,0,0,2,0,0);
    ctx.lineJoin=ctx.lineCap='round';
  }
  function festival() {
    // A new night sky over the harbor marks the player's homecoming.
    for (const [x,y,r] of [[137,112,46],[1051,74,38],[521,601,27],[1095,698,55],[151,743,40]]) {
      glow(x,y,2*r,'#ffb351','3b');
      for (let i=0;i<16;i++) at(x,y,()=>{
        const color = i%2 ? lamp : mint;
        const d = i%2 ? r : .76*r;
        line(color,2,[0,d*.5],[0,d*.86]);
        oval(0,d,2,2,color);
      },i*tau/16);
    }
  }
  function scene(canvas) {
    const base=document.createElement('canvas');
    base.width=canvas.width;
    base.height=canvas.height;
    select(base);
    water();
    const sites=Harbor.sites;
    for (const [a,b] of Harbor.bridges) bridge(sites[a],sites[b]);
    sites.forEach(({x,y},i)=>at(x,y,()=>island(i)));
    return function paint(state,from=state.at,t=1) {
      select(canvas);
      ctx.drawImage(base,0,0,1200,800);
      if (Harbor.finished(state)) festival();
      const dest=sites[state.at];
      at(dest.x,dest.y,()=>{
        ctx.scale(1.08,1.1);
        path(rim(0).slice(3),null,ink,8);
        path(rim(0).slice(3),null,mint,4);
      });
      sites.forEach(({x,y},i)=>{
        if (!Harbor.lit(state,i)) return;
        glow(x+86,y-30,55,'#ffaa24','fa');
        oval(x+86,y-30,7,9,'#ffffbc');
      });
      const [x,y]=from===state.at ? [dest.x,dest.y+47] : sample(walk(sites[from],dest),t);
      at(x,y,courier,0,1.15);
    };
  }
  function portrait(canvas,id) {
    select(canvas);
    const {color}=Harbor.sites[id];
    rect(0,0,340,166,gradient(0,0,0,166,'#12293d','#245063','#0f283d'));
    glow(170,75,180,color,'76');
    oval(172,80,70,70,color+'21',color+'aa',1);
    for (let i=0;i<72;i++) {
      const x=(i*79)%340, y=(i*41)%166;
      rect(x,y,y>110 ? 17 : 2,1.5,'#e7faff62');
    }
    at(170,127,()=>island(id),0,.78);
  }
  return {scene,portrait};
})();
