// SPDX-License-Identifier: MIT
// Two original workshop characters. All dimensions and profiles are authored here.
import {createRig} from './rig.mjs';
import {geometry} from './geometry.mjs';
export {actions, createRig, periods, resolveAction, roles, samplePose, stride} from './rig.mjs';

const core = {ink:'#172434', rubber:'#273c47', metal:'#658488', ceramic:'#fff2d9',
  brass:'#f5b853', glass:'#102736', light:'#80ffe0', chalk:'#fffbea',
  hair:'#34262d', skin:'#bd6540', blush:'#873c2d', leather:'#854028'};
const finishes = {
  foundry:{coat:'#ee6136', cloth:'#234856', signal:'#ff502c', trim:'#7fccc0'},
  quay:{coat:'#218e92', cloth:'#263559', signal:'#ffab20', trim:'#ffc76c'},
  berry:{coat:'#a83e61', cloth:'#343254', signal:'#fe7051', trim:'#a3e6cc'},
};
export const presets = Object.freeze(Object.keys(finishes));
export const slots = Object.freeze([...Object.keys(core), ...Object.keys(finishes.foundry)]);
const face = [Math.PI/2], side = [0,0,Math.PI/2];
const signs = [-1,1];

export function designer({attach, loft, pod, shell, block, drum, rim}) {
  attach('head');
  loft('skin',[0,.231,.01],[.543,.519,.507],
    [[-.5,.48,.62,0,.05],[-.405,.82,.85,0,.035],[-.2,.98,.985],[.13,1,1],[.36,.91],[.5,.59]],12,.71);
  // A low chignon, a swept forelock and a pencil just behind the right ear.
  pod('hair',[0,.297,-.129],[.617,.585,.422],[.07],12,.78);
  pod('hair',[0,.45,-.005],[.608,.328,.558],[-.14],12,.85);
  drum('brass',[-.122,.56,-.175],[.282,.049,.275],[.01,0,.24],10);
  pod('hair',[-.148,.61,-.182],[.306,.248,.285],[0,0,.27],10);
  pod('hair',[-.1,.427,.177],[.447,.19,.205],[.12,-.11,.246],10);
  pod('hair',[.196,.416,.14],[.202,.197,.216],[.1,0,-.52]);
  for(const s of signs) {
    pod('skin',[s*.267,.186,.005],[.101,.143,.098],[],6);
    pod('hair',[s*.257,.323,.073],[.091,.228,.164],[.32],6);
    block('hair',[s*.109,.335,.26],[.083,.019,.021],[0,s*.23,-s*.09]);
    rim('ink',[s*.115,.219,.284],.108,.018,.021,14);
    block('ink',[s*.238,.23,.155],[.022,.021,.268],[0,-s*.19]);
    drum('brass',[s*.218,.232,.29],[.026,.015,.026],face,6);
  }
  block('brass',[0,.222,.29],[.048,.017,.019]);
  pod('skin',[0,.165,.264],[.065,.066,.068],[],6);
  for(const s of signs) block('blush',[s*.024,.101,.258],[.054,.012,.012],[0,s*.08,s*.19]);
  drum('brass',[-.314,.291,-.026],[.027,.262,.027],[.45,0,.078],6);
  drum('signal',[-.324,.408,.031],[.03,.038,.03],[.45,0,.078],6);
  attach('eyes');
  for(const s of signs) {
    pod('ink',[s*.108,-.003,.002],[.044,.078,.033],[],6);
    block('chalk',[s*.108-.006,.012,.018],[.011,.015,.005]);
  }
  attach('spine');
  drum('skin',[0,.44,0],[.2,.153,.195],[],10);
  loft('coat',[0,.18,0],[.449,.486,.342],
    [[-.5,.85],[-.441,1],[-.31,.979],[.329,.945],[.441,.781],[.5,.563]],8,.43);
  shell('cloth',[0,.398,0],[.335,.115,.303],[],8,.71);
  block('brass',[0,.147,.17],[.018,.367,.014]);
  // Canvas lapels, diagonal strap, pocket, swatch and stitched hem.
  for(const s of signs) {
    block('coat',[s*.072,.345,.167],[.118,.093,.041],[.017,s*.1,s*.42]);
    block('leather',[s*.143,.054,.172],[.107,.092,.028],[0,s*.14]);
    block('brass',[s*.143,.082,.185],[.028,.015,.014],[0,s*.14]);
  }
  block('ceramic',[.003,.193,.2],[.055,.554,.025],[0,0,-.774]);
  block('leather',[.129,.327,.213],[.081,.068,.027],[0,0,-.774]);
  block('brass',[.129,.327,.23],[.042,.03,.014],[0,0,-.774]);
  block('cloth',[-.119,.252,.177],[.109,.076,.015]);
  block('trim',[-.115,.26,.189],[.061,.015,.008]);
  // A folded pattern in a capped case crosses the back.
  drum('leather',[0,.173,-.207],[.117,.698,.117],[0,0,-.87]);
  for(const s of signs) drum('brass',[s*.257,.173+s*.217,-.207],[.13,.055,.13],[0,0,-.87]);
}

export function chief({attach, loft, pod, shell, drum, block}) {
  attach('head');
  // Enamel bell silhouette with an inset smoked lens and offset semaphore flag.
  loft('ceramic',[0,.226,-.012],[.694,.505,.524],
    [[-.5,.74,.8],[-.413,.966,.949],[-.225,1],[.232,.956,.969],[.395,.857,.883],[.5,.641,.629]],12,.425);
  shell('metal',[0,.221,.203],[.594,.108,.334],face,12,.482);
  shell('glass',[0,.223,.227],[.562,.105,.3],face,12,.461);
  for(const s of signs) {
    drum('rubber',[s*.337,.193,-.015],[.227,.054,.227],side,10);
    drum('brass',[s*.369,.193,-.015],[.171,.037,.171],side,10);
    drum('signal',[s*.392,.193,-.015],[.1,.018,.1],side);
    block('ceramic',[s*.403,.193,-.015],[.009,.018,.065],[s*.65]);
    block('metal',[s*.116,.047,.233],[.074,.017,.018],[0,s*.19]);
  }
  shell('rubber',[-.137,.46,-.021],[.146,.07,.138]);
  drum('brass',[-.137,.541,-.021],[.045,.139,.045],[],6);
  shell('signal',[-.212,.604,-.021],[.231,.105,.074],[0,0,-.147],8,.38);
  block('ceramic',[-.257,.606,.017],[.036,.087,.01],[0,0,-.147]);
  // Split brass registration mark above the lens.
  for(const s of signs) block('brass',[s*.027,.409,.224],[.065,.023,.025],[.31,0,-s*.43]);
  for(const s of signs) {
    block('metal',[s*.123,.143,-.268],[.124,.018,.015],[0,-s*.11]);
    block('metal',[s*.123,.187,-.268],[.124,.018,.015],[0,-s*.11]);
  }
  drum('brass',[0,.284,-.276],[.082,.015,.082],face);
  block('metal',[0,.284,-.286],[.048,.011,.008],[0,0,.66]);
  attach('eyes');
  for(const s of signs) shell('light',[s*.097,0,.029],[.061,.108,.029],[],8,.94);
  attach('spine');
  drum('rubber',[0,.335,0],[.213,.149,.219],[],10);
  loft('cloth',[0,.125,0],[.448,.381,.348],
    [[-.5,.754],[-.4,.92],[-.25,.95],[.267,1],[.428,.895],[.5,.7]],8,.51);
  shell('ceramic',[0,.134,.102],[.365,.294,.17],[],8,.48);
  shell('signal',[0,.309,0],[.438,.084,.396],[0,0,.039],10,.74);
  block('signal',[-.142,.25,.189],[.085,.171,.046],[0,0,-.286]);
  for(let i=0;i<2;i++) for(const s of signs)
    block('brass',[s*.041,.091+i*.056,.198],[.097,.032,.022],[0,0,-s*.44]);
  shell('rubber',[0,.168,-.166],[.276,.271,.129]);
  for(let i=0;i<3;i++) block('metal',[0,.116+i*.049,-.239],[.177,.016,.02]);
}

export function limbs({attach, drum, shell, block, pod}, rig) {
  const h = rig.role === 'human', {thigh, shin, arm, forearm} = rig;
  attach('folio');
  shell('leather',[0,0,0],[.327,.227,.043]);
  block('ceramic',[0,0,-.023],[.302,.207,.016]);
  block('brass',[-.115,0,.022],[.019,.221,.009]);
  block('brass',[-.115,0,-.033],[.019,.207,.012]);
  block('brass',[0,0,.024],[.063,.063,.009],[0,0,Math.PI/4]);
  block('leather',[0,0,.03],[.032,.032,.007],[0,0,Math.PI/4]);
  block('signal',[.078,-.077,-.032],[.021,.12,.013]);
  attach('hips');
  shell('cloth',[0,-.025,0],[h?.412:.382,h?.186:.142,h?.312:.265]);
  for(const s of signs) {
    const sideName = s<0?'right':'left';
    const on = part => attach(sideName+part);
    on('Thigh');
    shell(h?'cloth':'metal',[0,-thigh*.442,0],[h?.198:.122,thigh*1.27,h?.268:.129]);
    on('Knee');
    shell(h?'cloth':'ceramic',[0,-shin*.447,0],[h?.185:.167,shin*1.27,h?.221:.179]);
    if(h) block('rubber',[0,-.024,.107],[.125,.108,.03]);
    else drum('brass',[0,-.025,.09],[.074,.02,.074],face);
    on('Foot');
    shell('rubber',[0,h?-.0845:-.0795,.043],[.211,.081,.339]);
    shell(h?'leather':'cloth',[0,h?-.039:-.038,.039],[.206,.128,.332],[],8,.57);
    block(h?'brass':'signal',[0,-.019,.208],[.111,.029,.017]);
    block('rubber',[0,-.065,.209],[.143,.02,.018]);
    on('Arm');
    if(!h) drum('metal',[0,-arm*.426,0],[.096,arm*1.16,.096]);
    shell(h?'coat':'ceramic',[0,-arm*(h?.388:.213),0],[h?.174:.18,arm*(h?1.328:.907),h?.236:.203]);
    block(h?'trim':'signal',[s*.09,-arm*.328,0],[.013,.038,.123]);
    on('Elbow');
    if(!h) pod('rubber',[0,0,0],[.137,.137,.139],[],6);
    shell(h?'coat':'ceramic',[0,-forearm*.43,0],[.152,forearm*1.18,.175]);
    shell(h?'ceramic':'signal',[0,-forearm*.85,0],[.169,.081,.19]);
    on('Hand');
    const glove = h?'leather':'rubber';
    shell(glove,[0,-.045,0],[.12,h?.139:.121,.134]);
    pod(glove,[-s*.047,-.047,.052],[.064,.084,.076],[],6);
    on('Index');
    shell(glove,[0,-.063,0],[.05,.133,.049],[],6,.8);
  }
}

export function selectPalette(preset='foundry', colors={}) {
  if (!presets.includes(preset)) throw new RangeError('Unknown preset');
  for(const [slot,hex] of Object.entries(colors)) {
    if (!slots.includes(slot) || typeof hex !== 'string' || !/^#[a-f\d]{6}$/i.test(hex))
      throw new RangeError('Expected a known finish and #rrggbb');
  }
  return Object.freeze({...core,...finishes[preset],...colors});
}

export function createAvatar({role='human', preset='foundry', colors={}}={}) {
  const rig = createRig(role);
  const palette = selectPalette(preset,colors);
  const mesh = geometry(rig,palette);
  if(role==='human') designer(mesh);
  else chief(mesh);
  limbs(mesh,rig);
  return {rig,preset,palette,mesh:mesh.finish()};
}
export {skinMatrices, vertexColors} from './skin.mjs';
