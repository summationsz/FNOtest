/* Blend Advisor (add-on, v50). Needs: SFC (index.html), advProfiles() (sfc-advisor.js), logs(), S. */
(function(){
const $=s=>document.querySelector(s),esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const BA={t:'c',prod:'',mt:16,sel:{},res:null,pick:''},ON='background:var(--btn);border-color:var(--btn);color:#fff',TD='padding:5px 8px;border-bottom:1px solid var(--line);text-align:right';
const fx=(v,d)=>isFinite(v)?(+v).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d}):'';
function parse(s){if(s==null)return null;s=String(s);let m=/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/.exec(s);if(m)return[+m[1],+m[2]];m=/(\d+(?:\.\d+)?)\s*,?\s*max/i.exec(s);if(m)return[0,+m[1]];m=/(\d+(?:\.\d+)?)\s*,?\s*min/i.exec(s);if(m)return[+m[1],100];m=/^\s*(\d+(?:\.\d+)?)\s*$/.exec(s);if(m)return[+m[1],+m[1]];return null}
const spec=c=>{const p=SFC.p.find(x=>x.c==c);return p?SFC.t.map(t=>parse((p.r||{})[t])):[]};
const prof=()=>{try{return window.advProfiles&&advProfiles()}catch(e){return null}};
const mixv=(w,P,k)=>SFC.t.map((_,j)=>{let m=0,e=0;for(let i=0;i<w.length;i++){m+=w[i]*P[i][j];for(let l=i+1;l<w.length;l++)e+=w[i]*w[l]*Math.abs(P[i][j]-P[l][j])}return Math.max(0,m-k*e)});
const cost=(m,sp)=>{let c=0;sp.forEach((r,j)=>{if(!r)return;const lo=r[0],hi=r[1],d=m[j]<lo?lo-m[j]:m[j]>hi?m[j]-hi:0,mid=(lo+hi)/2;c+=4*d*d+.04*(m[j]-mid)*(m[j]-mid)});return c};
function solve(P,sp,k){const n=P.length,ev=w=>cost(mixv(w,P,k),sp);let best=null,bc=1e18;const S0=[Array(n).fill(1/n)];
 for(let r=0;r<12;r++){const a=Array.from({length:n},()=>-Math.log(Math.random()+1e-9)),s=a.reduce((x,y)=>x+y,0);S0.push(a.map(x=>x/s))}
 for(const w0 of S0){let w=w0.slice(),c=ev(w);for(const st of[.1,.05,.02,.01,.005]){let imp=true,g=0;while(imp&&g++<60){imp=false;for(let i=0;i<n;i++)for(let l=0;l<n;l++){if(i==l||w[i]<st-1e-12)continue;const x=w.slice();x[i]-=st;x[l]+=st;const cx=ev(x);if(cx<c-1e-9){w=x;c=cx;imp=true}}}}if(c<bc){bc=c;best=w}}
 return{w:best,c:bc}}
function specTable(m,sp){let ok=0,tot=0;const rows=SFC.t.map((t,j)=>{const r=sp[j];if(!r)return'';tot++;const good=m[j]>=r[0]-.5&&m[j]<=r[1]+.5;if(good)ok++;return`<tr><td style="${TD}">${t}°C</td><td style="${TD}">${r[0]==r[1]?r[0]:r[0]+' - '+r[1]}</td><td style="${TD}">${fx(m[j],1)}</td><td style="${TD};color:${good?'var(--c-green)':'var(--c-orange)'}">${good?'in spec':'check'}</td></tr>`}).join('');
 return{ok,tot,html:`<table style="width:100%;border-collapse:collapse;margin:8px 0"><tr><th style="${TD}">Temp</th><th style="${TD}">Spec</th><th style="${TD}">Predicted SFC</th><th style="${TD}"></th></tr>${rows}</table>`}}
function amtTable(items,mt){return`<table style="width:100%;border-collapse:collapse;margin:8px 0"><tr><th style="${TD};text-align:left">Oil</th><th style="${TD}">% of blend</th><th style="${TD}">kg for ${fx(mt,2)} MT</th></tr>${items.map(o=>`<tr><td style="${TD};text-align:left"><b>${esc(o.n)}</b></td><td style="${TD}">${fx(o.pct,2)}</td><td style="${TD}">${fx(o.pct/100*mt*1000,0)}</td></tr>`).join('')}<tr><td style="${TD};text-align:left">Total</td><td style="${TD}">${fx(items.reduce((a,o)=>a+o.pct,0),2)}</td><td style="${TD}">${fx(mt*1000,0)}</td></tr></table>`}
const prodMatch=(a,b)=>{a=String(a||'');b=String(b||'');return !!a&&!!b&&(a==b||a.startsWith(b)||b.startsWith(a)||a.slice(0,6)==b.slice(0,6))};
function comp(rec){const c=rec.bl=='c'?(rec.c||{}):null;if(!c||!(c.oils||[]).length)return null;const os=c.oils.filter(o=>o.n);let pc;
 if(c.wm){const ws=os.map(o=>+o.w||0),sum=ws.reduce((a,b)=>a+b,0);pc=sum?ws.map(w=>w/sum*100):null}else{const ps=os.map(o=>+o.p||0),s=ps.slice(0,-1).reduce((a,b)=>a+b,0);pc=ps.map((p,i)=>i<os.length-1?p:100-s)}
 return pc?os.map((o,i)=>({n:o.n,pct:pc[i]})):null}
function predict(items,P){if(!P)return null;const idx=items.map(o=>P.oils.findIndex(x=>x.n==o.n));if(idx.some(i=>i<0))return null;return mixv(items.map(o=>o.pct/100),idx.map(i=>P.oils[i].p),P.k||.256)}
function customBody(P){if(!P)return'<div class="sub">The SFC model is not loaded yet. Open the SFC Correction Advisor tab once, then come back.</div>';
 const boxes=P.oils.filter(o=>o.n!='Change over').map(o=>`<label style="display:inline-flex;gap:6px;align-items:center;margin:4px 14px 4px 0"><input type="checkbox" class="ba_cb" data-o="${esc(o.n)}" style="width:auto"${BA.sel[o.n]?' checked':''}><span>${esc(o.n)}</span></label>`).join('');
 let out='';if(BA.res&&BA.res.prod==BA.prod){const R=BA.res,items=R.names.map((n,i)=>({n,pct:R.w[i]*100})).filter(o=>o.pct>=.05).sort((a,b)=>b.pct-a.pct),st=specTable(R.m,spec(BA.prod));
  out=`<h3 style="margin-top:14px">Suggested blend</h3>${amtTable(items,BA.mt)}<div class="sub">Predicted to be in spec at <b>${st.ok} of ${st.tot}</b> temperatures.</div>${st.html}<div class="sub">Pure-oil SFC is learned from your saved correction records, so this is a starting point. Check the first lab SFC and use the SFC Correction Advisor if needed.</div>`}
 return`<div class="sub" style="margin:6px 0">Tick the oils you want to use:</div><div>${boxes}</div><div class="row" style="margin:10px 0"><button class="go" data-bago="1">Calculate blend</button></div>${out}`}
function prevBody(P){const L=(S.logs||[]).filter(l=>prodMatch(l.prod,BA.prod)).sort((a,b)=>String(b.upd||b.at).localeCompare(String(a.upd||a.at))).slice(0,8);
 if(!L.length)return'<div class="sub">No saved log for this product yet. Save an ISM log first, or use the Custom Blend tab.</div>';
 let rec=L.find(l=>l.id==BA.pick)||L[0];BA.pick=rec.id;
 const sel=`<label class="sub">Previous batch<br><select id="ba_pick">${L.map(l=>`<option value="${esc(l.id)}"${l.id==rec.id?' selected':''}>${esc(l.batch)} · ${fx(+l.mt,2)} MT</option>`).join('')}</select></label>`,items=comp(rec);
 let out;if(!items)out='<div class="sub" style="margin-top:10px">That log is a Regular Blend (saved as a formula), so it cannot be scaled here yet. Pick a Custom Blend log.</div>';
 else{const pr=predict(items,P),st=pr?specTable(pr,spec(BA.prod)):null,cor=(S.hlogs||[]).filter(h=>h.link==rec.id).map(h=>Object.entries(h.oils||{}).map(([n,kg])=>esc(n)+' '+kg+' kg').join(' + ')).filter(Boolean);
  out=`<h3 style="margin-top:14px">Same blend for ${fx(BA.mt,2)} MT</h3>${amtTable(items,BA.mt)}${cor.length?`<div class="sub">Last time this batch needed a correction of: <b>${cor.join('; ')}</b>.</div>`:'<div class="sub">No correction was saved for that batch.</div>'}${st?`<div class="sub">Model prediction for this blend: in spec at <b>${st.ok} of ${st.tot}</b> temperatures.</div>${st.html}`:''}`}
 return`<div class="row" style="margin:8px 0">${sel}</div>${out}`}
function baMain(){const A=$('#app');if(!A)return;if(typeof SFC=='undefined'){A.innerHTML='<div class="card"><h3>Blend Advisor</h3><div class="sub">The SFC specification table did not load, so the Blend Advisor cannot run. Refresh with Ctrl+F5.</div></div>';return}const P=prof();if(!BA.prod)BA.prod=SFC.p[0].c;
 A.innerHTML=`<div class="card" id="ba"><h3>Blend Advisor</h3><div class="sub">Advises a new blend that targets the SFC specification of the product. Take the result to the ISM Sounding Calculator.</div><div class="row" style="gap:8px;margin:10px 0">${[['c','Custom Blend'],['p','Previous Blend']].map(x=>`<button data-bat="${x[0]}" style="${BA.t==x[0]?ON:''}">${x[1]}</button>`).join('')}</div><div class="row" style="gap:14px;align-items:flex-end;flex-wrap:wrap"><label class="sub">Product<br><select id="ba_p">${SFC.p.map(p=>`<option value="${esc(p.c)}"${p.c==BA.prod?' selected':''}>${esc(p.c)} · ${esc(p.type||'')}</option>`).join('')}</select></label><label class="sub">Target amount (MT)<br><input id="ba_mt" type="number" step="0.5" min="0" value="${BA.mt}" style="width:110px"></label></div>${BA.t=='c'?customBody(P):prevBody(P)}</div>`}
window.baMain=baMain;
document.addEventListener('click',e=>{const t=e.target.closest?e.target.closest('#ba [data-bat],#ba [data-bago]'):null;if(!t)return;
 if(t.dataset.bat){BA.t=t.dataset.bat;baMain();return}
 const P=prof(),names=P?P.oils.map(o=>o.n).filter(n=>BA.sel[n]):[];if(names.length<2){try{toast('Tick at least 2 oils.')}catch(er){}return}
 const idx=names.map(n=>P.oils.findIndex(o=>o.n==n)),r=solve(idx.map(i=>P.oils[i].p),spec(BA.prod),P.k||.256);
 BA.res={prod:BA.prod,names,w:r.w,m:mixv(r.w,idx.map(i=>P.oils[i].p),P.k||.256)};baMain()});
document.addEventListener('change',e=>{const t=e.target;if(!t.closest||!t.closest('#ba'))return;
 if(t.classList.contains('ba_cb')){BA.sel[t.dataset.o]=t.checked;return}
 if(t.id=='ba_p'){BA.prod=t.value;BA.res=null;BA.pick='';baMain()}else if(t.id=='ba_mt'){BA.mt=Math.max(0,+t.value||0);baMain()}else if(t.id=='ba_pick'){BA.pick=t.value;baMain()}});
})();
