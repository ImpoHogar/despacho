/* Despacho y Rutas · módulo «Recuperación de clientes» (solo Ventas y administración).
   Los datos los calcula el agente de Interakzion una vez al día; la gestión queda en el servidor con quién la hizo.
   Este archivo lo arma herramientas/armar_recuperacion.py (estilos.css + logica.js + shell.js). */
(function(){
"use strict";
const CSS="#recu{--rojo:#C9440C;--ambar:#B86E00;--gris:#5A6873;--bg:#EDF0F2;--card:#FFFFFF;--line:#D0D8DD;--tx:#15202A;--mut:#5A6873;--az:#1C6FB0;--verde:#2B8A3E;--fuego:#C9440C;--azul:#1C6FB0;--display:\"Barlow Condensed\",\"Arial Narrow\",Arial,sans-serif;--body:\"Barlow\",system-ui,-apple-system,\"Segoe UI\",sans-serif}\n#recu *{box-sizing:border-box}\n#recu{margin:0;font-family:var(--body);background:var(--bg);color:var(--tx);font-size:14.5px}\n#recu .rc-head{background:#15202A;color:#fff;padding:16px 22px}\n#recu .rc-head h1{margin:0;font-family:var(--display);font-size:26px;font-weight:700;text-transform:uppercase;letter-spacing:.04em}\n#recu .rc-head .sub{opacity:.72;font-size:12.5px;margin-top:2px}\n#recu .wrap{max-width:1220px;margin:0 auto;padding:18px 16px 60px}\n#recu .deptbar{display:flex;gap:8px;margin:14px 0}\n#recu .deptbar button{padding:8px 20px;border:1px solid var(--line);background:#fff;border-radius:9px;font-family:var(--display);text-transform:uppercase;letter-spacing:.03em;font-weight:600;cursor:pointer;font-size:16px}\n#recu .deptbar button.on{background:#15202A;color:#fff;border-color:#15202A}\n#recu .kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;margin:8px 0 16px}\n#recu .kpi{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px}\n#recu .kpi .n{font-family:\"JetBrains Mono\",monospace;font-size:23px;font-weight:700;line-height:1.1}\n#recu .kpi .l{color:var(--mut);font-size:12px;margin-top:4px}\n#recu .kpi.fuego{background:#fff7ed;border-color:#fed7aa}\n#recu .kpi.fuego .n{color:var(--fuego)}\n#recu .kpi.rojo .n{color:var(--rojo)}\n#recu .kpi.az .n{color:var(--az)}\n#recu .kpi.verde .n{color:var(--verde)}\n#recu .tabs{display:flex;gap:6px;border-bottom:2px solid var(--line);margin-bottom:12px;flex-wrap:wrap}\n#recu .tabs button{border:none;background:none;padding:10px 12px;font-family:var(--display);text-transform:uppercase;letter-spacing:.03em;font-weight:600;color:var(--mut);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-2px;font-size:15px}\n#recu .tabs button.on{color:var(--tx);border-bottom-color:var(--fuego)}\n#recu .ctrls{display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px}\n#recu .ctrls input,#recu .ctrls select{padding:8px 10px;border:1px solid var(--line);border-radius:8px;font-size:13.5px;background:#fff}\n#recu .ctrls input[type=search]{min-width:220px}\n#recu .sp{flex:1}\n#recu .btn{padding:8px 12px;border:1px solid var(--line);background:#fff;border-radius:8px;cursor:pointer;font-weight:600;font-size:13px}\n#recu table{width:100%;border-collapse:collapse;background:#fff;border:1px solid var(--line);border-radius:12px;overflow:hidden}\n#recu th,#recu td{padding:9px 11px;text-align:left;border-bottom:1px solid var(--line);white-space:nowrap}\n#recu th{background:#fafbfc;font-size:12px;color:#55596a;cursor:pointer;user-select:none}\n#recu td.num,#recu th.num{text-align:right}\n#recu tr.cli-row:hover td{background:#fbfcfe}\n#recu .cli{font-weight:600}\n#recu .dias-hi{color:var(--rojo);font-weight:700}\n#recu .money{font-family:\"JetBrains Mono\",monospace;font-variant-numeric:tabular-nums}\n#recu .wa{display:inline-block;background:var(--verde);color:#fff;text-decoration:none;font-weight:600;padding:4px 10px;border-radius:6px;font-size:12px}\n#recu .tel{color:var(--mut);font-size:12px}\n#recu .act{color:var(--az);cursor:pointer;font-weight:600;border:none;background:none;font-size:12.5px;padding:0}\n#recu .escribi{background:#15202A;color:#fff;border-radius:6px;padding:4px 9px;font-size:12px}\n#recu .muted{color:var(--mut)}\n#recu .empty{padding:30px;text-align:center;color:var(--mut)}\n#recu .note{font-size:12.5px;color:#7a5a2a;background:#fff7ed;border:1px solid #fed7aa;padding:8px 12px;border-radius:9px;margin:4px 0 12px}\n#recu .toggle{cursor:pointer;color:var(--mut);font-weight:700;width:18px;display:inline-block}\n#recu .badge{display:inline-block;padding:2px 8px;border-radius:20px;font-size:11px;font-weight:700}\n#recu .b-pend{background:#dbeafe;color:#1e5fb4}\n#recu .b-recu{background:#d7f3e0;color:#128c3e}\n#recu .b-noco{background:#fbdcd8;color:#c0392b}\n#recu .chip{display:inline-block;background:#fff2e6;color:#b4480b;border:1px solid #fed7aa;border-radius:20px;padding:1px 8px;font-size:11px;margin:1px 3px 1px 0;font-weight:600}\n#recu .chip.az{background:#eaf2fe;color:#1e5fb4;border-color:#cfe0f5}\n#recu .llego{font-weight:700;color:var(--fuego)}\n#recu .vcamino{font-weight:700;color:var(--azul)}\n#recu .det{background:#fcfdff;border-bottom:1px solid var(--line)}\n#recu .det .box{display:grid;grid-template-columns:1.3fr 1fr;gap:18px;padding:12px 16px 16px}\n#recu .det h4{margin:6px 0 6px;font-size:12.5px;color:#55596a;text-transform:uppercase;letter-spacing:.3px}\n#recu .plist{list-style:none;margin:0;padding:0}\n#recu .plist li{display:flex;justify-content:space-between;gap:10px;padding:3px 0;border-bottom:1px dashed var(--line);font-size:13px}\n#recu .plist li span.m{color:var(--mut);font-variant-numeric:tabular-nums}\n#recu .gest label{font-size:12px;color:var(--mut);display:block;margin:8px 0 3px}\n#recu .gest textarea{width:100%;min-height:52px;border:1px solid var(--line);border-radius:8px;padding:7px;font-family:inherit;font-size:13px;resize:vertical}\n#recu .savd{font-size:11px;color:var(--verde);margin-left:8px}\n#recu .wabig{display:inline-block;background:var(--verde);color:#fff;text-decoration:none;font-weight:700;padding:8px 14px;border-radius:9px;font-size:13.5px}\n#recu .escbig{display:inline-block;background:#15202A;color:#fff;border:none;cursor:pointer;font-weight:700;padding:8px 14px;border-radius:9px;font-size:13.5px;margin-left:6px}\n#recu .msgprev{background:#f0f7f1;border:1px solid #cfe8d6;border-radius:8px;padding:8px 10px;font-size:12.5px;color:#245c37;margin-top:8px;white-space:pre-wrap}\n#recu .estadobox{background:#f6f8fb;border:1px solid var(--line);border-radius:8px;padding:8px 10px;font-size:12.5px;margin-top:8px}\n#recu .transurface{background:#eef6ff;border:1px solid #cfe0f5;border-radius:8px;padding:8px 10px;font-size:12.5px;color:#1e4f8a;margin-bottom:8px}\n#recu .brandchip{cursor:pointer;border:0.5px solid var(--line);border-radius:20px;padding:3px 10px;font-size:12px;background:#fff;font-weight:600;color:var(--tx)}\n#recu .brandchip.on{background:#15202A;color:#fff;border-color:#15202A}\n#recu .brandchip.clear{color:var(--rojo);border-color:#f2c9c4}\n@media(max-width:800px){#recu .kpis{grid-template-columns:repeat(2,1fr)}#recu .det .box{grid-template-columns:1fr}}";
let R=null,CTX=null,TOKEN=null,DATA={},GES={},INFO={},PERMITIDOS=[],CARGADO={};
const $id=i=>R?R.querySelector('#rc-'+i):null;
const hoyCR=()=>new Date(Date.now()-6*3600e3).toISOString().slice(0,10);
const COD={PERFUMERIA:'P',BODEGA:'B'},DEP={P:'PERFUMERIA',B:'BODEGA'};
const ERR={SIN_PERMISO:'No tiene permiso para este departamento',SESION:'Su sesión venció',DATOS:'Datos incompletos',RED:'Sin conexión con el servidor'};
const msgErr=e=>ERR[(e&&(e.error||e.code))]||String((e&&(e.error||e.code||e.detalle))||e||'error');
;
const WA_MSG = "Hola [nombre] 😊, le saluda [vendedor] de ImpoHogar. Teníamos tiempo de no atenderle y queríamos saber cómo está. ¿Le armo un nuevo pedido? Llegaron nuevos ingresos que te pueden interesar.";
const WA_MSG2 = "Buenas, le habla [vendedor] de Grupo ImpoHogar, ¡tanto tiempo! Me llegó [productos] y mucho más. ¿Montamos pedido?";
const WA_MSG3 = "Buenas, le habla [vendedor] de Grupo ImpoHogar, ¡tanto tiempo! Viene en camino [productos] y mucho más. ¿Se lo aparto para cuando llegue?";
const DIAS_SEG=15;
const MOTIVOS=[['','— sin marcar'],['cerro','Cerró / ya no existe'],['competencia','Se fue a la competencia'],['precio','Por precio'],['molesto','Quedó molesto / mal servicio'],['otro','Otro / sin razón clara']];
const MOTLBL=Object.fromEntries(MOTIVOS.map(m=>[m[0],m[1]]));
const DEPTS=['PERFUMERIA','BODEGA'];
const BUCKETS=[['oport','🔥 Oportunidades'],['transito','📦 Avisar tránsitos'],['fuga','En fuga'],['pendiente','Pendiente'],['nocompro','Notificó y no compró'],['recuperados','✅ Recuperados'],['caida','En caída'],['perdidos','Perdidos'],['saldo','💳 Con saldo pendiente'],['cerrados','Cerrados'],['resumen','Resumen']];
let st={dept:'PERFUMERIA',bucket:'oport',q:'',vend:'',sort:'heat',dir:-1,showIgn:false,open:null,brands:new Set()};
const BRANDMAP={'CAROLINA':'Carolina Herrera','CH':'Carolina Herrera','PARIS':'Paris Hilton','ARMAF':'Armaf','PACO':'Paco Rabanne','RABANNE':'Paco Rabanne','JEAN':'Jean Paul Gaultier','CHANEL':'Chanel','YSL':'Yves Saint Laurent','YVES':'Yves Saint Laurent','LANCOME':'Lancôme','CLINIQUE':'Clinique','CALVIN':'Calvin Klein','CK':'Calvin Klein','NAUTICA':'Nautica','CURVE':'Curve','ADIDAS':'Adidas','TOMMY':'Tommy Hilfiger','ARMANI':'Giorgio Armani','GIORGIO':'Giorgio Armani','ELIZABETH':'Elizabeth Arden','VERSACE':'Versace','DIOR':'Dior','HUGO':'Hugo Boss','BOSS':'Hugo Boss','DOLCE':'Dolce & Gabbana','BVLGARI':'Bvlgari','MONTBLANC':'Montblanc','MONT':'Montblanc','AZZARO':'Azzaro','BENETTON':'Benetton','PERRY':'Perry Ellis','KENZO':'Kenzo','GUCCI':'Gucci','MARLY':'Parfums de Marly','PARFUMS':'Parfums de Marly','PRADA':'Prada','MOSCHINO':'Moschino','ADOLFO':'Adolfo Domínguez','ANTONIO':'Antonio Banderas','BURBERRY':'Burberry','GIVENCHY':'Givenchy','MUGLER':'Mugler','VICTORIA':'Victoria Secret','AL':'Al Haramain','LATTAFA':'Lattafa'};
const NOISE=['TESTER','TESTERE','EST','ESTUCHE','TT','SET','MINI','DECANT','PROBADOR','KIT','COF','COFRE'];
function brandOf(name){let t=(name||'').toUpperCase().replace(/[^A-Z0-9 .]/g,' ').split(/\s+/).filter(Boolean);
  while(t.length&&NOISE.indexOf(t[0])>=0)t.shift();
  if(!t.length)return 'Otras';const k=t[0].replace(/\./g,'');return BRANDMAP[k]||(t[0].charAt(0)+t[0].slice(1).toLowerCase())}
function relevantProds(x){if(st.bucket==='oport')return x.ops||[];if(st.bucket==='transito')return x.trans||[];return (x.surtir&&x.surtir.items)||x.top||[]}
function brandsOf(x){const s=new Set();relevantProds(x).forEach(p=>s.add(brandOf(p.a)));return s}
let TODAY=hoyCR();
function daysBetween(a,b){return Math.round((new Date(b+'T00:00:00')-new Date(a+'T00:00:00'))/86400000)}
function G(){return (GES[st.dept]=GES[st.dept]||{})}
function ign(){const g=G();return new Set(Object.keys(g).filter(k=>g[k]&&g[k].ign))}
function ges(){return G()}
function gkey(cod){return cod}
function money(n){return '₡'+(n||0).toLocaleString('es-CR')}
function esc(s){return (s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function telDig(t){return (t||'').replace(/\D/g,'')}
function listaProd(arr){const ns=(arr||[]).map(o=>o.a);const f=ns.slice(0,3);
  if(ns.length>3)return f.join(', ');if(f.length>1)return f.slice(0,-1).join(', ')+' y '+f[f.length-1];return f[0]||''}
function waGen(x){const t=bestNum(x);if(t.length!==8)return null;
  return 'https://wa.me/506'+t+'?text='+encodeURIComponent(WA_MSG.replace('[nombre]',x.nom).replace('[vendedor]',x.vend||'ImpoHogar'))}
function msgReactiva(x){return WA_MSG2.replace('[vendedor]',x.vend||'Grupo ImpoHogar').replace('[productos]',listaProd(x.ops))}
function waReactiva(x){const t=bestNum(x);if(t.length!==8||!x.ops||!x.ops.length)return null;return 'https://wa.me/506'+t+'?text='+encodeURIComponent(msgReactiva(x))}
function msgTransito(x){return WA_MSG3.replace('[vendedor]',x.vend||'Grupo ImpoHogar').replace('[productos]',listaProd(x.trans))}
function waTransito(x){const t=bestNum(x);if(t.length!==8||!x.trans||!x.trans.length)return null;return 'https://wa.me/506'+t+'?text='+encodeURIComponent(msgTransito(x))}
function waBest(x){return (x.ops&&x.ops.length)?waReactiva(x):waGen(x)}
function msgFor(x){if(st.bucket==='transito'&&x.trans&&x.trans.length)return msgTransito(x);if(x.ops&&x.ops.length)return msgReactiva(x);return WA_MSG.replace('[nombre]',x.nom).replace('[vendedor]',x.vend||'ImpoHogar')}
function waNum(x,num){num=telDig(num);if(num.length!==8)return null;if(st.bucket==='saldo')return 'https://wa.me/506'+num;return 'https://wa.me/506'+num+'?text='+encodeURIComponent(msgFor(x))}
function extrasTel(x){return (x.tels||[]).filter(n=>telDig(n)!==telDig(x.tel))}
function allNums(x){return [...new Set([telDig(x.tel)].concat((x.tels||[]).map(telDig)).filter(n=>n.length===8))]}
function bestNum(x){const a=allNums(x);return a.find(n=>'678'.includes(n[0]))||a[0]||''}
function telShow(x){const a=allNums(x);if(!a.length)return esc(x.tel||'—');const main=bestNum(x);const more=a.length-1;return esc(main)+(more>0?(' <span class="muted">+'+more+'</span>'):'')}
function surtirCell(x){const s=x.surtir||{disp:0,total:0};if(!s.total)return '<span class="muted">—</span>';const r=s.disp/s.total;const col=r>=0.6?'var(--verde)':r>=0.3?'var(--ambar)':'var(--rojo)';return '<b style="color:'+col+'">'+s.disp+'/'+s.total+'</b>'}
function telTipo(n){const d=telDig(n);if(d.length!==8)return '';return '678'.includes(d[0])?'cel':(d[0]==='2'?'fijo':'')}
function contactoHTML(x){let nums=(x.tels||[]).slice();const p=telDig(x.tel);if(p.length===8&&nums.indexOf(p)<0)nums.unshift(p);
  if(!nums.length)return '<h4>Contacto</h4><div class="estadobox">📵 Sin teléfono registrado — hay que conseguir el número.</div>';
  const rows=nums.map(function(n){const d=telDig(n);const t=telTipo(n);const cel=t==='cel';
    return '<div style="display:flex;gap:8px;align-items:center;padding:3px 0;flex-wrap:wrap"><b style="font-variant-numeric:tabular-nums">'+esc(d)+'</b><span class="muted" style="font-size:11px">'+(t==='cel'?'celular':(t==='fijo'?'fijo':''))+'</span>'+((cel&&waNum(x,d))?'<a class="wa" style="padding:2px 8px" href="'+waNum(x,d)+'" target="_blank">📲 WhatsApp</a>':'')+'<a class="wa" style="padding:2px 8px;background:#4b5563" href="tel:'+d+'">📞 Llamar</a></div>'}).join('');
  return '<h4>Contacto</h4>'+rows}
function renderSeason(){const mo=new Date().getMonth()+1;if(mo===11||mo===12){$id('season').innerHTML='<div class="note" style="color:#7a2a2a;background:#fef2f2;border-color:#fecaca">📅 Temporada alta de fin de año — el mejor momento para rescatar clientes antes de diciembre.</div>'}}

function gentry(cod){const g=ges();return g[gkey(cod)]||null}
function derivedCod(cod){const g=gentry(cod);if(!g||!g.notif)return 'fuga';
  const ls=(DATA[st.dept].ventas||{})[cod]||null;
  if(ls && ls>g.notif) return 'recuperado';
  if(daysBetween(g.notif,TODAY)>DIAS_SEG) return 'nocompro';
  return 'pendiente'}
function marcarEscribi(cod){gestionar(cod,'escribi')}
function deshacer(cod){gestionar(cod,'deshacer')}
function idxDept(){const m={};['saldo','perdidos','caida','fuga'].forEach(b=>(DATA[st.dept][b]||[]).forEach(x=>m[x.cod]=x));return m}
function recMin(cod){const c=(DATA[st.dept].clientes||{})[cod]||{};const ls=(DATA[st.dept].ventas||{})[cod]||'';
  return {cod:cod,nom:c.nom||('cliente '+cod),tel:c.tel||'',vend:c.vend||'',n:null,dias:null,valor:0,ticket:0,ops:[],trans:[],top:[],last:{f:ls,items:[]},ult:ls}}
function gentriesDept(){const g=ges();return Object.keys(g).filter(k=>g[k]&&g[k].notif)}
function gmotivosDept(){const g=ges();return Object.keys(g).filter(k=>g[k]&&g[k].motivo).map(k=>[k,g[k].motivo])}
function cerrado(cod){const g=gentry(cod);return !!(g&&g.motivo==='cerro')}

function baseList(){const b=st.bucket;
  if(b==='oport')return DATA[st.dept].fuga.filter(x=>x.ops&&x.ops.length&&derivedCod(x.cod)==='fuga');
  if(b==='transito')return DATA[st.dept].fuga.filter(x=>x.trans&&x.trans.length&&derivedCod(x.cod)!=='recuperado');
  if(b==='fuga')return DATA[st.dept].fuga.filter(x=>derivedCod(x.cod)==='fuga');
  if(b==='caida')return DATA[st.dept].caida;
  if(b==='perdidos')return DATA[st.dept].perdidos.filter(x=>derivedCod(x.cod)==='fuga');
  if(b==='saldo')return DATA[st.dept].saldo||[];
  if(b==='pendiente'||b==='nocompro'||b==='recuperados'){
    const want={pendiente:'pendiente',nocompro:'nocompro',recuperados:'recuperado'}[b];
    const idx=idxDept();
    return gentriesDept().filter(cod=>derivedCod(cod)===want).map(cod=>idx[cod]||recMin(cod));}
  if(b==='cerrados'){const idx=idxDept();return gmotivosDept().filter(e=>e[1]==='cerro').map(e=>idx[e[0]]||recMin(e[0]));}
  return []}
function counts(){let pend=0,recu=0,noco=0;gentriesDept().forEach(cod=>{const d=derivedCod(cod);if(d==='pendiente')pend++;else if(d==='recuperado')recu++;else if(d==='nocompro')noco++;});
  const nfuga=DATA[st.dept].fuga.filter(x=>derivedCod(x.cod)==='fuga').length;
  const nops=DATA[st.dept].fuga.filter(x=>x.ops&&x.ops.length&&derivedCod(x.cod)==='fuga').length;
  return {pend,recu,noco,nfuga,nops}}

function renderDept(){const b=$id('deptbar');b.innerHTML=DEPTS.filter(d=>PERMITIDOS.includes(d)).map(d=>`<button data-d="${d}" class="${d===st.dept?'on':''}">${d==='PERFUMERIA'?'Perfumería':'Bodega'}</button>`).join('');
  b.querySelectorAll('button').forEach(x=>x.onclick=()=>{st.dept=x.dataset.d;st.vend='';st.q='';st.open=null;st.brands=new Set();$id('q').value='';cargar(st.dept)})}
function renderKpis(){const c=counts();$id('kpis').innerHTML=`
  <div class="kpi fuego"><div class="n">${c.nops}</div><div class="l">🔥 Oportunidades (les llegó algo que compraban)</div></div>
  <div class="kpi rojo"><div class="n">${c.nfuga}</div><div class="l">Clientes en fuga</div></div>
  <div class="kpi az"><div class="n">${c.pend}</div><div class="l">Pendientes (ya les escribí)</div></div>
  <div class="kpi verde"><div class="n">${c.recu}</div><div class="l">Recuperados ✅</div></div>`}
function tabCount(k){const c=counts();if(k==='oport')return c.nops;if(k==='transito')return DATA[st.dept].fuga.filter(x=>x.trans&&x.trans.length).length;if(k==='fuga')return c.nfuga;if(k==='pendiente')return c.pend;if(k==='nocompro')return c.noco;if(k==='recuperados')return c.recu;if(k==='cerrados')return gmotivosDept().filter(e=>e[1]==='cerro').length;if(k==='resumen')return null;return (DATA[st.dept][k]||[]).length}
function renderTabs(){const t=$id('tabs');if(st.bucket==='saldo'&&!DATA[st.dept].saldo)st.bucket='oport';t.innerHTML=BUCKETS.filter(([k])=>k!=='saldo'||DATA[st.dept].saldo).map(([k,l])=>{const n=tabCount(k);return `<button data-b="${k}" class="${k===st.bucket?'on':''}">${l}${n===null?'':' · '+n}</button>`}).join('');
  t.querySelectorAll('button').forEach(x=>x.onclick=()=>{st.bucket=x.dataset.b;st.open=null;st.sort=(x.dataset.b==='perdidos')?'total':(x.dataset.b==='saldo')?'saldo':'heat';st.dir=-1;renderAll()})}
function NOTES(){const v=DATA[st.dept].ventana;return {
  oport:'Clientes en fuga a los que les ACABA de entrar un producto que compraban (últimos '+v+' días con stock). Escribiles con el WhatsApp de reactivación y tocá «Ya le escribí».',
  transito:'Clientes en fuga a los que les VIENE EN CAMINO un producto que compraban. Avisales que viene, y anotá en «Nota del tránsito» qué respondieron. Esa nota aparece después en Oportunidades cuando el producto llegue. (Solo perfumería lleva tránsitos.)',
  fuga:'Compraban seguido, +1 mes sin comprar y sin saldo. Cuando le escribas a uno, tocá «Ya le escribí» y pasa a Pendiente.',
  pendiente:'Ya les escribiste. La herramienta vigila '+DIAS_SEG+' días: si compran pasan a Recuperados; si no, pasan a «Notificó y no compró».',
  nocompro:'Les escribiste y no compraron en '+DIAS_SEG+' días. Si querés, escribiles de nuevo (vuelven a Pendiente). Queda a tu criterio.',
  recuperados:'¡Volvieron a comprar después de que les escribiste! 🎉',
  caida:'Todavía compran, pero su ritmo cayó a menos de la mitad.',
  perdidos:'Se fueron hace más de un año. Baja prioridad.',
  saldo:'Solo Gerencia ve esta lista. Compraban seguido, tienen +1 mes sin comprar y todavía deben plata, por eso no salen en «En fuga». Entre todos deben '+money((DATA[st.dept].saldo||[]).reduce((a,x)=>a+(x.saldo||0),0))+'. Ordenados por lo que deben.',
  cerrados:'Clientes marcados como «cerró / ya no existe». No aparecen en las otras listas. Si te equivocaste, cambiale el motivo y vuelve.',
  resumen:'Clientes en fuga y plata en riesgo por vendedor. Clic en un vendedor para ver su lista.'}[st.bucket]}

function listRows(){let r=baseList().slice();const ig=ign();
  if(!st.showIgn)r=r.filter(x=>!ig.has(x.cod));else r=r.filter(x=>ig.has(x.cod));
  if(st.bucket!=='cerrados')r=r.filter(x=>!cerrado(x.cod));
  if(st.vend)r=r.filter(x=>String(x.vend)===st.vend);
  if(st.brands.size)r=r.filter(x=>{const bs=brandsOf(x);for(const b of st.brands)if(bs.has(b))return true;return false});
  if(st.q){const q=st.q.toLowerCase();r=r.filter(x=>x.nom.toLowerCase().includes(q)||x.cod.includes(q))}
  r.sort((a,b)=>{let va=a[st.sort],vb=b[st.sort];if(typeof va==='string'){va=va.toLowerCase();vb=(vb||'').toLowerCase();return st.dir*(va<vb?-1:va>vb?1:0)}return st.dir*((va||0)-(vb||0))});
  return r}
function renderVend(){const set=new Set(baseList().map(x=>String(x.vend)).filter(Boolean));
  $id('vend').innerHTML=['<option value="">Todos los vendedores</option>'].concat([...set].sort((a,b)=>a.localeCompare(b)).map(v=>`<option value="${esc(v)}" ${st.vend===v?'selected':''}>${esc(v)}</option>`)).join('')}
function th(k,l,num){return `<th class="${num?'num':''}" data-k="${k}">${l}${st.sort===k?(st.dir<0?' ▾':' ▴'):''}</th>`}
function renderMarcas(){const btn=$id('marcaBtn');const panel=$id('marcaPanel');if(!btn||!panel)return;
  if(st.bucket==='resumen'){btn.style.display='none';panel.style.display='none';return;}
  btn.style.display='';
  const cnt={};baseList().forEach(x=>{if(!st.showIgn&&ign().has(x.cod))return;brandsOf(x).forEach(b=>cnt[b]=(cnt[b]||0)+1)});
  const list=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a]);
  btn.textContent=st.brands.size?('Marcas ('+st.brands.size+') ▾'):'Marcas ▾';
  let h=st.brands.size?'<div style="text-align:right;padding:2px 4px 6px"><button class="act" data-clearbrands="1">✕ limpiar</button></div>':'';
  h+=list.length?list.map(b=>'<label style="display:flex;align-items:center;gap:8px;padding:4px 6px;font-size:13px;cursor:pointer;white-space:nowrap"><input type="checkbox" data-brand="'+esc(b)+'" '+(st.brands.has(b)?'checked':'')+' style="width:15px;height:15px"> '+esc(b)+' <span class="muted" style="margin-left:auto">'+cnt[b]+'</span></label>').join(''):'<div class="muted" style="padding:6px;font-size:12px">Sin marcas</div>';
  panel.innerHTML=h;
  panel.querySelectorAll('[data-brand]').forEach(c=>c.onchange=()=>{const b=c.dataset.brand;if(c.checked)st.brands.add(b);else st.brands.delete(b);btn.textContent=st.brands.size?('Marcas ('+st.brands.size+') ▾'):'Marcas ▾';renderList()});
  const cl=panel.querySelector('[data-clearbrands]');if(cl)cl.onclick=()=>{st.brands.clear();renderMarcas();renderList()}}

function estadoBadge(cod){const d=derivedCod(cod);const g=gentry(cod);
  if(d==='pendiente'){const falta=DIAS_SEG-daysBetween(g.notif,TODAY);return `<span class="badge b-pend">Pendiente · ${falta<0?0:falta}d</span>`}
  if(d==='recuperado'){const ls=(DATA[st.dept].ventas||{})[cod];return `<span class="badge b-recu">✅ Compró ${ls||''}</span>`}
  if(d==='nocompro')return `<span class="badge b-noco">No compró</span>`;return ''}
function accionCell(cod){if(st.bucket==='saldo'){const b=estadoBadge(cod);return b||'<span class="muted" style="font-size:11px">cobrar primero</span>'}
  if(st.bucket==='transito'){const g=gentry(cod);return g&&g.notaTransito?'<span class="badge b-pend">📦 con nota</span>':'<span class="muted" style="font-size:11px">avisar</span>'}
  const d=derivedCod(cod);
  if(d==='fuga')return `<button class="act escribi" data-escribi="${cod}">✓ Ya le escribí</button>`;
  if(d==='nocompro')return `<button class="act" data-escribi="${cod}">✏️ escribir de nuevo</button>`;
  return estadoBadge(cod)}

function detailHTML(x){const g=gentry(x.cod)||{};const nota=g.nota||'';const d=derivedCod(x.cod);const trans=st.bucket==='transito';
  const top=(((x.surtir&&x.surtir.items)||x.top)||[]).map(function(p){var tag;if(p.stock!==undefined){tag=p.stock>0?('<span style="color:var(--verde)">✓ stock '+p.stock+'</span>'):'<span style="color:var(--rojo)">agotado</span>';}else{tag=money(p.m);}return '<li><span>'+esc(p.a)+'</span><span class="m">'+tag+'</span></li>'}).join('')||'<li class="muted">Sin detalle</li>';
  const last=(x.last&&x.last.items||[]).map(p=>`<li><span>${esc(p.a)}</span><span class="m">x${p.c}</span></li>`).join('')||'<li class="muted">—</li>';
  const ops=(x.ops||[]).map(p=>`<li><span>${esc(p.a)}</span><span class="m">stock ${p.stock}</span></li>`).join('');
  const trl=(x.trans||[]).map(p=>`<li><span>${esc(p.a)}</span><span class="m">${p.fe?('llega '+p.fe):'en camino'}</span></li>`).join('');
  const wr=waReactiva(x);const wg=waGen(x);const wt=waTransito(x);
  const extrasHTML=contactoHTML(x);
  const resumenLine=`<div style="font-size:12.5px;color:#55596a;margin-bottom:8px">Pedido típico: <b>${money(x.ticket)}</b> · Plata al año: <b>${money(x.valor)}</b>${x.n?(' · Compras: <b>'+x.n+'</b>'):''}</div>`;
  const transSurface=g.notaTransito?`<div class="transurface">📦 Respuesta al aviso de tránsito${g.notaTransitoFecha?(' ('+g.notaTransitoFecha+')'):''}: <b>${esc(g.notaTransito)}</b></div>`:'';
  let left;
  if(trans){const tb=trl?`<h4 class="vcamino">📦 Viene en camino (que compraba)</h4><ul class="plist">${trl}</ul>`:'';
    left=`${resumenLine}${tb}<h4>Lo que más compraba <span style="font-weight:400;text-transform:none;color:var(--mut)">(✓ hay en stock)</span></h4><ul class="plist">${top}</ul>`;
  } else {const ob=ops?`<h4 class="llego">🔥 Le llegó (que compraba)</h4><ul class="plist">${ops}</ul>`:'';
    left=`${resumenLine}${ob}<h4>Lo que más compraba <span style="font-weight:400;text-transform:none;color:var(--mut)">(✓ hay en stock)</span></h4><ul class="plist">${top}</ul>
      <h4 style="margin-top:12px">Último pedido ${x.last&&x.last.f?('· '+x.last.f):''}</h4><ul class="plist">${last}</ul>`;}
  let right;
  if(trans){
    right=`<h4>Avisar el tránsito</h4>${transSurface}
      ${wt?`<a class="wabig" style="background:#1e5fb4" href="${wt}" target="_blank">📲 Avisar por WhatsApp</a><div class="msgprev" style="background:#eef6ff;border-color:#cfe0f5;color:#1e4f8a">${esc(msgTransito(x))}</div>`:'<span class="muted" style="font-size:12px">Sin teléfono válido para WhatsApp</span>'}${extrasHTML}
      <label>Nota del tránsito (qué respondió el cliente)</label><textarea data-notatrans="${x.cod}" placeholder="Ej: sí, avíseme apenas llegue / no por ahora…">${esc(g.notaTransito||'')}</textarea>
      <div><button class="btn" data-savetrans="${x.cod}" style="margin-top:8px">Guardar nota del tránsito</button><span class="savd" id="svt-${x.cod}"></span></div>`;
  } else {
    let estadoHTML='';
    if(st.bucket==='saldo'){estadoHTML=`<div class="estadobox" style="background:#fef2f2;border-color:#fecaca;color:#7a2a2a">💳 Debe <b>${money(x.saldo)}</b> y tiene <b>${x.dias} días</b> sin comprar. No sale en «En fuga» porque primero hay que cobrar.</div>`;}
    else if(d==='fuga'){estadoHTML=`${wr?`<a class="wabig" href="${wr}" target="_blank">📲 WhatsApp de reactivación</a>`:(wg?`<a class="wa" href="${wg}" target="_blank">📲 WhatsApp</a>`:'<span class="muted" style="font-size:12px">Sin teléfono válido</span>')}<button class="escbig" data-escribi="${x.cod}">✓ Ya le escribí</button>${wr?`<div class="msgprev">${esc(msgReactiva(x))}</div>`:''}`;}
    else if(d==='pendiente'){const falta=DIAS_SEG-daysBetween(g.notif,TODAY);estadoHTML=`<div class="estadobox">⏳ ${g.notifPor?esc(g.notifPor)+' le escribió':'Le escribieron'} el <b>${g.notif}</b>. Faltan <b>${falta<0?0:falta} días</b> para evaluar si compró.</div><button class="act" data-deshacer="${x.cod}" style="margin-top:8px">↩︎ No le escribí / deshacer</button>`;}
    else if(d==='recuperado'){const ls=(DATA[st.dept].ventas||{})[x.cod];estadoHTML=`<div class="estadobox">✅ <b>Recuperado</b> — volvió a comprar el <b>${ls||''}</b>. ¡Bien ahí!</div>`;}
    else if(d==='nocompro'){estadoHTML=`<div class="estadobox">⚠️ ${g.notifPor?esc(g.notifPor)+' le escribió':'Le escribieron'} el <b>${g.notif}</b> y no compró en ${DIAS_SEG} días.</div>${wr?`<a class="wabig" href="${wr}" target="_blank" style="margin-top:8px">📲 Escribir de nuevo</a>`:(wg?`<a class="wa" href="${wg}" target="_blank">📲 Escribir de nuevo</a>`:'')}<button class="escbig" data-escribi="${x.cod}">✓ Le escribí otra vez</button>`;}
    right=`<h4>Gestión</h4>${transSurface}${estadoHTML}${extrasHTML}
      <label>Nota${g.notaPor?' <span class="muted" style="font-weight:400">· '+esc(g.notaPor)+(g.notaFecha?' · '+g.notaFecha:'')+'</span>':''}</label><textarea data-nota="${x.cod}" placeholder="Ej: quedó de confirmar el lunes…">${esc(nota)}</textarea>
      <div><button class="btn" data-save="${x.cod}" style="margin-top:8px">Guardar nota</button><span class="savd" id="sv-${x.cod}"></span></div>
      <label>Si no vuelve, ¿por qué? (motivo de fuga)</label><select data-motivo="${x.cod}">${MOTIVOS.map(m=>'<option value="'+m[0]+'" '+(((g.motivo||'')===m[0])?'selected':'')+'>'+m[1]+'</option>').join('')}</select>`;
  }
  return `<tr class="det"><td colspan="13"><div class="box"><div>${left}</div><div class="gest">${right}</div></div></td></tr>`}

function renderList(){const r=listRows();const ig=ign();const oport=st.bucket==='oport';const trans=st.bucket==='transito';
  $id('note').textContent=NOTES();
  $id('showIgn').textContent=(st.showIgn?'← Volver a la lista':`Ver ignorados (${ig.size})`);
  const deuda=st.bucket==='saldo';
  const hotHead=oport?'Le llegó':trans?'Viene en camino':null;
  let h=`<table><thead><tr><th></th><th>#</th>${th('nom','Cliente')}<th>Contacto</th>${th('vend','Vendedor')}
    ${hotHead?('<th>'+hotHead+'</th>'):deuda?th('saldo','Debe',true):th('n','Compras',true)}${th('dias','Sin comprar',true)}${th('valor','Plata/año',true)}${th('ticket','Pedido típico',true)}<th class="num" title="Cuántos de sus productos principales hay en stock hoy">Surtir hoy</th><th>Acción</th><th></th></tr></thead><tbody>`;
  if(!r.length)h+=`<tr><td colspan="13" class="empty">Sin clientes en esta lista.</td></tr>`;
  r.forEach((x,i)=>{const wl=deuda?(bestNum(x).length===8?'https://wa.me/506'+bestNum(x):null):trans?waTransito(x):waBest(x);const open=st.open===x.cod;
    let hotCell;
    if(oport)hotCell=`<td><span class="llego">${x.ops.length} prod</span><div>${x.ops.slice(0,2).map(p=>`<span class="chip">${esc(p.a.length>22?p.a.slice(0,22)+'…':p.a)}</span>`).join('')}</div></td>`;
    else if(trans)hotCell=`<td><span class="vcamino">${x.trans.length} prod</span><div>${x.trans.slice(0,2).map(p=>`<span class="chip az">${esc(p.a.length>22?p.a.slice(0,22)+'…':p.a)}</span>`).join('')}</div></td>`;
    else if(deuda)hotCell=`<td class="num money" style="color:var(--rojo);font-weight:700">${money(x.saldo)}</td>`;
    else hotCell=`<td class="num">${x.n==null?'—':x.n}</td>`;
    h+=`<tr class="cli-row" data-row="${x.cod}">
      <td><span class="toggle">${open?'▾':'▸'}</span></td>
      <td class="muted">${i+1}</td>
      <td class="cli">${esc(x.nom)}<div class="muted" style="font-weight:400">#${x.cod}</div></td>
      <td>${wl?`<a class="wa" href="${wl}" target="_blank">WhatsApp</a>`:''}<div class="tel">${telShow(x)}</div></td>
      <td>${x.vend?esc(x.vend):'<span class="muted">—</span>'}</td>
      ${hotCell}
      <td class="num ${x.dias>120?'dias-hi':''}">${x.dias==null?'—':x.dias+'d'}</td>
      <td class="num money">${money(x.valor)}</td>
      <td class="num money">${money(x.ticket)}</td>
      <td class="num">${surtirCell(x)}</td>
      <td>${accionCell(x.cod)}</td>
      <td><button class="act" data-ign="${x.cod}">${st.showIgn?'restaurar':'ignorar'}</button></td></tr>`;
    if(open)h+=detailHTML(x);});
  h+='</tbody></table>';$id('tablezone').innerHTML=h;
  R.querySelectorAll('th[data-k]').forEach(t=>t.onclick=()=>{const k=t.dataset.k;if(st.sort===k)st.dir*=-1;else{st.sort=k;st.dir=(k==='nom')?1:-1}renderList()});
  R.querySelectorAll('tr.cli-row').forEach(tr=>tr.querySelector('.toggle').onclick=()=>{const c=tr.dataset.row;st.open=st.open===c?null:c;renderList()});
  R.querySelectorAll('[data-ign]').forEach(b=>b.onclick=(e)=>{e.stopPropagation();gestionar(b.dataset.ign,st.showIgn?'restaurar':'ignorar')});
  R.querySelectorAll('[data-escribi]').forEach(b=>b.onclick=(e)=>{e.stopPropagation();marcarEscribi(b.dataset.escribi)});
  R.querySelectorAll('[data-deshacer]').forEach(b=>b.onclick=(e)=>{e.stopPropagation();deshacer(b.dataset.deshacer)});
  R.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>{const cod=b.dataset.save;gestionar(cod,'nota',R.querySelector(`textarea[data-nota="${cod}"]`).value,()=>{const e=$id('sv-'+cod);if(e)e.textContent='✓ guardado'},true)});
  R.querySelectorAll('[data-savetrans]').forEach(b=>b.onclick=()=>{const cod=b.dataset.savetrans;gestionar(cod,'notaTransito',R.querySelector(`textarea[data-notatrans="${cod}"]`).value)});
  R.querySelectorAll('[data-motivo]').forEach(sel=>sel.onchange=()=>{gestionar(sel.dataset.motivo,'motivo',sel.value)});
}
function renderResumen(){const ig=ign();const by={};
  DATA[st.dept].fuga.forEach(x=>{if(ig.has(x.cod))return;const dd=derivedCod(x.cod);const v=x.vend||'(sin vendedor)';const o=(by[v]=by[v]||{fuga:0,plata:0,ops:0,pend:0,recu:0});
    if(dd==='fuga'){o.fuga++;o.plata+=x.valor;if(x.ops&&x.ops.length)o.ops++}if(dd==='pendiente')o.pend++;if(dd==='recuperado')o.recu++});
  const rows=Object.entries(by).sort((a,b)=>b[1].plata-a[1].plata);
  $id('note').textContent=NOTES();
  let h=`<table><thead><tr><th>Vendedor</th><th class="num">En fuga</th><th class="num">🔥 Oport.</th><th class="num">Pendientes</th><th class="num">Recuperados</th><th class="num">Plata en riesgo/año</th><th></th></tr></thead><tbody>`;
  if(!rows.length)h+=`<tr><td colspan="7" class="empty">Sin datos.</td></tr>`;
  rows.forEach(([v,o])=>{h+=`<tr><td class="cli">${esc(v)}</td><td class="num">${o.fuga}</td><td class="num llego">${o.ops}</td><td class="num">${o.pend}</td><td class="num" style="color:var(--verde);font-weight:700">${o.recu}</td><td class="num money">${money(Math.round(o.plata))}</td>
     <td><button class="act" data-vv="${esc(v)}">ver →</button></td></tr>`});
  h+='</tbody></table>';
  const mot={};gmotivosDept().forEach(e=>{mot[e[1]]=(mot[e[1]]||0)+1});
  if(Object.keys(mot).length){h+='<h4 style="margin:18px 0 8px;font-size:13px;color:#55596a;text-transform:uppercase;letter-spacing:.3px">Motivos de fuga (según el vendedor)</h4><table><thead><tr><th>Motivo</th><th class="num">Clientes</th></tr></thead><tbody>'+MOTIVOS.filter(m=>m[0]&&mot[m[0]]).map(m=>'<tr><td>'+m[1]+'</td><td class="num" style="font-weight:700">'+mot[m[0]]+'</td></tr>').join('')+'</tbody></table>';}
  $id('tablezone').innerHTML=h;
  R.querySelectorAll('[data-vv]').forEach(b=>b.onclick=()=>{st.bucket='oport';st.vend=b.dataset.vv;st.sort='heat';st.dir=-1;renderAll()})}

function renderAll(){renderDept();renderKpis();renderTabs();
  const isRes=st.bucket==='resumen';
  $id('ctrls').style.display=isRes?'none':'flex';
  renderVend();renderMarcas();
  if(isRes)renderResumen();else renderList()}
function enlazar(){$id('q').oninput=e=>{st.q=e.target.value;renderList()};
$id('vend').onchange=e=>{st.vend=e.target.value;renderList()};
$id('showIgn').onclick=()=>{st.showIgn=!st.showIgn;st.open=null;renderAll()};
$id('marcaBtn').addEventListener('click',e=>{e.stopPropagation();const p=$id('marcaPanel');p.style.display=(p.style.display==='none'||!p.style.display)?'block':'none'});
R.addEventListener('click',e=>{if(!e.target.closest('#rc-marcaPanel')&&!e.target.closest('#rc-marcaBtn')){const p=$id('marcaPanel');if(p)p.style.display='none'}});
$id('csv').onclick=()=>{const r=listRows();const H=['#','codigo','cliente','telefono','vendedor','dias_sin_comprar','plata_anual','pedido_tipico','debe','estado','productos','nota_transito','nota'];
  const lines=[H.join(',')].concat(r.map((x,i)=>{const g=gentry(x.cod)||{};const prods=(st.bucket==='transito'?(x.trans||[]):(x.ops||[])).map(p=>p.a).join(' | ');
    return [i+1,x.cod,'"'+x.nom.replace(/"/g,'')+'"',telDig(x.tel),'"'+(x.vend||'')+'"',x.dias==null?'':x.dias,x.valor,x.ticket,x.saldo||0,derivedCod(x.cod),'"'+prods+'"','"'+((g.notaTransito||'').replace(/"/g,''))+'"','"'+((g.nota||'').replace(/"/g,''))+'"'].join(',')}));
  const blob=new Blob(['﻿'+lines.join('\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='reactivacion_'+st.dept+'_'+st.bucket+'.csv';a.click()};}

function fechaLarga(f){if(!f)return '';const d=new Date(f+'T12:00:00');return d.toLocaleDateString('es-CR',{weekday:'long',day:'numeric',month:'long'})}
function renderInfo(){const i=INFO[st.dept];const e=$id('gen');if(!e)return;
  if(!i){e.textContent='(todavía no han llegado)';return}
  const viejo=i.hoy&&i.hoy<hoyCR();e.innerHTML=esc(fechaLarga(i.hoy))+(viejo?' <b style="color:#fca5a5">· no se actualizó hoy: revise la computadora del enlace</b>':'')}
async function cargar(dept,forzar){
  st.dept=dept;
  if(CARGADO[dept]&&!forzar){TODAY=hoyCR();renderInfo();renderAll();return}
  $id('tablezone').innerHTML='<div class="empty">Cargando clientes…</div>';
  let r;try{r=await CTX.gcall('apiRecuperacion',CTX.token(),COD[dept],CTX.actor())}catch(e){r=e}
  if(!r||r.ok===false||r.code){$id('tablezone').innerHTML='<div class="empty">No se pudieron cargar los clientes: '+esc(msgErr(r))+'</div>';return}
  PERMITIDOS=(r.deptos||[]).map(d=>DEP[d]);INFO[dept]=r.info||null;GES[dept]=r.gestion||{};
  if(!r.datos){DATA[dept]=null;renderDept();renderInfo();$id('kpis').innerHTML='';$id('tabs').innerHTML='';$id('ctrls').style.display='none';$id('note').style.display='none';
    $id('tablezone').innerHTML='<div class="empty">Todavía no hay datos de '+(dept==='PERFUMERIA'?'Perfumería':'Bodega')+'. El agente de Interakzion los manda cada mañana desde las 6 a. m.</div>';return}
  try{DATA[dept]=JSON.parse(r.datos);if(r.gerencia!==true)delete DATA[dept].saldo}catch(e){$id('tablezone').innerHTML='<div class="empty">Los datos llegaron dañados. Avísele a Luis Emilio.</div>';return}
  CARGADO[dept]=true;TODAY=hoyCR();$id('note').style.display='';renderInfo();renderAll()}
async function gestionar(cod,accion,valor,cb,sinRender){
  const x=idxDept()[cod]||recMin(cod);let r;
  try{r=await CTX.gcall('apiRecGestion',CTX.token(),{depto:COD[st.dept],cod:cod,nom:x.nom,accion:accion,valor:valor==null?'':valor},CTX.actor())}catch(e){r=e}
  if(!r||r.ok===false||r.code){CTX.toast('No se guardó: '+msgErr(r));return}
  G()[cod]=r.gestion||{};if(cb)cb();if(!sinRender)renderAll()}
const HTML=`<div class="rc-head"><h1>Recuperación de clientes</h1>
<div class="sub">Clientes que dejaron de comprar y a quién escribirle primero — datos del <span id="rc-gen"></span> · se actualizan solos cada mañana</div></div>
<div class="wrap">
  <div id="rc-season"></div>
  <div class="deptbar" id="rc-deptbar"></div>
  <div class="kpis" id="rc-kpis"></div>
  <div class="tabs" id="rc-tabs"></div>
  <div class="note" id="rc-note"></div>
  <div class="ctrls" id="rc-ctrls">
    <input type="search" id="rc-q" placeholder="Buscar cliente o código…">
    <select id="rc-vend"></select>
    <div style="position:relative"><button class="btn" id="rc-marcaBtn" type="button">Marcas ▾</button><div id="rc-marcaPanel" style="display:none;position:absolute;top:100%;left:0;z-index:20;background:#fff;border:0.5px solid var(--line);border-radius:10px;padding:6px;margin-top:4px;max-height:320px;overflow:auto;min-width:240px;box-shadow:0 6px 20px rgba(0,0,0,.12)"></div></div>
    <button class="btn" id="rc-csv">⬇ Exportar a Excel (CSV)</button>
    <div class="sp"></div>
    <button class="btn" id="rc-showIgn"></button>
  </div>
  <div id="rc-tablezone"></div>
</div>`;
window.RecuperacionModulo={
  mostrar(box,ctx){CTX=ctx;
    if(!R||!box.contains(R)){
      if(!document.getElementById('recu-css')){const s=document.createElement('style');s.id='recu-css';s.textContent=CSS;document.head.appendChild(s)}
      box.innerHTML='';R=document.createElement('div');R.id='recu';R.innerHTML=HTML;box.appendChild(R);enlazar();renderSeason();CARGADO={}}
    const tk=ctx.token();if(tk!==TOKEN){TOKEN=tk;CARGADO={};DATA={};GES={};INFO={}}
    PERMITIDOS=(ctx.deptos()||[]).map(d=>DEP[d]);
    if(!PERMITIDOS.length){$id('tablezone').innerHTML='<div class="empty">Este módulo es solo para Ventas.</div>';return}
    if(!PERMITIDOS.includes(st.dept))st.dept=PERMITIDOS[0];
    cargar(st.dept,TODAY!==hoyCR())},
  recargar(){CARGADO={};if(R)cargar(st.dept,true)}
};
})();
