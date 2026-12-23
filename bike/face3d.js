// いつものキャラ（15–24）の顔の絵。_mockup/cute-chars.js の face と同じもの（3D の体に貼るために分けた）
const O="#3b3029",PK="#f6a3a3",OR="#f5a52b";
const S=(w=5)=>`stroke="${O}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"`;
export function face(o,e){
  const {x,y,g}=o,m=o.m||"w",my=y+(o.my||10),lt=o.patch;
  let s="";
  // ほっぺ
  if(e==="b"){ // 息を吹く: ほっぺをぷくっとふくらませる
    for(const d of [-1,1]) s+=`<ellipse cx="${x+d*(g+(o.ck||9)+1)}" cy="${y+(o.cy||8)+2}" rx="10" ry="8" fill="${PK}" opacity=".95"/><path d="M${x+d*(g+(o.ck||9)+6)} ${y+(o.cy||8)-3} q${d*2} 2 ${d*1} 5" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".9"/>`;
  } else if(!o.noCheek) s+=`<ellipse cx="${x-g-(o.ck||9)}" cy="${y+(o.cy||8)}" rx="6.5" ry="4.2" fill="${PK}" opacity=".9"/><ellipse cx="${x+g+(o.ck||9)}" cy="${y+(o.cy||8)}" rx="6.5" ry="4.2" fill="${PK}" opacity=".9"/>`;
  // 目
  for(const d of [-1,1]){
    const ex=x+d*g;
    if(e==="n") s+= lt?`<circle cx="${ex}" cy="${y}" r="5.5" fill="#fff"/><circle cx="${ex}" cy="${y+.5}" r="3.2" fill="${O}"/>`
                    :`<ellipse cx="${ex}" cy="${y}" rx="4" ry="5" fill="${O}"/><circle cx="${ex+1.3}" cy="${y-1.8}" r="1.4" fill="#fff"/>`;
    if(e==="h") s+=`<path d="M${ex-5.5} ${y+2} Q${ex} ${y-6} ${ex+5.5} ${y+2}" fill="none" stroke="${lt?"#fff":O}" stroke-width="3.6" stroke-linecap="round"/>`;
    if(e==="c") s+=`<rect x="${ex-3}" y="${y+3}" width="6" height="${o.tear||24}" rx="3" fill="#9ad8f5" stroke="#5bb0dd" stroke-width="1.5"/>`
                  +`<path d="M${ex-d*5} ${y-4.5} L${ex+d*3} ${y} L${ex-d*5} ${y+4.5}" fill="none" stroke="${lt?"#fff":O}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/>`;
    if(e==="b") s+= lt?`<circle cx="${ex}" cy="${y}" r="5.5" fill="#fff"/><circle cx="${ex}" cy="${y+.5}" r="3.2" fill="${O}"/>`   // 目はあけたまま（ふつうと同じ）
                    :`<ellipse cx="${ex}" cy="${y}" rx="4" ry="5" fill="${O}"/><circle cx="${ex+1.3}" cy="${y-1.8}" r="1.4" fill="#fff"/>`;
    if(e==="p") s+=`<circle cx="${ex}" cy="${y}" r="7.2" fill="#fff" stroke="${O}" stroke-width="2.4"/><circle cx="${ex}" cy="${y+.5}" r="2.3" fill="${O}"/>`;
  }
  // 鼻
  if(o.nose) s+=`<ellipse cx="${x}" cy="${my-5}" rx="${o.nose[0]}" ry="${o.nose[1]}" fill="${o.nose[2]||O}" stroke="${O}" stroke-width="1.5"/>`;
  // 口
  if(m==="w"){
    if(e==="n") s+=`<path d="M${x-6} ${my} Q${x-3} ${my+4.5} ${x} ${my} Q${x+3} ${my+4.5} ${x+6} ${my}" fill="none" ${S(2.6)}/>`;
    if(e==="h") s+=`<path d="M${x-7} ${my-1} Q${x} ${my+12} ${x+7} ${my-1} Z" fill="#e0605a" ${S(2.4)}/>`;
    if(e==="c") s+=`<ellipse cx="${x}" cy="${my+3}" rx="5" ry="6" fill="#c9504b" ${S(2.4)}/>`;
    if(e==="b") s+=`<ellipse cx="${x}" cy="${my+1}" rx="4.2" ry="4.6" fill="#e0605a" ${S(2.6)}/><ellipse cx="${x}" cy="${my+1}" rx="1.6" ry="2" fill="#8a2f2b"/>`;
    if(e==="p") s+=`<path d="M${x-8} ${my+2} l2.7 -3 l2.7 3 l2.7 -3 l2.7 3 l2.7 -3 l2.7 3" fill="none" ${S(2.4)}/>`;
  } else { // くちばし
    if(e==="b") s+=`<path d="M${x-6} ${my-2} Q${x} ${my-6} ${x+6} ${my-2} Q${x} ${my+6} ${x-6} ${my-2} Z" fill="${OR}" ${S(2.6)}/><circle cx="${x}" cy="${my-1}" r="1.8" fill="#8a2f2b"/>`;
    else if(e==="n"||e==="p") s+=`<path d="M${x-9} ${my-3} Q${x} ${my-8} ${x+9} ${my-3} Q${x} ${my+9} ${x-9} ${my-3} Z" fill="${OR}" ${S(2.6)}/>`;
    else s+=`<path d="M${x-9} ${my+1} Q${x} ${my+(e==="c"?16:13)} ${x+9} ${my+1} Z" fill="#e0605a" ${S(2.4)}/>`
          +`<path d="M${x-10} ${my} Q${x} ${my-8} ${x+10} ${my} Q${x} ${my+4} ${x-10} ${my} Z" fill="${OR}" ${S(2.4)}/>`;
  }
  // 効果
  if(e==="h") s+=star(x-g-24,y-22,6)+star(x+g+22,y-16,4.5)+star(x+g+28,y-30,3);
  if(e==="p") s+=drop(x+g+22,y-18,1)+drop(x-g-20,y-12,.7);
  if(e==="b") s+=wind(x+5,my+4);   // 口から右下へ（ほっぺの下をとおる）
  return s;
}
// 口から出る「ふーっ」の風（右へ。白いうずと線）
const wind=(x,y)=>{const W="#ffffff",L="#7cc4ea";let s="";
  for(const [a,len] of [[0.38,34],[0.62,40],[0.86,30]]){ const ex=x+Math.cos(a)*len, ey=y+Math.sin(a)*len, mx=x+Math.cos(a-0.25)*len*.55, my=y+Math.sin(a-0.25)*len*.55;
    for(const [c,w] of [[L,6.5],[W,3]]) s+=`<path d="M${x+2} ${y+1} Q${mx} ${my} ${ex} ${ey}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`; }
  for(const [dx,dy,r] of [[40,26,4],[24,38,3.2],[44,12,2.6]]) s+=`<circle cx="${x+dx}" cy="${y+dy}" r="${r}" fill="${W}" stroke="${L}" stroke-width="1.8"/>`;
  return s;};
const star=(x,y,r)=>`<path d="M${x} ${y-r} Q${x} ${y} ${x+r} ${y} Q${x} ${y} ${x} ${y+r} Q${x} ${y} ${x-r} ${y} Q${x} ${y} ${x} ${y-r}Z" fill="#ffd34d"/>`;
const drop=(x,y,k)=>`<path d="M${x} ${y-9*k} Q${x+6*k} ${y} ${x} ${y+4*k} Q${x-6*k} ${y} ${x} ${y-9*k}Z" fill="#8fd0f2" stroke="#4fa6d6" stroke-width="1.2"/>`;

