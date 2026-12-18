// A cut-paper harbor, laid out in a 1000 × 610 viewBox. All scenery is original.
// Fixed arithmetic keeps the night sky, stonework and water the same on every build.
function draw(count, item) {
  return Array.from({length:count},(_,i)=>item(i)).join('');
}
function pine(x,y,scale) {
  return `<use href="#fir" transform="translate(${x} ${y}) scale(${scale})"/>`;
}
function island(x,y,width,height) {
  const ridge=draw(18,i=>{
    const pos=8+i*width/18;
    return `<path fill="${['#25334a','#39425a','#25344a','#17293d'][i%4]}" d="M${pos} 8v${height}l${width/21} -17v-${height-19}z"/>`;
  });
  return `<g transform="translate(${x} ${y})">
    <rect width="${width}" height="${height}" fill="#152739"/>
    ${ridge}
    <path d="M-9 5H${width+12}" stroke="#152739" stroke-width="19"/>
    <path d="M-9 1H${width+12}" stroke="#738184" stroke-width="7"/>
    <path stroke="#bb907b" stroke-width="2" d="M-10 -3H${width+13}"/>
    ${draw(12,i=>`<path d="M${i*width/12} ${height-4}h${10+((i*7)%24)}" stroke="#416072" stroke-width="5"/>`)}
  </g>`;
}
function trestle(x,y,height) {
  return `<g transform="translate(${x} ${y})" stroke="#111f32" stroke-width="6" fill="none">
    <path d="M-23 ${height}L-11 0h22l12 ${height}M-14 7l30 ${height-18}m-32 0L14 7"/>
    <path stroke="#b48361" stroke-width="2" d="M-22 ${height}L-10 0h20l12 ${height}"/>
  </g>`;
}
export function scene() {
  const sky=draw(103,i=>`<circle cx="${(i*137+34)%1000}" cy="${(179*i+47)%255}" r="${[1,.7,1.7,1.2][i%4]}" fill="${i%3?'#ffe9bf':'#8cd3de'}" opacity="${.35+(i%6)/10}"/>`);
  const waves=draw(158,i=>`<path d="M${i*313%1000} ${474+i*71%136}h${5+i*7%35}" stroke="${['#33809a','#114157','#407791','#6794a1'][i%4]}" stroke-width="${1+(i%3)}" opacity=".56"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 610" role="img" aria-labelledby="townTitle townDesc" id="town">
<title id="townTitle">Lantern Hill by moonlight</title>
<desc id="townDesc">A hillside railway climbs from the glass studio past a blazing forge to a telescope above the harbor. A steamer carries the sign below.</desc>
<defs>
  <linearGradient id="sky" x2="0" y2="1">
    <stop stop-color="#131d3e"/><stop offset=".32" stop-color="#473d71"/><stop offset=".6" stop-color="#bb6578"/><stop offset=".85" stop-color="#ffba7e"/>
  </linearGradient>
  <linearGradient id="sea" x2="0" y2="1"><stop stop-color="#377392"/><stop offset=".35" stop-color="#19516a"/><stop offset="1" stop-color="#0a253c"/></linearGradient>
  <linearGradient id="tile"><stop stop-color="#9cddd1"/><stop offset=".45" stop-color="#56a5a3"/><stop offset="1" stop-color="#1f5168"/></linearGradient>
  <linearGradient id="glass" x2=".5" y2="1"><stop stop-color="#97f6ea"/><stop offset=".58" stop-color="#4893ac"/><stop offset="1" stop-color="#153954"/></linearGradient>
  <linearGradient id="brick"><stop stop-color="#a23f3d"/><stop offset=".6" stop-color="#e9724a"/><stop offset="1" stop-color="#843341"/></linearGradient>
  <linearGradient id="heat" x2="0" y2="1"><stop stop-color="#e35336"/><stop offset=".7" stop-color="#ffac49"/><stop offset="1" stop-color="#fff1a2"/></linearGradient>
  <radialGradient id="glow"><stop stop-color="#ffc66a" stop-opacity=".87"/><stop offset="1" stop-color="#ffc66a" stop-opacity="0"/></radialGradient>
  <path id="star" d="M0 -10L2 -2 9 0 2 2 0 10 -2 2 -9 0 -2 -2Z" fill="#ffedb8"/>
  <g id="fir"><path d="M-3 4v-52H3V4M-22 -9L0 -54 22 -9M-18 -26L0 -72 18 -26M-14 -42L0 -85 14 -42" fill="#112f40"/><path fill="#266061" d="M0 -85l-14 43 7 -2 -11 18 11 -1 -15 18 22 -7Z"/></g>
  <path id="track" d="M-20 416L174 408 495 346 816 264 1020 248" fill="none"/>
  <g id="lamp"><path d="M0 0V-51" stroke="#13273d" stroke-width="6"/><circle cy="-50" r="25" fill="url(#glow)"/><rect x="-5" y="-56" width="10" height="15" rx="3" fill="#ffeb9b" stroke="#56384a" stroke-width="2"/><path d="M-9 -56H9L0 -65Z" fill="#182940"/></g>
</defs>
<radialGradient id="sunrise"><stop stop-color="#ffc572"/><stop offset="1" stop-color="#ef8c76" stop-opacity="0"/></radialGradient>
<path fill="url(#sky)"  d="M0 0H1000V490H0Z"/>
<ellipse id="dawn" cx="430" cy="268" rx="680" ry="350" fill="url(#sunrise)"/>
${sky}
<circle cx="164" cy="98" r="123" fill="url(#glow)" opacity=".53"/>
<circle cx="164" cy="98" r="48" fill="#ffecbf"/>
<g fill="#ffc798" opacity=".54"><circle cx="139" cy="88" r="11"/><circle cx="162" cy="65" r="6"/><circle cx="173" cy="123" r="13"/><circle cx="193" cy="84" r="5"/></g>
<path fill="#ee968c" opacity=".75" d="M56 128h46q15-25 53-7l47 4 29 7H49ZM187 105h31q22-20 40-9l27-3 23 12ZM353 84l44-11 42 11Z"/>
<path d="M251 55l75 31m-28-12 28 12" stroke="#fbc0ac" stroke-width="2"/><use href="#star" x="326" y="86"/>
<use href="#star" x="58" y="55"/><use href="#star" x="594" y="91"/><use href="#star" x="856" y="48"/>
<path fill="#995979" d="M0 275L66 235 118 249 246 180 293 222 321 199 436 264 578 170 616 203 737 106 900 217 1000 147V490H0Z"/>
<path fill="#624d74" d="M0 228L127 289 225 267 282 299 358 256 422 298 607 226 669 248 719 211 813 255 972 112 1000 132V485H0Z"/>
<path fill="#34395a" d="M0 311L113 360 319 297 451 354 556 310 690 324 834 281 1000 200V480H0Z"/>
<path fill="#1f314b" d="M0 375L148 431 278 359 337 379 459 340 543 401 708 314 837 368 1000 225V480H0Z"/>
${draw(62,i=>pine(i*17,451-i*2,0.28+(i*3%9)/30))}
<path fill="url(#sea)" d="M0 461H1000V610H0Z"/>
${waves}
${island(-13,364,298,119)}${island(373,301,241,167)}${island(704,221,309,256)}
${[[-2,359,1.6],[47,363,1],[242,363,.94],[276,364,1.24],[394,301,.97],[599,301,1.03],[726,222,1.41],[921,221,.96],[972,221,1.64],[1000,221,1.1]].map(p=>pine(...p)).join('')}
<!-- Service arches above the water -->
${[[14,448],[189,444],[413,428],[773,389],[881,389]].map(([x,y])=>`<g transform="translate(${x} ${y})">
<path d="M-23 22v-23a23 23 0 0 1 46 0v23" fill="#102239" stroke="#465877" stroke-width="5"/>
<path d="M-12 -3h24" stroke="#ffc978" stroke-width="4" stroke-dasharray="5 4"/>
<path d="M-12 4h24" stroke="#d17d52" stroke-width="4" stroke-dasharray="5 4"/>
</g>`).join('')}
<g id="survey">
  <path d="M683 42L390 0H590L683 51Z" fill="#90f6f2" opacity=".13"/>
  <path d="M393 28L456 51 503 21 557 43" fill="none" stroke="#89eada" stroke-width="1.6" stroke-dasharray="4 4"/>
  <g fill="#baeffa"><circle cx="393" cy="28" r="4"/><circle cx="456" cy="51" r="4"/><circle cx="503" cy="21" r="4"/><circle cx="557" cy="43" r="4"/></g>
</g>
<g id="hot">
  <circle cx="453" cy="175" r="110" fill="url(#glow)" opacity=".53"/>
  ${draw(34,i=>`<path stroke="${i%2?'#ffe384':'#f9865b'}" stroke-width="2.5" d="M${382+i*37%148} ${44+i*51%122}l5 -7"/>`)}
</g>
<path id="glassGlow" d="M65 355l9-70 63-5 96 69Z" fill="#85ffe4" opacity=".39"/>
<!-- Studio with a sawtooth roof, a press and a glazed drafting room -->
<g id="glassHouse" transform="translate(157 364)" stroke="#142439" stroke-width="4" stroke-linejoin="round">
  <path fill="#24516a" d="M-95 0V-91l44 -33v33l44 -33v33l44 -33v124Z"/>
  <path fill="#a8e6db" d="M-94 -89l40 -31v31Zm44 0 40 -31v31Z"/>
  <path fill="url(#glass)" d="M-83 -76h77v65h-77Z"/>
  <path d="M-83 -42h76m-51 -35v66m24 -66v66"/>
  <path fill="#f2c28a" d="M-15 0v-87a48 48 0 0 1 96 0V0Z"/>
  <path fill="#36546b" d="M-6 -79v-8a39 39 0 0 1 78 0v8Z"/>
  <path fill="#19374b" d="M6 0V-58h54V0"/>
  <path fill="#ffcf83" d="M15 -49h36v27H15Z"/><path d="M33 -49v27"/>
  <path stroke="#ffd490" stroke-width="2" d="M-84 -81h61m15 9h80"/>
  ${draw(7,i=>`<path fill="${i%2?'#f39a60':'#ffedac'}" stroke-width="1.2" d="M${-9+12*i} -69h12l4 18h-14Z"/>`)}
  <path d="M33 -136v-49"/><path d="M34 -181l51 13 -51 14Z" fill="#ff795b" stroke-width="2"/>
  <g fill="#90ede1" stroke="none"><circle cx="33" cy="-101" r="14"/><path d="M19 -92h28v8H19Z"/></g>
  <path d="M25 -100H41m-8 -8v16"/>
  <path d="M-94 0h181" stroke="#e89862" stroke-width="6"/>
</g>
<!-- The Forge -->
<g id="kiln" transform="translate(494 301)" stroke="#281f37" stroke-width="4" stroke-linejoin="round">
  ${draw(2,i=>`<g transform="translate(${-61+i*55} ${i*-30})">
  <path d="M-20 -50l7 -107h26l7 107Z" fill="url(#brick)"/>
  <path d="M-15 -133h30m-30 17h30" stroke="#fac082" stroke-width="7"/>
  <path d="M-19 -161h38v11h-38Z" fill="#39435b"/>
  <ellipse cy="-161" rx="14" ry="3" fill="#ffcd7e" stroke="none"/>
  <g fill="#d2acc1" stroke="none" opacity=".35"><circle cy="-177" r="10"/><circle cx="11" cy="-191" r="14"/><circle cx="31" cy="-204" r="18"/><circle cx="56" cy="-210" r="15"/></g>
  </g>`)}
  <path fill="url(#brick)" d="M-90 0v-84l93-37 93 37V0Z"/>
  <path fill="none" d="M-98 -82L3 -124 104 -82" stroke-width="10"/><path fill="none" d="M-98 -84L3 -126 104 -84" stroke="#f89d61"/>
  <path d="M-38 0v-37a37 37 0 0 1 74 0V0Z" fill="#46283a"/>
  <path d="M-28 -6v-31a27 27 0 0 1 54 0v31Z" fill="url(#heat)"/>
  <circle cy="-29" r="64" fill="url(#glow)" stroke="none"/>
  <path fill="#fff2af" stroke="none" d="M-16 -8q-7 -12 4 -27l6 10 7-25q20 20 10 42Z"/>
  <path d="M-24 -99h49l-9 9h-9l7 8h-29l7-8Z" fill="#fbc67e" stroke-width="2"/>
  <g transform="translate(65 -40)"><circle r="31" fill="#75404a" stroke="#eea14f" stroke-width="7"/>
    ${draw(10,i=>`<path transform="rotate(${36*i})" d="M0 -38v28" stroke="#eba456" stroke-width="6"/>`)}
    <circle r="11" fill="#f7c071"/></g>
  <path stroke="#ffc670" d="M-74 -56v36m12-36v36m12-36v36"/>
  ${draw(16,i=>`<circle fill="#ffd186" stroke="none" cx="${i*29%99-65}" cy="-${165+i*11%87}" r="${1+i%2}"/>`)}
</g>
<!-- Observatory -->
<g id="scope" transform="translate(822 221)" stroke="#15253d" stroke-width="4" stroke-linejoin="round">
  <path fill="#dba579" d="M-78 0v-70h156V0Z"/>
  <path fill="url(#tile)" d="M-83 -71a83 83 0 0 1 166 0Z"/>
  <path fill="none" d="M-47 -72q0 -82 47 -82t47 82M0 -154v82" opacity=".56"/>
  <path d="M-88 -77h176v14H-88Z" fill="#edb168"/>
  ${draw(6,i=>`<path fill="#ffdb90" d="M${-68+i*24} -10v-29a8 8 0 0 1 16 0v29Z"/>`)}
  <g transform="translate(-8 -107) rotate(27)">
    <path fill="#26425f" d="M-144 -21H-99L0 -12V12l-99 9h-45Z"/>
    <path stroke="#adf1de" stroke-width="5" d="M-137 -13L-38 -9"/>
    <path fill="#eab070" d="M-151 -27h17v54h-17ZM-104 -25h12v50h-12Zm53 4h13v42H-51Z"/>
    <ellipse cx="-152" rx="10" ry="26" fill="#84eee1"/>
    <circle r="17" fill="#d38a51"/><circle r="7" fill="#ffdc8c"/>
  </g>
</g>
${trestle(331,378,107)}${trestle(655,304,171)}${trestle(942,254,217)}
<use href="#track" stroke="#101e32" stroke-width="20"/>
<use href="#track" stroke="#c18460" stroke-width="15" stroke-dasharray="3 11"/>
<use href="#track" stroke="#efc189" stroke-width="3" transform="translate(0 -6)"/>
<path id="trail" d="M174 408L495 346 816 264" stroke="#7af3d6" stroke-width="5" fill="none" pathLength="2"/>
${[[118,412],[436,358],[879,258]].map(([x,y],i)=>`<g transform="translate(${x} ${y})"><use href="#lamp"/><circle cy="24" r="18" stroke="#ffd594" stroke-width="2" fill="#17263b"/><text fill="#ffe2a4" text-anchor="middle" y="32" font-family="monospace" font-size="23" font-weight="bold">${i+1}</text></g>`).join('')}
<g id="railGlow">
  <use href="#track" stroke="#ffe29c" stroke-width="7" stroke-dasharray="5 17" transform="translate(0 11)"/>
  <g stroke="#e8a85a" stroke-width="2">
    ${draw(9,i=>`<path d="M${282+i*46} ${380-i*9}l10 23 10 -27Z" fill="${['#ff9272','#81ebd8','#ffdb8d'][i%3]}"/>`)}
  </g>
</g>
<g id="car"><g transform="translate(0 -24)" stroke="#142339" stroke-width="4">
  <rect x="-30" y="-26" width="60" height="38" rx="7" fill="#ffa745"/>
  <path d="M-34 -25h68l-6 -9h-56Z" fill="#b34231"/>
  <path d="M-22 -20h44v17h-44Z" fill="#fff4b5"/><path d="M0 -20v17"/>
  <circle cx="-16" cy="13" r="6" fill="#ffd597"/><circle cx="16" cy="13" r="6" fill="#ffd597"/>
  <circle cx="30" cy="3" r="5" fill="#fff1b6" stroke-width="2"/>
</g></g>
<g transform="translate(587 547)" stroke="#14263c" stroke-linejoin="round" stroke-width="4">
  <ellipse cy="26" rx="194" ry="9" fill="#10263c" stroke="none"/>
  <path fill="#bc4c41" d="M-162 -8H170l-41 37h-259Z"/><path d="M-151 4h302" stroke="#ffc675" stroke-width="5"/>
  <path d="M-125 -8v-44h205v44" fill="#ffcd85"/>
  <path d="M-111 -50v-40h31v40" fill="#b7483d"/><path d="M-111 -76h31" stroke="#ffe7ba" stroke-width="7"/>
  <path d="M-89 -50v-25h71v25" fill="#80c2c4"/>
  <path d="M-96 -76h86m-53 0v25m23-25v25M-135 -54H83"/>
  <path d="M102 -10v-87m0 5 53 77" fill="none" stroke-width="3"/>
  <path d="M100 -94l-50 12 50 13Z" fill="#ff8252" stroke-width="2"/>
  <rect x="-83" y="-52" width="158" height="44" rx="7" fill="#14293e"/>
  <text id="sign" y="-21" x="-4" text-anchor="middle" font-family="monospace" font-size="22" font-weight="bold" stroke="none" fill="#ffb17d">--ship-it--</text>
  <g id="lights" stroke="none">${draw(10,i=>`<circle cx="${-119+i*26}" cy="15" r="4" fill="#fff0a0"/>`)}</g>
</g>
<g fill="none" stroke="#91d4cf" stroke-width="3"><path d="M375 577h48m-15 10h116m128-8h109m-63 12h44M282 544h61"/></g>
<g transform="translate(51 531)">
  <path d="M-41 4H247" stroke="#13233d" stroke-width="9"/>
  ${draw(3,i=>`<g transform="translate(${i*84} 0)">
    <path d="M0 24V-25M-15 26h31" stroke="#15283f" stroke-width="8"/>
    <path d="M-8 -37H8V-18H-8Z" fill="#18374c" stroke="#dca45d" stroke-width="3"/>
    <g class="lamp${i}"><circle cy="-29" r="42" fill="url(#glow)"/><circle cy="-28" r="7" fill="#ffec94"/></g>
  </g>`)}
</g>
<g id="launch" transform="translate(200 558) scale(.83)" stroke="#10223a" stroke-width="5" stroke-linejoin="round">
  <path d="M-132 -8H130L102 26H-88Z" fill="#3ba999"/>
  <path d="M-110 7H119" stroke="#ffe795"/>
  <rect x="-67" y="-73" width="30" height="47" fill="#d25836"/>
  <path d="M-68 -60h33" stroke="#ffd690" stroke-width="6"/>
  <path d="M-92 -10v-35H63v35" fill="#fce5a5"/>
  <path d="M-98 -47H68" stroke="#14293e" stroke-width="9"/>
  ${draw(6,i=>`<rect x="${-83+i*24}" y="-36" width="14" height="18" rx="4" fill="#6acfc5" stroke-width="3"/>`)}
  <path d="M84 -10v-95M87 -99l47 10 -47 15Z" fill="#ffd577"/>
  <rect x="-94" y="-12" width="170" height="33" fill="#123147" rx="7" stroke="#9bf4e6" stroke-width="2"/>
  <text id="newSign" x="-9" y="11" fill="#ffe398" font-size="19" font-family="monospace" text-anchor="middle" stroke="none"></text>
  <path d="M-184 31h228m-150 10h124" stroke="#9adfd8" stroke-width="3"/>
</g>
<g id="finish">${[[302,154],[592,101],[924,71]].map(([x,y])=>`<g transform="translate(${x} ${y})">${draw(12,i=>`<path transform="rotate(${i*30})" d="M0 13v${i%2?18:29}" stroke="${i%2?'#ffe6b0':'#7df6cf'}" stroke-width="3"/>`)}<use href="#star"/></g>`).join('')}</g>
</svg>`;
}
