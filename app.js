'use strict';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const M=['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
const lat=s=>String(s??'').replace(/[٠-٩]/g,d=>d.charCodeAt(0)-1632).replace(/[۰-۹]/g,d=>d.charCodeAt(0)-1776);
const num=s=>{const n=parseFloat(lat(s).replace(/٫/g,'.').replace(/[^\d.-]/g,''));return isFinite(n)?n:0};
const fm=n=>(Math.round(n*100)/100).toLocaleString('en-US');
const norm=s=>lat(s).toLowerCase().replace(/[\u064b-\u0652\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ة/g,'ه').replace(/ى/g,'ي').replace(/\s+/g,' ').trim();
const sk=s=>norm(s).replace(/^(مذخر|شركه|مكتب)\s+(ادويه\s+)?/,'')||norm(s);
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const okd=d=>/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(d||'');
const dd=d=>okd(d)?d.split('-').reverse().join('/'):'—',ml=k=>M[+k.slice(5,7)-1]+' '+k.slice(0,4);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const sum=(a,f)=>a.reduce((t,x)=>t+f(x),0);
let sb,me=null,cursor=0,dl,assets,ready=false,loadErr='',demo=null,real={invoices:[],payments:[],returns:[]},Q=[],I=[],P=[],RT=[],SUP=new Map();
let fm_='',yr='',lim=200,acc=null,sel=new Set(),af='',at='',ao=true,stmt='';
let tt;const toast=t=>{$('toast').textContent=t;$('toast').hidden=false;clearTimeout(tt);tt=setTimeout(()=>$('toast').hidden=true,4500)};
const cur=()=>demo||real;

/* ---- store ---- */
const adm=()=>!!demo||me?.role==='admin';
const EM={conflict:'غيّرها موظف ثاني قبلك. تحدثت البيانات، راجعها وحاول مرة ثانية.',overpaid:'المبلغ صار أكثر من الباقي على القائمة. يمكن موظف ثاني سجل دفعة.',admin_only:'هاي العملية للمدير فقط',not_allowed:'حسابك متوقف. راجع المدير.',has_payments:'عليها دفعة مسجلة. احذف الدفعة أول.',bad_data:'البيانات ناقصة أو غلط'};
const err=e=>EM[e?.message]||'ما انحفظ، تأكد من الاتصال وحاول مرة ثانية';
async function rpc(f,a){const{data,error}=await sb.rpc(f,a);if(error)throw error;return data}
const strip=d=>{const b=JSON.parse(JSON.stringify(d));delete b.id;for(const k in b)if(k[0]==='_')delete b[k];return b};
async function put(c,id,d){
  if(demo){demo[c]=[...demo[c].filter(x=>x.id!==id),{...d,id}];return draw()}
  if(!ready)throw{};const b=strip(d);let r;
  try{r=await rpc('invoices_put',{p_kind:c,p_id:id,p_data:b,p_rev:d._rev??null})}catch(e){if(e.message==='conflict'||e.message==='overpaid')await pull().catch(()=>{});throw e}
  if(c==='invoices')b.serial=r.serial;const o=real[c].find(x=>x.id===id);
  real[c]=[...real[c].filter(x=>x.id!==id),{...b,id,_rev:r.rev,_by:o?._by||me.name,_ed:me.name,_at:new Date().toISOString()}];draw();return r}
async function del(c,id){if(demo){demo[c]=demo[c].filter(x=>x.id!==id);return draw()}await rpc('invoices_del',{p_kind:c,p_id:id});real[c]=real[c].filter(x=>x.id!==id);draw()}
let pulling=null;
const pull=()=>pulling??=(async()=>{let n=0;for(;;){const a=await rpc('invoices_pull',{p_since:cursor});
  for(const x of a){cursor=x.rev;const l=real[x.kind],o=l.find(y=>y.id===x.id);if(o&&o._rev>=x.rev)continue;n++;const i=l.indexOf(o);if(i>=0)l.splice(i,1);if(!x.deleted)l.push({...x.data,id:x.id,_rev:x.rev,_by:x.by,_ed:x.ed,_at:x.at})}
  if(a.length<500)break}const f=!ready||loadErr;ready=true;loadErr='';if((n||f)&&!demo)live()})().finally(()=>pulling=null);
async function tick(){if(!me||document.hidden)return;try{await pull()}catch(e){if(e.message==='not_allowed')return out('حسابك متوقف. راجع المدير.');loadErr=ready?'ماكو اتصال. البيانات الظاهرة ممكن تكون قديمة.':'ما وصلت البيانات. تأكد من الاتصال.';msg()}}
function derive(){
  const paid={};P=cur().payments.map(p=>({...p,alloc:p.alloc||{}}));
  for(const p of P)for(const k in p.alloc)paid[k]=(paid[k]||0)+num(p.alloc[k]);
  RT=(cur().returns||[]).map(x=>{const pay=P.find(p=>p.ret===x.id);return{...x,items:Array.isArray(x.items)?x.items:[],amount:num(x.amount),_pay:pay,_w:!pay&&!x.how}}).sort((a,b)=>a.date<b.date?1:-1);
  I=cur().invoices.map(v=>{const total=num(v.total),pd=Math.min(paid[v.id]||0,total),rest=total-pd;return{...v,total,date:okd(v.date)?v.date:'',supplier:String(v.supplier||''),items:Array.isArray(v.items)?v.items:[],files:Array.isArray(v.files)?v.files:[],_p:pd,_r:rest,_k:sk(v.supplier),_s:rest<=0?'paid':pd>0?'part':'no',_l:rest>0&&okd(v.due)&&v.due<today()}});
  SUP=new Map();for(const v of [...I].sort((a,b)=>a.date<b.date?-1:1)){const s=SUP.get(v._k)||{k:v._k,n:0,t:0,p:0,r:0,old:''};s.name=v.supplier;s.n++;s.t+=v.total;s.p+=v._p;s.r+=v._r;if(v._r>0&&!s.old)s.old=v.date;SUP.set(v._k,s)}
}
const ST={paid:'مسددة',part:'مسددة جزئياً',no:'غير مسددة'};
const stat=v=>`<span class="st ${v._s}">${ST[v._s]}</span>${v._l?' <span class="warn">فات موعدها</span>':''}`;
const figs=(a,extra)=>`<div class="figs"><div><strong>${fm(sum(a,v=>v.total))}</strong><span>مجموع المشتريات (د.ع)</span></div><div><strong>${fm(sum(a,v=>v._p))}</strong><span>المسدد</span></div><div class="hot"><strong>${fm(sum(a,v=>v._r))}</strong><span>الباقي</span></div><div><strong>${extra?extra[0]:a.length}</strong><span>${extra?extra[1]:'عدد القوائم'}</span></div></div>`;
const opts=(a,v)=>a.map(([k,t])=>`<option value="${esc(k)}"${k===v?' selected':''}>${esc(t)}</option>`).join('');
const years=()=>[...new Set([today().slice(0,4),...I.map(v=>v.date.slice(0,4)).filter(Boolean)])].sort().reverse();
const supo=()=>[...SUP.values()].sort((a,b)=>a.name.localeCompare(b.name,'ar')).map(s=>[s.k,s.name]);

/* ---- invoices ---- */
function filt(){
  const q=norm($('q').value),s=$('fs').value,t=$('ft').value,o=$('fo').value;
  return I.filter(v=>(!yr||v.date.startsWith(yr))&&(!fm_||v.date.startsWith(fm_))&&(!s||v._k===s)&&(!t||(t==='open'?v._r>0:t==='paid'?v._r<=0:t==='late'?v._l:!v.checked))&&(!q||norm([v.supplier,v.no,v.serial,v.note,...v.items.map(i=>i.name)].join(' ')).includes(q)))
  .sort((a,b)=>o==='amt'?b.total-a.total:o==='rest'?b._r-a._r:o==='ser'?a.serial-b.serial:o==='serD'?b.serial-a.serial:(o==='old'?1:-1)*(a.date<b.date?-1:a.date>b.date?1:a.serial-b.serial))}
function invTable(a,pick){
  const g=pick?'':$('fg').value,cut=pick?a:a.slice(0,lim);let gs=[['',cut,a]];
  if(g){const m=new Map(),all=new Map(),kf=v=>g==='m'?v.date.slice(0,7):v._k;for(const v of a){const k=kf(v);all.set(k,[...(all.get(k)||[]),v])}for(const v of cut){const k=kf(v);if(!m.has(k))m.set(k,[]);m.get(k).push(v)}gs=[...m].map(([k,x])=>[g==='m'?(k?ml(k):'بدون تاريخ'):SUP.get(k).name,x,all.get(k)])}
  return `<table class="stack"><thead><tr>${pick?'<th>تحديد</th>':''}<th>التسلسل</th><th>المذخر ورقم القائمة</th><th>التاريخ</th><th>المبلغ</th><th>الباقي</th><th>الحالة</th><th>مدققة</th></tr></thead>${gs.map(([t,x,f])=>`<tbody>${t?`<tr class="g"><td colspan="7">${esc(t)}<span>${f.length} قائمة</span><span class="adm">المجموع ${fm(sum(f,v=>v.total))}</span><span class="adm">الباقي ${fm(sum(f,v=>v._r))}</span></td></tr>`:''}${x.map(v=>`<tr>${pick?`<td class="full"><input type="checkbox" data-sel="${esc(v.id)}" aria-label="تحديد القائمة ${esc(v.serial)}"${sel.has(v.id)?' checked':''}${v._r<=0?' disabled':''}></td>`:''}<td data-l="تسلسل">${esc(v.serial)}</td><td class="full"><button class="lk" data-open="${esc(v.id)}">${esc(v.supplier)}</button> <small>${v.no?'رقم '+esc(v.no):'بدون رقم'}</small></td><td data-l="التاريخ">${dd(v.date)}</td><td data-l="المبلغ">${fm(v.total)}</td><td data-l="الباقي">${fm(v._r)}</td><td>${stat(v)}</td><td data-l="مدققة"><input type="checkbox" data-chk="${esc(v.id)}" aria-label="مدققة ${esc(v.serial)}"${v.checked?' checked':''}></td></tr>`).join('')}</tbody>`).join('')}</table>${cut.length<a.length?`<p style="margin-top:12px"><button data-more>عرض المزيد (${a.length-cut.length})</button></p>`:''}`}
function drawInv(){
  const none=!I.length;$('zero').hidden=!none||!!Q.length||!ready&&!demo&&!loadErr;$('inv').hidden=none;if(none)return;
  const ys=years();if(!yr||!ys.includes(yr)&&yr!==' ')yr=I.some(v=>v.date.startsWith(ys[0]))?ys[0]:ys[1]||ys[0];
  $('year').innerHTML=opts(ys.map(y=>[y,y]),yr);$('ytxt').textContent=yr;
  const s=$('fs').value;$('fs').innerHTML=opts([['','كل المذاخر'],...supo()],s);
  const mm=M.map((n,i)=>{const k=yr+'-'+String(i+1).padStart(2,'0'),a=I.filter(v=>v.date.startsWith(k));return{n,k,c:a.length,t:sum(a,v=>v.total),r:sum(a,v=>v._r)}}),mx=Math.max(1,...mm.map(x=>x.t));
  $('mon').innerHTML=mm.map(x=>`<button data-m="${x.k}" class="${fm_===x.k?'on':''}" aria-pressed="${fm_===x.k}" ${adm()?`title="${fm(x.t)} د.ع"`:''}><i class="adm"><u style="height:${x.r/mx*90}%"></u><b style="height:${(x.t-x.r)/mx*90}%"></b></i><span>${x.n}<br><small>${x.c} قائمة</small></span></button>`).join('');
  const a=filt();$('list').innerHTML=(adm()?figs(a):'')+(a.length?invTable(a):'<p>ماكو قوائم بهذا الفرز. غيّر الشهر أو الحالة.</p>')}

/* ---- price comparison ---- */
const eff=i=>{const q=num(i.qty),b=num(i.bonus);return q>0&&b>0?num(i.price)*q/(q+b):num(i.price)};
function compare(f){const m=new Map();for(const v of[...I].sort((a,b)=>a.date<b.date?-1:1))for(const i of v.items){const k=norm(i.name);if(!k||num(i.price)<=0||f&&!f(i.name))continue;const o=m.get(k)||{n:i.name,s:new Map()};o.s.set(v._k,{v,i,e:eff(i)});m.set(k,o)}
  return[...m.values()].map(o=>({n:o.n,l:[...o.s.values()].sort((a,b)=>a.e-b.e)})).filter(o=>o.l.length>1)}
const cmpHtml=o=>`<table class="stack"><thead><tr><th>المذخر</th><th>آخر سعر</th><th>البونص</th><th>السعر بعد البونص</th><th>آخر شراء</th><th>القائمة</th></tr></thead><tbody>${o.l.map((x,n)=>`<tr${x.e===o.l[0].e?' class="best"':''}><td class="full"><b>${esc(SUP.get(x.v._k).name)}</b>${x.e===o.l[0].e?' <span class="st paid">الأرخص</span>':` <small>أغلى بـ ${fm(x.e-o.l[0].e)}</small>`}</td><td data-l="آخر سعر">${fm(num(x.i.price))}</td><td data-l="البونص">${num(x.i.bonus)?`${fm(num(x.i.bonus))} على ${fm(num(x.i.qty))}`:'—'}</td><td data-l="بعد البونص"><b>${fm(x.e)}</b></td><td data-l="آخر شراء">${dd(x.v.date)}</td><td data-l="القائمة"><button class="lk" data-open="${esc(x.v.id)}">${esc(x.v.no||'تسلسل '+x.v.serial)}</button></td></tr>`).join('')}</tbody></table>`;

/* ---- item search ---- */
const hit=(n,w)=>{const t=norm(n),c=t.replace(/[\s\-_.]/g,'');return w.every(x=>t.includes(x)||c.includes(x.replace(/[\-_.]/g,'')||x))};
const words=()=>norm($('iq').value).split(' ').filter(Boolean);
const gapHtml=()=>{const g=compare().map(o=>({...o,a:o.l[0],b:o.l.at(-1)})).filter(o=>o.b.e>o.a.e).sort((x,y)=>y.b.e/y.a.e-x.b.e/x.a.e).slice(0,15);return g.length?`<h3 style="margin-top:28px">أكبر فروق الأسعار بين المذاخر</h3><p><small>حسب آخر سعر من كل مذخر بعد حساب البونص</small></p><table class="stack"><thead><tr><th>المادة</th><th>الأرخص</th><th>الأغلى</th><th>الفرق</th></tr></thead><tbody>${g.map(o=>`<tr><td class="full"><button class="lk" data-item="${esc(o.n)}">${esc(o.n)}</button></td><td class="full">${esc(o.a.v.supplier)} <b>${fm(o.a.e)}</b></td><td class="full">${esc(o.b.v.supplier)} <b>${fm(o.b.e)}</b></td><td data-l="الفرق">${fm(o.b.e-o.a.e)} (${Math.round((o.b.e/o.a.e-1)*100)}%)</td></tr>`).join('')}</tbody></table>`:''};
function drawItems(){
  const s=$('is').value;$('is').innerHTML=opts([['','كل المذاخر'],...supo()],s);const w=words(),o=$('io').value,el=$('ires');
  const all=I.filter(v=>!s||v._k===s).flatMap(v=>v.items.map(i=>({v,i})));
  if(!w.length){const m=new Map();for(const{v,i}of all){const k=norm(i.name);if(!k)continue;const x=m.get(k)||{n:i.name,c:new Set()};x.c.add(v.id);m.set(k,x)}const l=[...m.values()].sort((a,b)=>b.c.size-a.c.size).slice(0,30);
    el.innerHTML=l.length?`<h3>المواد الأكثر تكراراً</h3><div class="row" style="margin-top:10px">${l.map(x=>`<button data-item="${esc(x.n)}">${esc(x.n)} <small>${x.c.size} قائمة</small></button>`).join('')}</div>${gapHtml()}`:'<p>ماكو مواد مسجلة بعد. تظهر هنا بعد ما تحفظ قوائم بيها مواد.</p>';return}
  const pr=x=>num(x.i.price)||Infinity,ex=x=>/^\d{4}-\d{2}/.test(x.i.exp||'')?x.i.exp:'9999';
  const a=all.filter(x=>hit(x.i.name,w)).sort((x,y)=>(o==='low'?(pr(x)<pr(y)?-1:pr(x)>pr(y)?1:0):o==='exp'?(ex(x)<ex(y)?-1:ex(x)>ex(y)?1:0):0)||(x.v.date<y.v.date?1:x.v.date>y.v.date?-1:y.v.serial-x.v.serial));
  if(!a.length){el.innerHTML='<p>ما لكيت هاي المادة. جرّب جزء من الاسم، أو اكتبه مثل ما مطبوع بالقائمة (عربي أو إنكليزي).</p>';return}
  const cs=compare(n=>hit(n,w));
  el.innerHTML=(cs.length?`<h3>مقارنة الأسعار بين المذاخر</h3>${cs.slice(0,8).map(o=>`<p style="margin-top:14px"><b>${esc(o.n)}</b></p>${cmpHtml(o)}`).join('')}${cs.length>8?'<p><small>ظاهرة أول 8 مواد. اكتب الاسم أدق.</small></p>':''}<h3 style="margin-top:28px">القوائم اللي بيها المادة</h3>`:'')+`<p style="margin-bottom:8px"><b>${new Set(a.map(x=>x.v.id)).size}</b> قائمة بيها هاي المادة، ومجموع الكمية <b>${fm(sum(a,x=>num(x.i.qty)))}</b></p><table class="stack"><thead><tr><th>المادة</th><th>رقم القائمة</th><th>التسلسل</th><th>المذخر</th><th>التاريخ</th><th>الكمية</th><th>السعر</th><th>النفاذ</th></tr></thead><tbody>${a.slice(0,300).map(({v,i})=>`<tr><td class="full"><b>${esc(i.name)}</b></td><td data-l="رقم القائمة"><button class="lk" data-open="${esc(v.id)}">${esc(v.no||'بدون رقم')}</button></td><td data-l="تسلسل">${esc(v.serial)}</td><td class="full">${esc(v.supplier)}</td><td data-l="التاريخ">${dd(v.date)}</td><td data-l="الكمية">${fm(num(i.qty))}${num(i.bonus)?` <small>+${fm(num(i.bonus))} بونص</small>`:''}</td><td data-l="السعر">${num(i.price)?fm(num(i.price)):'—'}</td><td data-l="النفاذ"><bdi>${esc(i.exp||'—')}</bdi></td></tr>`).join('')}</tbody></table>${a.length>300?'<p><small>ظاهرة أول 300 نتيجة. اكتب الاسم أدق.</small></p>':''}`}

/* ---- payments ---- */
const accList=()=>I.filter(v=>v._k===acc&&(!af||v.date.slice(0,7)>=af)&&(!at||v.date.slice(0,7)<=at)&&(!ao||v._r>0)).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.serial-b.serial);
const selI=()=>I.filter(v=>sel.has(v.id)&&v._k===acc&&v._r>0).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.serial-b.serial);
function drawPay(){
  const el=$('v-payments');if(acc&&!SUP.has(acc))acc=null;
  if(!acc){const a=[...SUP.values()].sort((x,y)=>y.r-x.r);
    el.innerHTML=`<h2>حسابات المذاخر</h2>${adm()?figs(I,[a.filter(s=>s.r>0).length,'مذاخر عليها باقي']):''}${a.length?`<table class="stack"><thead><tr><th>المذخر</th><th>القوائم</th><th>المشتريات</th><th>المسدد</th><th>الباقي</th><th>مرتجع منتظر</th><th>أقدم قائمة باقية</th></tr></thead><tbody>${a.map(s=>`<tr><td class="full"><button class="lk" data-acc="${esc(s.k)}">${esc(s.name)}</button></td><td data-l="القوائم">${s.n}</td><td data-l="المشتريات">${fm(s.t)}</td><td data-l="المسدد">${fm(s.p)}</td><td data-l="الباقي"><b>${fm(s.r)}</b></td><td data-l="مرتجع منتظر">${RT.some(x=>x._w&&x.k===s.k)?fm(sum(RT.filter(x=>x._w&&x.k===s.k),x=>x.amount)):'—'}</td><td data-l="أقدم باقية">${s.old?dd(s.old):'—'}</td></tr>`).join('')}</tbody></table>`:'<p>ماكو مذاخر بعد. تظهر هنا بعد ما تحفظ أول قائمة.</p>'}`;return}
  const s=SUP.get(acc),a=accList(),c=I.filter(v=>v._k===acc),ms=[...new Set(c.map(v=>v.date.slice(0,7)).filter(Boolean))].sort(),ps=P.filter(p=>p.k===acc).sort((x,y)=>x.date<y.date?1:-1),x=selI(),un=a.filter(v=>!v.checked).length;
  el.innerHTML=`<div class="row sp"><div><button class="lk" data-back>كل المذاخر</button><h2>${esc(s.name)}</h2></div><div class="row"><button data-ren class="adm">تغيير الاسم أو دمج</button><button data-xacc>تصدير كشف Excel</button></div></div>${figs(c)}
  <div class="row"><label>من شهر<select id="af">${opts([['','البداية'],...ms.map(m=>[m,ml(m)])],af)}</select></label><label>إلى شهر<select id="at">${opts([['','النهاية'],...ms.map(m=>[m,ml(m)])],at)}</select></label><label class="ck"><input type="checkbox" id="ao"${ao?' checked':''}>الباقية فقط</label><button data-all>تحديد كل الظاهر</button></div>
  <div class="note" style="margin-top:14px"><label>الباقي حسب كشف المذخر<input id="stmt" inputmode="numeric" value="${esc(stmt)}" placeholder="اكتب المبلغ للمطابقة"></label><p id="diff"></p><p>${un?`${un} من القوائم الظاهرة بعدها ما مدققة`:'كل القوائم الظاهرة مدققة'}</p></div>
  ${a.length?invTable(a,true):'<p>ماكو قوائم باقية بهاي الفترة.</p>'}
  ${retHtml()}
  <h3 style="margin-top:28px">سجل الدفعات</h3>${ps.length?`<table class="stack"><thead><tr><th>التاريخ</th><th>النوع</th><th>المبلغ</th><th>على القوائم</th><th>ملاحظة</th><th></th></tr></thead><tbody>${ps.map(p=>`<tr><td data-l="التاريخ">${dd(p.date)}</td><td>${p.kind==='disc'?'خصم أو مرتجع':'دفعة'}</td><td data-l="المبلغ">${fm(num(p.amount))}</td><td data-l="تسلسل" class="full">${esc(Object.keys(p.alloc).map(k=>I.find(v=>v.id===k)?.serial).filter(Boolean).join('، '))}</td><td class="full">${esc(p.note)}</td><td class="full"><span class="row">${ids(p.files).length?`<button data-rec="${esc(p.id)}">عرض الوصل</button>`:p.ret?'':`<button data-att="${esc(p.id)}">إرفاق وصل</button>`}<button class="dan adm" data-dpay="${esc(p.id)}">حذف</button></span></td></tr>`).join('')}</tbody></table>`:'<p><small>ماكو دفعات مسجلة لهذا المذخر.</small></p>'}
  <div class="bar"${x.length?'':' hidden'}><span>محدد ${x.length} قائمة، الباقي عليها <b>${fm(sum(x,v=>v._r))}</b> د.ع</span><span class="row"><button data-mark>تأشيرها مدققة</button><button data-pay>تسديد المحدد</button></span></div>`;diff()}
function diff(){const e=$('diff');if(!e)return;const l=accList().filter(v=>v._r>0),r=sum(l,v=>v._r),n=num(stmt);e.textContent=!stmt.trim()?`الباقي عندك: ${fm(r)}`:n===r?`مطابق: ${fm(r)}`:n>r?`كشف المذخر أكثر من عندك بـ ${fm(n-r)}. يمكن ناقصتك قائمة أو دفعة ما مسجلة عدهم.`:`عندك أكثر من كشف المذخر بـ ${fm(r-n)}. يمكن دفعة ما مسجلة.`}
function payDlg(){
  const x=selI(),t=sum(x,v=>v._r),d=$('dpay');if(!x.length)return;
  d.innerHTML=`<div class="dh"><h2>تسديد ${x.length} قائمة</h2><button data-x>إغلاق</button></div><form class="db"><label>المبلغ (د.ع)<input id="pa" inputmode="numeric" value="${fm(t)}"></label><div class="f2"><label>التاريخ<input id="pd" type="date" value="${today()}"></label><label>النوع<select id="pk"><option value="pay">دفعة</option><option value="disc">خصم أو مرتجع</option></select></label></div><label>ملاحظة أو رقم الوصل<input id="pn"></label><label>صورة الوصل (اختياري)<input type="file" id="pf" accept="image/*,.pdf" multiple></label><p id="pp"></p><button class="pri" id="ps">حفظ</button></form>`;
  const al=()=>{let m=num($('pa').value);const o={};for(const v of x){const y=Math.min(m,v._r);if(y>0){o[v.id]=y;m-=y}}return[o,m]};
  const show=()=>{const[o,m]=al(),n=num($('pa').value),k=Object.keys(o),f=k.filter(i=>o[i]>=x.find(v=>v.id===i)._r).length;$('pp').textContent=n<=0?'اكتب مبلغ أكبر من صفر.':m>0?`المبلغ أكثر من الباقي على المحدد بـ ${fm(m)}.`:`يتوزع من الأقدم: ${f} قائمة تتسدد كاملة${k.length>f?' وقائمة جزئياً':''}، ويبقى ${fm(t-n)}.`;$('ps').disabled=n<=0||m>0};
  $('pa').oninput=show;show();
  let up=null;$('pf').onchange=()=>up=null;const pid=uid();
  d.querySelector('form').onsubmit=async e=>{e.preventDefault();if(!okd($('pd').value))return toast('اختار التاريخ');$('ps').disabled=true;
    try{up??=await upl([...$('pf').files]);await put('payments',pid,{files:up,k:acc,supplier:SUP.get(acc).name,amount:num($('pa').value),date:$('pd').value,kind:$('pk').value,note:$('pn').value.trim(),alloc:al()[0],createdAt:Date.now()});const nf=demo&&$('pf').files.length;sel.clear();d.close();draw();toast(nf?'انحفظ التسديد. صور الوصل ما تنحفظ بالمثال.':'انحفظ التسديد')}catch(e){$('ps').disabled=false;toast(er(e))}};
  d.showModal()}
function renDlg(){
  const s=SUP.get(acc),d=$('dpay');d.innerHTML=`<div class="dh"><h2>تغيير اسم المذخر</h2><button data-x>إغلاق</button></div><form class="db"><label>الاسم<input id="rn" list="rl" value="${esc(s.name)}"></label><datalist id="rl">${supo().map(x=>`<option value="${esc(x[1])}">`).join('')}</datalist><p id="rp"></p><button class="pri">حفظ</button></form>`;
  const show=()=>{const k=sk($('rn').value);$('rp').textContent=k!==acc&&SUP.has(k)?`راح تندمج قوائم «${s.name}» ويا «${SUP.get(k).name}»، وما ترجع تنفصل تلقائياً.`:`يتغير الاسم بـ ${s.n} قائمة.`};$('rn').oninput=show;show();
  d.querySelector('form').onsubmit=async e=>{e.preventDefault();const n=$('rn').value.trim(),k=sk(n),o=acc;if(!n)return;const b=d.querySelector('.pri');b.disabled=true;
    try{for(const p of P.filter(p=>p.k===o))await put('payments',p.id,{...p,k,supplier:n});for(const x of RT.filter(x=>x.k===o))await put('returns',x.id,{...x,k,supplier:n});for(const v of I.filter(v=>v._k===o))await put('invoices',v.id,{...v,supplier:n});acc=k;d.close();draw();toast('تغير الاسم')}catch(e){b.disabled=false;toast('ما كمل التغيير. احفظ مرة ثانية حتى يكمل الباقي.')}};d.showModal()}

/* ---- stats ---- */
let sY=null;
function drawStats(){
  const ys=years();if(sY===null)sY=yr&&ys.includes(yr)?yr:ys[0];const m=$('sm').value,k=$('ss').value;
  $('sy').innerHTML=opts([['','كل السنين'],...ys.map(y=>[y,y])],sY);$('sm').innerHTML=opts([['','كل الأشهر'],...M.map((n,i)=>[String(i+1).padStart(2,'0'),n])],m);$('ss').innerHTML=opts([['','كل المذاخر'],...supo()],k);
  $('stt').textContent=k&&SUP.has(k)?'إحصائيات '+SUP.get(k).name:'الإحصائيات العامة';
  const y0=I.filter(v=>(!sY||v.date.startsWith(sY))&&(!k||v._k===k)),a=y0.filter(v=>!m||v.date.slice(5,7)===m);
  if(!a.length){$('sbody').innerHTML='<p style="margin-top:20px">ماكو قوائم بهذا الاختيار.</p>';return}
  const grp=(x,f)=>{const o=new Map();for(const v of x){const g=f(v);if(!o.has(g))o.set(g,[]);o.get(g).push(v)}return o};
  const bars=l=>{const mx=Math.max(1,...l.map(x=>x[1]));return`<div class="bars">${l.map(([n,t,r])=>`<div><span>${esc(n)}</span><i><b style="width:${(t-r)/mx*100}%"></b><u style="width:${r/mx*100}%"></u></i><span>${fm(t)}</span></div>`).join('')}</div>`};
  const T=x=>sum(x,v=>v.total),R=x=>sum(x,v=>v._r);
  const mo=[...grp(y0,v=>v.date.slice(0,7))].filter(x=>x[0]).sort((a,b)=>a[0]<b[0]?-1:1),su=[...grp(a,v=>v._k)].map(([g,x])=>[SUP.get(g).name,T(x),R(x),x.length]).sort((a,b)=>b[1]-a[1]);
  const it=new Map();for(const v of [...a].sort((p,q)=>p.date<q.date?-1:1))for(const i of v.items){const n=norm(i.name);if(!n)continue;const o=it.get(n)||{n:i.name,q:0,t:0,h:[]};o.q+=num(i.qty);o.t+=num(i.qty)*num(i.price);if(num(i.price)>0)o.h.push([num(i.price),v.supplier,v.date]);it.set(n,o)}
  const top=[...it.values()].sort((a,b)=>b.t-a.t).slice(0,10),up=[...it.values()].filter(o=>o.h.length>1&&o.h.at(-1)[0]>o.h.at(-2)[0]).map(o=>({n:o.n,a:o.h.at(-2),b:o.h.at(-1)})).sort((x,y)=>y.b[0]/y.a[0]-x.b[0]/x.a[0]).slice(0,10);
  const pv=grp(y0,v=>v._k),late=a.filter(v=>v._l);
  $('sbody').innerHTML=figs(a)+`<p>معدل القائمة ${fm(Math.round(T(a)/a.length))} د.ع، والمسدد ${Math.round((T(a)-R(a))/(T(a)||1)*100)}% من المشتريات${late.length?`، و<span class="warn">${late.length} قائمة فات موعدها بمبلغ ${fm(R(late))}</span>`:''}.</p>
  <div class="two"><div><h3>المشتريات حسب الشهر</h3>${bars(mo.map(([g,x])=>[ml(g),T(x),R(x)]))}</div><div><h3>المشتريات حسب المذخر</h3>${bars(su.slice(0,12))}${su.length>12?`<p><small>وباقي ${su.length-12} مذخر بالجدول جوه</small></p>`:''}</div></div><p class="key"><b style="background:var(--blue)"></b>مسدد &nbsp; <b style="background:var(--red)"></b>باقي</p>
  <h3 style="margin-top:32px">كل مذخر بكل شهر</h3><div class="scroll"><table><thead><tr><th>المذخر</th>${mo.map(x=>`<th>${ml(x[0])}</th>`).join('')}<th>المجموع</th></tr></thead><tbody>${[...pv].sort((a,b)=>T(b[1])-T(a[1])).map(([g,x])=>`<tr><td>${esc(SUP.get(g).name)}</td>${mo.map(([q])=>{const z=T(x.filter(v=>v.date.startsWith(q)));return`<td>${z?fm(z):'—'}</td>`}).join('')}<td><b>${fm(T(x))}</b></td></tr>`).join('')}</tbody></table></div>
  <div class="two"><div><h3>أكثر المواد شراءً بالمبلغ</h3>${top.length?`<table><thead><tr><th>المادة</th><th>الكمية</th><th>المبلغ</th></tr></thead><tbody>${top.map(o=>`<tr><td>${esc(o.n)}</td><td>${fm(o.q)}</td><td>${fm(o.t)}</td></tr>`).join('')}</tbody></table>`:'<p><small>ماكو مواد مسجلة بالقوائم.</small></p>'}</div><div><h3>مواد ارتفع سعرها بآخر شراء</h3>${up.length?`<table><thead><tr><th>المادة</th><th>السابق</th><th>الأخير</th></tr></thead><tbody>${up.map(o=>`<tr><td>${esc(o.n)}</td><td>${fm(o.a[0])}<br><small>${esc(o.a[1])}</small></td><td><b class="warn">${fm(o.b[0])}</b><br><small>${esc(o.b[1])}</small></td></tr>`).join('')}</tbody></table>`:'<p><small>ماكو ارتفاع بالأسعار بهذا الاختيار.</small></p>'}</div></div>`}

/* ---- reading files ---- */
const js=u=>js[u]??=new Promise((ok,no)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>{delete js[u];no({t:'ما انفتحت مكتبة القراءة، تأكد من النت'})};document.head.append(s)});
const XL=()=>js('vendor/xlsx.full.min.js');
const jpg=c=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no({t:'ما كدرت أجهز الصورة'}),'image/jpeg',.82));
async function shrink(f){let b;try{b=await createImageBitmap(f)}catch{throw{t:'صيغة الصورة ما تنفتح. جرّب JPG أو PNG.'}}const r=Math.min(1,1800/Math.max(b.width,b.height)),c=document.createElement('canvas');c.width=b.width*r;c.height=b.height*r;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(b,0,0,c.width,c.height);return jpg(c)}
async function pdf(f){await js('vendor/pdf.min.js');pdfjsLib.GlobalWorkerOptions.workerSrc='vendor/pdf.worker.min.js';const d=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false}).promise,o=[];
  for(let i=1;i<=d.numPages;i++){const p=await d.getPage(i),v0=p.getViewport({scale:1}),v=p.getViewport({scale:1800/Math.max(v0.width,v0.height)}),c=document.createElement('canvas');c.width=v.width;c.height=v.height;await p.render({canvasContext:c.getContext('2d'),viewport:v}).promise;o.push(await jpg(c))}return o}
// القراءة التلقائية: إذا المفتاح ما مضاف بالسيرفر، ترجع للإدخال اليدوي
let auto=true;
const RE={daily_limit:'وصلتوا الحد اليومي للقراءة. دخّلها يدوي أو كمّل باچر.',bad_key:'مفتاح القراءة غلط أو موقوف. خبّر المدير، ودخّلها يدوي.',no_credit:'رصيد القراءة خلص. خبّر المدير، ودخّلها يدوي.',busy:'خدمة القراءة مزدحمة. جرّب بعد شوية.',timeout:'القراءة طولت وانقطعت. قسّم الصفحات أو دخّلها يدوي.',too_long:'القائمة طويلة. ارفع كل صفحة وحدها.',too_big:'الصور كبيرة. قسّم الصفحات.',bad_images:'الملف بيه أكثر من 10 صفحات. قسّمه أو دخّله يدوي.',not_allowed:'ما عندك صلاحية. سجل دخولك من جديد.'};
const b64=b=>new Promise((ok,no)=>{const f=new FileReader();f.onload=()=>ok(f.result.split(',')[1]);f.onerror=()=>no({t:'ما انفتحت الصورة'});f.readAsDataURL(b)});
async function scan(j){const{data:{session}}=await sb.auth.getSession(),images=await Promise.all(j.pics.map(b64));let r,x;
  try{r=await fetch(CONFIG.url+'/functions/v1/invoices-read',{method:'POST',headers:{apikey:CONFIG.key,'Content-Type':'application/json',Authorization:'Bearer '+session?.access_token},body:JSON.stringify({images,suppliers:supo().map(s=>s[1]).slice(0,150)})});x=await r.json()}catch{throw{t:'انقطع الاتصال أثناء القراءة. جرّب مرة ثانية.'}}
  if(x?.error==='not_configured'){auto=false;return null}if(!r.ok)throw{t:RE[x?.error]||'ما كدرت أقراها. جرّب مرة ثانية أو دخّلها يدوي.'};if(!x.invoices?.length)throw{t:'ما لكيت قائمة بهاي الصورة.'};return x.invoices}
async function read(j){
  j.s='run';drawQ();
  try{const o=[];for(const f of j.src)o.push(...(/\.pdf$/i.test(f.name)||f.type==='application/pdf'?await pdf(f):[await shrink(f)]));j.pics=o;const a=auto&&!demo?await scan(j):null;
    if(!a){j.v=clean({});j.s='ok'}
    else{const at=Q.indexOf(j);if(at>=0)Q.splice(at,1,...a.map((v,i)=>({id:uid(),name:j.name+(a.length>1?` (${i+1})`:''),pics:o,s:'ok',ai:1,v:clean(v),w:Array.isArray(v.unsure)&&v.unsure.length?['راجع: '+v.unsure.slice(0,8).join('، ')]:[]})))}}
  catch(e){j.s='err';j.e=e?.t||'ما انفتح الملف. جرّب ملف ثاني.'}
  drawQ();drawInv()}
const clean=v=>({supplier:String(v.supplier||'').trim(),no:lat(v.no||'').trim(),date:okd(v.date)?v.date:'',due:okd(v.due)?v.due:'',total:num(v.total),items:(Array.isArray(v.items)?v.items:[]).slice(0,400).map(i=>({name:String(i?.name||''),qty:num(i?.qty),bonus:num(i?.bonus),price:num(i?.price),exp:String(i?.exp||'')}))});
let run=0;async function pump(){while(run<2){const j=Q.find(x=>x.s==='wait');if(!j)return;run++;read(j).finally(()=>{run--;pump()})}}
function add(fs){fs=[...fs];if(!fs.length)return;if(!demo&&!ready)return toast('انتظر لحد ما تحمّل البيانات');const one=$('one').checked&&fs.length>1;for(const g of one?[fs]:fs.map(f=>[f]))Q.push({id:uid(),name:one?`${g.length} صفحات`:g[0].name,src:g,s:'wait'});$('dup').close();location.hash='#invoices';drawQ();drawInv();pump()}
function drawQ(){$('queue').innerHTML=Q.length?`<div style="display:grid;gap:8px;margin-bottom:24px"><h3>بانتظار المراجعة والحفظ (${Q.length})</h3><p><small>احفظها قبل ما تسد الصفحة، لأن بعدها ما محفوظة.</small></p>${Q.map(j=>`<div class="df"><span><b>${esc(j.v?.supplier||j.name)}</b> <small>${j.s==='ok'?j.ai?`${dd(j.v.date)}، ${fm(j.v.total)} د.ع`:'جاهزة للإدخال':j.s==='err'?`<span class="warn">${esc(j.e)}</span>`:j.s==='run'?auto&&!demo?'جاري القراءة، ممكن تاخذ دقيقة…':'جاري التجهيز…':'بالانتظار'}</small></span>${j.s==='ok'?`<button class="pri" data-rev="${j.id}">${j.ai?'مراجعة وحفظ':'إدخال وحفظ'}</button>`:j.s==='err'?`<button data-retry="${j.id}">إعادة المحاولة</button><button data-rev="${j.id}">إدخال يدوي</button>`:''}${j.s!=='run'?`<button class="dan" data-qx="${j.id}">إلغاء</button>`:''}</div>`).join('')}</div>`:''}

async function sign(d){const l=[...d.querySelectorAll('img[data-f]')];if(!l.length||demo)return;const no=i=>{const p=document.createElement('p');p.textContent='الصورة ما متوفرة';i.replaceWith(p)};
  const{data}=await sb.storage.from('invoices').createSignedUrls(l.map(i=>i.dataset.f),3600);l.forEach((i,n)=>{const u=data?.[n]?.signedUrl;if(!u)return no(i);i.onerror=()=>no(i);i.src=u})}
async function pics(fs){const o=[];for(const f of fs)o.push(...(/\.pdf$/i.test(f.name)||f.type==='application/pdf'?await pdf(f):[await shrink(f)]));return o}
async function upl(fs){if(demo||!fs.length)return[];if(!assets)throw{t:'حفظ الصور ما متاح هنا. احفظ بدون الوصل.'};const o=[];for(const b of await pics(fs))o.push((await assets.upload(b,{type:'image/jpeg'})).id);return o}
const er=e=>e?.t||err(e);
const ids=f=>(Array.isArray(f)?f:[]).filter(x=>/^[\w-]+$/.test(x));
function viewer(t,f){const d=$('dpay');d.innerHTML=`<div class="dh"><h2>${esc(t)}</h2><button data-x>إغلاق</button></div><div class="pics" style="max-height:none">${ids(f).map(i=>`<img data-f="${i}" alt="صورة الوصل">`).join('')}</div>`;sign(d);d.showModal()}

/* ---- returns ---- */
const lastP=(n)=>{const a=I.filter(v=>v._k===acc).sort((a,b)=>a.date<b.date?1:-1);for(const v of a)for(const i of v.items)if(norm(i.name)===norm(n)&&num(i.price)>0)return num(i.price);return 0};
function retDlg(){
  const d=$('dpay'),s=SUP.get(acc),nm=[...new Map(I.filter(v=>v._k===acc).flatMap(v=>v.items.map(i=>[norm(i.name),i.name]))).values()];
  const rw='<div class="it rt"><input data-i="name" list="rnl" placeholder="اسم المادة" aria-label="اسم المادة"><input data-i="qty" inputmode="decimal" placeholder="كمية" aria-label="الكمية"><input data-i="price" inputmode="decimal" placeholder="السعر" aria-label="السعر"><button type="button" class="dan" data-ix aria-label="حذف المادة">×</button></div>';
  d.innerHTML=`<div class="dh"><h2>مرتجع إلى ${esc(s.name)}</h2><button data-x>إغلاق</button></div><form class="db"><datalist id="rnl">${nm.map(n=>`<option value="${esc(n)}">`).join('')}</datalist><div><div id="rts">${rw}</div><button type="button" id="ra">إضافة مادة</button></div><div class="f2"><label>مبلغ المرتجع (د.ع)<input id="rm" inputmode="numeric"></label><label>التاريخ<input id="rd" type="date" value="${today()}"></label></div><label>السبب أو ملاحظة<input id="ro" placeholder="مثلاً: قريبة النفاذ"></label><p><small>المرتجع يبقى بانتظار الخصم، وما ينقص من الباقي إلا لما تأشر إن المذخر خصمه.</small></p><button class="pri">حفظ المرتجع</button></form>`;
  const f=d.querySelector('form');let man=false;const items=()=>[...$('rts').children].map(r=>{const g=k=>r.querySelector(`[data-i=${k}]`).value.trim();return{name:g('name'),qty:num(g('qty')),price:num(g('price'))}}).filter(i=>i.name);
  const tot=()=>{if(!man)$('rm').value=fm(sum(items(),i=>i.qty*i.price))};
  f.oninput=e=>{if(e.target.id==='rm')man=!!e.target.value.trim();if(e.target.dataset.i==='name'){const q=e.target.parentNode.querySelector('[data-i=price]'),x=lastP(e.target.value);if(x&&(!q.value||q.dataset.a)){q.value=x;q.dataset.a=1}}else if(e.target.dataset.i==='price')delete e.target.dataset.a;tot()};
  f.onclick=e=>{if(e.target.matches('[data-ix]')){e.target.parentNode.remove();tot()}};$('ra').onclick=()=>{$('rts').insertAdjacentHTML('beforeend',rw);$('rts').lastChild.firstChild.focus()};
  const id=uid();f.onsubmit=async e=>{e.preventDefault();const a=num($('rm').value),b=f.querySelector('.pri');if(a<=0)return toast('اكتب المواد أو مبلغ المرتجع');if(!okd($('rd').value))return toast('اختار التاريخ');b.disabled=true;
    try{await put('returns',id,{k:acc,supplier:s.name,date:$('rd').value,items:items(),amount:a,note:$('ro').value.trim(),how:'',createdAt:Date.now()});d.close();draw();toast('انحفظ المرتجع')}catch(e){b.disabled=false;toast(er(e))}};d.showModal()}
function dedDlg(x){
  const open=I.filter(v=>v._k===x.k&&v._r>0).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:a.serial-b.serial),left=sum(open,v=>v._r),d=$('dpay');
  d.innerHTML=`<div class="dh"><h2>شنو صار بالمرتجع؟</h2><button data-x>إغلاق</button></div><form class="db"><label>الطريقة<select id="xk"><option value="disc">المذخر خصمه من الحساب</option><option value="cash">رجّع المبلغ نقد</option><option value="swap">بدّل المواد</option></select></label><label id="xl">المبلغ المخصوم (د.ع)<input id="xa" inputmode="numeric" value="${fm(x.amount)}"></label><label>التاريخ<input id="xd" type="date" value="${today()}"></label><p id="xp"></p><button class="pri">حفظ</button></form>`;
  const f=d.querySelector('form'),b=f.querySelector('.pri');const show=()=>{const c=$('xk').value==='disc',a=num($('xa').value);$('xl').hidden=!c;let t='';if(c)t=a<=0?'اكتب المبلغ.':a>left?`الباقي على هذا المذخر ${fm(left)} فقط. خلي المرتجع بالانتظار لحد القائمة الجاية، أو اكتب مبلغ أقل.`:(a!==x.amount?`المرتجع ${fm(x.amount)} والمخصوم ${fm(a)}، الفرق ${fm(Math.abs(x.amount-a))}. `:'')+'ينخصم من أقدم القوائم الباقية.';else t='ما يتغير الباقي على القوائم.';$('xp').textContent=t;b.disabled=c&&(a<=0||a>left)};f.oninput=show;show();
  f.onsubmit=async e=>{e.preventDefault();if(!okd($('xd').value))return toast('اختار التاريخ');b.disabled=true;const h=$('xk').value;
    try{if(h==='disc'){let m=num($('xa').value);const al={},a=m;for(const v of open){const y=Math.min(m,v._r);if(y>0){al[v.id]=y;m-=y}}await put('payments','r'+x.id,{k:x.k,supplier:x.supplier,amount:a,date:$('xd').value,kind:'disc',note:'مرتجع '+dd(x.date),alloc:al,ret:x.id,createdAt:Date.now()})}else await put('returns',x.id,{...x,how:h,doneAt:$('xd').value});d.close();draw();toast('تحدّث المرتجع')}catch(e){b.disabled=false;toast(er(e))}};d.showModal()}
const rst=x=>x._pay?`<span class="st paid">انخصم ${fm(num(x._pay.amount))}</span>`:x.how?`<span class="st paid">${x.how==='cash'?'رجع نقد':'تبدلت المواد'}</span>`:'<span class="st no">بانتظار الخصم</span>';
const retHtml=()=>{const l=RT.filter(x=>x.k===acc),w=l.filter(x=>x._w);return`<div class="row sp" style="margin-top:28px"><h3>المرتجعات</h3><button data-ret>تسجيل مرتجع</button></div>${w.length?`<p class="warn">بانتظار الخصم: ${w.length} بمبلغ ${fm(sum(w,x=>x.amount))} د.ع</p>`:''}${l.length?`<table class="stack"><thead><tr><th>التاريخ</th><th>المواد</th><th>المبلغ</th><th>ملاحظة</th><th>الحالة</th><th></th></tr></thead><tbody>${l.map(x=>`<tr><td data-l="التاريخ">${dd(x.date)}</td><td class="full">${esc(x.items.map(i=>i.name+(i.qty?' × '+fm(num(i.qty)):'')).join('، ')||'—')}</td><td data-l="المبلغ">${fm(x.amount)}</td><td class="full">${esc(x.note)}</td><td>${rst(x)}</td><td class="full"><span class="row">${x._w?`<button data-ded="${esc(x.id)}">تم الخصم؟</button><button class="dan adm" data-dret="${esc(x.id)}">حذف</button>`:x.how?`<button data-undo="${esc(x.id)}">إرجاع للانتظار</button>`:''}</span></td></tr>`).join('')}</tbody></table>`:'<p><small>ماكو مرتجعات مسجلة لهذا المذخر.</small></p>'}`};

/* ---- editor ---- */
let urls=[];
const itr=(i={})=>`<div class="it"><input data-i="name" value="${esc(i.name)}" placeholder="اسم المادة" aria-label="اسم المادة"><input data-i="qty" inputmode="decimal" value="${esc(i.qty||'')}" placeholder="كمية" aria-label="الكمية"><input data-i="bonus" inputmode="decimal" value="${esc(i.bonus||'')}" placeholder="بونص" aria-label="البونص"><input data-i="price" inputmode="decimal" value="${esc(i.price||'')}" placeholder="السعر" aria-label="السعر"><input data-i="exp" value="${esc(i.exp)}" placeholder="النفاذ" aria-label="النفاذ"><button type="button" class="dan" data-ix aria-label="حذف المادة">×</button></div>`;
function edit(v,j){
  const d=$('ded'),old=v?.id?v:null;v=v||{supplier:'',no:'',date:'',due:'',total:0,items:[],files:[]};
  urls.forEach(URL.revokeObjectURL);urls=j?.pics?.length?j.pics.map(b=>URL.createObjectURL(b)):[];
  const src=urls.length?urls:ids(v.files).map(f=>'f:'+f),nx=old?.serial??Math.max(0,...I.map(x=>num(x.serial)))+1;
  d.innerHTML=`<div class="dh"><h2>${old?'قائمة تسلسل '+esc(old.serial):'مراجعة القائمة'}</h2><button data-x>إغلاق</button></div><div class="ed${src.length?'':' np'}">${src.length?`<div class="pics">${src.map(s=>s.startsWith('f:')?`<img data-f="${s.slice(2)}" alt="صورة القائمة">`:`<img src="${esc(s)}" alt="صورة القائمة">`).join('')}</div>`:''}<form class="db">${j?.w?.length?`<p class="warn">${esc(j.w.join('. '))}</p>`:''}
  <label>المذخر<input id="es" list="el" value="${esc(v.supplier)}" autocomplete="off"></label><datalist id="el">${supo().map(x=>`<option value="${esc(x[1])}">`).join('')}</datalist>
  <div class="f2"><label>رقم القائمة<input id="en" value="${esc(v.no)}"></label><label>التسلسل<input id="ei" inputmode="numeric" value="${esc(nx)}"></label><label>تاريخ القائمة<input id="ed" type="date" value="${esc(v.date)}"></label><label>موعد التسديد (اختياري)<input id="eu" type="date" value="${esc(v.due)}"></label></div>
  <label>مبلغ القائمة (د.ع)<input id="et" inputmode="numeric" value="${v.total?fm(v.total):''}"></label><label>ملاحظة<input id="eo" value="${esc(v.note)}"></label>${old?._by?`<p><small>أضافها ${esc(old._by)}، وآخر تعديل ${esc(old._ed||old._by)} بتاريخ ${esc(new Date(old._at).toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'}))}</small></p>`:''}<p id="ew" class="warn"></p>
  <details${v.items.length?' open':''}><summary style="cursor:pointer;min-height:44px;font-weight:600">المواد (<span id="ec"></span>)</summary><div class="it ih"><span>المادة</span><span>الكمية</span><span>البونص</span><span>السعر</span><span>النفاذ</span><span></span></div><div id="its">${v.items.map(itr).join('')}</div><button type="button" id="ia">إضافة مادة</button></details>
  <div class="row sp"><button class="pri" id="sv">${old?'حفظ التعديل':Q.filter(x=>x.s==='ok'&&x!==j).length?'حفظ والانتقال للتالية':'حفظ القائمة'}</button>${old?'<button type="button" class="dan adm" id="dx">حذف القائمة</button>':''}</div></form></div>`;
  sign(d);
  const items=()=>[...$('its').children].map(r=>{const g=k=>r.querySelector(`[data-i=${k}]`).value.trim();return{name:g('name'),qty:num(g('qty')),bonus:num(g('bonus')),price:num(g('price')),exp:lat(g('exp'))}}).filter(i=>i.name);
  const chk=()=>{const w=[],k=sk($('es').value),n=norm($('en').value),t=num($('et').value),it=items(),s=sum(it,i=>i.qty*i.price);$('ec').textContent=it.length;
    const du=n&&I.find(x=>x.id!==old?.id&&x._k===k&&norm(x.no)===n);if(du)w.push(`هاي القائمة محفوظة قبل بالتسلسل ${du.serial}.`);
    if(I.some(x=>x.id!==old?.id&&num(x.serial)===num($('ei').value)))w.push('التسلسل مستخدم لقائمة ثانية.');
    if(t&&s&&Math.abs(s-t)>Math.max(1,t*.001))w.push(`مجموع المواد ${fm(s)} والفرق عن المبلغ ${fm(Math.abs(s-t))}. ممكن خصم أو رقم غلط.`);
    if($('ed').value>today())w.push('التاريخ بالمستقبل، تأكد منه.');if(old&&t<old._p)w.push(`المبلغ أقل من المسدد عليها (${fm(old._p)}).`);$('ew').textContent=w.join(' ')};
  const f=d.querySelector('form');f.oninput=chk;$('ia').onclick=()=>{$('its').insertAdjacentHTML('beforeend',itr());$('its').lastChild.firstChild.focus()};
  f.onclick=e=>{if(e.target.matches('[data-ix]')){e.target.parentNode.remove();chk()}};d.querySelector('.pics')?.addEventListener('click',e=>e.target.matches('img')&&e.target.classList.toggle('z'));chk();
  if(old)$('dx').onclick=async e=>{if(P.some(p=>p.alloc[old.id]))return toast('عليها دفعة مسجلة. احذف الدفعة أول من الجرد والتسديد.');if(!e.target.dataset.y){e.target.dataset.y=1;e.target.textContent='اضغط مرة ثانية لتأكيد الحذف';return}
    try{if(SUP.get(old._k).n===1&&RT.some(x=>x.k===old._k))return toast('هاي آخر قائمة لهذا المذخر وعليه مرتجعات. احذف المرتجعات أول.');await del('invoices',old.id);if(!demo&&assets)for(const i of old.files)if(!I.some(x=>x.id!==old.id&&x.files.includes(i)))assets.delete(i).catch(()=>{});d.close();toast('انحذفت القائمة')}catch(e){toast(err(e))}};
  f.onsubmit=async e=>{e.preventDefault();const s=$('es').value.trim(),t=num($('et').value),dt=$('ed').value;
    if(!s)return toast('اكتب اسم المذخر'),$('es').focus();if(!okd(dt))return toast('اختار تاريخ القائمة'),$('ed').focus();if(t<=0)return toast('اكتب مبلغ القائمة'),$('et').focus();
    if(old&&sk(s)!==old._k&&P.some(p=>p.alloc[old.id]))return toast('عليها دفعة. احذف الدفعة أول حتى تغير المذخر.');
    if(old&&sk(s)!==old._k&&SUP.get(old._k).n===1&&RT.some(x=>x.k===old._k))return toast('على هذا المذخر مرتجعات. غيّر اسمه من صفحة حسابه حتى تنتقل وياه.');
    const b=$('sv');b.disabled=true;b.textContent='جاري الحفظ…';
    try{let fl=old?.files||[],lost=false;if(j?.pics?.length&&!demo){if(assets){if(!j.pics.ids){const ids=[];for(const p of j.pics)ids.push((await assets.upload(p,{type:'image/jpeg'})).id);j.pics.ids=ids}fl=j.pics.ids}else lost=true}
      const id=old?.id||j?.id||uid(),sr=await put('invoices',id,{...(old||{checked:false,createdAt:Date.now()}),serial:num($('ei').value)||nx,no:lat($('en').value).trim(),supplier:s,date:dt,due:$('eu').value,total:t,note:$('eo').value.trim(),items:items(),files:fl});
      Q=Q.filter(x=>x!==j);d.close();yr=dt.slice(0,4);if(fm_&&!dt.startsWith(fm_))fm_='';draw();drawQ();toast(lost?'انحفظت القائمة بدون صورتها':'انحفظت القائمة'+(sr?.serial?' بالتسلسل '+sr.serial:''));const n=j&&Q.find(x=>x.s==='ok');if(n)edit(n.v,n)
    }catch(e){b.disabled=false;b.textContent='حفظ';toast(e?.t||err(e))}};
  d.showModal();if(old&&view()==='items'&&words().length){const h=[...$('its').children].filter(r=>hit(r.querySelector('[data-i=name]').value,words()));h.forEach(r=>r.classList.add('hit'));h[0]?.scrollIntoView({block:'center'})}}

/* ---- export ---- */
async function xls(name,sheets){try{await XL();const w=XLSX.utils.book_new();w.Workbook={Views:[{RTL:true}]};for(const[n,r]of sheets){const s=XLSX.utils.json_to_sheet(r);s['!cols']=Object.keys(r[0]||{}).map(k=>({wch:Math.max(12,k.length+4)}));XLSX.utils.book_append_sheet(w,s,n)}
  if(!dl)throw{};await dl.save({filename:name+'.xlsx',data:new Blob([XLSX.write(w,{type:'array',bookType:'xlsx'})])});toast('تصدر الملف');return true}catch(e){if(e?.code!=='declined')toast('التصدير ما متاح هنا. جرّبه من المتصفح.')}}
const ir=v=>({'التسلسل':v.serial,'المذخر':v.supplier,'رقم القائمة':v.no||'','التاريخ':v.date,'المبلغ':v.total,'المسدد':v._p,'الباقي':v._r,'الحالة':ST[v._s],'مدققة':v.checked?'نعم':'لا','ملاحظة':v.note||''});

/* ---- backup ---- */
const itr2=(v,i)=>({'التسلسل':v.serial,'المذخر':v.supplier,'التاريخ':v.date,'المادة':i.name,'الكمية':i.qty,'البونص':i.bonus,'السعر':i.price,'النفاذ':i.exp});
const COL=['invoices','payments','returns'];
function bk(){let t=0;try{t=+localStorage.getItem('bk')||0}catch{}const d=Math.floor((Date.now()-t)/864e5);$('bk').textContent=(t?`آخر نسخة من هذا الجهاز: ${d<1?'اليوم':'قبل '+d+' يوم'}.`:'ما نزلت نسخة من هذا الجهاز بعد.')+' الملف بيه القوائم والمواد والدفعات والمرتجعات، بدون الصور.';$('bx').disabled=$('br').disabled=!!demo||!ready}
async function backup(){
  try{await pull()}catch{return toast('ماكو اتصال. حاول مرة ثانية.')}
  if(!I.length)return toast('ماكو قوائم بعد');const raw=[];for(const c of COL)for(const x of real[c]){const j=JSON.stringify(strip(x));for(let i=0,n=0;i<j.length;i+=30000,n++)raw.push({c,id:x.id,n,j:j.slice(i,i+30000)})}
  const ok=await xls('نسخة احتياطية '+today(),[['القوائم',I.map(ir)],['المواد',I.flatMap(v=>v.items.map(i=>itr2(v,i)))],['الدفعات',P.map(p=>({'التاريخ':p.date,'المذخر':p.supplier,'النوع':p.kind==='disc'?'خصم أو مرتجع':'دفعة','المبلغ':num(p.amount),'على القوائم':Object.keys(p.alloc).map(k=>I.find(v=>v.id===k)?.serial).filter(Boolean).join('، '),'ملاحظة':p.note||''}))],['المرتجعات',RT.map(x=>({'التاريخ':x.date,'المذخر':x.supplier,'المواد':x.items.map(i=>i.name+' × '+i.qty).join('، ').slice(0,30000),'المبلغ':x.amount,'الحالة':x._w?'بانتظار الخصم':'منتهي','ملاحظة':x.note||''}))],['للاسترجاع',raw]]);
  if(ok){try{localStorage.setItem('bk',Date.now())}catch{}bk()}}
async function restore(f){
  let a;try{await XL();const w=XLSX.read(await f.arrayBuffer());if(!w.Sheets['للاسترجاع'])throw 0;const r=XLSX.utils.sheet_to_json(w.Sheets['للاسترجاع']),m=new Map();for(const x of r.sort((p,q)=>p.n-q.n)){const k=x.c+'/'+x.id;m.set(k,(m.get(k)||'')+x.j)}
    a=[...m].map(([k,j])=>{const[c,id]=k.split('/');if(!COL.includes(c)||!/^[\w-]+$/.test(id))throw 0;return[c,id,JSON.parse(j)]})}catch{return toast('هذا الملف مو نسخة احتياطية من البرنامج')}
  const n=a.filter(([c,id])=>!real[c].some(x=>x.id===id)),d=$('dpay'),ct=c=>n.filter(x=>x[0]===c).length;if(!n.length)return toast('كل بيانات النسخة موجودة أصلاً');
  d.innerHTML=`<div class="dh"><h2>استرجاع النسخة</h2><button data-x>إغلاق</button></div><div class="db"><p>الصور ما ترجع. راح ترجع البيانات الناقصة فقط: ${ct('invoices')} قائمة، ${ct('payments')} دفعة، ${ct('returns')} مرتجع. الموجود حالياً ما يتغير.</p><p id="rs"></p><button class="pri" id="rg">استرجاع</button></div>`;
  $('rg').onclick=async()=>{$('rg').disabled=true;let i=0;try{for(const[c,id,x]of n){if(!real[c].some(y=>y.id===id))await put(c,id,strip(x));$('rs').textContent=`${++i} من ${n.length}`}d.close();toast('رجعت البيانات')}catch(e){$('rg').disabled=false;toast(err(e)+' اضغط مرة ثانية حتى يكمل الباقي.')}};d.showModal()}

/* ---- demo ---- */
function mkDemo(){
  const S=['مذخر الرافدين','مذخر دجلة','مذخر النخيل','مذخر بابل'],T=[['Paracetamol 500mg',750],['Amoxicillin 500mg',2250],['Vitamin C 1000mg',3500],['Omeprazole 20mg',1750],['Sunscreen SPF50',14000],['Vitamin D3 5000',6500]],n=new Date(),iv=[],py=[];let c=0;
  for(let m=5;m>=0;m--)S.forEach((s,i)=>{const d=new Date(n.getFullYear(),n.getMonth()-m,m?4+i*6:1);const items=[0,1,2].map(q=>{const t=T[(i+q+m)%6];return{name:t[0],qty:20+((i*7+q*13+m*5)%5)*10,bonus:q?0:2,price:t[1]+(m<2&&q===1?250:0)+i*Math.round(t[1]/1000)*50,exp:(n.getFullYear()+2)+'-06'}});const id='d'+ ++c,date=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),total=sum(items,x=>x.qty*x.price);
    iv.push({id,serial:c,no:String(4100+c*37),supplier:s,date,due:'',total,items,files:[],checked:m>1});if(m>2||(m===2&&i<2))py.push({id:'p'+c,k:sk(s),supplier:s,amount:m===2?total/2:total,date,kind:'pay',note:'',alloc:{[id]:m===2?total/2:total}})});
  const k0=iv[2];return{invoices:iv,payments:py,returns:[{id:'r1',k:sk(k0.supplier),supplier:k0.supplier,date:iv.at(-1).date,items:[{name:k0.items[0].name,qty:10,price:k0.items[0].price}],amount:10*k0.items[0].price,note:'قريبة النفاذ',how:''}]}}

/* ---- wiring ---- */
const V=['invoices','items','payments','stats','staff'];
const view=()=>{const h=location.hash.slice(1);return V.includes(h)&&(adm()||h!=='stats'&&h!=='staff')?h:'invoices'};
function msg(){$('msg').innerHTML=demo?'<div class="note"><span>هاي بيانات مثال للتجربة، وما ينحفظ منها شي.</span><button data-undemo>خروج من المثال</button></div>':loadErr?`<div class="note"><span>${esc(loadErr)}</span></div>`:!ready?'<p style="margin-bottom:16px">جاري تحميل القوائم…</p>':''}
function draw(){document.body.classList.toggle('staff',!adm());derive();msg();bk();const v=view();V.forEach(x=>$('v-'+x).hidden=x!==v);document.querySelectorAll('nav a').forEach(a=>a.classList.toggle('on',a.hash==='#'+v));({invoices:drawInv,items:drawItems,payments:drawPay,stats:drawStats,staff:()=>{}})[v]()}
const live=()=>{if(document.activeElement?.id==='stmt'){derive();diff()}else draw()};
for(const i of['q','fs','ft','fo','fg'])$(i).addEventListener('input',()=>{lim=200;drawInv()});
for(const i of['iq','is','io'])$(i).addEventListener('input',drawItems);
$('year').onchange=e=>{yr=e.target.value;fm_='';drawInv()};$('sy').onchange=e=>{sY=e.target.value;drawStats()};$('sm').onchange=$('ss').onchange=drawStats;
$('up').onclick=$('zup').onclick=()=>$('dup').showModal();$('pick').onclick=()=>$('file').click();$('file').onchange=e=>{add(e.target.files);e.target.value=''};
$('man').onclick=$('zman').onclick=()=>edit();$('zdemo').onclick=()=>{demo=mkDemo();yr='';draw()};
$('xinv').onclick=()=>{const a=filt();xls('قوائم '+(fm_?ml(fm_):yr),[['القوائم',a.map(ir)],['المواد',a.flatMap(v=>v.items.map(i=>itr2(v,i)))]])};
$('bx').onclick=backup;$('br').onclick=()=>$('bf').click();$('bf').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)restore(f)};
addEventListener('hashchange',()=>{if(!me)return;draw();if(view()==='staff')drawStaff()});
addEventListener('dragover',e=>{e.preventDefault();document.body.classList.add('drag')});addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('drag')});
addEventListener('drop',e=>{e.preventDefault();document.body.classList.remove('drag');if(me)add(e.dataTransfer.files)});
document.addEventListener('input',e=>{if(e.target.id==='stmt'){stmt=e.target.value;diff()}});
document.addEventListener('change',async e=>{const t=e.target,c=t.dataset;
  if(c.sel){t.checked?sel.add(c.sel):sel.delete(c.sel);drawPay()}else if(t.id==='af'||t.id==='at'||t.id==='ao'){if(t.id==='ao')ao=t.checked;else if(t.id==='af')af=t.value;else at=t.value;sel.clear();drawPay()}
  else if(c.chk){const v=I.find(x=>x.id===c.chk);t.disabled=true;try{await put('invoices',v.id,{...v,checked:t.checked})}catch(x){t.checked=!t.checked;toast(err(x))}t.disabled=false}});
document.addEventListener('click',async e=>{const b=e.target.closest('button');if(!b)return;const c=b.dataset;
  if('x'in c)b.closest('dialog').close();
  else if(c.m){fm_=fm_===c.m?'':c.m;lim=200;drawInv()}
  else if(c.item){$('iq').value=c.item;drawItems()}
  else if(c.open)edit(I.find(v=>v.id===c.open));
  else if('more'in c){lim+=300;drawInv()}
  else if(c.acc){acc=c.acc;sel.clear();af=at=stmt='';ao=SUP.get(acc).r>0;drawPay();scrollTo(0,0)}
  else if('back'in c){acc=null;sel.clear();drawPay()}
  else if('all'in c){accList().forEach(v=>v._r>0&&sel.add(v.id));drawPay()}
  else if('pay'in c)payDlg();else if('ren'in c)renDlg();
  else if('mark'in c){b.disabled=true;try{for(const v of selI())if(!v.checked)await put('invoices',v.id,{...v,checked:true});toast('تأشرت مدققة')}catch(x){toast(err(x))}b.disabled=false}
  else if('xacc'in c)xls('كشف '+SUP.get(acc).name,[['القوائم',I.filter(v=>v._k===acc).sort((a,b)=>a.date<b.date?-1:1).map(ir)],['الدفعات',P.filter(p=>p.k===acc).map(p=>({'التاريخ':p.date,'النوع':p.kind==='disc'?'خصم أو مرتجع':'دفعة','المبلغ':num(p.amount),'ملاحظة':p.note||''}))]]);
  else if(c.dpay){if(!c.y){c.y=1;b.textContent='تأكيد الحذف';return}try{const o=P.find(p=>p.id===c.dpay);await del('payments',c.dpay);if(!demo&&assets)ids(o?.files).forEach(i=>assets.delete(i).catch(()=>{}));toast('انحذفت الدفعة ورجع مبلغها للباقي')}catch(x){toast(err(x))}}
  else if(c.rev){const j=Q.find(x=>x.id===c.rev);if(!demo&&!ready)return toast('انتظر لحد ما تحمّل البيانات');edit(j.v,j)}
  else if(c.retry){Q.find(x=>x.id===c.retry).s='wait';drawQ();pump()}
  else if(c.qx){Q=Q.filter(x=>x.id!==c.qx);drawQ();drawInv()}
  else if(c.rec)viewer('وصل التسديد',P.find(p=>p.id===c.rec).files);
  else if(c.att){if(demo)return toast('صور الوصل ما تنحفظ بالمثال');const f=document.createElement('input');f.type='file';f.accept='image/*,.pdf';f.multiple=true;f.onchange=async()=>{if(!f.files.length)return;b.disabled=true;b.textContent='جاري الرفع…';try{const n=await upl([...f.files]);await put('payments',c.att,{...P.find(p=>p.id===c.att),files:n});toast('انحفظ الوصل')}catch(x){toast(er(x));b.disabled=false;b.textContent='إرفاق وصل'}};f.click()}
  else if('ret'in c)retDlg();
  else if(c.ded)dedDlg(RT.find(x=>x.id===c.ded));
  else if(c.undo){try{await put('returns',c.undo,{...RT.find(x=>x.id===c.undo),how:''})}catch(x){toast(err(x))}}
  else if(c.dret){if(!c.y){c.y=1;b.textContent='تأكيد الحذف';return}try{await del('returns',c.dret);toast('انحذف المرتجع')}catch(x){toast(err(x))}}
  else if('undemo'in c){demo=null;Q=[];yr=fm_='';sY=null;acc=null;sel.clear();drawQ();draw()}});
/* ---- staff ---- */
const FE={bad_code:'رمز الإعداد غلط أو مستخدم',bad_username:'اسم المستخدم: 3 أحرف أو أكثر، حروف إنكليزية صغيرة وأرقام فقط',bad_name:'اكتب الاسم',bad_password:'كلمة السر قصيرة أو سهلة. اكتب 8 أحرف أو أكثر.',taken:'اسم المستخدم مستخدم، اختار غيره',admin_only:'هاي العملية للمدير فقط',not_found:'ما لكيت هذا الموظف'};
async function fn(b){const{data:{session}}=await sb.auth.getSession();let r,j;try{r=await fetch(CONFIG.url+'/functions/v1/invoices-staff',{method:'POST',headers:{apikey:CONFIG.key,'Content-Type':'application/json',...(session?{Authorization:'Bearer '+session.access_token}:{})},body:JSON.stringify(b)});j=await r.json()}catch{throw{t:'ماكو اتصال. حاول مرة ثانية.'}}if(!r.ok)throw{t:FE[j?.error]||'ما تمت العملية. حاول مرة ثانية.'};return j}
const KN={invoices:'قائمة',payments:'دفعة',returns:'مرتجع'},AN={add:'أضاف',edit:'عدّل',delete:'حذف',restore:'استرجع'};
async function drawStaff(){
  if(demo){$('sl').innerHTML='<p>اطلع من المثال حتى تدير الموظفين.</p>';return}
  try{const[l,g]=await Promise.all([rpc('invoices_staff_list'),rpc('invoices_log',{p_limit:100})]);
    $('sl').innerHTML=`<table class="stack"><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الصلاحية</th><th>الحالة</th><th></th></tr></thead><tbody>${l.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td data-l="المستخدم"><bdi>${esc(x.username)}</bdi></td><td>${x.role==='admin'?'مدير':'موظف'}</td><td><span class="st ${x.active?'paid':'no'}">${x.active?'فعال':'متوقف'}</span></td><td class="full"><span class="row"><button data-pw="${esc(x.id)}" data-n="${esc(x.name)}">تغيير كلمة السر</button>${x.role==='admin'?'':`<button data-act="${esc(x.id)}" data-v="${x.active?0:1}"${x.active?' class="dan"':''}>${x.active?'إيقاف الحساب':'تفعيل الحساب'}</button>`}</span></td></tr>`).join('')}</tbody></table>`;
    $('sg').innerHTML=g.length?`<table class="stack"><thead><tr><th>الوقت</th><th>منو</th><th>شنو سوى</th><th>المبلغ</th></tr></thead><tbody>${g.map(x=>`<tr><td>${esc(new Date(x.at).toLocaleString('en-GB',{dateStyle:'short',timeStyle:'short'}))}</td><td><b>${esc(x.who)}</b></td><td class="full">${esc(AN[x.action])} ${KN[x.kind]}${x.serial?' تسلسل '+esc(x.serial):''}، ${esc(x.supplier||'')}</td><td data-l="المبلغ">${fm(num(x.amount))}${x.was!=null&&num(x.was)!==num(x.amount)?` <small>جان ${fm(num(x.was))}</small>`:''}</td></tr>`).join('')}</tbody></table>`:'<p><small>ماكو حركات بعد.</small></p>'
  }catch(e){$('sl').innerHTML='<p>ما تحملت القائمة. تأكد من الاتصال وافتح القسم مرة ثانية.</p>'}}
$('sf').onsubmit=async e=>{e.preventDefault();const b=$('sf').querySelector('.pri');b.disabled=true;try{await fn({action:'add',name:$('sn').value,username:$('su').value,password:$('sp').value});$('sf').reset();toast('انضاف الموظف');drawStaff()}catch(x){toast(x.t||err(x))}b.disabled=false};
$('sl').onclick=async e=>{const b=e.target.closest('button');if(!b)return;
  if(b.dataset.act){b.disabled=true;try{await fn({action:'active',id:b.dataset.act,active:b.dataset.v==='1'});toast(b.dataset.v==='1'?'تفعل الحساب':'توقف الحساب')}catch(x){toast(x.t)}drawStaff()}
  else if(b.dataset.pw){const d=$('dpay');d.innerHTML=`<div class="dh"><h2>كلمة سر جديدة: ${esc(b.dataset.n)}</h2><button data-x>إغلاق</button></div><form class="db"><label>كلمة السر (8 أحرف أو أكثر)<input id="np" autocomplete="new-password" dir="ltr"></label><button class="pri">حفظ</button></form>`;d.querySelector('form').onsubmit=async e=>{e.preventDefault();try{await fn({action:'password',id:b.dataset.pw,password:$('np').value});d.close();toast('تغيرت كلمة السر')}catch(x){toast(x.t)}};d.showModal()}};

/* ---- session ---- */
const setup=()=>location.hash==='#setup';
function showLogin(m){$('app').hidden=true;$('login').hidden=false;const s=setup();$('lc').hidden=$('ln').hidden=!s;$('lt').textContent=s?'إعداد حساب المدير لأول مرة. الرمز ينستخدم مرة وحدة فقط.':'سجّل دخولك بالحساب اللي انطاك ياه المدير.';$('lb').textContent=s?'إنشاء حساب المدير':'دخول';$('le').textContent=m||''}
function out(m){me=null;ready=false;cursor=0;demo=null;Q=[];real={invoices:[],payments:[],returns:[]};document.querySelectorAll('dialog[open]').forEach(d=>d.close());for(const i of['queue','list','v-payments','ires','sbody','sl','sg'])$(i).innerHTML='';sb.auth.signOut({scope:'local'}).catch(()=>{});showLogin(m)}
async function enter(){
  const x=await rpc('invoices_me');if(!x)return out('هذا الحساب ما عنده صلاحية، أو متوقف. راجع المدير.');
  me=x;$('login').hidden=true;$('app').hidden=false;draw();if(view()==='staff')drawStaff();tick()}
$('lf').onsubmit=async e=>{e.preventDefault();const b=$('lb'),u=$('luser').value.trim().toLowerCase(),p=$('lpass').value;$('le').textContent='';if(!u||!p)return $('le').textContent='اكتب اسم المستخدم وكلمة السر';b.disabled=true;
  try{if(setup()){await fn({action:'setup',code:$('lcode').value.trim(),name:$('lname').value,username:u,password:p});history.replaceState(null,'','#invoices')}
    const{error}=await sb.auth.signInWithPassword({email:u+'@qawaem.example.com',password:p});if(error)throw{t:error.code==='invalid_credentials'||error.status===400?'اسم المستخدم أو كلمة السر غلط':error.status===429?'محاولات هواي. انتظر شوية.':'ما كدرت أدخل. تأكد من الاتصال.'};$('lpass').value='';await enter()
  }catch(x){$('le').textContent=x.t||'ما كدرت أدخل. تأكد من الاتصال.'}b.disabled=false};
$('lo').onclick=()=>out();
addEventListener('hashchange',()=>{if(!me)showLogin()});
sb=supabase.createClient(CONFIG.url,CONFIG.key,{auth:{storageKey:'qawaem-auth',detectSessionInUrl:false}});
assets={upload:async b=>{const id=crypto.randomUUID(),{error}=await sb.storage.from('invoices').upload(id,b,{contentType:'image/jpeg'});if(error)throw{t:'ما انرفعت الصورة. تأكد من الاتصال أو المساحة.'};return{id}},delete:async i=>{await sb.storage.from('invoices').remove([i])}};
dl={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}};
setInterval(tick,20000);addEventListener('focus',tick);document.addEventListener('visibilitychange',tick);
(async()=>{const{data}=await sb.auth.getSession();if(!data.session)return showLogin();try{await enter()}catch{showLogin('ماكو اتصال. تأكد من النت وافتح الصفحة مرة ثانية.')}})();
