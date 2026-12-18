/* Blend Advisor (add-on). v52: 5-section layout, blend search, SFC prediction, export to the ISM Calculator.
   Needs the app's own helpers (S, SFC, sfRg, prods, vol, dens, rnd, INIT_OILS, nf, sl, esc, save_, main, toast ...).
   Oil profiles and the interaction constant come from the SFC Advisor (window.advProfiles), which refits them on the history. */
(function(){
'use strict';
const q=s=>document.querySelector(s);
const E=x=>typeof esc==='function'?esc(x):String(x==null?'':x).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const fm=n=>(Math.round(n)||0).toLocaleString('en-US');
const pf=n=>(+n).toFixed(2);
const MIN_MS=3000;

/* ---------- rules: which oils each product family may use ---------- */
const TANKO=['POL 1.5R','POL 2.5R','RBD PO','SF PST','LF PST','CNO'];
const CHG=['Change over','VMV003-01TM','VSH005-01','VSH003-01','FAD003-03TM','OLX005-04TM','EFX004-04TM','ICF'];
const VS_OK=['Change over','SF PST','LF PST','POL 1.5R','VMV003-01TM','VSH005-01','VSH003-01'];
const FO_OK=VS_OK.concat(['RBD PO','FAD003-03TM','OLX005-04TM']);
const fam=c=>{c=String(c||'').toUpperCase();return /^(VMV|VSH|VOK)/.test(c)?'vs':/^(FAD|OLX)/.test(c)?'fo':/^(EFX|ICF)/.test(c)?'ei':'any'};
const allowed=(code,n)=>{const f=fam(code);return f=='vs'?VS_OK.includes(n):f=='fo'?FO_OK.includes(n):true};
const noEm=code=>{try{return noEmP(code)}catch(e){return /^(VMV|VSH)/i.test(String(code||''))}};

/* ---------- oil profiles (SFC % at each temperature of SFC.t) ---------- */
const DEFP={'SF PST':[75.7,70.9,63.4,50.0,36.9,26.0,18.7],'LF PST':[62.1,52.1,39.7,30.0,22.5,15.8,10.9],'CNO':[79.4,52.5,24.5,4.9,0.8,0.2,0.3],'RBD PO':[57.3,45.7,30.1,25.9,16.7,8.2,4.8],'RBD POL':[64.3,44.8,26.6,25.6,15.1,3.2,0.0]};
const ext=p=>{const a=p[6],b=p[5],e=a>0.3&&b>0.3?a*(a/b):a*0.5;return p.concat([Math.max(0,Math.round(e*10)/10)])};
const fallback=()=>({k:0.256,rms:2,fit:false,n:0,oils:Object.keys(DEFP).map(n=>({n,p:ext(DEFP[n])}))});
function getAdv(){let P=null;try{P=window.advProfiles&&window.advProfiles()}catch(e){}if(!P||!P.oils||!P.oils.length)P=Object.assign(fallback(),{missing:1});return P}
const specFor=code=>{const L=SFC.p.filter(x=>x.r&&Object.keys(x.r).length);let p=L.find(x=>x.c==code);if(p)return p;const c=String(code||'').toUpperCase(),m=L.filter(x=>String(x.c).toUpperCase().startsWith(c));if(!m.length)return null;return m.find(x=>x.c=='VMV003-01TM')||m[0]};
function prodProfile(name){
 const pe=SFC.p.find(x=>x.c==name&&x.r&&Object.keys(x.r).length),T=SFC.t;
 const mid=T.map(t=>{const r=pe?sfRg(pe.r[t]):null;return r?(r.max!==undefined?r.max*0.6:(r.lo+r.hi)/2):0});
 const hs=(S.hlogs||[]).filter(h=>h&&h.prod==name&&Array.isArray(h.after)&&h.after.filter(v=>v!=null&&v!==''&&isFinite(+v)).length>=4);
 const p=mid.map((m,j)=>{const v=hs.map(h=>h.after[j]).filter(x=>x!=null&&x!==''&&isFinite(+x)).map(Number);return v.length?v.reduce((a,b)=>a+b,0)/v.length:m});
 return{p,src:hs.length?'history of '+hs.length+' batch'+(hs.length>1?'es':''):'spec window midpoint'}}

/* ---------- state ---------- */
const st=()=>{const s=S.ba=S.ba||{};if(s.v!==1)Object.assign(s,{v:1,prod:'',mode:'c',mt:'',io:'',isn:'',itp:'',sel:{},open:1,all:0});if(!s.mul)s.mul={};if(!s.dx)s.dx={};return s};
let RES=null,RUN=false;

function prevBlend(code){
 try{const c=String(code||'').toLowerCase();if(!c)return null;
  const L=(S.logs||[]).filter(r=>r&&r.p&&String(r.p.c||'').toLowerCase()==c).sort((a,b)=>((+new Date(b.at))||+b.at||0)-((+new Date(a.at))||+a.at||0));
  if(!L.length)return null;const r=L[0];let names=[];
  if(r.bl=='c'&&r.c&&Array.isArray(r.c.oils))names=r.c.oils.map(o=>o&&o.n);
  else if(r.f){names=[r.f.pn||'POL 1.5R'];if(r.p.k=='pc')names.push('CNO')}
  const cnt={};names.forEach(n=>{if(n)cnt[n]=(cnt[n]||0)+1});names=[...new Set(names.filter(n=>n&&(TANKO.includes(n)||CHG.includes(n))&&allowed(code,n)))];
  return{rec:r,names,cnt,batch:r.batch||r.name||'',at:r.at}}catch(e){return null}}
const mulOf=(s,n,pb)=>{const v=+s.mul[n];return v>=1&&v<=4?v:Math.min(4,(pb&&pb.cnt&&pb.cnt[n])||1)};
const dateTxt=a=>{try{const d=new Date(a);return isNaN(d)?'':d.toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric'})}catch(e){return''}};
const chosen=s=>{const pb=s.mode=='p'?prevBlend(s.prod):null;return s.mode=='p'?(pb?pb.names.slice():[]):TANKO.concat(CHG).filter(n=>s.sel[n]&&allowed(s.prod,n))};

/* ---------- CSS ---------- */
(function(){if(document.getElementById('ba_css'))return;const el=document.createElement('style');el.id='ba_css';el.textContent=`
.ba-top{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:10px 16px;align-items:end}
.ba-lbl{font-size:13px;color:var(--mut)}
.ba-seg{display:flex;gap:6px;margin-top:3px}
.ba-seg button{flex:1;font:600 14px Barlow,sans-serif;border:1px solid var(--line);background:var(--inp);color:var(--ink);border-radius:8px;padding:10px 8px}
.ba-seg button.on{background:var(--btn);border-color:var(--btn);color:#fff}
.ba-mt{margin-top:10px;max-width:calc(50% - 8px)}
.ba-init{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,.9fr);gap:10px;margin-top:10px}
@media(max-width:560px){.ba-top{grid-template-columns:1fr}.ba-mt{max-width:none}.ba-init{gap:6px}}
.ba-cols{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;margin-top:10px}
.ba-cols h4{margin:0 0 4px;font:700 13px Barlow,sans-serif;color:var(--mut)}
.ba-ck{display:flex;align-items:center;gap:10px;padding:9px 6px;border-radius:8px;font:600 15px Barlow,sans-serif;color:var(--ink);cursor:pointer}
.ba-ck:hover{background:var(--tint)}
.ba-ck input[type=checkbox]{width:18px;height:18px;flex:none;accent-color:var(--btn)}
.ba-ck>span{flex:0 1 auto;min-width:0}
.ba-ck select.ba-mu{flex:none;width:58px;min-width:0;height:30px;font:600 14px Barlow,sans-serif;background:var(--inp);color:var(--ink);border:1px solid var(--line);border-radius:7px;padding:2px 4px;margin-left:auto}
.ba-ck select.ba-mu[disabled]{opacity:.4}
.ba-ck>span{white-space:nowrap}
.ba-dx{margin-top:14px;border-top:1px solid var(--line);padding-top:10px}
.ba-dx summary{cursor:pointer;font:700 16px Barlow,sans-serif}
.ba-dxn{margin:6px 14px 10px;font:500 14px Barlow,sans-serif;color:var(--mut)}
.ba-ck.dis{opacity:.4;cursor:not-allowed}.ba-ck.lock{cursor:default}.ba-ck.lock:hover{background:none}
@media(max-width:560px){.ba-cols{grid-template-columns:1fr}}
.ba-go{font:700 16px Barlow,sans-serif;background:var(--btn);border:1px solid var(--btn);color:#fff;border-radius:9px;padding:11px 22px}
.ba-go[disabled]{opacity:.55;cursor:default}
.ba-msg{color:#ff6b6b;font-weight:600}
.ba-ld{border:1px solid var(--line);border-radius:12px;padding:14px 16px;margin-bottom:12px;background:var(--card)}
.ba-ldh{display:flex;justify-content:space-between;align-items:baseline;font:700 16px Barlow,sans-serif}
.ba-bar{height:10px;border-radius:99px;background:var(--inp);border:1px solid var(--line);margin:10px 0;overflow:hidden}
.ba-bar i{display:block;height:100%;width:0;background:var(--btn);border-radius:99px;transition:width .12s linear}
.ba-lds{display:flex;gap:18px;flex-wrap:wrap;font:500 14px Barlow,sans-serif;color:var(--mut)}.ba-lds b{color:var(--ink);font-variant-numeric:tabular-nums}
.ba-ldb{margin-top:8px;font:500 14px Barlow,sans-serif;min-height:20px}
.ba-sh{display:flex;align-items:center;gap:10px;width:100%;background:none;border:0;color:var(--ink);padding:0;font:700 18px Barlow,sans-serif;text-align:left}
.ba-sh em{font:500 14px Barlow,sans-serif;color:var(--mut);font-style:normal;flex:1}
.ba-sh svg{width:18px;height:18px;flex:none;transition:transform .2s}.ba-sh[aria-expanded=false] svg{transform:rotate(-90deg)}
.ba-opt{border:1px solid var(--line);border-radius:12px;margin-top:10px;overflow:hidden}.ba-opt.sel{border-color:var(--acc)}
.ba-oh{display:flex;gap:12px;align-items:center;width:100%;background:none;border:0;color:var(--ink);padding:10px 14px;text-align:left}
.ba-rk{font:700 15px Barlow,sans-serif;min-width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;border:1px solid var(--line);flex:none}
.ba-opt.sel .ba-rk{background:var(--btn);border-color:var(--btn);color:#fff}
.ba-chips{display:flex;gap:6px;flex-wrap:wrap;flex:1;min-width:0}
.ba-chip{padding:2px 11px;border-radius:99px;border:1px solid var(--line);font:500 14px Barlow,sans-serif;white-space:nowrap}.ba-chip b{font-weight:700}
.ba-badge{font:700 13px Barlow,sans-serif;padding:3px 10px;border-radius:99px;border:1px solid var(--line);white-space:nowrap}
.ba-badge.ok{color:var(--okc);border-color:var(--okc)}.ba-badge.no{color:#ffb347;border-color:#ffb347}
.ba-tb{width:100%;border-collapse:collapse;font:500 15px Barlow,sans-serif;font-variant-numeric:tabular-nums}
.ba-tb th{text-align:left;font:600 13px Barlow,sans-serif;color:var(--mut);padding:8px 14px;border-top:1px solid var(--line)}
.ba-tb td{padding:8px 14px;border-top:1px solid var(--line)}
.ba-tb th:not(:first-child),.ba-tb td:not(:first-child){text-align:right}
.ba-tb tfoot td{font-weight:700;border-top:2px solid var(--line)}
.ba-pr{width:100%;border-collapse:collapse;font:500 15px Barlow,sans-serif;font-variant-numeric:tabular-nums;margin-top:8px}
.ba-pr th{text-align:right;font:600 13px Barlow,sans-serif;color:var(--mut);padding:6px 10px;border-bottom:1px solid var(--line)}.ba-pr th:first-child,.ba-pr td:first-child{text-align:left}
.ba-pr td{padding:7px 10px;border-bottom:1px solid var(--line);text-align:right}
.ba-st{font-weight:700}.ba-st.ok{color:var(--okc)}.ba-st.near{color:#ffb347}.ba-st.out{color:#ff6b6b}
.ba-sum{display:flex;gap:8px;flex-wrap:wrap;margin-top:6px}
.ba-ch svg{width:100%;height:auto;display:block;margin-top:10px}
.ba-ch .bd{fill:var(--okc);opacity:.18}.ba-ch .ln{fill:none;stroke:var(--ink);stroke-width:2}.ba-ch text{fill:var(--mut);font:500 11px Barlow,sans-serif}.ba-ch .ax{stroke:var(--line)}
.ba-ex{display:flex;gap:14px;align-items:center;flex-wrap:wrap;margin-top:10px}
@media(prefers-reduced-motion:reduce){.ba-bar i,.ba-sh svg{transition:none}}
`;document.head.appendChild(el)})();

/* ---------- engine ---------- */
function build(s,dry){
 const code=s.prod;if(!code)return{err:'Pick a product type.'};
 const spec=specFor(code);if(!spec)return{err:code+' has no SFC specification in the app yet, so a blend cannot be checked against it.'};
 const mt=num(s.mt);if(!(mt>0))return{err:'Type the target metric ton.'};
 if(!s.io)return{err:'Pick the initial oil.'};
 const M=Math.round(mt*1000),em=noEm(code)?null:{dmg:Math.round(M*0.008),p61:Math.round(M*0.002)};
 const oilMass=M-(em?em.dmg+em.p61:0);
 let W0=NaN;const hasS=String(s.isn||'').trim()!=='';
 if(hasS){const sn=num(s.isn),tp=num(s.itp);
  if(!(sn>0))return{err:'Check the initial sounding.'};
  if(!(tp>0))return{err:'Type the temperature of the initial oil, it turns the sounding into kilograms.'};
  try{W0=rnd(rnd(vol('T-002',sn))*dens('RBDPO',tp))}catch(e){W0=NaN}
  if(!isFinite(W0))return{err:'The initial sounding or temperature is outside the tank table. Check both.'};
  if(W0>=oilMass-10)return{err:'The initial oil ('+fm(W0)+' kg) already fills the '+fm(oilMass)+' kg of oil in this batch.'}}
 const names=chosen(s).filter(n=>n!==s.io);
 if(!names.length)return{err:'Tick at least one oil to add.'};
 if(dry)return{dry:1};
 const dxInit=!!em&&!!s.dx['#init'],dxN={};if(em)names.forEach(n=>{if(s.dx[n])dxN[n]=1});
 const P=getAdv(),T=SFC.t,src={},base={};P.oils.forEach(o=>base[o.n]=o.p);
 const prof=n=>{if(CHG.includes(n)){const r=prodProfile(n=='Change over'?spec.c:n);src[n]=n=='Change over'?'same product ('+spec.c+'), '+r.src:r.src;return r.p}
  const b=base[n=='POL 1.5R'||n=='POL 2.5R'?'RBD POL':n];if(b)src[n]='fitted profile';return b};
 const init={n:s.io,p:prof(s.io)};if(!init.p)return{err:'No SFC profile for '+s.io+'.'};
 const pbm=s.mode=='p'?prevBlend(s.prod):null,mul={};names.forEach(n=>mul[n]=mulOf(s,n,pbm));
 const cands=names.map(n=>({n,p:prof(n)})).filter(c=>c.p);if(!cands.length)return{err:'No SFC profile for the ticked oils.'};
 const rg=T.map(t=>sfRg(spec.r[t])),mid=[],hw=[];
 rg.forEach((r,j)=>{if(!r){mid[j]=0;hw[j]=1;return}if(r.max!==undefined){mid[j]=r.max*0.6;hw[j]=Math.max(r.max*0.4,0.5)}else{mid[j]=(r.lo+r.hi)/2;hw[j]=Math.max((r.hi-r.lo)/2,0.5)}});
 let tol=0.2;try{const t=parseFloat(String((S.adv||{}).tol).replace(',','.'));if(isFinite(t)&&t>=0)tol=t}catch(e){}
 return{code,mul,spec:spec.c,M,emf:em?0.01:0,dxInit,dxN,oilMass,W0,init,cands,rg,mid,hw,tol,k:P.k||0.256,rms:isFinite(P.rms)?P.rms:2,fit:!!P.fit,nfit:P.n||0,missing:!!P.missing,src,T,nt:rg.filter(Boolean).length,tested:0,best:null}}

function score(B,pr,x){
 const nc=x.length,T=B.T.length;let ok=0,z=0;
 for(let j=0;j<T;j++){const r=B.rg[j];if(!r)continue;let m=0,e=0;
  for(let a=0;a<nc;a++){m+=x[a]*pr[a][j];for(let b=a+1;b<nc;b++)e+=x[a]*x[b]*Math.abs(pr[a][j]-pr[b][j])}
  m-=B.k*e;if(m<0)m=0;
  const d=r.max!==undefined?m-r.max-B.tol:Math.max(r.lo-B.tol-m,m-r.hi-B.tol);
  if(d<=0)ok++;const zz=(m-B.mid[j])/B.hw[j];z+=zz*zz}
 return{ok,z}}
const better=(a,b)=>!b||a.ok>b.ok||(a.ok==b.ok&&a.z<b.z-1e-9);
function predict(B,items){
 const tk=items.reduce((a,it)=>a+it.kg,0),pr=items.map(it=>it.p),x=items.map(it=>it.kg/tk),nc=x.length;
 return B.T.map((_,j)=>{let m=0,e=0;for(let a=0;a<nc;a++){m+=x[a]*pr[a][j];for(let b=a+1;b<nc;b++)e+=x[a]*x[b]*Math.abs(pr[a][j]-pr[b][j])}m-=B.k*e;return Math.max(0,m)})}

function bestFor(B,ss){
 const known=isFinite(B.W0),comps=[B.init].concat(ss.map(i=>B.cands[i])),pr=comps.map(c=>c.p),s=ss.length;let best=null;
 const dF=comps.map((c,i)=>i==0?B.dxInit:!!B.dxN[c.n]),anyD=B.emf>0&&dF.some(Boolean);
 const tryX=x=>{B.tested++;const r=score(B,pr,x);if(better(r,best))best={ok:r.ok,z:r.z,ss,x:x.slice()}};
 if(known){
  /* oils that already carry DMG and P6191 make the oil mass depend on the blend: O = (1-e)M + e*X, X = weight of those oils (closed form) */
  const mk=a=>{let O=B.oilMass;if(anyD){let sD=0;for(let k=0;k<a.length;k++)if(dF[k+1])sD+=a[k];O=((1-B.emf)*B.M+B.emf*((dF[0]?B.W0:0)-sD*B.W0))/(1-B.emf*sD)}
   const xf=B.W0/O,fr=1-xf;if(!(fr>0.001))return;const x=[xf];for(let k=0;k<a.length;k++)x.push(a[k]*fr);tryX(x)};
  if(s==1)mk([1]);
  else if(s==2){const U=100;for(let a=1;a<U;a++)mk([a/U,(U-a)/U])}
  else{const U=50;for(let a=1;a<U-1;a++)for(let b=1;a+b<U;b++)mk([a/U,b/U,(U-a-b)/U])}}
 else{const c=s+1,U=c==2?100:c==3?50:25,mn=Math.ceil(U*0.05);
  if(c==2){for(let a=mn;a<U;a++)tryX([a/U,(U-a)/U])}
  else if(c==3){for(let a=mn;a<U-1;a++)for(let b=1;a+b<U;b++)tryX([a/U,b/U,(U-a-b)/U])}
  else{for(let a=mn;a<U-2;a++)for(let b=1;a+b<U-1;b++)for(let d=1;a+b+d<U;d++)tryX([a/U,b/U,d/U,(U-a-b-d)/U])}}
 return best}

function finalize(B,b){
 const known=isFinite(B.W0),comps=[B.init].concat(b.ss.map(i=>B.cands[i])),n=comps.length,last=n-1,w=[],e=B.emf,FL=Math.max(10,Math.round(B.M*0.01/10)*10);
 const dF=comps.map((c,i)=>i==0?B.dxInit:!!B.dxN[c.n]);
 let O0;if(known)O0=B.W0/b.x[0];else{let fD=0;b.x.forEach((v,i)=>{if(dF[i])fD+=v});O0=(1-e)*B.M/(1-e*fD)}
 for(let i=0;i<n;i++){if(known&&i==0)w.push(B.W0);else if(i<last)w.push(Math.max(FL,Math.round(b.x[i]*O0/10)*10));else w.push(0)}
 let em={dmg:e>0?Math.round(B.M*0.008):0,p61:e>0?Math.round(B.M*0.002):0},X=0;
 /* the last oil takes what is left; DMG and P6191 are worked out on the batch minus the oils that already carry them */
 const settle=()=>{let dm=em.dmg,p6=em.p61;for(let it=0;it<15;it++){let oth=0;for(let i=0;i<last;i++)oth+=w[i];w[last]=B.M-dm-p6-oth;X=0;if(e>0)for(let i=0;i<n;i++)if(dF[i])X+=w[i];const base=B.M-X,nd=e>0?Math.round(base*0.008):0,np=e>0?Math.round(base*0.002):0;if(nd==dm&&np==p6)break;dm=nd;p6=np}em={dmg:dm,p61:p6}};
 settle();
 if(w.some(v=>!(v>=FL)))return null;
 const pr=comps.map(c=>c.p),ev=()=>{const t=w.reduce((a,v)=>a+v,0);return score(B,pr,w.map(v=>v/t))};
 let cur=ev();const mv=known?comps.map((_,i)=>i).slice(1):comps.map((_,i)=>i),lo0=known?FL:Math.ceil(B.M*0.99*0.05/10)*10;
 for(const step of [100,50,20,10]){let imp=true,it=0;while(imp&&it++<60){imp=false;
  for(const a of mv)for(const c of mv){if(a==c)continue;const minC=(c==0&&!known)?lo0:FL;if(w[c]-step<minC)continue;w[a]+=step;w[c]-=step;const r=ev();if(better(r,cur)){cur=r;imp=true}else{w[a]-=step;w[c]+=step}}}}
 settle();if(w.some(v=>!(v>=FL)))return null;cur=ev();
 const items=[];comps.forEach((c,i)=>{const m=i==0?1:Math.max(1,Math.min(B.mul[c.n]||1,Math.floor(w[i]/10)));if(m<=1){items.push({n:c.n,p:c.p,kg:w[i],init:i==0});return}let left=w[i];for(let k=0;k<m;k++){const v=k<m-1?Math.floor(w[i]/m/10)*10:left;items.push({n:c.n,p:c.p,kg:v,init:false});left-=v}});
 return{ok:cur.ok,z:cur.z,items,em,dxEx:X,base:B.M-X}}

function* search(B){
 const n=B.cands.length,subs=[];
 for(let a=0;a<n;a++){subs.push([a]);for(let b=a+1;b<n;b++){subs.push([a,b]);for(let c=b+1;c<n;c++)subs.push([a,b,c])}}
 const out=[];let k=0;
 for(const ss of subs){const b=bestFor(B,ss);if(b){out.push(b);if(better(b,B.best))B.best=b}k++;if(k%3==0||k==subs.length)yield{ph:1,f:0.85*k/subs.length}}
 out.sort((a,b)=>(b.ok-a.ok)||(a.z-b.z)||(a.ss.length-b.ss.length));
 const top=out.slice(0,80),fin=[];
 for(let i=0;i<top.length;i++){const r=finalize(B,top[i]);if(r)fin.push(r);if(i%2==1||i==top.length-1)yield{ph:2,f:0.85+0.15*(i+1)/top.length}}
 fin.sort((a,b)=>(b.ok-a.ok)||(a.z-b.z)||(a.items.length-b.items.length));
 return fin}

const runGen=(gen,tick)=>new Promise((res,rej)=>{const step=()=>{const t0=performance.now();try{let r;while(!(r=gen.next()).done){tick(r.value);if(performance.now()-t0>20){setTimeout(step,0);return}}res(r.value)}catch(e){rej(e)}};step()});

/* ---------- drawing ---------- */
const CHEV='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
function drawOils(){
 const s=st(),w=q('#ba_s2');if(!w)return;
 const pb=s.mode=='p'?prevBlend(s.prod):null,lock=s.mode=='p',on=lock?(pb?pb.names:[]):null;
 const ck=n=>{const ok=!s.prod||allowed(s.prod,n),c=lock?on.includes(n):(!!s.sel[n]&&ok);
  return `<label class="ba-ck${ok?'':' dis'}${lock?' lock':''}"${ok?'':' title="'+E(n)+' is not used for '+E(s.prod)+'"'}><input type="checkbox" data-o="${E(n)}"${c?' checked':''}${(!ok||lock)?' disabled':''}><span>${E(n)}</span><select class="ba-mu" data-mu="${E(n)}" aria-label="Times ${E(n)} appears in the formulation" title="How many times ${E(n)} appears in the formulation"${(c&&ok)?'':' disabled'}>${[1,2,3,4].map(k=>`<option value="${k}"${k==mulOf(s,n,pb)?' selected':''}>×${k}</option>`).join('')}</select></label>`};
 let sub;
 if(!lock)sub='Tick the oils this blend may use. Oils the product cannot take are greyed out. The ×1 box is how many times the oil appears in the formulation (for example ×2 when LF PST is listed twice). Change over is the leftover of the same product.';
 else if(!s.prod)sub='Pick a product type first. The oils of its previous blend are ticked for you.';
 else if(pb)sub='Previous blend of '+E(s.prod)+(pb.batch?': '+E(pb.batch):'')+(dateTxt(pb.at)?' ('+dateTxt(pb.at)+')':'')+'. These oils are ticked for you and cannot be edited.';
 else sub='No saved blend of '+E(s.prod)+' yet, so there is no previous blend to use. Switch to Custom blend.';
 const noE=!!s.prod&&noEm(s.prod),dxl=[];if(s.io)dxl.push(['#init','Initial oil · '+s.io]);chosen(s).filter(n=>n!==s.io).forEach(n=>dxl.push([n,'Add oil · '+n]));
 const dxh=`<details class="ba-dx"${s.dxo?' open':''} ontoggle="S.ba.dxo=this.open?1:0;save_()"><summary>Oils with DMG and P6191</summary><div class="sub" style="margin-top:8px">Tick an oil that already has DMG and P6191 in it. Its weight is taken off the batch total, and DMG (0.8%) and P6191 (0.2%) are worked out on what is left.</div><div style="margin-top:6px">${noE?'<div class="sub">This product has no DMG and P6191, so there is nothing to adjust.</div>':dxl.length?dxl.map(x=>`<label class="ba-ck"><input type="checkbox" data-dx="${E(x[0])}"${s.dx[x[0]]?' checked':''}><span>${E(x[1])}</span></label>`).join(''):'<div class="sub">Pick the initial oil and tick the oils above first.</div>'}</div></details>`;
 w.innerHTML=`<h3>Oils to be used</h3><div class="sub" style="margin:2px 0 0">${sub}</div><div class="ba-cols"><div><h4>Tank farm oils</h4>${TANKO.map(ck).join('')}</div><div><h4>Change overs</h4>${CHG.map(ck).join('')}</div></div>
 ${dxh}
 <div class="row" style="margin-top:14px"><button type="button" class="ba-go" id="ba_go"${RUN?' disabled':''}>Generate Blend</button><span class="ba-msg" id="ba_msg" role="alert"></span></div>`}

function chipsOf(it){const g=[];it.filter(x=>!x.init).forEach(x=>{const o=g.find(y=>y.n==x.n);if(o){o.kg+=x.kg;o.c++}else g.push({n:x.n,kg:x.kg,c:1})});return g.map(x=>`<span class="ba-chip">${E(x.n)}${x.c>1?' ×'+x.c:''} <b>${pf(x.kg/RES.B.M*100)}%</b></span>`).join('')}
function rowsOf(R,bl){
 const B=R.B,rows=bl.items.map(x=>[x.n+(x.init?' (initial oil)':''),x.kg]);
 if(B.emf>0){rows.push(['DMG',bl.em.dmg]);rows.push(['P6191',bl.em.p61])}
 const tot=rows.reduce((a,r)=>a+r[1],0);
 return `<table class="ba-tb"><thead><tr><th>Particulars</th><th>Weight (kg)</th><th>Percent (%)</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${E(r[0])}</td><td>${fm(r[1])}</td><td>${pf(r[1]/B.M*100)}</td></tr>`).join('')}</tbody><tfoot><tr><td>Total</td><td>${fm(tot)}</td><td>${pf(tot/B.M*100)}%</td></tr></tfoot></table>${bl.dxEx>0?`<div class="ba-dxn">DMG and P6191 are worked out on ${fm(B.M)} − ${fm(bl.dxEx)} = ${fm(bl.base)} kg, because the ticked oils already have them.</div>`:''}`}
function statusOf(B,m){return m.map((v,j)=>{const r=B.rg[j];if(!r)return{s:'na',d:0};const d=r.max!==undefined?v-r.max-B.tol:Math.max(r.lo-B.tol-v,v-r.hi-B.tol);return{s:d<=0?'ok':d<=B.rms?'near':'out',d}})}
const winTxt=r=>!r?'no limit':r.max!==undefined?r.max+' max':(r.lo==r.hi?String(r.lo):r.lo+' – '+r.hi);

function chart(B,m,sts){
 const W=640,H=230,L=40,Rr=14,Tp=12,Bt=34,n=B.T.length,iw=W-L-Rr,ih=H-Tp-Bt;
 let top=0;B.rg.forEach((r,j)=>{if(r)top=Math.max(top,r.max!==undefined?r.max:r.hi);top=Math.max(top,m[j])});top=Math.ceil((top+4)/10)*10;
 const X=j=>L+iw*(j+0.5)/n,Y=v=>Tp+ih*(1-v/top);let g='';
 for(let v=0;v<=top;v+=10)g+=`<line class="ax" x1="${L}" x2="${W-Rr}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L-6}" y="${Y(v)+4}" text-anchor="end">${v}</text>`;
 B.rg.forEach((r,j)=>{if(!r)return;const lo=r.max!==undefined?0:r.lo,hi=r.max!==undefined?r.max:r.hi,bw=Math.min(34,iw/n*0.6);g+=`<rect class="bd" x="${X(j)-bw/2}" y="${Y(hi)}" width="${bw}" height="${Math.max(3,Y(lo)-Y(hi))}" rx="3"/>`});
 g+=`<polyline class="ln" points="${m.map((v,j)=>X(j)+','+Y(v)).join(' ')}"/>`;
 m.forEach((v,j)=>{const c=sts[j].s=='ok'?'var(--okc)':sts[j].s=='near'?'#ffb347':sts[j].s=='out'?'#ff6b6b':'var(--mut)';g+=`<circle cx="${X(j)}" cy="${Y(v)}" r="4.5" fill="${c}" stroke="var(--card)" stroke-width="1.5"/><text x="${X(j)}" y="${H-12}" text-anchor="middle">${B.T[j]} ℃</text>`});
 return `<div class="ba-ch"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Predicted SFC against the specification window at each temperature">${g}</svg><div class="sub" style="margin-top:4px">Shaded bars are the specification window. Dots are the predicted SFC.</div></div>`}

function drawRes(){
 const w=q('#ba_res');if(!w)return;
 if(!RES){w.innerHTML='';return}
 const s=st(),B=RES.B,L=RES.list;
 if(!L.length){w.innerHTML='<div class="card"><h3>Suggestions</h3><div class="sub">No blend could be built from the ticked oils. Tick more oils, or check the target and the initial oil.</div></div>';return}
 const pick=Math.min(RES.pick||0,L.length-1),show=s.all?L:L.slice(0,10);
 const list=show.map((it,i)=>{const bd=it.ok==B.nt?'ok':'no';return `<div class="ba-opt${i==pick?' sel':''}"><button type="button" class="ba-oh" data-pick="${i}" aria-pressed="${i==pick}"><span class="ba-rk">${i+1}</span><span class="ba-chips">${chipsOf(it.items)}</span><span class="ba-badge ${bd}">${it.ok}/${B.nt} in spec</span></button>${i==pick?rowsOf(RES,it):''}</div>`}).join('');
 const sel=L[pick],m=predict(B,sel.items),sts=statusOf(B,m);
 const nOk=sts.filter(x=>x.s=='ok').length,nNe=sts.filter(x=>x.s=='near').length,nOu=sts.filter(x=>x.s=='out').length;
 const srcs=Object.entries(B.src).filter(([n])=>sel.items.some(x=>x.n==n)&&CHG.includes(n)).map(([n,t])=>n+': '+t);
 const basis=B.missing?'The SFC Advisor was not loaded, so built-in oil profiles were used.':(B.fit?'Oil profiles are fitted on '+B.nfit+' history record'+(B.nfit==1?'':'s')+'.':'Oil profiles are the defaults (the history has too few records to fit).');
 const pre=(B.W0>0?'':'<div class="sub" style="margin-top:8px">No initial sounding was typed, so the search chose the initial oil amount too.</div>')+(L[0].ok<B.nt?'<div class="sub" style="margin-top:8px">No blend reaches every temperature with these oils'+(B.W0>0?' and this initial oil amount':'')+'. The closest ones are listed first.</div>':'');
 w.innerHTML=`<div class="card" id="ba_s3"><button type="button" class="ba-sh" id="ba_tg" aria-expanded="${s.open?'true':'false'}"><span>Suggestions</span><em>${L.length} blend${L.length==1?'':'s'} for ${E(B.code)} · ${fm(B.M)} kg</em>${CHEV}</button>
  <div id="ba_sb"${s.open?'':' hidden'}>${pre}${list}${L.length>10?`<div class="row"><button type="button" id="ba_all">${s.all?'Show the top 10 only':'Show all '+L.length+' blends'}</button></div>`:''}</div></div>
 <div class="card" id="ba_s4"><h3>SFC prediction</h3><div class="sub" style="margin:2px 0 0">Blend ${pick+1} against the ${E(B.spec)} specification (SFC %).</div>
  <div class="ba-sum"><span class="ba-badge ${nOk==B.nt?'ok':'no'}">${nOk}/${B.nt} in spec</span>${nNe?`<span class="ba-badge no">${nNe} near the limit</span>`:''}${nOu?`<span class="ba-badge no">${nOu} out of spec</span>`:''}</div>
  <table class="ba-pr"><thead><tr><th>Temperature</th><th>Predicted</th><th>Specification</th><th>Result</th></tr></thead><tbody>${B.T.map((t,j)=>{const x=sts[j];return `<tr><td>${t} ℃</td><td>${m[j].toFixed(1)}</td><td>${winTxt(B.rg[j])}</td><td class="ba-st ${x.s}">${x.s=='ok'?'✓ In spec':x.s=='near'?'Near':x.s=='out'?'✗ Out':'—'}</td></tr>`}).join('')}</tbody></table>
  ${chart(B,m,sts)}
  <div class="sub" style="margin-top:8px">${E(basis)} Typical model error is about ±${B.rms.toFixed(1)} SFC points, so "Near" means outside the window by less than that. ${srcs.length?'Change over profiles: '+E(srcs.join('; '))+'. ':''}DMG and P6191 are left out of the SFC maths.</div></div>
 <div class="card" id="ba_s5"><h3>Send to the ISM Calculator</h3><div class="sub" style="margin:2px 0 0">Fills the product type, metric ton, initial oil ${B.W0>0?'and sounding, ':'and percent, '}and every added oil with its percent. DMG and P6191 are added by the calculator. Only the temperatures of the added oils are left for you to type.</div>
  <div class="ba-ex"><button type="button" class="ba-go" id="ba_ex">Export to ISM Calculator</button></div></div>`}

/* ---------- run ---------- */
async function go(){
 if(RUN)return;const s=st(),msg=q('#ba_msg');
 const B0=build(s,1);if(B0.err){if(msg)msg.textContent=B0.err;return}
 if(msg)msg.textContent='';RUN=true;RES=null;drawRes();const btn=q('#ba_go');if(btn)btn.disabled=true;
 const ld=q('#ba_load');if(ld)ld.innerHTML=`<div class="ba-ld" role="status" aria-live="polite"><div class="ba-ldh"><span id="ba_ldt">Reading oil profiles from the history…</span><b id="ba_ldp">0%</b></div><div class="ba-bar"><i id="ba_bari"></i></div><div class="ba-lds"><span>Blends tested <b id="ba_ldn">0</b></span><span>Elapsed <b id="ba_lde">0.0 s</b></span></div><div class="ba-ldb" id="ba_ldb"></div></div>`;
 const t0=performance.now();let comp=0,ph=0,B=B0;
 const paint=()=>{const el=performance.now()-t0,f=Math.min(comp,el/MIN_MS),set=(id,v)=>{const x=document.getElementById(id);if(x&&x.textContent!==v)x.textContent=v},bar=document.getElementById('ba_bari');
  if(bar)bar.style.width=(f*100).toFixed(1)+'%';set('ba_ldp',Math.round(f*100)+'%');set('ba_ldn',fm(B.tested));set('ba_lde',(el/1000).toFixed(1)+' s');
  set('ba_ldt',ph==0?'Reading oil profiles from the history…':ph==1?'Testing oil combinations…':'Fine-tuning the best blends…');
  const b=B.best,bb=document.getElementById('ba_ldb');if(bb&&b&&ph>0){const t='Best so far: '+b.ok+' of '+B.nt+' temperatures in spec · '+[B.init.n].concat(b.ss.map(i=>B.cands[i].n)).join(' + ');if(bb._t!==t){bb.textContent=t;bb._t=t}}};
 const iv=setInterval(paint,80);let list=[],fail=null;
 try{await new Promise(r=>setTimeout(r,40));paint();
  B=build(s);if(B.err)throw new Error(B.err); /* rebuilt now: the first getAdv call refits the oil profiles on the history */
  ph=1;list=await runGen(search(B),r=>{ph=r.ph;comp=r.f;paint()})}
 catch(e){fail=e}
 comp=1;ph=2;
 const rest=MIN_MS-(performance.now()-t0);if(rest>0)await new Promise(r=>setTimeout(r,rest));
 clearInterval(iv);paint();RUN=false;
 const ld2=q('#ba_load');if(ld2)ld2.innerHTML='';const b2=q('#ba_go');if(b2)b2.disabled=false;
 if(fail){const m2=q('#ba_msg');if(m2)m2.textContent=fail.message||String(fail);try{console.error(fail)}catch(e){}return}
 RES={B,list,pick:0};drawRes();
 setTimeout(()=>{const x=q('#ba_s3');if(x&&x.scrollIntoView)x.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})},60)}

/* ---------- export ---------- */
function doExport(){
 if(!RES||!RES.list.length)return;const B=RES.B,it=RES.list[Math.min(RES.pick||0,RES.list.length-1)],s=st();
 const base=(typeof cdef==='function')?cdef():{ref:'',prod:'',pm:0,lb:'',oil:'RBDPO',fn:'LF PST',pct:'',mt:'',tp0:'',tank:'T-002',man:'',mtp:'',s1:'',t1:'',dx:{},dxo:0,oils:[],wm:0};
 const c=Object.assign({},base);c.prod=B.code;c.pm=0;c.mt=String(+(B.M/1000).toFixed(3));c.fn=it.items[0].n;c.wm=0;
 if(B.W0>0){c.man=String(s.isn).trim();c.mtp=String(s.itp).trim();c.pct='';c.pctm=0}
 else{c.man='';c.mtp='';c.pct=String(+(it.items[0].kg/B.M*100).toFixed(4));c.pctm=1}
 const add=it.items.slice(1);
 c.oils=add.map((x,i)=>({n:x.n,p:i<add.length-1?String(+(x.kg/B.M*100).toFixed(4)):'',t:'',w:''}));
 const dx={};if(B.emf>0){if(B.dxInit)dx[0]=1;add.forEach((x,i)=>{if(B.dxN[x.n])dx[i+1]=1})}c.dx=dx;c.dxo=Object.keys(dx).length?1:0;
 const apply=()=>{S.bl='c';S.c=c;S.cur=null;S.lock=false;tab='po';save_();main();try{markClean()}catch(e){}toast('Blend sent. Now type the oil temperatures')};
 try{if(typeof needSave==='function'&&needSave()){askSaveFirst('ism',apply);return}}catch(e){}
 apply()}

/* ---------- main ---------- */
function baMain(){
 const A=q('#app');if(!A)return;const s=st();
 const opts=[['','Select product type']].concat(prods().map(x=>[x.c,x.c+' — '+x.n]));
 const io=[['','Select initial oil']].concat(INIT_OILS.filter(n=>!/^(EO|DF)\b/.test(n)));if(!io.some(x=>x==='Change over'))io.push('Change over');
 A.innerHTML=`<div id="ba"><div class="card" id="ba_s1"><h3>Blend Advisor</h3>
  <div class="ba-top">${sl('ba_prod','Product type',opts,s.prod)}<div><span class="ba-lbl">Blend source</span><div class="ba-seg" role="group" aria-label="Blend source"><button type="button" data-m="c" class="${s.mode=='c'?'on':''}" aria-pressed="${s.mode=='c'}">Custom blend</button><button type="button" data-m="p" class="${s.mode=='p'?'on':''}" aria-pressed="${s.mode=='p'}">Use previous blend</button></div></div></div>
  <div class="ba-mt">${nf('ba_mt','Target metric ton','MT',s.mt)}</div>
  <div class="ba-init">${sl('ba_io','Initial oil',io,s.io)}${nf('ba_isn','Initial sounding','cm',s.isn)}${nf('ba_itp','Temperature','℃',s.itp)}</div>
  <div class="sub" style="margin-top:8px">Leave the initial sounding empty if the initial oil amount is not known yet. The search will choose it.</div></div>
  <div class="card" id="ba_s2"></div><div id="ba_load"></div><div id="ba_res"></div></div>`;
 drawOils();drawRes();
 const root=q('#ba');
 const inval=()=>{if(RUN)return;if(RES){RES=null;drawRes()}};
 root.addEventListener('input',e=>{const id=e.target.id;if(id=='ba_mt'||id=='ba_isn'||id=='ba_itp'){s[id.slice(3)]=e.target.value;save_();inval()}});
 root.addEventListener('change',e=>{const t=e.target,id=t.id;
  if(id=='ba_prod'){s.prod=t.value;save_();inval();drawOils();return}
  if(id=='ba_io'){s.io=t.value;save_();inval();drawOils();return}
  if(t.dataset&&t.dataset.dx!==undefined){s.dx[t.dataset.dx]=t.checked?1:0;save_();inval();return}
  if(t.dataset&&t.dataset.mu){s.mul[t.dataset.mu]=+t.value;save_();inval();return}
  if(t.dataset&&t.dataset.o){s.sel[t.dataset.o]=t.checked?1:0;save_();inval();drawOils()}});
 root.addEventListener('click',e=>{const b=e.target.closest&&e.target.closest('button');if(!b)return;
  if(b.dataset.m){if(RUN)return;s.mode=b.dataset.m;save_();inval();root.querySelectorAll('.ba-seg button').forEach(x=>{const on=x.dataset.m==s.mode;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});drawOils();return}
  if(b.id=='ba_go'){go();return}
  if(b.id=='ba_tg'){s.open=s.open?0:1;save_();drawRes();return}
  if(b.id=='ba_all'){s.all=s.all?0:1;save_();drawRes();return}
  if(b.dataset.pick!==undefined&&RES){RES.pick=+b.dataset.pick;drawRes();return}
  if(b.id=='ba_ex'){doExport()}})}
window.baMain=baMain;
window.baEngine={build,search,finalize,predict,score,specFor,allowed,prodProfile};
})();
