// Saltglass Viaduct. All dimensions, motion and scenery are fictional.
// Retain distant scenery as pixel-art plates. No frame accumulates state.
function harbor(canvas) {
  const screen=canvas.getContext('2d',{alpha:false})
  if(!screen) throw Error('Canvas unavailable')
  const W=800,H=336, floor=Math.floor, sin=Math.sin, PI=Math.PI
  let c=screen, seed=4173
  const rnd=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return floor(seed/4294967296*n)}
  const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
  const ease=(t,a,b)=>smooth((t-a)/(b-a))
  function rect(col,x,y,w,h) {
    c.fillStyle=col
    c.fillRect(floor(x),floor(y),w,h)
  }
  function poly(col,...p){
    c.beginPath()
    for(let i=0;i<p.length;i+=2) c.lineTo(p[i],p[i+1])
    c.closePath(); c.fillStyle=col;c.fill()
  }
  function line(col,w,...p){
    c.beginPath()
    for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
    c.lineWidth=w;c.strokeStyle=col;c.stroke()
  }
  function disc(col,x,y,r){
    c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,PI*2);c.fill()
  }
  function glow(col,x,y,r){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,col);g.addColorStop(1,col.slice(0,7)+'00')
    rect(g,x-r,y-r,2*r,2*r)
  }
  function skyGradient(y,end,...stops){
    const g=c.createLinearGradient(0,y,0,end)
    stops.forEach(([p,s])=>g.addColorStop(p,s))
    return g
  }
  function plate(draw,w=980,h=H) {
    const a=document.createElement('canvas')
    a.width=w;a.height=h
    c=a.getContext('2d');draw();c=screen
    return a
  }
  const sky=plate(()=>{
    rect(skyGradient(0,210,[0,'#302d65'],[.25,'#8565a0'],[.49,'#eb8990'],[.74,'#ffa26f'],[1,'#ffe3a1']),0,0,980,H)
    for(let i=0;i<95;i++)rect('#ffeac099',rnd(980),rnd(92),1,1)
    for(let i=0;i<50;i++){
      let x=rnd(980),y=rnd(115)+30
      for(let j=0;j<7;j++)rect(y<70?'#ec9ac037':'#ffe4b343',x+rnd(68),y+rnd(3),rnd(72),1+rnd(2))
    }
  })
  const clouds=plate(()=>{
    for(let [x,y,w] of [[-50,85,260],[107,99,93],[315,56,200],[627,116,180],[754,76,248],[25,136,295],[360,132,108],[540,149,95]]){
      for(let i=0;i<w;i+=3){
        let k=i/w,h=floor((.5+.19*sin(k*10)+.21*sin(k*19)+.1*sin(k*44))*sin(k*PI)*w*.17)+rnd(3)
        rect('#faaba1',x+i,y-h,3,h+1)
        rect(y>110?'#eb8c89':'#b36fa0',x+i,y-h,3,h)
      }
      rect('#ffdd9c',x-6,y+1,w+18,1)
      rect('#ffc19c',x+w/2,y+4,w*.73,1)
    }
  })
  const ridge=plate(()=>{
    for(let [height,col,f] of [[159,'#bd7484',37],[178,'#915f83',27]]) {
      let d=0
      for(let x=0;x<980;x++) {
        d=(d+rnd(3)-1)*.96
        let y=height-14*sin(x/f)-7*sin(x/16)-4*sin(x/7)+d+26*sin((x-385)/125)
        rect(col,x,y,1,230-y)
      }
    }
  })
  function buildings(base,col,shade,win,n,height) {
    for(let i=0;i<n;i++){
      const x=rnd(980),w=6+rnd(19),y=base-8-rnd(height)*(1-.8*Math.exp(-(((x-640)/130)**2)))
      rect(col,x,y,w,base-y+2)
      rect(shade,x,y,3,base-y)
      rect(col,x+3,y-4,6,5)
      if(rnd(3)===0)rect(col,x+5,y-13,1,15)
      for(let j=y+3;j<base;j+=5)for(let k=x+4;k<x+w-1;k+=4)if(!rnd(4))rect(win,k,j,2,2)
    }
  }
  const town=plate(()=>{
    buildings(210,'#80567a','#c77880','#ffb776',125,54)
    buildings(217,'#553f6b','#9a5d78','#ffac77',82,48)
    // lighthouse and radio masts
    for(let [x,y] of [[345,83],[795,68],[195,101]]){
      poly('#483963',x-4,211,x-2,y+34,x+2,y+34,x+5,211)
      rect('#634673',x-9,y+28,18,9)
      rect('#43355a',x-13,y+31,26,4)
      rect('#ffbd8d',x-11,y+30,22,1)
      rect('#493660',x-3,y+20,6,8)
      rect('#574068',x,y,1,22)
      rect('#ffdb8c',x-1,y,3,2)
    }
    const water=skyGradient(215,330,[0,'#c0728a'],[.32,'#774e78'],[1,'#222745'])
    rect(water,0,216,980,130)
    for(let i=0;i<2600;i++) {
      let x=rnd(980),y=rnd(114)+216
      rect(Math.abs(x-630)<rnd(93)?'#ffc88a88':rnd(2)?'#f8959838':'#462c602e',x,y,1+rnd(19),1)
    }
  })
  const docks=plate(()=>{
    for(let x of [85,905]){
      rect('#262642',x,120,14,164)
      for(let y=135;y<280;y+=21)rect('#553952',x,y,14,5)
      for(let y=19;y<100;y+=4)disc('#654a7822',x-55+y*.68,15+y,8+rnd(11))
    }
    for(let x of [282,820]) {
      const color='#353058'
      rect(color,x,163,5,95)
      line(color,2,x-41,180,x,151,x+58,180,x-45,180)
      rect(color,x-40,177,12,9)
      rect(color,x,152,3,28)
      rect(color,x+45,180,1,23)
      rect(color,x+42,201,7,5)
    }
    for(let x=0;x<980;x+=17) {
      let y=254-rnd(55)+Math.max(0,93-Math.abs(x-590)*.61)
      rect('#242544',x,y,18,336-y)
      rect('#494265',x,y,15,2)
      for(let j=y+4;j<310;j+=6)if(!rnd(4))rect('#f98d77',x+4,j,6,2)
    }
  })
  const ink='#10182e', steel='#303652',orange='#ff693e',lit='#ffdb93',cream='#ffefc4'
  function cable(x,y,end,sag,col,width=1){
    c.beginPath();c.moveTo(x,y);c.quadraticCurveTo((x+end)/2,y+sag,end,y)
    c.strokeStyle=col;c.lineWidth=width;c.stroke()
  }
  function mast(x,y,bottom) {
    rect(ink,x-4,y,8,bottom-y)
    rect('#9c5364',x+3,y,1,bottom-y)
    rect(ink,x-20,y+12,47,4)
    rect(steel,x-20,y+11,47,1)
    for(const dx of [-15,-9,12,18])rect(ink,x+dx,y+7,3,6)
    line(ink,2,x-17,y+15,x,y+34,x+21,y+15)
    rect('#ef795a',x-1,y-2,2,2)
    for(let i=0;i<3;i++)rect(steel,x-5,y+43+6*i,10,2)
  }
  function pier(x){
    poly(ink,x-44,254,x+44,254,x+15,285,x+10,345,x-10,345,x-15,285)
    rect(steel,x-9,276,4,65)
    line('#444460',3,x+39,257,x+10,280,x+7,345)
    for(let i=0;i<4;i++)rect('#b76357',x-11+i*6,267,3,3)
  }
  function track(a,b,span=false){
    const w=b-a
    rect(ink,a,240,w,7)
    rect(span?lit:'#ff9965',a,240,w,2)
    rect(ink,a,257,w,4)
    rect(steel,a,246,w,3)
    for(let x=a;x<=b-12;x+=12){
      line(ink,3,x,247,x+6,258,x+12,247)
      rect(steel,x,243,5,2)
      if((x-a)%48===0)rect(span?cream:orange,x,247,4,2)
    }
  }
  const bridge=plate(()=>{
    for(let x of [95,285,495,735,915])pier(x)
    track(0,535);track(700,980)
    for(let x of [527,700]){
      rect(ink,x,237,9,30)
      for(let y=239;y<260;y+=6)rect('#f09a5e',x+1,y,6,3)
    }
    for(let x of [135,765]){
      mast(x,78,240)
      cable(x,89,x+(x===135?-370:370),75,ink)
      cable(x,86,x+(x===135?-370:370),58,ink)
    }
    cable(135,90,765,104,'#231e3c')
    cable(135,85,765,94,'#241f40')
    for(let x=155;x<760;x+=60){
      let f=(x-135)/630
      rect('#251f3b',x,85+188*f*(1-f),1,6+20*f*(1-f))
    }
    for(let x of [213,360,735,857]){
      rect(ink,x,181,3,59)
      line(ink,2,x,189,x+9,178,x+18,178)
      rect(ink,x+10,178,12,3); rect(cream,x+11,181,10,2)
      glow('#ffba6566',x+16,184,13)
    }
  })
  const train=plate(()=>{
    // Consist local origin is at the rear. The nose is x=510.
    for(let x of [0,162,324]){
      const head=x===324
      for(let b of [x+14,x+117]){
        rect(ink,b,60,31,9)
        for(let i of [b+5,b+24]){disc(ink,i,69,6);disc(steel,i,69,3)}
      }
      rect(ink,x,57,164,9)
      rect('#52516c',x+57,64,48,6)
      rect('#262542',x+6,20,147,8)
      rect('#ffe2a0',x+9,20,141,1)
      rect(ink,x+32,14,36,7)
      rect(steel,x+35,15,31,2)
      if(head){
        line(ink,2,x+79,20,x+66,9,x+91,1,x+108,1)
        poly(ink,x+126,22,x+152,22,x+180,50,x+185,65,x+121,65)
        poly(orange,x+132,23,x+152,23,x+179,50,x+182,59,x+132,59)
        poly(cream,x+145,24,x+151,24,x+176,50,x+164,50)
        poly(ink,x+146,28,x+156,28,x+173,46,x+151,46)
        poly('#51608a',x+151,30,x+156,30,x+166,41,x+160,41)
        rect(cream,x+174,51,6,4)
        rect('#ef8151',x+145,59,37,2)
      }
      rect(orange,x+1,23,head?144:158,36)
      rect('#ffba68',x+2,23,150,2)
      rect('#262440',x+2,28,head?136:156,18)
      rect(cream,x+1,46,head?130:158,5)
      rect('#b73c41',x+1,57,head?143:158,3)
      rect('#191f35',x+1,25,4,34)
      for(let i=0;i<(head?6:8);i++){
        let k=x+10+i*18
        rect('#92536e',k,30,14,13)
        rect(i%3===0?'#ffb664':cream,k,31,14,11)
        rect('#ff9955',k,31,14,2)
        rect('#874961',k+2+rnd(6),32,2,10)
        if(rnd(3)===0)rect('#663c58',k+9,37,5,6)
      }
      for(let k of [x+37,x+107]){
        rect('#a6383e',k,26,16,33);rect(orange,k+1,27,14,31)
        rect(ink,k+3,29,10,14);rect('#ffce75',k+4,30,8,12)
        rect(cream,k+1,46,14,5);rect('#c9403d',k+8,27,1,31)
      }
      if(head){
        for(let i=0;i<3;i++)poly(cream,x+129+i*6,47,x+134+i*6,47,x+140+i*6,55,x+135+i*6,55)
        rect('#ffde8d',x+125,31,9,8)
      }
    }
  },512,80)
  function signal(x,aperture,supported){
    rect(ink,x-2,177,5,64)
    rect(steel,x-8,170,17,34)
    rect(ink,x-7,171,15,32)
    rect(ink,x-10,168,21,4)
    for(let i=0;i<2;i++) {
      const y=179+14*i,on=i===Number(supported)
      disc(on?(i?'#82fff6':'#ff5546'):'#39314b',x,y,5)
      if(on){glow(i?'#6affefaa':'#ff412dcc',x,y,17);disc(cream,x,y,2)}
    }
    // Interlocked barrier, horizontal until the bridge is in place.
    c.save();c.translate(x,223);c.rotate(-aperture*PI*.48)
    rect(ink,0,-4,36,8);rect(lit,0,-3,35,5)
    for(let i=0;i<35;i+=10)rect('#df483d',i,-3,6,5)
    c.restore();rect(ink,x-5,218,10,10);disc(steel,x,223,3)
  }
  function paint(f,still){
    const t=(still ? [0,13,23,35,48,64][f.chapter] : f.ms/1000)
    // Shot list. Coordinates specify the point at the center of each lens.
    let z=1, cx=400, cy=168
    if(t<9) {z+=.17*ease(t,0,10); cx-=31*ease(t,0,10);cy+=18*ease(t,0,10)}
    else if(t<18){z=1.65+.2*ease(t,9,18);cx=318+43*ease(t,9,18);cy=208}
    else if(t<30){z=1.38-.19*ease(t,18,30);cx=390+60*ease(t,18,30);cy=188}
    else if(t<42){z=1.8-.34*ease(t,30,42);cx=551-31*ease(t,30,42);cy=199}
    else if(t<56){z=1.2+.38*ease(t,42,56);cx=425+32*ease(t,42,56);cy=186+16*ease(t,42,56)}
    else {z=1.58-.58*ease(t,56,71);cx=457+80*ease(t,56,63)-137*ease(t,63,71);cy=202-34*ease(t,56,71)}
    c=screen;c.imageSmoothingEnabled=false
    c.setTransform(1,0,0,1,0,0);c.fillStyle='#25284a';c.fillRect(0,0,W,H)
    c.translate(W/2,H/2);c.scale(z,z);c.translate(-cx,-cy)
    const offset=p=>floor((cx-400)*(1-p)+(t-35)*.32*(1-p))
    function layer(img,p){c.drawImage(img,-80+offset(p),0)}
    layer(sky,0)
    const sun=560+offset(.08),sy=125+t*.48
    glow('#ffc26dd9',sun,sy,149);disc('#fff2b8',sun,sy,55)
    for(let i=0;i<6;i++)rect('#ffb07377',sun-56,sy+12+i*7,112,i*.55+1)
    layer(clouds,-.18);layer(ridge,.2)
    for(let i=0;i<8;i++){
      const x=(t*6+i*14+368)%900,y=90+sin(i*19)*13+sin(t*.4+i)*4
      const lift=sin(t*4+i)*2
      line('#4b355d',1,x-3,y-lift,x,y+1,x+3,y-lift)
    }
    layer(town,.39)
    for(let i=0;i<34;i++)rect('#ffdc93aa',sun+sin(i*42)*51+sin(t+i)*8,217+i*2,7+sin(t+i)*6,1)
    layer(docks,.69)
    layer(bridge,1)
    const extend=f.supported?ease(t,56.4,60):0
    const lift=f.supported?ease(t,60,61.6):0
    if(extend>0){
      const w=Math.ceil(83*extend)
      track(455,455+w,true);track(620-w,620,true)
      for(let x of [455+w,620-w]){rect(cream,x-2,240,4,20);glow('#ff9a4966',x,246,24)}
    }
    signal(438,lift,lift===1 && f.supported)
    const nose=275+83*ease(t,0,15)+54*ease(t,18,27)+(f.supported?1020*ease(t,62,76):0)
    c.drawImage(train,floor(nose)-510,165)
    glow('#ffad56bc',nose-9,218,21)
    poly('#ffda863d',nose-10,216,nose+90,207,nose+90,237,nose-10,220)
    // Foreground cutouts frame the shot. Particles are analytic, even on seek.
    const fg=offset(1.5)
    mast(fg+25,103,344);mast(fg+781,112,340)
    cable(fg-190,115,fg+25,48,ink,2);cable(fg+781,124,fg+910,27,ink,2)
    for(let i=0;i<48;i++){
      const x=(i*317+t*(4+i%6))%900-50, y=332-(i*53+t*4)%202
      rect('#ffda91a8',x+8*sin(i+t),y,1+i%2,1)
    }
    c.setTransform(1,0,0,1,0,0)
    rect(skyGradient(256,336,[0,'#0b102000'],[1,'#090d1bfc']),0,256,800,80)
  }
  return paint
}
