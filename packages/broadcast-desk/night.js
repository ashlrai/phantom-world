// North Relay · original imaginary landscape. No signal or job drives the art.
// Three fixed raster layers and an absolute-time foreground. No particle list.
function night(canvas) {
  const screen=canvas.getContext('2d',{alpha:false})
  if (!screen) return null
  const {sin,cos,PI}=Math
  const W=1600,H=900
  let c=screen, seed=419
  function random(n=1){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed*n/4294967296
  }
  function plate(draw){
    const layer=document.createElement('canvas')
    layer.width=W;layer.height=H
    c=layer.getContext('2d');draw();c=screen
    return layer
  }
  function rect(color,x,y,w,h){
    c.fillStyle=color;c.fillRect(x,y,w,h)
  }
  function path(points){
    c.beginPath()
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  }
  function poly(color,...points){
    path(points);c.closePath();c.fillStyle=color;c.fill()
  }
  function line(color,w,...points){
    path(points);c.strokeStyle=color;c.lineWidth=w;c.stroke()
  }
  function oval(color,x,y,rx,ry=rx){
    c.fillStyle=color;c.beginPath();c.ellipse(x,y,rx,ry,0,0,PI*2);c.fill()
  }
  function mist(color,x,y,r){
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color);g.addColorStop(1,color.slice(0,7)+'00')
    rect(g,x-r,y-r,r*2,r*2)
  }
  function fade(y,end,...colors){
    const g=c.createLinearGradient(0,y,0,end)
    colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
    return g
  }
  function star(x,y,s){
    poly('#e1fffb',x-s,y,x-1,y-1,x,y-s*1.5,x+1,y-1,x+s,y,x+1,y+1,x,y+s*1.5,x-1,y+1)
  }
  const sky=plate(()=>{
    rect(fade(0,650,'#080f2b','#112655','#195879','#61c5c1','#ffd697'),0,0,W,H)
    mist('#9c73cd55',1400,258,620)
    // Soft curtains of northern light.
    for(let j=0;j<3;j++){
      for(let x=0;x<W;x+=2){
        const y=248+67*cos(x/151+j*.72)+37*sin(x/84+j*.55)+j*36
        const h=122+67*cos(x/120)+60*random()
        c.globalAlpha=(.23+.10*sin(x/13)+.07*sin(x/4))*(.5+.45*cos(x/120+j))
        const tint=j===1?'#7fa7ff':'#5ffff1'
        const g=c.createLinearGradient(x,y,x-14,y-h)
        g.addColorStop(0,tint+'00');g.addColorStop(.11,tint);g.addColorStop(1,tint+'00')
        poly(g,x,y,x+2,y,x-12,y-h,x-14,y-h)
      }
    }
    c.globalAlpha=1
    for(let i=0;i<1300;i++){
      const x=random(W),y=random(450)
      oval(i%4?'#e5ffff80':'#faffda',x,y,random(1.34))
      if(i%134===0)star(x,y,4)
    }
    const x=450,y=306,r=106
    mist('#8effee53',x,y,360);mist('#ffecac66',x,y,182)
    oval(fade(y-r,y+r,'#fffdea','#fff1c3','#ffd995'),x,y,r)
    c.save()
    c.clip()
    for(let i=0;i<76;i++){
      const a=random(2*PI),d=random(112)
      oval(i%3?'#e7944c12':'#fffcde55',x+cos(a)*d,y+sin(a)*d,random(18),random(12))
    }
    c.restore()
    for(let i=0;i<36;i++){
      const x=random(W),y=325+random(118)
      oval('#d8ffe956',x,y,random(119)+13,random(3))
    }
  })
  function pine(x,y,h,col){
    rect(col,x-h*.019,y-h*.75,h*.038,h*.75)
    for(let i=0;i<6;i++){
      const k=.05+i*.022,a=y-h+i*h*.115
      poly(col,x,a,x+h*k,a+h*.33,x+h*k*.25,a+h*.30,x,a+h*.36,x-h*k,a+h*.32)
    }
  }
  function peak(x,y,w,shade,lit,snow){
    const ridge=[x-w,y+260,x-w*.64,y+143,x-w*.48,y+131,x-w*.18,y+39,x-w*.11,y+47,x,y,
      x+w*.18,y+66,x+w*.22,y+59,x+w*.47,y+143,x+w*.58,y+151,x+w,y+260]
    poly(shade,...ridge,x+w,800,x-w,800)
    poly(lit,...ridge.slice(0,12),x-9,y+75,x-w*.19,y+133,x-w*.14,y+135,x-w*.5,y+224,x-w,y+260)
    poly(snow,x-w*.41,y+110,x-w*.18,y+39,x-w*.11,y+47,x,y,x+w*.18,y+66,x+w*.22,y+59,x+w*.34,y+104,
      x+w*.18,y+81,x+w*.2,y+102,x+w*.07,y+60,x+w*.09,y+86,x,y+31,x-w*.14,y+92,x-w*.11,y+64,x-w*.25,y+105,x-w*.19,y+80)
    poly('#b5e6ff39',x,y,x+w*.04,y+80,x+w*.16,y+174,x+w*.23,y+211,x+w*.21,y+190,x+w*.07,y+83)
  }
  const ranges=plate(()=>{
    for(const [x,y,w] of [[50,317,355],[341,447,309],[885,345,339],[1400,332,416],[611,408,312],[256,398,290]]){
      peak(x,y,w,'#406795','#658fb2','#b6d7dc')
    }
    for(let i=0;i<160;i++)oval('#b1f3f545',random(W),526+random(64),24+random(160),random(13))
    peak(740,375,293,'#254774','#3f7096','#95d6d9')
    peak(131,390,313,'#183662','#32537f','#87bcca')
    peak(1530,275,383,'#1a345c','#305985','#81c2cd')
    rect(fade(425,677,'#9fe8f300','#93daef79','#6e9ccd'),0,425,W,390)
    for(let x=0;x<=1600;x+=4){
      const y=540+51*sin(x/168-1.5)+35*sin(x/94)+random(8)
      rect('#19395c',x,y,5,H-y)
      pine(x,y+4,random(49),'#19395c')
    }
    for(let i=0;i<270;i++){
      const x=random(W),y=553+random(130)
      rect('#527396',x,y,6,30)
      if(i%4)rect('#ffe3a3',x,y,3,2)
    }
    rect(fade(535,765,'#76bbee00','#78b4cbcc','#304770'),0,535,W,350)
    for(let i=0;i<210;i++){
      const x=random(W), y=640+30*sin(x/195)+random(110)
      oval('#b3e1ec42',x,y,random(195),random(15))
    }
  })
  const ink='#091933', shade='#172b4a', teal='#4b9caa', lit='#9accca', lamp='#ffce7e'
  function beacon(x,y){
    mist('#ff806ba0',x,y,19);oval('#ff7954',x,y,4);oval('#ffe1b6',x,y,2)
  }
  function spire(x,y,h){
    for(const side of [-1,1])line(ink,4,x+side*4,y-h,x+side*19,y)
    for(let j=0;j<10;j++){
      const t=j/10,w=4+15*t,b=y-h+t*h
      line(ink,2,x-w,b,x+w,b,x-w-1.5,b+h/10,x+w+1.5,b+h/10,x-w,b)
    }
    rect(shade,x-2,y-h-45,4,60)
    for(let j=0;j<3;j++)rect(ink,x-12,y-h-11*j,24,4)
    for(let j=0;j<4;j++)rect('#d35948',x-2,y-h-39+7*j,4,3)
    beacon(x,y-h-46)
  }
  function windows(x,y,count,h){
    for(let i=0;i<count;i++){
      rect(ink,x+i*17-2,y-2,16,h+4)
      rect(i%5?lamp:'#e68c55',x+i*17,y,12,h)
      rect('#ffebac',x+i*17,y,12,3)
      rect('#e6914d',x+i*17,y+h*.68,12,1)
    }
    mist('#ffb24c39',x+count*8,y+h/2,86)
  }
  function dome(x,y){
    c.save();c.translate(x,y)
    const g=c.createLinearGradient(-121,0,121,0)
    ;['#c9f9dc','#8ed6d0','#3a8297','#275677','#11264c'].forEach((color,i)=>g.addColorStop(i/4,color))
    c.beginPath();c.arc(0,0,122,PI,PI*2);c.fillStyle=g;c.fill()
    for(let v of [-1,1]){
      for(let k=1;k<=4;k++){
        c.beginPath();c.ellipse(0,0,k*29,122,0,v<0?PI:PI*1.5,v<0?PI*1.5:2*PI)
        c.strokeStyle='#112c4a80';c.lineWidth=2;c.stroke()
      }
    }
    for(let j=0;j<4;j++){
      const y=-22*j-12,w=Math.sqrt(122*122-y*y)
      line('#17345980',2,-w,y-1,0,y+3,w,y-1)
    }
    poly(ink,-59,0,-48,-73,-22,-122,9,-123,-14,-59,-19,0)
    line('#bdebd7',6,-62,-3,-52,-76,-24,-122)
    line(teal,4,10,-122,-11,-59,-16,-2)
    // Telescope on a fixed mount.
    c.save();c.translate(-36,-49);c.rotate(.55)
    rect(ink,-133,-19,143,38)
    rect('#356182',-131,-15,116,24)
    rect('#a2d7cb',-122,-15,107,5)
    for(let j of [-132,-97,-34])rect('#0e2341',j,-21,9,42)
    rect('#de7147',-108,-18,8,36)
    oval(ink,-132,0,9,23);oval('#60cacc',-135,-1,5,17)
    c.restore()
    rect(ink,-130,-4,260,10);rect(lit,-128,-5,256,3)
    rect(shade,-117,6,234,62);rect(teal,-117,6,18,60)
    windows(-97,15,12,20)
    rect(ink,-130,45,260,13);rect('#e8834a',-130,45,260,3)
    c.restore()
  }
  const island=plate(()=>{
    // Suspended railway and its distant lamps.
    for(let x=0;x<1000;x+=114){
      line(ink,12,x,597,x,780)
      line(ink,6,x,668,x+55,597,x+114,668)
      line(teal,2,x-5,597,x-5,756)
      rect(ink,x-8,577,3,20);oval(lamp,x-7,577,3);mist('#ffc3558b',x-7,577,17)
    }
    rect(ink,0,587,1020,16);rect('#ffac61',0,587,1020,3)
    for(let x=0;x<1060;x+=14)rect(shade,x,593,9,3)
    poly(ink,741,608,835,549,1260,515,1396,640,1466,900,668,900)
    for(let j=0;j<46;j++){
      const x=740+j*14,y=607-88*sin(j/46*PI)+random(37)
      poly(j%2?'#162c48':'#102442',x,y,x+40,y-22,x+35,y+54,x,y+175,x-18,y+92)
      poly('#235073',x,y,x+40,y-22,x-9,y+31,x-14,y+76)
    }
    for(let x=1190;x<1530;x+=12)pine(x,610+random(70),116+random(164),shade)
    spire(1246,476,235);spire(902,520,138)
    rect(shade,830,483,454,89);rect('#275376',838,493,65,70)
    dome(1081,410)
    rect(ink,934,462,289,97);rect('#235373',938,476,23,65)
    rect('#245270',972,475,235,61)
    windows(984,487,13,30)
    rect(shade,801,516,156,60);rect(teal,804,516,10,60)
    windows(820,529,7,18)
    rect(ink,789,507,174,11);rect('#7fc3c2',789,507,174,3)
    rect(ink,1217,457,85,114);rect(teal,1217,457,8,114);windows(1231,465,4,19)
    rect(ink,741,560,572,23);rect('#79b8b8',741,559,572,4)
    rect('#d8744f',748,565,564,4);rect(ink,828,572,472,12)
    for(let x=758;x<1300;x+=20)rect(ink,x,544,2,16)
    rect(shade,754,543,554,3)
    for(let x of [768,962,1211]){
      rect(ink,x,492,4,74);rect(ink,x-12,488,17,6)
      rect('#ffefb0',x-11,494,10,4);mist('#ff9c538c',x-6,495,35)
    }
    for(let x=0;x<410;x+=9)pine(x,690+random(78),330-x*.61+random(95),ink)
    for(let x=1250;x<1620;x+=13)pine(x,805,130+(x-1250)*.65+random(180),ink)
    for(let x=0;x<1600;x+=10)pine(x,930,120+random(145),ink)
    for(let x of [55,1570])pine(x,880,588,'#051327')
  })
  function cloud(x,y,s){
    c.save();c.translate(x,y);c.scale(s,s*.15)
    mist('#d8fffe48',0,0,225);mist('#d1fbf955',80,-40,150);mist('#cffbff66',-100,4,127)
    c.restore()
  }
  function render(t){
    c.drawImage(sky,0,0)
    for(let j=0;j<21;j++){
      const x=(j*151)%1520+35,y=130+cos(96*j)*88
      c.globalAlpha=.5+.43*sin(j*79+t*PI/6)
      star(x,y,3+j%3)
    }
    c.globalAlpha=1
    for(let i=0;i<6;i++)cloud((i*370+t*3)%2220-310,359+i%3*38,.9)
    c.drawImage(ranges,0,0)
    for(let i=0;i<7;i++)cloud((i*313+t*6)%2191-309,560+i%4*53,1.3)
    c.drawImage(island,0,0)
    // Fireflies and mist are ambient. The rail never indicates job state.
    for(let i=0;i<31;i++){
      const x=(i*347)%1580+sin(t*.56+i*3)*22
      const y=632+74*sin(i*9)+cos(t*.89+i)*16
      c.globalAlpha=.5+.45*sin(i*81+t*1.3)
      mist('#ffb75288',x,y,12);oval('#fff1a9',x,y,2)
    }
    c.globalAlpha=1
    rect(fade(0,185,'#03091ebf','#03091e00'),0,0,W,185)
    rect(fade(590,900,'#04122500','#061121eb'),0,590,W,310)
  }
  return render
}
