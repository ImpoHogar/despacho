/* Despacho y Rutas · módulo «Vacaciones» (Recursos Humanos) — Luis, 29 dic 2026.
   Lo usan David Oses (RRHH), Gerencia y Luis: solo quien tiene el permiso «vacaciones» (Ajustes no alcanza).
   Los datos viven en el servidor (apiVac*), nunca en esta página pública.
   El cálculo de saldos es el mismo de la herramienta que usaba RRHH (Control_Vacaciones_Impohogar.html):
     saldo = días disponibles en Planillas a la fecha de corte + 1 día por cada mes cumplido desde el ingreso
             − días hábiles de vacaciones registradas después del corte − rebajas de permisos (medio día, etc.)
   El diseño es el de Despacho: usa sus mismas clases (panel, kpi, btn, chip, tablas y la hoja emergente). */
(function(){
"use strict";

/* ===================== Motor de cálculo (idéntico al de RRHH) ===================== */
const DAY=864e5;
const F={
  ms(s){const [y,m,d]=s.split('-').map(Number);return Date.UTC(y,m-1,d)},
  str(t){return new Date(t).toISOString().slice(0,10)},
  add(s,n){return F.str(F.ms(s)+n*DAY)},
  dow(s){return new Date(F.ms(s)).getUTCDay()},
  hoy(){const d=new Date();return F.str(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate()))},
  lastDay(y,m){return new Date(Date.UTC(y,m+1,0)).getUTCDate()},
  cr(s){if(!s)return '';const [y,m,d]=s.split('-');return `${d}/${m}/${y}`},
  max(a,b){return a>b?a:b},min(a,b){return a<b?a:b}
};
function areaDePuesto(p){p=(p||'').toUpperCase();
  if(/BODEGA/.test(p))return 'Bodega';if(/VENDEDOR/.test(p))return 'Ventas';if(/MISELANEO|MISCELANEO|MISCELÁNEO/.test(p))return 'Misceláneos';
  if(/OFICINISTA/.test(p))return 'Oficina';if(/GENERAL/.test(p))return 'General';return 'Sin asignar'}
function makeCal(cfg){
  const fer=new Set((cfg.feriados||[]).map(f=>f.fecha)),wd=new Set(cfg.workDays);
  const habil=s=>wd.has(F.dow(s))&&!fer.has(s);
  const bloqueado=s=>(cfg.bloqueos||[]).some(b=>s>=b.desde&&s<=b.hasta);
  function habilesEntre(a,b){let n=0;for(let s=a;s<=b;s=F.add(s,1))if(habil(s))n++;return n}
  function finDesde(a,k){let s=a,n=0;for(let g=0;g<2000;g++,s=F.add(s,1)){if(habil(s)){n++;if(n===k)return s}}return s}
  function sigHabil(s){while(!habil(s))s=F.add(s,1);return s}
  return {habil,bloqueado,habilesEntre,finDesde,sigHabil};
}
function acumulaciones(ingreso,desdeExcl,hastaIncl){
  if(!ingreso||hastaIncl<=desdeExcl)return 0;
  const dd=Number(ingreso.slice(8,10));let y=Number(desdeExcl.slice(0,4)),m=Number(desdeExcl.slice(5,7))-1,n=0;
  for(let i=0;i<600;i++){const d=Math.min(dd,F.lastDay(y,m));const s=`${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    if(s>hastaIncl)break;if(s>desdeExcl&&s>=ingreso)n++;m++;if(m>11){m=0;y++}}
  return n;
}
function diasTomados(cal,e,salidas,hasta,desde){
  let n=0;const ini=F.max(F.add(e.corte,1),desde||'0000-00-00');
  for(const v of salidas){if(v.codigo!==e.codigo||v.estado==='Anulada'||v.enPlanillas)continue;
    const a=F.max(v.desde,ini),b=F.min(v.hasta,hasta);if(a<=b)n+=cal.habilesEntre(a,b)}
  return n;
}
function rebajasPermisos(e,permisos,fecha){let n=0;for(const p of permisos||[])if(p.codigo===e.codigo&&Number(p.rebajaVac)>0&&p.desde>e.corte&&p.desde<=fecha)n+=Number(p.rebajaVac);return n}
function saldoEn(cal,e,salidas,fecha,permisos){return e.disp+acumulaciones(e.ingreso,e.corte,fecha)-diasTomados(cal,e,salidas,fecha)-rebajasPermisos(e,permisos,fecha)}
const TIPOS_BLOQUEAN=/incapacidad|licencia/i;
function necesidades(cal,emps,salidas,meta,permisos){return emps.filter(e=>e.activo).map(e=>({e,need:Math.max(0,Math.ceil(saldoEn(cal,e,salidas,meta,permisos)))}))}
function sugerirMaximos(cfg,emps,salidas,meta,permisos){
  const cal=makeCal(cfg),inicio=cfg.plan.inicio;let ventana=0;
  for(let s=inicio;s<=meta;s=F.add(s,1))if(cal.habil(s)&&!cal.bloqueado(s))ventana++;
  const porArea={};
  for(const {e,need} of necesidades(cal,emps,salidas,meta,permisos)){const a=porArea[e.area]||(porArea[e.area]={area:e.area,personas:0,dias:0,mayor:0});a.personas++;a.dias+=need;a.mayor=Math.max(a.mayor,need)}
  for(const a of Object.values(porArea)){a.minimo=ventana?Math.min(a.personas,Math.max(a.dias?1:0,Math.ceil(a.dias/ventana))):a.personas;a.imposible=a.mayor>ventana}
  return {ventana,areas:Object.values(porArea).sort((x,y)=>y.dias-x.dias)};
}
function planificar(cfg,emps,salidas,permisos){
  const cal=makeCal(cfg);const {inicio,meta,bloqueMax,separacion}=cfg.plan;const maxArea=cfg.plan.maxArea||{};
  const occ={},busy={},empBy=Object.fromEntries(emps.map(e=>[e.codigo,e]));
  const mark=(e,a,b)=>{for(let s=a;s<=b;s=F.add(s,1)){(busy[e.codigo]||(busy[e.codigo]=new Set())).add(s);if(cal.habil(s)){const k=e.area+'|'+s;occ[k]=(occ[k]||0)+1}}};
  for(const v of salidas)if(v.estado!=='Anulada'&&empBy[v.codigo]&&v.hasta>=inicio)mark(empBy[v.codigo],v.desde,v.hasta);
  for(const p of permisos||[])if(TIPOS_BLOQUEAN.test(p.tipo)&&empBy[p.codigo]&&p.hasta>=inicio)
    for(let s=p.desde;s<=p.hasta;s=F.add(s,1))(busy[p.codigo]||(busy[p.codigo]=new Set())).add(s);
  const lista=necesidades(cal,emps,salidas,meta,permisos).filter(x=>x.need>0),bloques=[];
  for(const {e,need} of lista){const n=Math.ceil(need/bloqueMax),base=Math.floor(need/n);let extra=need%n;
    for(let i=0;i<n;i++)bloques.push({e,ronda:i,dias:base+(extra-->0?1:0),need})}
  bloques.sort((a,b)=>a.ronda-b.ronda||b.need-a.need||a.e.codigo-b.e.codigo);
  const proxInicio={},propuesta=[],limite=F.add(meta,400);
  for(const bq of bloques){const e=bq.e,cap=Math.max(1,Number(maxArea[e.area]||1));
    let s=cal.sigHabil(F.max(inicio,proxInicio[e.codigo]||inicio)),ok=false,fin;
    for(;s<=limite;s=F.add(s,1)){if(!cal.habil(s))continue;fin=cal.finDesde(s,bq.dias);ok=true;
      for(let d=s;d<=fin;d=F.add(d,1)){if(cal.bloqueado(d)||(busy[e.codigo]&&busy[e.codigo].has(d))||(cal.habil(d)&&(occ[e.area+'|'+d]||0)>=cap)){ok=false;break}}
      if(ok)break}
    if(!ok){propuesta.push({codigo:e.codigo,desde:null,hasta:null,dias:bq.dias,sinEspacio:true});continue}
    mark(e,s,fin);proxInicio[e.codigo]=cal.finDesde(F.add(fin,1),separacion+1);
    propuesta.push({codigo:e.codigo,desde:s,hasta:fin,dias:bq.dias,fueraDeMeta:fin>meta})}
  propuesta.sort((a,b)=>(a.desde||'9')<(b.desde||'9')?-1:(a.desde||'9')>(b.desde||'9')?1:a.codigo-b.codigo);
  return propuesta;
}


/* ===================== Estado y utilidades ===================== */
let BOX=null,CTX=null,D=null,VISTA='resumen',CARGA=null,ERRCARGA='',PROP=null;
const fColab={q:'',area:'',inact:false,orden:'saldo'};
const fSal={q:'',estado:'',mes:''},fPer={q:'',tipo:'',mes:'',pend:false},fSol={ver:'pend'};
let calMes=null,calArea='',calPerm=true;
const ESTADOS=['Planificada','Aprobada','Disfrutada','Anulada'];
const PEND_JEFE='Pendiente jefe',PEND_RRHH='Pendiente RRHH',PEND_GER='Pendiente Gerencia';
const esPend=e=>e===PEND_JEFE||e===PEND_RRHH||e===PEND_GER;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const $v=sel=>BOX?BOX.querySelector(sel):null;
const ERR={SIN_PERMISO:'No tiene permiso para esto. Pídale a Luis Emilio que se lo active.',SESION:'Su sesión venció. Entre de nuevo.',OCUPADO:'El sistema está ocupado; intente de nuevo.',
  RED:'No hay conexión con el servidor. Revise el internet e intente de nuevo.',NO_EXISTE:'Eso ya no existe: alguien lo cambió. Recargue.',
  VAC_FIRMA:'Falta la firma: firme en el recuadro con el dedo o el mouse.',VAC_TRASLAPE:'Esas fechas chocan con otra solicitud o vacación suya.',
  VAC_SIN_VINCULO:'Su usuario todavía no está unido a su expediente de Planillas. Avísele a David en Recursos Humanos.',
  VAC_PROPIA:'No puede firmar ni rechazar su propia solicitud: tiene que hacerlo otra persona.',VAC_MISMA_PERSONA:'Quien firmó como RRHH no puede aprobar también como Gerencia.'};
function msgErr(e){const c=e&&(e.error||e.code)||'',d=e&&e.detalle||'';
  if(c==='VAC_DATOS')return 'Revise los datos'+(d?': '+d:'')+'.';
  if(c==='VAC_ESTADO')return `Esa solicitud ya no está pendiente${d?' (ahora: '+d+')':''}. Recargue.`;
  if(c==='VAC_CON_REGISTROS')return `${d||'Ese colaborador'} tiene vacaciones o permisos registrados: márquelo como inactivo en vez de borrarlo.`;
  return ERR[c]||('No se pudo completar'+(c?` (código ${c})`:'')+'. Si se repite, avísele a Luis Emilio.')}
const toast=m=>CTX&&CTX.toast?CTX.toast(m):alert(m);
const yo=p=>!!(CTX&&CTX.yo&&CTX.yo(p));

const cal=()=>makeCal(D.cfg);
const emp=c=>D.empleados.find(e=>e.codigo===Number(c))||null;
const areas=()=>[...new Set(D.empleados.map(e=>e.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
const saldoHoy=e=>saldoEn(cal(),e,D.salidas,F.hoy(),D.permisos);
const saldoMeta=e=>D.cfg.plan.meta?saldoEn(cal(),e,D.salidas,D.cfg.plan.meta,D.permisos):saldoHoy(e);
function programados(e){const c=cal(),h=F.hoy();let n=0;for(const v of D.salidas){if(v.codigo!==e.codigo||v.estado==='Anulada'||v.hasta<=h)continue;n+=c.habilesEntre(F.max(v.desde,F.add(h,1)),v.hasta)}return n}
const claseSaldo=n=>n>12?'vac-alto':n>6?'vac-medio':'vac-ok';
const num=n=>n==null||n===''?'':String(Math.round(Number(n)*100)/100).replace('.',',');
const nombreMes=ym=>{const [y,m]=ym.split('-').map(Number);return new Date(Date.UTC(y,m-1,15)).toLocaleDateString('es-CR',{month:'long',year:'numeric',timeZone:'UTC'}).replace(/^./,c=>c.toUpperCase())};
const corto=n=>{const p=String(n||'').split(' ').filter(Boolean);return p.length>=3?`${p[0]} ${p[p.length-2]}`:String(n||'')};
const fechaLarga=s=>s?new Date(F.ms(s)).toLocaleDateString('es-CR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}):'';
const fechaHora=t=>t?new Date(t).toLocaleString('es-CR',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'}):'';
const AREA_COL=['#1C6FC4','#2B8A3E','#9C36B5','#0B7C8C','#C2255C','#9A5B13','#C9440C','#5C7CFA','#E8590C','#2F9E44','#AE3EC9','#1098AD','#F08C00','#495057'];
const colorArea=a=>{const l=areas();const i=l.indexOf(a);return AREA_COL[(i<0?0:i)%AREA_COL.length]};
const TIPO_COL={'Permiso personal':'#7b61c9','Cita médica':'#2e86c1','Incapacidad CCSS':'#c0392b','Incapacidad INS':'#e67e22','Licencia de maternidad/paternidad':'#d35400','Ruta':'#16a085','Ausencia':'#7f8c8d','Marca omitida':'#95a5a6','Horas extra':'#27ae60','Otro':'#566573'};
const colorTipo=t=>TIPO_COL[t]||'#566573';
const icoTipo=t=>/incapacidad/i.test(t)?'✚':/cita/i.test(t)?'⚕':/licencia/i.test(t)?'♥':/ruta/i.test(t)?'🚚':/extra/i.test(t)?'+':/marca/i.test(t)?'⌚':'•';
const nomPerm=p=>{const e=p.codigo!=null?emp(p.codigo):null;return e?e.nombre:(p.nombre||'(sin nombre)')};
function calcHoras(a,b){if(!a||!b)return null;const m=x=>{const [h,mi]=x.split(':').map(Number);return h*60+mi};let d=m(b)-m(a);if(d<0)d+=1440;return Math.round(d/60*100)/100}
function descargar(nombre,contenido,tipo){const b=new Blob([contenido],{type:tipo});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download=nombre;document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500)}
const csv=filas=>'\ufeff'+filas.map(r=>r.map(v=>{v=String(v??'');return /[;"\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v}).join(';')).join('\r\n');
const personaDeCod=c=>{if(!c||!CTX||!CTX.personas)return null;return CTX.personas().find(p=>String(p.codigo||'')===String(c))||null};
const solPend=()=>(D&&D.solicitudes||[]).filter(s=>esPend(s.estado));
const solParaMi=()=>solPend().filter(s=>(s.estado===PEND_RRHH&&yo('vacaciones'))||(s.estado===PEND_GER&&yo('vacAprobar')));

/* ===================== Servidor ===================== */
async function llamar(fn,...args){
  let r;try{r=await CTX.gcall(fn,CTX.token(),...args,CTX.actor())}catch(e){throw {error:e&&e.code||'RED',detalle:e&&e.detalle}}
  if(!r||r.ok===false)throw r||{error:'ERROR'};
  return r;
}
async function cargar(){try{const r=await llamar('apiVacEstado');D=r.datos;ERRCARGA=''}catch(e){ERRCARGA=msgErr(e)}CARGA=null;pintar();if(CTX&&CTX.contar)CTX.contar(D?solParaMi().length:0)}
async function guardar(ops,msg){
  try{const r=await llamar('apiVacGuardar',ops);D=r.datos;pintar();if(msg)toast(msg);return true}
  catch(e){toast(msgErr(e));return false}
}

/* ===================== Hoja emergente (la de Despacho) ===================== */
function hoja(html,ancho){
  const sh=document.getElementById('sheet');
  sh.innerHTML=`<div class="box vac-box" role="dialog" aria-modal="true" style="max-width:${ancho||640}px;width:min(${ancho||640}px,100%);max-height:92vh;overflow:auto">${html}</div>`;
  sh.hidden=false;sh.onclick=ev=>{if(ev.target===sh||ev.target.closest('[data-vx]'))cerrarHoja()};
  return sh.querySelector('.box');
}
function cerrarHoja(){const sh=document.getElementById('sheet');sh.hidden=true;sh.innerHTML=''}

/* ===================== Firma con el dedo o el mouse ===================== */
function firmaPad(cont){
  cont.innerHTML=`<div class="vac-firma"><canvas width="560" height="190"></canvas><div class="vac-firma-pie"><span class="note">Firme aquí con el dedo o el mouse</span><button type="button" class="btn small" data-firma-borrar>Borrar</button></div></div>`;
  const cv=cont.querySelector('canvas'),cx=cv.getContext('2d');let dib=false,hay=false,ult=null;
  cx.lineWidth=3;cx.lineCap='round';cx.lineJoin='round';cx.strokeStyle='#15202A';
  const pt=ev=>{const r=cv.getBoundingClientRect();return {x:(ev.clientX-r.left)*cv.width/r.width,y:(ev.clientY-r.top)*cv.height/r.height}};
  cv.addEventListener('pointerdown',ev=>{ev.preventDefault();dib=true;ult=pt(ev);try{cv.setPointerCapture(ev.pointerId)}catch(e){}cx.beginPath();cx.arc(ult.x,ult.y,1.4,0,7);cx.fillStyle='#15202A';cx.fill();hay=true});
  cv.addEventListener('pointermove',ev=>{if(!dib)return;ev.preventDefault();const p=pt(ev);cx.beginPath();cx.moveTo(ult.x,ult.y);cx.lineTo(p.x,p.y);cx.stroke();ult=p;hay=true});
  const fin=()=>{dib=false};cv.addEventListener('pointerup',fin);cv.addEventListener('pointercancel',fin);cv.addEventListener('pointerleave',fin);
  cont.querySelector('[data-firma-borrar]').onclick=()=>{cx.clearRect(0,0,cv.width,cv.height);hay=false};
  return {vacia:()=>!hay,png:()=>{if(!hay)return '';const o=document.createElement('canvas');o.width=420;o.height=142;const c2=o.getContext('2d');c2.drawImage(cv,0,0,o.width,o.height);return o.toDataURL('image/png')}};
}

/* ===================== Calendario para escoger fechas ===================== */
function selectorFechas(cont,op){
  // op: {cfg, marcas: [{desde,hasta,cls,titulo}], cambio(desde,hasta)}
  let mes=(op.inicio||F.hoy()).slice(0,7),desde='',hasta='';
  const c=makeCal(op.cfg),fer=Object.fromEntries((op.cfg.feriados||[]).map(f=>[f.fecha,f.nombre]));
  function pinta(){
    const [y,m]=mes.split('-').map(Number),ult=F.lastDay(y,m-1),prim=`${mes}-01`,off=(F.dow(prim)+6)%7,hoy=F.hoy();
    let h=`<div class="vac-sel-cab"><button type="button" class="btn small" data-m="-1" aria-label="Mes anterior">◀</button><b>${nombreMes(mes)}</b><button type="button" class="btn small" data-m="1" aria-label="Mes siguiente">▶</button></div><div class="vac-sel-g">`;
    h+=['L','K','M','J','V','S','D'].map(x=>`<div class="vac-sel-h">${x}</div>`).join('');
    for(let i=0;i<off;i++)h+='<div></div>';
    for(let d=1;d<=ult;d++){const s=`${mes}-${String(d).padStart(2,'0')}`;
      const en=desde&&(s===desde||(hasta&&s>=desde&&s<=hasta));const mk=(op.marcas||[]).find(x=>s>=x.desde&&s<=x.hasta);
      const cls=['vac-sel-d',!c.habil(s)?'nohab':'',fer[s]?'fer':'',c.bloqueado(s)?'blq':'',en?'en':'',s===desde||s===hasta?'borde':'',mk?mk.cls:'',s===hoy?'hoy':'',s<op.min?'pasado':''].join(' ');
      h+=`<button type="button" class="${cls}" data-d="${s}" ${s<op.min?'disabled':''} title="${esc(fer[s]||(mk?mk.titulo:'')||(c.bloqueado(s)?'Temporada alta':'')||'')}">${d}</button>`}
    h+='</div><div class="note" style="margin-top:6px">Toque el primer día y después el último. <span class="vac-ley fer"></span> feriado · <span class="vac-ley blq"></span> temporada alta · <span class="vac-ley tuyo"></span> ya tiene vacaciones</div>';
    cont.innerHTML=h;
  }
  cont.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;
    if(b.dataset.m){let [y,m]=mes.split('-').map(Number);m+=Number(b.dataset.m);if(m<1){m=12;y--}if(m>12){m=1;y++}mes=`${y}-${String(m).padStart(2,'0')}`;pinta();return}
    const s=b.dataset.d;if(!s)return;
    if(!desde||hasta||s<desde){desde=s;hasta=''}else hasta=s;
    pinta();op.cambio(desde,hasta||desde)});
  pinta();
  return {poner(a,b){desde=a||'';hasta=b&&b!==a?b:'';if(a)mes=a.slice(0,7);pinta()}};
}

/* ===================== Pintar (RRHH y Gerencia) ===================== */
const VISTAS=[['resumen','Resumen'],['solic','Solicitudes'],['colab','Colaboradores'],['salidas','Vacaciones'],['perm','Permisos e incidencias'],['plan','Plan de salidas'],['cal','Calendario'],['ajustes','Ajustes y respaldo']];
const CSS=`
#vac .vac-nav,#misvac .vac-nav{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px}
.vac-alto{color:var(--bad);font-weight:700}.vac-medio{color:var(--warn);font-weight:700}.vac-ok{color:var(--ok);font-weight:700}
#vac .n,#misvac .n{text-align:right;font-variant-numeric:tabular-nums;font-family:var(--mono)}
#vac .vac-bar{height:10px;border-radius:99px;background:var(--sunk);overflow:hidden}#vac .vac-bar i{display:block;height:100%;background:var(--accent);border-radius:99px}
#vac .vac-g2,#misvac .vac-g2{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:14px;margin-top:14px}
#vac .vac-tw,#misvac .vac-tw{overflow:auto;border:1px solid var(--line);border-radius:10px}
#vac .vac-tw table th{position:sticky;top:0;z-index:1}
#vac td .note,#misvac td .note{font-size:12px}
#vac tr.vac-inact td{opacity:.5}
#vac .vac-fil{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-bottom:12px}
#vac .vac-fil .field input,#vac .vac-fil .field select{font-size:16px;padding:9px 12px}
#vac .vac-fil .field>span{font-weight:600;font-size:14px}
#vac td select{padding:4px 8px;border:1px solid var(--line);border-radius:6px;background:var(--sunk)}
.vac-est{display:inline-block;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:700;white-space:nowrap;border:1px solid}
.vac-est.e-Planificada,.vac-est.e-Pendiente{background:var(--t-info);border-color:var(--t-info-b);color:var(--t-info-i)}
.vac-est.e-Aprobada{background:var(--t-ok);border-color:var(--t-ok-b);color:var(--t-ok-i)}
.vac-est.e-Disfrutada{background:var(--t-soft);border-color:var(--line);color:var(--ink)}
.vac-est.e-Anulada,.vac-est.e-Retirada{background:var(--t-soft);border-color:var(--line);color:var(--muted);text-decoration:line-through}
.vac-est.e-Rechazada{background:var(--t-bad);border-color:var(--t-bad-b);color:var(--t-bad-i)}
.vac-est.e-Pendientejefe,.vac-est.e-PendienteRRHH,.vac-est.e-PendienteGerencia{background:var(--t-warn);border-color:var(--t-warn-b);color:var(--warn)}
.vac-box .vac-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:10px}
.vac-box .field input,.vac-box .field select,.vac-box .field textarea{font-size:16px;padding:10px 12px}
.vac-box .field>span{font-weight:600}
.vac-box .actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.vac-aviso{border:1px solid var(--t-warn-b);background:var(--t-warn);border-radius:10px;padding:10px 14px;margin:10px 0}
.vac-aviso.bad{border-color:var(--t-bad-b);background:var(--t-bad)}
.vac-aviso.ok{border-color:var(--t-ok-b);background:var(--t-ok)}
.vac-firma{border:2px dashed var(--line);border-radius:10px;background:#fff;touch-action:none}
.vac-firma canvas{display:block;width:100%;height:auto;aspect-ratio:560/190;cursor:crosshair;touch-action:none}
.vac-firma-pie{display:flex;justify-content:space-between;align-items:center;padding:4px 8px;border-top:1px solid var(--line);background:var(--sunk);border-radius:0 0 8px 8px}
.vac-firmas{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.vac-firmas>div{border:1px solid var(--line);border-radius:8px;padding:6px;text-align:center;font-size:12px;min-height:86px}
.vac-firmas img{max-width:100%;height:54px;object-fit:contain;background:#fff;border-radius:4px}
.vac-sel-cab{display:flex;justify-content:space-between;align-items:center;margin-bottom:6px}
.vac-sel-g{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
.vac-sel-h{text-align:center;font-size:12px;font-weight:700;color:var(--muted)}
.vac-sel-d{min-height:40px;border:1px solid var(--line);border-radius:8px;background:var(--panel);font-weight:600;cursor:pointer;font-family:var(--mono)}
.vac-sel-d.nohab{color:var(--muted);background:var(--sunk)}
.vac-sel-d.fer{color:var(--bad);border-color:var(--t-bad-b)}
.vac-sel-d.blq{background:repeating-linear-gradient(45deg,var(--panel),var(--panel) 4px,var(--t-warn) 4px,var(--t-warn) 8px)}
.vac-sel-d.tuyo{box-shadow:inset 0 -4px 0 var(--ok)}
.vac-sel-d.en{background:var(--accent);color:var(--accent-ink);border-color:var(--accent)}
.vac-sel-d.borde{outline:2px solid var(--ink);outline-offset:1px}
.vac-sel-d.hoy{text-decoration:underline}
.vac-sel-d.pasado{opacity:.35;cursor:not-allowed}
.vac-ley{display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid var(--line);vertical-align:-2px}
.vac-ley.fer{border-color:var(--bad)}.vac-ley.blq{background:var(--t-warn)}.vac-ley.tuyo{box-shadow:inset 0 -3px 0 var(--ok)}
#vac .vac-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
#vac .vac-cal .h{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:var(--muted);text-align:center;padding:4px}
#vac .vac-cal .d{border:1px solid var(--line);border-radius:8px;min-height:92px;padding:4px;background:var(--panel);font-size:12px;overflow:hidden}
#vac .vac-cal .d.fuera{background:var(--sunk)}#vac .vac-cal .d.fer{background:var(--t-bad)}#vac .vac-cal .d.hoy{outline:2px solid var(--accent)}
#vac .vac-cal .d.blq{background-image:repeating-linear-gradient(45deg,transparent,transparent 5px,var(--t-warn) 5px,var(--t-warn) 10px)}
#vac .vac-cal .num{display:flex;justify-content:space-between;font-weight:700;font-family:var(--mono)}
#vac .vac-cal .tag{display:block;color:#fff;border-radius:4px;padding:1px 5px;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:11px;font-weight:600}
#vac .vac-cal .tag.perm{background:var(--panel);color:var(--ink);border:1px solid var(--line);border-left:4px solid}
#vac .vac-chipsel{display:flex;flex-wrap:wrap;gap:8px}
@media (max-width:700px){#vac .vac-cal .d{min-height:64px}#vac .vac-cal .tag{font-size:10px}}
`;
function css(){if(!document.getElementById('vac-css')){const st=document.createElement('style');st.id='vac-css';st.textContent=CSS;document.head.appendChild(st)}}
const est=e=>`<span class="vac-est e-${esc(String(e).replace(/\s/g,''))}">${esc(e)}</span>`;
function pintar(){
  if(!BOX)return;css();
  if(!D){BOX.innerHTML=`<div class="panel"><div class="note">${ERRCARGA?esc(ERRCARGA):'Cargando vacaciones…'}</div>${ERRCARGA?'<button class="btn" data-vac-reint style="margin-top:10px">Intentar de nuevo</button>':''}</div>`;return}
  const np=solParaMi().length;
  const nav=`<div class="vac-nav chips" role="tablist">${VISTAS.map(([k,t])=>`<button type="button" class="chip" style="--c:var(--ink)" data-vac-vista="${k}" aria-pressed="${VISTA===k}">${t}${k==='solic'&&np?`<span class="count" style="background:var(--bad)">${np}</span>`:''}</button>`).join('')}</div>`;
  BOX.innerHTML=`<div class="eyebrow">Recursos Humanos${D.actualizado?' · actualizado '+esc(fechaHora(D.actualizado)):''}</div>
    <h2 style="font-size:30px;margin:2px 0 12px">Control de Vacaciones</h2>${nav}<div id="vac-cont"></div>`;
  const c=$v('#vac-cont');
  if(!D.empleados.length&&VISTA!=='ajustes'){c.innerHTML=`<div class="panel"><b>Todavía no hay colaboradores.</b><div class="note">Cargue el respaldo .json de la herramienta de RRHH en <b>Ajustes y respaldo</b>.</div></div>`;return}
  ({resumen:vResumen,solic:vSolic,colab:vColab,salidas:vSalidas,perm:vPerm,plan:vPlan,cal:vCal,ajustes:vAjustes})[VISTA](c);
  if(CTX&&CTX.contar)CTX.contar(np);
}

/* ---------- Resumen ---------- */
function vResumen(c){
  const act=D.empleados.filter(e=>e.activo),h=F.hoy(),meta=D.cfg.plan.meta;
  const sh=act.map(e=>({e,s:saldoHoy(e),m:saldoMeta(e)}));
  const totHoy=sh.reduce((a,x)=>a+Math.max(0,x.s),0),totMeta=sh.reduce((a,x)=>a+Math.max(0,x.m),0);
  const mas12=sh.filter(x=>x.s>12).length,vale=v=>v.estado!=='Anulada';
  const fueraHoy=D.salidas.filter(v=>vale(v)&&v.desde<=h&&v.hasta>=h).sort((a,b)=>a.hasta<b.hasta?-1:1);
  const prox=D.salidas.filter(v=>vale(v)&&v.desde>h&&v.desde<=F.add(h,14)).sort((a,b)=>a.desde<b.desde?-1:1);
  const permHoy=D.permisos.filter(p=>p.desde<=h&&p.hasta>=h).length,pend=D.permisos.filter(p=>p.comprobante==='Pendiente').length;
  const top=[...sh].sort((a,b)=>b.s-a.s).slice(0,12),mx=Math.max(1,...top.map(x=>x.s)),np=solPend().length;
  const kpi=(v,l,cl)=>`<div class="kpi"><div class="v ${cl||''}">${v}</div><div class="l">${l}</div></div>`;
  c.innerHTML=`${np?`<div class="vac-aviso">Hay <b>${np}</b> solicitud${np==1?'':'es'} de vacaciones pendiente${np==1?'':'s'}. <button type="button" class="btn small" data-vac-vista="solic">Ver solicitudes</button></div>`:''}
  <div class="kpis">
    ${kpi(act.length,'Colaboradores activos')}${kpi(num(totHoy),'Días pendientes hoy ('+F.cr(h)+')')}
    ${meta?kpi(num(totMeta),'Pendientes al '+F.cr(meta)+' con lo programado'):''}
    ${kpi(mas12,'Con más de 12 días',mas12?'vac-alto':'')}${kpi(fueraHoy.length,'De vacaciones hoy')}
    ${kpi(permHoy,'Con permiso o incapacidad hoy')}${kpi(pend,'Comprobantes pendientes',pend?'vac-medio':'')}
  </div>
  <div class="vac-g2">
    <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">Mayores saldos hoy</h3>
      <table>${top.map(x=>`<tr><td>${esc(x.e.nombre)}<div class="note">${esc(x.e.area)}</div></td><td style="width:34%"><div class="vac-bar"><i style="width:${100*Math.max(0,x.s)/mx}%"></i></div></td><td class="n ${claseSaldo(x.s)}">${num(x.s)}</td>${meta?`<td class="n note">${num(x.m)} a la meta</td>`:''}</tr>`).join('')}</table></div>
    <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">De vacaciones hoy y próximos 14 días</h3>
      ${(fueraHoy.length+prox.length)?`<table><tr><th>Colaborador</th><th>Desde</th><th>Hasta</th><th class="n">Días</th><th>Estado</th></tr>
      ${[...fueraHoy,...prox].map(v=>{const e=emp(v.codigo);return `<tr><td>${esc(e?e.nombre:v.codigo)}<div class="note">${esc(e?e.area:'')}${v.desde<=h?' · <b>hoy fuera</b>':''}</div></td><td>${F.cr(v.desde)}</td><td>${F.cr(v.hasta)}</td><td class="n">${num(v.dias)}</td><td>${est(v.estado)}</td></tr>`}).join('')}</table>`
      :'<div class="note">No hay salidas registradas en este periodo.</div>'}</div>
  </div>`;
}

/* ---------- Solicitudes (firmas de RRHH y Gerencia) ---------- */
function vSolic(c){
  const todas=[...(D.solicitudes||[])].sort((a,b)=>b.creada-a.creada);
  const l=fSol.ver==='pend'?todas.filter(s=>esPend(s.estado)):todas;
  const fila=s=>{const e=emp(s.codigo),c2=cal(),antes=e?saldoEn(c2,e,D.salidas.filter(v=>v.solicitudId!==s.id),F.add(s.desde,-1),D.permisos):0;
    const puedoR=s.estado===PEND_RRHH&&yo('vacaciones'),puedoG=s.estado===PEND_GER&&yo('vacAprobar'),pend=esPend(s.estado);
    const f=s.firmas||{},paso=(t,x)=>`<span class="note">${x&&x.omitido?'➖':x?'✅':'⬜'} ${t}${x&&x.omitido?' · no aplica ('+esc(x.motivo)+')':x?' · '+esc(x.n)+' · '+esc(fechaHora(x.ts)):''}</span>`,jefesTxt=(s.jefes||[]).map(c=>{const p=personaDeCod(c);return p?p.nombre:c}).join(' o ');
    return `<div class="panel" style="display:grid;gap:8px">
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:start"><div><b style="font-size:18px">${esc(e?e.nombre:s.codigo)}</b><div class="note">${esc(e?(e.puesto||'')+' · '+e.area:'')}</div></div>${est(s.estado)}</div>
      <div style="font-size:16px">Del <b>${F.cr(s.desde)}</b> al <b>${F.cr(s.hasta)}</b> · <b>${num(s.dias)}</b> días hábiles · regresa el ${F.cr(cal().sigHabil(F.add(s.hasta,1)))}</div>
      <div class="note">Saldo antes: <b class="${claseSaldo(antes)}">${num(antes)}</b> · después: <b class="${antes-s.dias<0?'vac-alto':''}">${num(antes-s.dias)}</b>${antes-s.dias<0?' · <span class="vac-alto">pide más días de los que tiene</span>':''}${cal().bloqueado(s.desde)||cal().bloqueado(s.hasta)?' · <span class="vac-medio">cae en temporada alta</span>':''}</div>
      ${s.motivo?`<div><b>Motivo:</b> ${esc(s.motivo)}</div>`:''}
      ${s.rechazo?`<div class="vac-aviso bad"><b>Rechazada por ${esc(s.rechazo.n)}:</b> ${esc(s.rechazo.motivo)}</div>`:''}
      <div style="display:flex;flex-wrap:wrap;gap:12px">${paso('Colaborador',f.colab)}${paso('Jefe inmediato'+(jefesTxt&&!f.jefe?' ('+esc(jefesTxt)+')':''),f.jefe)}${paso('RRHH',f.rrhh)}${paso('Gerencia',f.gerencia)}</div>
      <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap">
        ${puedoR?`<button type="button" class="btn primary" data-sol-firmar="${s.id}" data-rol="rrhh">✍ Firmar como RRHH</button>`:''}
        ${puedoG?`<button type="button" class="btn primary" data-sol-firmar="${s.id}" data-rol="gerencia">✍ Aprobar y firmar (Gerencia)</button>`:''}
        ${pend&&(yo('vacaciones')||yo('vacAprobar'))?`<button type="button" class="btn danger" data-sol-rech="${s.id}">Rechazar</button>`:''}
        ${s.estado===PEND_JEFE?`<span class="note">Esperando la firma del jefe inmediato${jefesTxt?' ('+esc(jefesTxt)+')':''}: le sale en su pestaña «Mis vacaciones».</span>`:''}${s.estado===PEND_GER&&!yo('vacAprobar')?'<span class="note">Esperando la firma de Gerencia.</span>':''}
        ${s.estado===PEND_RRHH&&!yo('vacaciones')?'<span class="note">Esperando la firma de RRHH.</span>':''}
        <span style="flex:1"></span><button type="button" class="btn small" data-sol-bol="${s.id}">🖨 Boleta</button>
      </div></div>`};
  c.innerHTML=`<div class="vac-fil"><div class="seg"><button type="button" data-sol-ver="pend" aria-pressed="${fSol.ver==='pend'}">Pendientes (${solPend().length})</button><button type="button" data-sol-ver="todas" aria-pressed="${fSol.ver!=='pend'}">Todas (${todas.length})</button></div>
    <span class="note">Orden de firmas: colaborador → jefe inmediato → RRHH → Gerencia. Al aprobar Gerencia, la vacación queda registrada como «Aprobada».</span></div>
    ${l.length?`<div style="display:grid;gap:12px">${l.map(fila).join('')}</div>`:`<div class="panel"><div class="note">${fSol.ver==='pend'?'No hay solicitudes pendientes.':'Todavía nadie ha solicitado vacaciones desde «Mis vacaciones».'}</div></div>`}`;
}
function firmarSol(id,rol){
  const s=(D.solicitudes||[]).find(x=>x.id===id);if(!s)return;const e=emp(s.codigo);
  const b=hoja(`<div><div class="eyebrow">${rol==='rrhh'?'Firma de Recursos Humanos':'Aprobación de Gerencia'}</div><h3 style="font-size:22px">${esc(e?e.nombre:'')}</h3>
    <div class="note">Del ${F.cr(s.desde)} al ${F.cr(s.hasta)} · ${num(s.dias)} días hábiles${s.motivo?' · '+esc(s.motivo):''}</div></div>
    <div id="vf-pad"></div><div class="err" id="vf-err" role="alert"></div>
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="vf-ok">${rol==='rrhh'?'Firmar':'Aprobar y firmar'}</button></div>`,560);
  const pad=firmaPad(b.querySelector('#vf-pad'));
  b.querySelector('#vf-ok').onclick=async()=>{const er=b.querySelector('#vf-err');er.textContent='';if(pad.vacia()){er.textContent='Firme en el recuadro.';return}
    const bt=b.querySelector('#vf-ok');bt.disabled=true;
    try{const r=await llamar('apiVacFirmar',id,rol,pad.png());if(r.datos)D=r.datos;else await cargar();cerrarHoja();pintar();toast(rol==='rrhh'?'Firmado como RRHH. Ahora le toca a Gerencia.':`Vacaciones de ${e?e.nombre:''} aprobadas`)}
    catch(x){bt.disabled=false;er.textContent=msgErr(x)}};
}
function rechazarSol(id){
  const s=(D.solicitudes||[]).find(x=>x.id===id);if(!s)return;const e=emp(s.codigo);
  const b=hoja(`<div><div class="eyebrow">Rechazar solicitud</div><h3 style="font-size:22px">${esc(e?e.nombre:'')}</h3><div class="note">Del ${F.cr(s.desde)} al ${F.cr(s.hasta)}</div></div>
    <label class="field"><span>Motivo (lo verá el colaborador)</span><textarea id="vr-m" rows="3" maxlength="300"></textarea></label><div class="err" id="vr-err" role="alert"></div>
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn danger" id="vr-ok">Rechazar</button></div>`,520);
  b.querySelector('#vr-ok').onclick=async()=>{const m=b.querySelector('#vr-m').value.trim(),er=b.querySelector('#vr-err');if(!m){er.textContent='Escriba el motivo.';return}
    try{const r=await llamar('apiVacRechazar',id,m);if(r.datos)D=r.datos;else await cargar();cerrarHoja();pintar();toast('Solicitud rechazada')}catch(x){er.textContent=msgErr(x)}};
}

/* ---------- Colaboradores ---------- */
function vColab(c){
  const meta=D.cfg.plan.meta,q=fColab.q.trim().toLowerCase();
  const l=D.empleados.filter(e=>(fColab.inact||e.activo)&&(!fColab.area||e.area===fColab.area)&&(!q||(e.nombre+' '+e.codigo+' '+(e.puesto||'')+' '+(e.depto||'')+' '+(e.usuario||'')).toLowerCase().includes(q)));
  const filas=l.map(e=>({e,s:saldoHoy(e),p:programados(e),m:saldoMeta(e)}));
  if(fColab.orden==='saldo')filas.sort((a,b)=>b.s-a.s);else if(fColab.orden==='nombre')filas.sort((a,b)=>a.e.nombre.localeCompare(b.e.nombre));else filas.sort((a,b)=>a.e.codigo-b.e.codigo);
  const nAct=D.empleados.filter(e=>e.activo).length,sinU=D.empleados.filter(e=>e.activo&&!e.usuario).length;
  if(!$v('#vac-cq')){
    c.innerHTML=`<div class="panel">
      <div class="vac-fil">
        <label class="field" style="flex:1;min-width:220px"><span>Buscar</span><input id="vac-cq" type="search" autocomplete="off" placeholder="Nombre, código, puesto o departamento"></label>
        <label class="field"><span>Área</span><select id="vac-ca"><option value="">Todas</option>${areas().map(a=>`<option>${esc(a)}</option>`).join('')}</select></label>
        <label class="field"><span>Ordenar</span><select id="vac-co"><option value="saldo">Mayor saldo</option><option value="nombre">Nombre</option><option value="codigo">Código</option></select></label>
        <label style="display:flex;gap:6px;align-items:center;font-weight:600;min-height:44px"><input type="checkbox" id="vac-ci" style="width:20px;height:20px"> Ver inactivos</label>
        <button type="button" class="btn" data-vac-csv-saldos>⬇ Saldos (Excel)</button>
        <button type="button" class="btn primary" data-vac-nuevo>＋ Nuevo colaborador</button>
      </div>
      <div class="note" style="margin-bottom:10px">Saldo hoy = días disponibles según Planillas a la fecha de corte + 1 día por cada mes cumplido desde entonces − vacaciones registradas aquí.${sinU?` <b>${sinU} activos no tienen usuario de Despacho</b>: no pueden entrar a «Mis vacaciones».`:''}</div>
      <div id="vac-ctab"></div></div>`;
    $v('#vac-cq').value=fColab.q;$v('#vac-ca').value=fColab.area;$v('#vac-co').value=fColab.orden;$v('#vac-ci').checked=fColab.inact;
  }
  $v('#vac-ctab').innerHTML=`<div class="vac-tw" style="max-height:62vh"><table>
    <tr><th class="n">Código</th><th>Nombre</th><th>Usuario Despacho</th><th>Área (plan)</th><th class="n">Saldo hoy</th><th class="n">Programados</th>${meta?`<th class="n">Al ${F.cr(meta)}</th>`:''}<th>Ingreso</th><th>Corte Planillas</th><th></th></tr>
    ${filas.map(({e,s,p,m})=>{const pu=personaDeCod(e.usuario);return `<tr class="${e.activo?'':'vac-inact'}"><td class="n">${e.codigo}</td><td><b>${esc(e.nombre)}</b><div class="note">${esc(e.puesto||'Sin puesto')}${e.depto?' · '+esc(e.depto):''}${e.nota?' · '+esc(e.nota):''}${e.activo?'':' · inactivo'}</div></td>
      <td>${e.usuario?`<span class="mono">${esc(e.usuario)}</span><div class="note">${pu?esc(pu.nombre):'⚠ no existe en Despacho'}</div>`:'<span class="note">—</span>'}</td><td>${esc(e.area)}</td>
      <td class="n ${claseSaldo(s)}">${num(s)}</td><td class="n">${p?num(p):''}</td>${meta?`<td class="n ${claseSaldo(m)}">${num(m)}</td>`:''}<td>${F.cr(e.ingreso)}</td><td class="note">${F.cr(e.corte)} · ${num(e.disp)} días</td>
      <td><button type="button" class="btn small" data-vac-ed="${e.codigo}">Editar</button></td></tr>`}).join('')}
  </table></div>
  <div class="note" style="margin-top:8px">${filas.length} colaboradores mostrados · ${nAct} activos en total</div>`;
}
function editarEmp(codigo){
  const nuevo=codigo==null,e=nuevo?{codigo:'',nombre:'',puesto:'',depto:'',area:'General',ingreso:F.hoy(),disp:0,acum:0,disfr:0,corte:F.hoy(),nota:'',activo:true,usuario:''}:emp(codigo);
  if(!e)return;
  const deptos=[...new Set(D.empleados.map(x=>x.depto).filter(Boolean))].sort();
  const pers=(CTX.personas?CTX.personas():[]).filter(p=>p.codigo).sort((a,b)=>String(a.nombre).localeCompare(String(b.nombre)));
  const b=hoja(`<div><div class="eyebrow">Colaboradores</div><h3 style="font-size:24px">${nuevo?'Nuevo colaborador':esc(e.nombre)}</h3></div>
    <div class="vac-form">
      <label class="field"><span>Código en Planillas</span><input id="ve-cod" type="number" inputmode="numeric" value="${esc(e.codigo)}" ${nuevo?'':'disabled'}></label>
      <label class="field"><span>Activo</span><select id="ve-act"><option value="1">Sí, labora</option><option value="0" ${e.activo?'':'selected'}>No (inactivo)</option></select></label>
      <label class="field" style="grid-column:1/-1"><span>Nombre completo</span><input id="ve-nom" value="${esc(e.nombre)}"></label>
      <label class="field" style="grid-column:1/-1"><span>Usuario en Despacho (para «Mis vacaciones»)</span><select id="ve-usu"><option value="">— sin usuario —</option>${pers.map(p=>`<option value="${esc(p.codigo)}" ${String(p.codigo)===String(e.usuario||'')?'selected':''}>${esc(p.codigo)} · ${esc(p.nombre)}</option>`).join('')}${e.usuario&&!pers.some(p=>String(p.codigo)===String(e.usuario))?`<option value="${esc(e.usuario)}" selected>${esc(e.usuario)} · (no existe en Despacho)</option>`:''}</select></label>
      <label class="field"><span>Puesto</span><input id="ve-pue" value="${esc(e.puesto)}"></label>
      <label class="field"><span>Departamento</span><input id="ve-dep" list="vac-dl-dep" value="${esc(e.depto||'')}"><datalist id="vac-dl-dep">${deptos.map(a=>`<option>${esc(a)}</option>`).join('')}</datalist></label>
      <label class="field"><span>Área (para el plan)</span><input id="ve-area" list="vac-dl-area" value="${esc(e.area)}"><datalist id="vac-dl-area">${areas().map(a=>`<option>${esc(a)}</option>`).join('')}</datalist></label>
      <label class="field"><span>Fecha de ingreso</span><input id="ve-ing" type="date" value="${esc(e.ingreso)}"></label>
      <label class="field"><span>Días disponibles (Planillas)</span><input id="ve-disp" type="number" step="0.5" value="${esc(e.disp)}"></label>
      <label class="field"><span>Cálculo de Planillas hasta</span><input id="ve-cor" type="date" value="${esc(e.corte)}"></label>
      <label class="field" style="grid-column:1/-1"><span>Nota</span><input id="ve-nota" value="${esc(e.nota)}"></label>
    </div>
    <div class="note">Para actualizar con Planillas: copie «Días disponibles» y «Cálculo realizado hasta el día» de la pantalla Cálculo de Vacaciones. Las vacaciones registradas antes de esa fecha dejan de descontarse, porque Planillas ya las incluye.</div>
    <div class="err" id="ve-err" role="alert"></div>
    <div class="actions">${nuevo?'':'<button type="button" class="btn danger" id="ve-del">Borrar</button>'}<span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="ve-ok">Guardar</button></div>`,640);
  b.querySelector('#ve-ok').onclick=async()=>{
    const er=b.querySelector('#ve-err');er.textContent='';
    const cod=Number(b.querySelector('#ve-cod').value),nom=b.querySelector('#ve-nom').value.trim().toUpperCase(),usu=b.querySelector('#ve-usu').value;
    if(!cod||!nom){er.textContent='El código y el nombre son obligatorios.';return}
    if(nuevo&&emp(cod)){er.textContent='Ya existe un colaborador con ese código.';return}
    const otro=usu&&D.empleados.find(x=>x.usuario===usu&&x.codigo!==cod&&x.activo);
    if(otro){er.textContent=`Ese usuario ya está unido a ${otro.nombre}. Quíteselo primero.`;return}
    const pue=b.querySelector('#ve-pue').value.trim().toUpperCase(),disp=Number(b.querySelector('#ve-disp').value||0);
    const d={...e,codigo:cod,nombre:nom,puesto:pue,depto:b.querySelector('#ve-dep').value.trim().toUpperCase(),area:b.querySelector('#ve-area').value.trim()||areaDePuesto(pue),
      ingreso:b.querySelector('#ve-ing').value,disp,corte:b.querySelector('#ve-cor').value||F.hoy(),nota:b.querySelector('#ve-nota').value.trim(),activo:b.querySelector('#ve-act').value==='1',usuario:usu};
    if(nuevo){d.acum=disp;d.disfr=0}
    const bt=b.querySelector('#ve-ok');bt.disabled=true;
    if(await guardar([{c:'empleados',op:'set',data:d}],nuevo?`${nom} agregado`:`${nom} guardado`))cerrarHoja();else bt.disabled=false;
  };
  const del=b.querySelector('#ve-del');
  if(del)del.onclick=async()=>{if(!confirm(`¿Borrar a ${e.nombre}? Si ya no labora es mejor marcarlo como inactivo.`))return;
    if(await guardar([{c:'empleados',op:'del',codigo:e.codigo}],`${e.nombre} borrado`))cerrarHoja()};
}

/* ---------- Vacaciones (registro) ---------- */
function vSalidas(c){
  const q=fSal.q.trim().toLowerCase();
  let l=D.salidas.filter(v=>(!fSal.estado||v.estado===fSal.estado)&&(!fSal.mes||(v.desde.slice(0,7)<=fSal.mes&&v.hasta.slice(0,7)>=fSal.mes))&&(!q||((emp(v.codigo)||{}).nombre||'').toLowerCase().includes(q)));
  l.sort((a,b)=>a.desde<b.desde?-1:a.desde>b.desde?1:0);
  const meses=[...new Set(D.salidas.flatMap(v=>[v.desde.slice(0,7),v.hasta.slice(0,7)]))].sort();
  if(!$v('#vs-q')){
    c.innerHTML=`<div class="panel">
      <div class="vac-fil">
        <label class="field" style="flex:1;min-width:200px"><span>Buscar</span><input id="vs-q" type="search" autocomplete="off" placeholder="Nombre"></label>
        <label class="field"><span>Estado</span><select id="vs-e"><option value="">Todos</option>${ESTADOS.map(x=>`<option>${x}</option>`).join('')}</select></label>
        <label class="field"><span>Mes</span><select id="vs-m"><option value="">Todos</option>${meses.map(m=>`<option value="${m}">${nombreMes(m)}</option>`).join('')}</select></label>
        <button type="button" class="btn" data-vs-csv>⬇ Excel</button>
        <button type="button" class="btn primary" data-vs-nueva>＋ Registrar vacaciones</button>
      </div><div id="vs-tab"></div></div>`;
    $v('#vs-q').value=fSal.q;$v('#vs-e').value=fSal.estado;$v('#vs-m').value=fSal.mes;
  }
  const origen=v=>v.origen==='plan'?'Plan':v.origen==='excel'?'Excel':v.origen==='solicitud'?'Solicitud firmada':'Manual';
  $v('#vs-tab').innerHTML=l.length?`<div class="vac-tw" style="max-height:62vh"><table><tr><th>Colaborador</th><th>Desde</th><th>Hasta</th><th class="n">Días</th><th>Estado</th><th>Origen</th><th>Nota</th><th></th></tr>
    ${l.map(v=>{const e=emp(v.codigo);return `<tr><td><b>${esc(e?e.nombre:v.codigo)}</b><div class="note">${esc(e?e.area:'')}</div></td><td>${F.cr(v.desde)}</td><td>${F.cr(v.hasta)}</td><td class="n">${num(v.dias)}</td>
      <td><select data-vs-est="${v.id}" aria-label="Estado">${ESTADOS.map(x=>`<option ${x===v.estado?'selected':''}>${x}</option>`).join('')}</select></td>
      <td class="note">${origen(v)}${v.enPlanillas?'<br>No rebaja saldo':''}${v.aprobo?'<br>Aprobó '+esc(v.aprobo):''}</td><td class="note">${esc(v.nota||'')}</td>
      <td style="white-space:nowrap"><button type="button" class="btn small" data-vs-bol="${v.id}">🖨 Boleta</button> <button type="button" class="btn small" data-vs-ed="${v.id}">Editar</button></td></tr>`}).join('')}</table></div>
    <div class="note" style="margin-top:8px">${l.length} registros. La boleta es la constancia escrita de la concesión de vacaciones (art. 161 del Código de Trabajo).</div>`
    :'<div class="note">No hay vacaciones con estos filtros.</div>';
}
function editarSalida(id){
  const v=id?D.salidas.find(x=>x.id===id):null,nuevo=!v;
  const act=D.empleados.filter(e=>e.activo||(v&&e.codigo===v.codigo)).sort((a,b)=>a.nombre.localeCompare(b.nombre));
  const b=hoja(`<div><div class="eyebrow">Vacaciones</div><h3 style="font-size:24px">${nuevo?'Registrar vacaciones':'Editar vacaciones'}</h3></div>
    <div class="vac-form">
      <label class="field" style="grid-column:1/-1"><span>Colaborador</span><select id="vs-emp" ${nuevo?'':'disabled'}><option value="">Escoja…</option>${act.map(e=>`<option value="${e.codigo}" ${v&&v.codigo===e.codigo?'selected':''}>${esc(e.nombre)} (${e.codigo})</option>`).join('')}</select></label>
      <label class="field"><span>Desde</span><input type="date" id="vs-d" value="${v?v.desde:''}"></label>
      <label class="field"><span>Hasta</span><input type="date" id="vs-h" value="${v?v.hasta:''}"></label>
      <label class="field"><span>Estado</span><select id="vs-es">${ESTADOS.map(x=>`<option ${(v?v.estado:'Aprobada')===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label class="field" style="grid-column:1/-1"><span>Nota</span><input id="vs-n" value="${esc(v?v.nota:'')}" placeholder="Opcional"></label>
    </div><div id="vs-prev" class="note" style="min-height:20px"></div><div class="err" id="vs-err" role="alert"></div>
    <div class="actions">${nuevo?'':'<button type="button" class="btn danger" id="vs-del">Borrar</button>'}<span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="vs-ok">Guardar</button></div>`,600);
  const g=s=>b.querySelector(s);
  const prev=()=>{const e=emp(g('#vs-emp').value),d=g('#vs-d').value,h=g('#vs-h').value;if(!e||!d||!h||h<d){g('#vs-prev').textContent='';return}
    const c=cal(),dias=c.habilesEntre(d,h),otras=D.salidas.filter(x=>!v||x.id!==v.id),antes=saldoEn(c,e,otras,F.add(d,-1),D.permisos);
    const choque=otras.some(x=>x.codigo===e.codigo&&x.estado!=='Anulada'&&x.desde<=h&&x.hasta>=d);
    const incap=D.permisos.filter(p=>p.codigo===e.codigo&&TIPOS_BLOQUEAN.test(p.tipo)&&p.desde<=h&&p.hasta>=d);
    const misma=D.empleados.filter(x=>x.activo&&x.area===e.area&&x.codigo!==e.codigo&&otras.some(y=>y.codigo===x.codigo&&y.estado!=='Anulada'&&y.desde<=h&&y.hasta>=d)).length;
    g('#vs-prev').innerHTML=`<b>${dias}</b> días hábiles · saldo antes: ${num(antes)} · después: <b class="${antes-dias<0?'vac-alto':''}">${num(antes-dias)}</b> · regresa el ${F.cr(c.sigHabil(F.add(h,1)))}${antes-dias<0?' · <span class="vac-alto">excede el saldo</span>':''}${choque?' · <span class="vac-alto">choca con otra salida suya</span>':''}${incap.length?` · <span class="vac-alto">choca con ${esc(incap[0].tipo)}</span>`:''}${misma?` · ${misma} más de ${esc(e.area)} fuera esos días`:''}`};
  ['#vs-emp','#vs-d','#vs-h'].forEach(s=>g(s).onchange=prev);prev();
  g('#vs-ok').onclick=async()=>{const e=emp(g('#vs-emp').value),d=g('#vs-d').value,h=g('#vs-h').value,er=g('#vs-err');er.textContent='';
    if(!e||!d||!h){er.textContent='Escoja el colaborador y las fechas.';return}if(h<d){er.textContent='La fecha final es antes que la inicial.';return}
    const dias=cal().habilesEntre(d,h);if(!dias){er.textContent='En esas fechas no hay días hábiles.';return}
    const data={...(v||{origen:'manual'}),codigo:e.codigo,desde:d,hasta:h,dias,estado:g('#vs-es').value,nota:g('#vs-n').value.trim()};
    if(await guardar([{c:'salidas',op:'set',data}],nuevo?'Vacaciones registradas':'Vacaciones guardadas'))cerrarHoja()};
  const del=g('#vs-del');if(del)del.onclick=async()=>{if(!confirm('¿Borrar este registro? Si la salida no se dio, también puede marcarla como «Anulada».'))return;if(await guardar([{c:'salidas',op:'del',id:v.id}],'Registro borrado'))cerrarHoja()};
}

/* ---------- Boleta (con firmas si salió de una solicitud) ---------- */
async function boleta(v,sol){
  const w=window.open('','_blank');if(!w){toast('El navegador bloqueó la ventana de la boleta. Permita ventanas emergentes.');return}
  w.document.write('<p style="font-family:Arial">Preparando la boleta…</p>');
  const e=emp(v.codigo),c=cal(),antes=saldoEn(c,e,D.salidas.filter(x=>x.id!==v.id&&(!sol||x.solicitudId!==sol.id)),F.add(v.desde,-1),D.permisos);
  let firmas={},s=sol||(v.solicitudId?(D.solicitudes||[]).find(x=>x.id===v.solicitudId):null);
  if(s){try{const r=await llamar('apiVacFirmas',s.id);firmas=r.firmas||{};s=r.solicitud||s}catch(x){}}
  w.document.open();w.document.write(boletaHtml({e,desde:v.desde,hasta:v.hasta,dias:v.dias,antes,regresa:c.sigHabil(F.add(v.hasta,1)),nota:s?'':(v.nota||''),motivo:s?s.motivo:'',estado:s?s.estado:v.estado,firmas,quien:s?s.firmas:null,logo:CTX.logo?CTX.logo():''}));w.document.close();
}
function antiguedad(ing,hasta){if(!ing)return '';let y=Number(hasta.slice(0,4))-Number(ing.slice(0,4)),m=Number(hasta.slice(5,7))-Number(ing.slice(5,7));if(hasta.slice(8)<ing.slice(8))m--;if(m<0){m+=12;y--}if(y<0)return '';return (y?y+' año'+(y==1?'':'s'):'')+(y&&m?' y ':'')+(m||!y?m+' mes'+(m==1?'':'es'):'')}
function periodoVac(ing,f){if(!ing)return '';let y=Number(f.slice(0,4));if(f.slice(5)<ing.slice(5))y--;return `${y}-${y+1}`}
function boletaHtml(o){
  // Igual a la boleta de papel de RRHH: «Boleta de solicitud de vacaciones», media carta acostada.
  const fc=s=>s?`${s.slice(8,10)} / ${s.slice(5,7)} / ${s.slice(0,4)}`:'',hoy=F.hoy();
  const q=k=>o.quien&&o.quien[k],img=k=>o.firmas[k]?`<img src="${o.firmas[k]}" alt="Firma">`:'';
  const ok=o.estado==='Aprobada'||o.estado==='Disfrutada',no=o.estado==='Rechazada'||o.estado==='Anulada';
  const campo=(l,v,w)=>`<span class="c"><b>${l}:</b><span class="v" style="min-width:${w||120}px">${v??''}</span></span>`;
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>Boleta de solicitud de vacaciones · ${esc(o.e.nombre)}</title>
  <style>@page{size:8.5in 5.5in;margin:8mm 12mm}*{box-sizing:border-box}
  body{font-family:"Times New Roman",Times,serif;color:#222;margin:0;background:#fff}
  .hoja{width:100%;max-width:8.5in;margin:0 auto;padding:6mm 4mm 2mm;position:relative;overflow:hidden}
  .ola{position:absolute;left:2mm;top:1mm;width:60mm;height:12mm}
  .logo{text-align:center;margin-top:0}.logo img{height:12mm}
  h1{font-family:Arial,Helvetica,sans-serif;font-size:16px;text-align:center;margin:2mm 0 2.5mm;letter-spacing:.02em;color:#333}
  .fila{display:flex;flex-wrap:wrap;gap:2mm 9mm;margin:0 0 1.9mm;font-size:13.5px;align-items:flex-end}
  .c{display:inline-flex;align-items:flex-end;gap:2mm}.c b{white-space:nowrap}
  .v{border-bottom:1px solid #333;display:inline-block;padding:0 2mm 1px;font-family:Arial,Helvetica,sans-serif;font-size:13.5px;min-height:18px}
  .fi{display:inline-flex;align-items:flex-end;gap:2mm}.fi .v{min-width:56mm;height:10mm;position:relative}
  .fi .v img{position:absolute;left:2mm;bottom:1px;height:9.5mm;max-width:58mm;object-fit:contain}
  .q{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#666;align-self:flex-end;padding-bottom:2px}
  .chk{display:inline-block;width:12px;height:12px;border:1.3px solid #333;margin-right:3px;vertical-align:-1px;text-align:center;line-height:11px;font-size:11px;font-family:Arial}
  .pie{font-family:Arial,Helvetica,sans-serif;font-size:9px;color:#777;margin-top:3mm}
  .no{text-align:right;padding:8px;font-family:Arial}@media print{.no{display:none}}</style></head><body>
  <div class="no"><button onclick="print()" style="font-size:16px;padding:8px 16px">🖨 Imprimir (media carta)</button></div>
  <div class="hoja">
    <svg class="ola" viewBox="0 0 260 50" aria-hidden="true"><path d="M0 0H250C200 12 150 30 95 24C55 20 25 8 0 18Z" fill="#1B428C"/><path d="M0 18C25 8 55 20 95 24C150 30 200 12 250 0C215 24 160 42 100 40C55 38 25 28 0 34Z" fill="#0098D8"/><circle cx="6" cy="44" r="4" fill="#F2B705"/><circle cx="16" cy="45" r="4" fill="#E8590C"/></svg>
    <div class="logo">${o.logo?`<img src="${o.logo}" alt="Grupo ImpoHogar">`:'<b style="font-family:Arial;font-size:26px;color:#1B428C">GRUPO IMPOHOGAR</b>'}</div>
    <h1>BOLETA DE SOLICITUD DE VACACIONES</h1>
    <div class="fila">${campo('Empleado',esc(o.e.nombre),300)}${campo('Cédula',esc(o.e.cedula||''),120)}</div>
    <div class="fila">${campo('Puesto',esc(o.e.puesto||''),220)}${campo('Fecha de ingreso',fc(o.e.ingreso),130)}</div>
    <div class="fila">${campo('Antigüedad',esc(antiguedad(o.e.ingreso,o.desde||hoy)),110)}${campo('Días disponibles',num(o.antes),50)}${campo('Periodo',periodoVac(o.e.ingreso,o.desde||hoy),70)}</div>
    <div class="fila" style="margin-top:4mm">${campo('Días solicitados',num(o.dias),60)}${o.motivo?campo('Motivo',esc(o.motivo),260):''}</div>
    <div class="fila">${campo('Del',fc(o.desde),110)}${campo('al',fc(o.hasta),110)}${campo('Regresa',fc(o.regresa),110)}</div>
    <div class="fila">${campo('Saldo de vacaciones',num(o.antes-o.dias),60)}</div>
    <div class="fila"><span class="fi"><b>Colaborador(a) (firma):</b><span class="v">${img('colab')}</span></span>${q('colab')?`<span class="q">${esc(q('colab').n)} · ${esc(fechaHora(q('colab').ts))}</span>`:''}</div>
    <div class="fila">${campo('Jefe inmediato',esc(q('jefe')&&!q('jefe').omitido?q('jefe').n:''),120)}<span class="fi"><b>Firma:</b><span class="v">${img('jefe')}</span></span>${q('jefe')&&!q('jefe').omitido?`<span class="q">${esc(fechaHora(q('jefe').ts))}</span>`:''}</div>
    <div class="fila">${campo('Recursos Humanos',esc(q('rrhh')?q('rrhh').n:''),120)}<span class="fi"><b>Firma:</b><span class="v">${img('rrhh')}</span></span>${q('rrhh')?`<span class="q">${esc(fechaHora(q('rrhh').ts))}</span>`:''}</div>
    <div class="fila"><span><span class="chk">${ok?'✓':''}</span>Aprobado <span class="chk" style="margin-left:6px">${no?'✓':''}</span>No aprobado</span><span class="fi"><b>Firma:</b><span class="v">${img('gerencia')}</span></span>${q('gerencia')?`<span class="q">Gerencia · ${esc(q('gerencia').n)} · ${esc(fechaHora(q('gerencia').ts))}</span>`:''}</div>
    ${o.nota?`<div class="fila">${campo('Observaciones',esc(o.nota),420)}</div>`:''}
    <div class="pie">Emitida el ${F.cr(hoy)} desde Despacho y Rutas${Object.keys(o.firmas).length?' · firmas hechas en pantalla y guardadas con fecha y hora':''} · Art. 161 del Código de Trabajo.</div>
  </div></body></html>`;
}

/* ---------- Permisos e incidencias ---------- */
function vPerm(c){
  const q=fPer.q.trim().toLowerCase();
  const tipos=[...new Set([...(D.cfg.tiposPermiso||[]),...D.permisos.map(p=>p.tipo)])];
  let l=D.permisos.filter(p=>(!fPer.tipo||p.tipo===fPer.tipo)&&(!fPer.pend||p.comprobante==='Pendiente')&&(!fPer.mes||(p.desde.slice(0,7)<=fPer.mes&&p.hasta.slice(0,7)>=fPer.mes))&&(!q||nomPerm(p).toLowerCase().includes(q)));
  l.sort((a,b)=>a.desde<b.desde?1:a.desde>b.desde?-1:0);
  const meses=[...new Set(D.permisos.map(p=>p.desde.slice(0,7)))].sort().reverse();
  if(!$v('#vp-q')){
    c.innerHTML=`<div class="panel"><div class="vac-fil">
      <label class="field" style="flex:1;min-width:200px"><span>Buscar</span><input id="vp-q" type="search" autocomplete="off" placeholder="Nombre"></label>
      <label class="field"><span>Tipo</span><select id="vp-t"><option value="">Todos</option>${tipos.map(t=>`<option>${esc(t)}</option>`).join('')}</select></label>
      <label class="field"><span>Mes</span><select id="vp-m"><option value="">Todos</option>${meses.map(m=>`<option value="${m}">${nombreMes(m)}</option>`).join('')}</select></label>
      <label style="display:flex;gap:6px;align-items:center;font-weight:600;min-height:44px"><input type="checkbox" id="vp-p" style="width:20px;height:20px"> Solo comprobante pendiente</label>
      <button type="button" class="btn" data-vp-csv>⬇ Excel</button>
      <button type="button" class="btn primary" data-vp-nuevo>＋ Registrar</button>
    </div><div id="vp-tab"></div></div>`;
    $v('#vp-q').value=fPer.q;$v('#vp-t').value=fPer.tipo;$v('#vp-m').value=fPer.mes;$v('#vp-p').checked=fPer.pend;
  }
  $v('#vp-tab').innerHTML=l.length?`<div class="vac-tw" style="max-height:62vh"><table><tr><th>Fecha</th><th>Colaborador</th><th>Tipo</th><th>Horario</th><th class="n">Días</th><th class="n">Horas</th><th class="n">Extra</th><th>Goce</th><th>Comprobante</th><th>Observaciones</th><th></th></tr>
    ${l.map(p=>`<tr><td>${F.cr(p.desde)}${p.hasta!==p.desde?'<br><span class="note">al '+F.cr(p.hasta)+'</span>':''}</td><td><b>${esc(nomPerm(p))}</b>${p.codigo==null?'<div class="note">sin código</div>':''}</td>
      <td><span style="border-left:4px solid ${colorTipo(p.tipo)};padding-left:6px">${icoTipo(p.tipo)} ${esc(p.tipo)}</span>${Number(p.rebajaVac)>0?`<div class="note">rebaja ${num(p.rebajaVac)} de vacaciones</div>`:''}</td>
      <td class="note">${esc(p.horaSalida||'')}${p.horaRegreso?'–'+esc(p.horaRegreso):''}</td><td class="n">${num(p.dias)}</td><td class="n">${num(p.horas)}</td><td class="n">${num(p.horasExtra)}</td>
      <td class="note">${esc(p.goce||'')}</td><td class="${p.comprobante==='Pendiente'?'vac-medio':'note'}">${esc(p.comprobante||'')}</td><td class="note">${esc(p.obs||'')}${p.autorizado?'<br>Autorizó: '+esc(p.autorizado):''}</td>
      <td><button type="button" class="btn small" data-vp-ed="${p.id}">Editar</button></td></tr>`).join('')}</table></div>
    <div class="note" style="margin-top:8px">${l.length} registros. Las incapacidades y licencias bloquean esas fechas en el plan de vacaciones.</div>`:'<div class="note">No hay registros con estos filtros.</div>';
}
function editarPerm(id){
  const p=id?D.permisos.find(x=>x.id===id):null,nuevo=!p;
  const v=p||{codigo:null,nombre:'',tipo:'Permiso personal',desde:F.hoy(),hasta:F.hoy(),horaSalida:'',horaRegreso:'',dias:null,horas:null,horasExtra:null,goce:'Con goce',comprobante:'No aplica',autorizado:'',boleta:'',rebajaVac:0,obs:''};
  const act=D.empleados.filter(e=>e.activo||e.codigo===v.codigo).sort((a,b)=>a.nombre.localeCompare(b.nombre));
  const tipos=[...new Set([...(D.cfg.tiposPermiso||[]),v.tipo])];
  const opt=(arr,val)=>arr.map(x=>`<option ${x===val?'selected':''}>${esc(x)}</option>`).join('');
  const b=hoja(`<div><div class="eyebrow">Permisos e incidencias</div><h3 style="font-size:24px">${nuevo?'Registrar permiso, incapacidad o incidencia':'Editar registro'}</h3></div>
    <div class="vac-form">
      <label class="field" style="grid-column:1/-1"><span>Colaborador</span><select id="vp-emp"><option value="">— otra persona (escriba el nombre) —</option>${act.map(e=>`<option value="${e.codigo}" ${v.codigo===e.codigo?'selected':''}>${esc(e.nombre)} (${e.codigo})</option>`).join('')}</select></label>
      <label class="field" style="grid-column:1/-1" id="vp-nomw"><span>Nombre (si no está en la lista)</span><input id="vp-nom" value="${esc(v.nombre||'')}"></label>
      <label class="field"><span>Tipo</span><select id="vp-tipo">${opt(tipos,v.tipo)}</select></label>
      <label class="field"><span>Desde</span><input type="date" id="vp-d" value="${esc(v.desde)}"></label>
      <label class="field"><span>Hasta</span><input type="date" id="vp-h" value="${esc(v.hasta)}"></label>
      <label class="field"><span>Hora de salida</span><input type="time" id="vp-hs" value="${esc(v.horaSalida||'')}"></label>
      <label class="field"><span>Hora de regreso</span><input type="time" id="vp-hr" value="${esc(v.horaRegreso||'')}"></label>
      <label class="field"><span>Días</span><input type="number" step="0.5" id="vp-dias" value="${v.dias??''}"></label>
      <label class="field"><span>Horas</span><input type="number" step="0.25" id="vp-horas" value="${v.horas??''}"></label>
      <label class="field"><span>Horas extra</span><input type="number" step="0.25" id="vp-hx" value="${v.horasExtra??''}"></label>
      <label class="field"><span>Goce de salario</span><select id="vp-goce">${opt(['Con goce','Sin goce','No aplica'],v.goce||'No aplica')}</select></label>
      <label class="field"><span>Comprobante</span><select id="vp-comp">${opt(['Entregado','Pendiente','No aplica'],v.comprobante||'No aplica')}</select></label>
      <label class="field"><span>Autorizado por</span><input id="vp-aut" value="${esc(v.autorizado||'')}"></label>
      <label class="field"><span>N.º de boleta</span><input id="vp-bol" value="${esc(v.boleta||'')}"></label>
      <label class="field"><span>Rebajar de vacaciones (días)</span><input type="number" step="0.5" min="0" id="vp-reb" value="${Number(v.rebajaVac)||''}" placeholder="0"></label>
      <label class="field" style="grid-column:1/-1"><span>Observaciones</span><textarea id="vp-obs" rows="2">${esc(v.obs||'')}</textarea></label>
    </div><div id="vp-prev" class="note" style="min-height:18px"></div><div class="err" id="vp-err" role="alert"></div>
    <div class="actions">${nuevo?'':'<button type="button" class="btn danger" id="vp-del">Borrar</button>'}<span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="vp-ok">Guardar</button></div>`,720);
  const g=s=>b.querySelector(s);
  const nomw=()=>{g('#vp-nomw').hidden=!!g('#vp-emp').value};nomw();g('#vp-emp').onchange=()=>{nomw();prev()};
  const prev=()=>{const hs=g('#vp-hs').value,hr=g('#vp-hr').value,hh=calcHoras(hs,hr);if(hh!=null&&!g('#vp-horas').value)g('#vp-horas').placeholder=String(hh);
    const e=emp(g('#vp-emp').value),d=g('#vp-d').value,h=g('#vp-h').value||d;let t='';
    if(e&&d){const vac=D.salidas.filter(x=>x.codigo===e.codigo&&x.estado!=='Anulada'&&x.desde<=h&&x.hasta>=d);if(vac.length)t+=`<span class="vac-alto">Tiene vacaciones registradas en esas fechas.</span> `}
    if(d&&!g('#vp-dias').value&&!hs&&!hr)t+=`${cal().habilesEntre(d,h)} días hábiles en el rango.`;g('#vp-prev').innerHTML=t};
  ['#vp-d','#vp-h','#vp-hs','#vp-hr'].forEach(s=>g(s).onchange=prev);prev();
  g('#vp-ok').onclick=async()=>{const er=g('#vp-err');er.textContent='';const cod=g('#vp-emp').value?Number(g('#vp-emp').value):null,nom=g('#vp-nom').value.trim();
    const d=g('#vp-d').value,h=g('#vp-h').value||d;if(!cod&&!nom){er.textContent='Escoja el colaborador o escriba el nombre.';return}if(!d||h<d){er.textContent='Revise las fechas.';return}
    const hs=g('#vp-hs').value,hr=g('#vp-hr').value,nOr=x=>x===''?null:Number(x);
    let dias=nOr(g('#vp-dias').value),horas=nOr(g('#vp-horas').value);if(horas==null)horas=calcHoras(hs,hr);if(dias==null&&!hs&&!hr&&horas==null)dias=cal().habilesEntre(d,h);
    const data={...v,codigo:cod,nombre:cod?'':nom,tipo:g('#vp-tipo').value,desde:d,hasta:h,horaSalida:hs,horaRegreso:hr,dias,horas,horasExtra:nOr(g('#vp-hx').value),goce:g('#vp-goce').value,comprobante:g('#vp-comp').value,
      autorizado:g('#vp-aut').value.trim(),boleta:g('#vp-bol').value.trim(),rebajaVac:Number(g('#vp-reb').value)||0,obs:g('#vp-obs').value.trim(),origen:v.origen||'manual'};
    if(await guardar([{c:'permisos',op:'set',data}],nuevo?'Registro guardado':'Cambios guardados'))cerrarHoja()};
  const del=g('#vp-del');if(del)del.onclick=async()=>{if(!confirm('¿Borrar este registro?'))return;if(await guardar([{c:'permisos',op:'del',id:p.id}],'Registro borrado'))cerrarHoja()};
}

/* ---------- Plan de salidas ---------- */
function finDeMes(desde,n){const y=Number(desde.slice(0,4)),m=Number(desde.slice(5,7))-1+n-1;return F.str(new Date(Date.UTC(y,m+1,0)).getTime())}
function vPlan(c){
  const p=D.cfg.plan;
  if(!p.inicio||!p.meta){c.innerHTML=`<div class="panel"><div class="note">Ponga la fecha de inicio y la meta del plan en <b>Ajustes y respaldo</b>.</div></div>`;return}
  const sug=sugerirMaximos(D.cfg,D.empleados,D.salidas,p.meta,D.permisos);
  const metasCmp=[...new Set([finDeMes(p.inicio,1),finDeMes(p.inicio,2),p.meta])].filter(m=>m>p.inicio).sort();
  const cmp=metasCmp.map(m=>({m,s:sugerirMaximos(D.cfg,D.empleados,D.salidas,m,D.permisos)}));
  const totPers=sug.areas.reduce((a,x)=>a+x.personas,0),totDias=sug.areas.reduce((a,x)=>a+x.dias,0);
  c.innerHTML=`<div class="panel"><h3 style="font-size:22px">Parámetros del plan</h3>
    <div class="vac-fil" style="margin-top:8px">
      <label class="field"><span>Programar desde</span><input type="date" id="vpl-ini" value="${p.inicio}"></label>
      <label class="field"><span>Meta: saldo en 0 al</span><input type="date" id="vpl-meta" value="${p.meta}"></label>
      <label class="field"><span>Días máx. por bloque</span><input type="number" id="vpl-bq" min="1" value="${p.bloqueMax}" style="width:120px"></label>
      <label class="field"><span>Días de trabajo entre bloques</span><input type="number" id="vpl-sep" min="0" value="${p.separacion}" style="width:120px"></label>
    </div><div class="note">Solo colaboradores activos. La meta incluye lo que se sigue acumulando (1 día por mes). Hay ${sug.ventana} días hábiles disponibles entre ${F.cr(p.inicio)} y ${F.cr(p.meta)}.</div></div>
  <div class="vac-g2">
    <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">Personas fuera al mismo tiempo, por área</h3>
      <table><tr><th>Área</th><th class="n">Personas</th><th class="n">Días a gozar</th><th class="n">Mínimo</th><th class="n">Máximo permitido</th></tr>
      ${sug.areas.map(a=>`<tr><td><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${colorArea(a.area)};margin-right:6px"></i>${esc(a.area)}${a.imposible?' <span class="vac-alto" title="Alguien necesita más días que toda la ventana">⚠</span>':''}</td><td class="n">${a.personas}</td><td class="n">${a.dias}</td><td class="n">${a.minimo}</td>
        <td class="n"><input type="number" min="1" max="${a.personas}" data-vpl-max="${esc(a.area)}" value="${p.maxArea[a.area]||a.minimo}" style="width:70px;text-align:right;padding:4px 6px;border:1px solid var(--line);border-radius:6px" class="${(p.maxArea[a.area]||a.minimo)<a.minimo?'vac-alto':''}"></td></tr>`).join('')}
      <tr><td><b>Total</b></td><td class="n"><b>${totPers}</b></td><td class="n"><b>${totDias}</b></td><td></td><td></td></tr></table>
      <button type="button" class="btn small" data-vpl-auto style="margin-top:8px">Calcular límites automáticamente</button></div>
    <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">¿Qué tan rápido se llega a 0?</h3>
      <table><tr><th>Área</th>${cmp.map(x=>`<th class="n">Al ${F.cr(x.m)}<div class="note">${x.s.ventana} días háb.</div></th>`).join('')}</tr>
      ${sug.areas.map(a=>`<tr><td>${esc(a.area)} <span class="note">(${a.personas})</span></td>${cmp.map(x=>{const r=x.s.areas.find(z=>z.area===a.area)||{minimo:0,personas:a.personas};const pct=r.personas?r.minimo/r.personas:0;return `<td class="n ${pct>=.3?'vac-alto':pct>=.2?'vac-medio':''}">${r.minimo} fuera</td>`}).join('')}</tr>`).join('')}
      <tr><td><b>Total a la vez</b></td>${cmp.map(x=>`<td class="n"><b>${x.s.areas.reduce((a,z)=>a+z.minimo,0)}</b> de ${totPers}</td>`).join('')}</tr></table>
      <div class="note">Rojo: 30 % o más del área fuera a la vez. Ámbar: 20 % o más.</div></div>
  </div>
  <div class="panel" style="margin-top:14px"><h3 style="font-size:22px">Propuesta de salidas</h3>
    <div class="actions" style="display:flex;gap:8px;flex-wrap:wrap;margin:8px 0"><button type="button" class="btn primary" data-vpl-gen>Generar propuesta</button>${PROP?`<button type="button" class="btn" data-vpl-apl>Aplicar al calendario (${PROP.filter(x=>x.desde).length} salidas)</button><button type="button" class="btn" data-vpl-csv>⬇ Excel</button>`:''}</div>
    <div>${PROP?resumenProp():'<div class="note">Reparte los saldos en bloques, empezando por quien tiene más días, sin pasar el máximo por área. Las salidas registradas se respetan. Al aplicarla quedan como «Planificada».</div>'}</div></div>`;
}
function resumenProp(){
  const ok=PROP.filter(x=>x.desde),fuera=ok.filter(x=>x.fueraDeMeta),sin=PROP.filter(x=>x.sinEspacio),ult=ok.map(x=>x.hasta).sort().pop(),porMes={};
  for(const x of ok)(porMes[x.desde.slice(0,7)]=porMes[x.desde.slice(0,7)]||[]).push(x);
  return `${fuera.length||sin.length?`<div class="vac-aviso bad">${fuera.length} bloques terminan después de la meta${sin.length?` y ${sin.length} no encontraron espacio`:''}. Suba el máximo por área, aumente los días por bloque o mueva la meta.</div>`:`<div class="vac-aviso ok">Todos los saldos quedan en 0 al ${F.cr(D.cfg.plan.meta)}. La última salida termina el ${F.cr(ult)}.</div>`}
  <div class="vac-tw" style="max-height:55vh"><table><tr><th>Colaborador</th><th>Área</th><th>Desde</th><th>Hasta</th><th class="n">Días</th><th>Regresa</th><th></th></tr>
  ${Object.keys(porMes).sort().map(m=>`<tr><td colspan="7" style="background:var(--sunk);font-weight:700">${nombreMes(m)} · ${porMes[m].length} salidas</td></tr>`+porMes[m].map(x=>{const e=emp(x.codigo);return `<tr><td>${esc(e.nombre)}</td><td>${esc(e.area)}</td><td>${F.cr(x.desde)}</td><td>${F.cr(x.hasta)}</td><td class="n">${x.dias}</td><td>${F.cr(cal().sigHabil(F.add(x.hasta,1)))}</td><td>${x.fueraDeMeta?'<span class="vac-alto">Después de la meta</span>':''}</td></tr>`}).join('')).join('')}
  ${sin.map(x=>`<tr><td>${esc(emp(x.codigo).nombre)}</td><td>${esc(emp(x.codigo).area)}</td><td colspan="5" class="vac-alto">Sin espacio para ${x.dias} días</td></tr>`).join('')}</table></div>`;
}
function autoMaximos(cfg){
  const p=cfg.plan,sug=sugerirMaximos(cfg,D.empleados,D.salidas,p.meta,D.permisos);p.maxArea={};const tope={};
  for(const a of sug.areas){p.maxArea[a.area]=Math.max(1,a.minimo);tope[a.area]=a.personas}
  for(let i=0;i<20;i++){const pr=planificar(cfg,D.empleados,D.salidas,D.permisos);const malas=new Set(pr.filter(x=>x.fueraDeMeta||x.sinEspacio).map(x=>emp(x.codigo).area));let cambio=false;for(const a of malas)if(p.maxArea[a]<tope[a]){p.maxArea[a]++;cambio=true}if(!cambio)break}
}
async function guardarCfg(cfg,msg){PROP=null;return guardar([{c:'cfg',op:'set',data:cfg}],msg)}
const copiaCfg=()=>JSON.parse(JSON.stringify(D.cfg));

/* ---------- Calendario ---------- */
function vCal(c){
  if(!calMes){const prim=D.salidas.filter(v=>v.estado!=='Anulada').map(v=>v.desde).sort()[0];calMes=(prim&&prim>F.hoy()?prim:F.hoy()).slice(0,7)}
  const cc=cal(),[y,m]=calMes.split('-').map(Number),primero=`${calMes}-01`,ult=F.lastDay(y,m-1),fer=Object.fromEntries(D.cfg.feriados.map(f=>[f.fecha,f.nombre])),off=(F.dow(primero)+6)%7;
  const vis=D.salidas.filter(v=>v.estado!=='Anulada'&&(!calArea||(emp(v.codigo)||{}).area===calArea));
  const visP=calPerm?D.permisos.filter(p=>!calArea||(p.codigo!=null&&(emp(p.codigo)||{}).area===calArea)):[];
  const celdas=[];for(let i=0;i<off;i++)celdas.push('<div class="d fuera" aria-hidden="true"></div>');
  let maxDia=0,sumDia=0,nh=0;
  for(let d=1;d<=ult;d++){const s=`${calMes}-${String(d).padStart(2,'0')}`,hab=cc.habil(s);
    const hoy=vis.filter(v=>v.desde<=s&&v.hasta>=s).map(v=>({v,e:emp(v.codigo)})).filter(x=>x.e).sort((a,b)=>a.e.area.localeCompare(b.e.area)||a.e.nombre.localeCompare(b.e.nombre));
    if(hab){maxDia=Math.max(maxDia,hoy.length);sumDia+=hoy.length;nh++}
    const cls=['d',fer[s]?'fer':'',cc.bloqueado(s)?'blq':'',!D.cfg.workDays.includes(F.dow(s))?'fuera':'',s===F.hoy()?'hoy':''].join(' ');
    celdas.push(`<div class="${cls}"><div class="num"><span>${d}</span>${hoy.length&&hab?`<span class="note">${hoy.length}</span>`:''}</div>${fer[s]?`<div class="note" style="color:var(--bad)">${esc(fer[s])}</div>`:''}
      ${hab?hoy.map(x=>`<span class="tag" style="background:${colorArea(x.e.area)}" title="${esc(x.e.nombre)} · ${esc(x.e.area)} · ${F.cr(x.v.desde)} al ${F.cr(x.v.hasta)} · ${esc(x.v.estado)}">${esc(corto(x.e.nombre))}</span>`).join(''):''}
      ${visP.filter(p=>p.desde<=s&&p.hasta>=s&&(hab||p.desde===s)).map(p=>`<span class="tag perm" style="border-left-color:${colorTipo(p.tipo)}" title="${esc(p.tipo)} · ${esc(nomPerm(p))}${p.obs?' · '+esc(p.obs):''}">${icoTipo(p.tipo)} ${esc(corto(nomPerm(p)))}</span>`).join('')}</div>`)}
  const ars=areas();
  c.innerHTML=`<div class="panel"><div class="vac-fil" style="align-items:center">
    <button type="button" class="btn small" data-vc-m="-1" aria-label="Mes anterior">◀</button><b style="font-family:var(--display);font-size:24px;text-transform:uppercase;min-width:200px;text-align:center">${nombreMes(calMes)}</b><button type="button" class="btn small" data-vc-m="1" aria-label="Mes siguiente">▶</button>
    <button type="button" class="btn small" data-vc-hoy>Hoy</button>
    <label class="field"><span>Área</span><select id="vc-area"><option value="">Todas</option>${ars.map(a=>`<option ${a===calArea?'selected':''}>${esc(a)}</option>`).join('')}</select></label>
    <label style="display:flex;gap:6px;align-items:center;font-weight:600"><input type="checkbox" id="vc-perm" ${calPerm?'checked':''} style="width:20px;height:20px"> Permisos e incapacidades</label>
    <span style="flex:1"></span><span class="note">Máximo ${maxDia} de vacaciones el mismo día · promedio ${nh?(sumDia/nh).toFixed(1):0}</span></div>
    <div class="note" style="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:8px">${ars.map(a=>`<span><i style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${colorArea(a)};margin-right:4px"></i>${esc(a)}</span>`).join('')}</div>
    <div class="vac-cal">${['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'].map(x=>`<div class="h">${x}</div>`).join('')}${celdas.join('')}</div></div>`;
}

/* ---------- Ajustes y respaldo ---------- */
function vAjustes(c){
  const dn=['Dom','Lun','Mar','Mié','Jue','Vie','Sáb'],cfg=D.cfg;
  c.innerHTML=`<div class="vac-g2" style="margin-top:0">
    <div class="panel"><h3 style="font-size:22px">Días laborales</h3>
      <div class="vac-chipsel" style="margin:8px 0">${[1,2,3,4,5,6,0].map(d=>`<button type="button" class="chip" style="--c:var(--ink)" data-va-wd="${d}" aria-pressed="${cfg.workDays.includes(d)}">${dn[d]}</button>`).join('')}</div>
      <div class="note">Las vacaciones se cuentan en días hábiles: con 1 día por mes, lo usual es lunes a sábado.</div>
      <h3 style="font-size:20px;margin-top:14px">Temporadas bloqueadas</h3>
      <table>${cfg.bloqueos.map((b,i)=>`<tr><td>${F.cr(b.desde)} al ${F.cr(b.hasta)}</td><td>${esc(b.motivo)}</td><td><button type="button" class="btn small danger" data-va-bdel="${i}" aria-label="Quitar">×</button></td></tr>`).join('')||'<tr><td class="note">Ninguna</td></tr>'}</table>
      <div class="vac-fil" style="margin-top:8px"><label class="field"><span>Desde</span><input type="date" id="va-bd"></label><label class="field"><span>Hasta</span><input type="date" id="va-bh"></label><label class="field" style="flex:1"><span>Motivo</span><input id="va-bm" placeholder="Ej. inventario"></label><button type="button" class="btn" data-va-badd>Agregar</button></div></div>
    <div class="panel"><h3 style="font-size:22px">Feriados</h3>
      <div class="vac-tw" style="max-height:260px;margin-top:8px"><table>${[...cfg.feriados].sort((a,b)=>a.fecha<b.fecha?-1:1).map(f=>`<tr><td>${F.cr(f.fecha)}</td><td>${esc(f.nombre)}</td><td><button type="button" class="btn small danger" data-va-fdel="${f.fecha}" aria-label="Quitar">×</button></td></tr>`).join('')}</table></div>
      <div class="vac-fil" style="margin-top:8px"><label class="field"><span>Fecha</span><input type="date" id="va-fd"></label><label class="field" style="flex:1"><span>Nombre</span><input id="va-fn"></label><button type="button" class="btn" data-va-fadd>Agregar</button></div>
      <div class="note">Revise cada año el calendario oficial del MTSS: algunos feriados se trasladan al lunes.</div></div>
  </div>
  <div class="vac-g2">
    <div class="panel"><h3 style="font-size:22px">Tipos de permiso e incidencia</h3>
      <div class="vac-chipsel" style="margin:8px 0">${cfg.tiposPermiso.map((t,i)=>`<span class="chip" style="--c:${colorTipo(t)};border-color:${colorTipo(t)}">${esc(t)} <button type="button" data-va-tdel="${i}" style="border:0;background:none;cursor:pointer;font-weight:700" aria-label="Quitar ${esc(t)}">×</button></span>`).join('')}</div>
      <div class="vac-fil"><label class="field" style="flex:1"><span>Nuevo tipo</span><input id="va-tn" placeholder="Ej. Duelo"></label><button type="button" class="btn" data-va-tadd>Agregar</button></div>
      <div class="note">Los tipos con «Incapacidad» o «Licencia» bloquean esas fechas en el plan y salen como aviso en Alisto.</div></div>
    <div class="panel" style="grid-column:1/-1"><h3 style="font-size:22px">Jefes inmediatos por área</h3>
      <div class="note" style="margin:4px 0 10px">El jefe firma primero las solicitudes de su área, desde su pestaña «Mis vacaciones». Si un área tiene varios, basta la firma de uno. Si no tiene, la solicitud pasa directo a RRHH.</div>
      <table><tr><th>Área</th><th class="n">Personas</th><th>Jefe(s)</th><th>Agregar</th></tr>${areas().map(a=>{const js=(cfg.jefes||{})[a]||[],n=D.empleados.filter(e=>e.activo&&e.area===a).length;
        return `<tr><td><b>${esc(a)}</b></td><td class="n">${n}</td><td>${js.map(c=>{const p=personaDeCod(c);return `<span class="chip" style="--c:var(--ink);min-height:32px;padding:3px 10px">${esc(p?p.nombre:c)} <span class="note mono">${esc(c)}</span> <button type="button" data-va-jdel="${esc(a)}|${esc(c)}" style="border:0;background:none;cursor:pointer;font-weight:700" aria-label="Quitar">×</button></span>`}).join(' ')||'<span class="note">— sin jefe (pasa a RRHH)</span>'}</td>
        <td><select data-va-jadd="${esc(a)}" style="padding:6px 8px;border:1px solid var(--line);border-radius:6px;background:var(--sunk)"><option value="">＋ jefe…</option>${(CTX.personas?CTX.personas():[]).filter(p=>p.codigo&&!js.includes(String(p.codigo))).sort((x,y)=>String(x.nombre).localeCompare(String(y.nombre))).map(p=>`<option value="${esc(p.codigo)}">${esc(p.nombre)} (${esc(p.codigo)})</option>`).join('')}</select></td></tr>`}).join('')}</table></div>
    <div class="panel"><h3 style="font-size:22px">Respaldo</h3>
      <div class="note" style="margin:6px 0 10px">Los datos viven en el servidor de Despacho (con copia automática diaria de cómo estaba todo). El respaldo .json es el mismo formato de la herramienta anterior de RRHH.</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px"><button type="button" class="btn" data-va-desc>⬇ Descargar respaldo (.json)</button>
        <label class="btn">⬆ Cargar respaldo<input type="file" id="va-carg" accept=".json,application/json" hidden></label>
        <button type="button" class="btn" data-va-hist>🕘 Últimos cambios</button></div></div>
  </div>`;
}
async function historial(){
  let r;try{r=await llamar('apiVacHistorial')}catch(e){toast(msgErr(e));return}
  const b=hoja(`<div><div class="eyebrow">Vacaciones</div><h3 style="font-size:24px">Últimos cambios</h3></div>
    <div class="vac-tw" style="max-height:50vh"><table>${(r.log||[]).map(x=>`<tr><td class="note" style="white-space:nowrap">${esc(fechaHora(x.ts))}</td><td><b>${esc(x.quien)}</b></td><td>${esc(x.que)}</td></tr>`).join('')||'<tr><td class="note">Sin cambios todavía.</td></tr>'}</table></div>
    ${(r.copias||[]).length||r.previo?`<div><b>Volver a como estaba:</b><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${r.previo?'<button type="button" class="btn small" data-va-rest="previo">Antes de la última carga de respaldo</button>':''}${(r.copias||[]).slice().reverse().map(d=>`<button type="button" class="btn small" data-va-rest="${d}">Inicio del ${F.cr(d)}</button>`).join('')}</div></div>`:''}
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cerrar</button></div>`,760);
  b.addEventListener('click',async ev=>{const x=ev.target.closest('[data-va-rest]');if(!x)return;const k=x.dataset.vaRest;
    if(!confirm(`¿Volver todo a como estaba ${k==='previo'?'antes de la última carga de respaldo':'al inicio del '+F.cr(k)}? Lo que se cambió después se pierde (queda en la copia de hoy).`))return;
    try{const r2=await llamar('apiVacRestaurar',k);D=r2.datos;cerrarHoja();pintar();toast('Listo: se restauró la copia')}catch(e){toast(msgErr(e))}});
}

/* ===================== Eventos (RRHH) ===================== */
function eventos(){
  BOX.addEventListener('click',async ev=>{const t=ev.target;let b;
    if((b=t.closest('[data-vac-vista]'))){VISTA=b.dataset.vacVista;try{sessionStorage.setItem('despacho.vac.vista',VISTA)}catch(e){}pintar();return}
    if(t.closest('[data-vac-reint]')){D=null;ERRCARGA='';pintar();cargar();return}
    if(t.closest('[data-vac-nuevo]')){editarEmp(null);return}
    if((b=t.closest('[data-vac-ed]'))){editarEmp(Number(b.dataset.vacEd));return}
    if(t.closest('[data-vac-csv-saldos]')){descargar(`saldos_vacaciones_${F.hoy()}.csv`,csv([['Código','Nombre','Usuario Despacho','Puesto','Departamento','Área','Ingreso','Saldo hoy','Programados','Saldo a la meta','Activo'],...D.empleados.map(e=>[e.codigo,e.nombre,e.usuario||'',e.puesto,e.depto,e.area,F.cr(e.ingreso),num(saldoHoy(e)),num(programados(e)),num(saldoMeta(e)),e.activo?'Sí':'No'])]),'text/csv;charset=utf-8');return}
    // Solicitudes
    if((b=t.closest('[data-sol-ver]'))){fSol.ver=b.dataset.solVer;pintar();return}
    if((b=t.closest('[data-sol-firmar]'))){firmarSol(b.dataset.solFirmar,b.dataset.rol);return}
    if((b=t.closest('[data-sol-rech]'))){rechazarSol(b.dataset.solRech);return}
    if((b=t.closest('[data-sol-bol]'))){const s=D.solicitudes.find(x=>x.id===b.dataset.solBol);if(s)boleta(D.salidas.find(v=>v.id===s.salidaId)||{codigo:s.codigo,desde:s.desde,hasta:s.hasta,dias:s.dias,estado:s.estado,nota:'',id:'_'},s);return}
    // Vacaciones
    if(t.closest('[data-vs-nueva]')){editarSalida(null);return}
    if((b=t.closest('[data-vs-ed]'))){editarSalida(b.dataset.vsEd);return}
    if((b=t.closest('[data-vs-bol]'))){const v=D.salidas.find(x=>x.id===b.dataset.vsBol);if(v)boleta(v);return}
    if(t.closest('[data-vs-csv]')){descargar(`vacaciones_${F.hoy()}.csv`,csv([['Código','Nombre','Área','Desde','Hasta','Días hábiles','Estado','Origen','Nota'],...D.salidas.map(v=>{const e=emp(v.codigo)||{};return [v.codigo,e.nombre,e.area,F.cr(v.desde),F.cr(v.hasta),num(v.dias),v.estado,v.origen,v.nota]})]),'text/csv;charset=utf-8');return}
    // Permisos
    if(t.closest('[data-vp-nuevo]')){editarPerm(null);return}
    if((b=t.closest('[data-vp-ed]'))){editarPerm(b.dataset.vpEd);return}
    if(t.closest('[data-vp-csv]')){descargar(`permisos_${F.hoy()}.csv`,csv([['Desde','Hasta','Código','Nombre','Tipo','Salida','Regreso','Días','Horas','Horas extra','Goce','Comprobante','Autorizó','Boleta','Rebaja vacaciones','Observaciones'],...D.permisos.map(p=>[F.cr(p.desde),F.cr(p.hasta),p.codigo??'',nomPerm(p),p.tipo,p.horaSalida,p.horaRegreso,num(p.dias),num(p.horas),num(p.horasExtra),p.goce,p.comprobante,p.autorizado,p.boleta,num(p.rebajaVac),p.obs])]),'text/csv;charset=utf-8');return}
    // Plan
    if(t.closest('[data-vpl-auto]')){const cfg=copiaCfg();autoMaximos(cfg);await guardarCfg(cfg,'Límites calculados');return}
    if(t.closest('[data-vpl-gen]')){const cfg=copiaCfg();const sug=sugerirMaximos(cfg,D.empleados,D.salidas,cfg.plan.meta,D.permisos);let cambio=false;for(const a of sug.areas)if(!cfg.plan.maxArea[a.area]){cfg.plan.maxArea[a.area]=a.minimo;cambio=true}
      if(cambio)await guardarCfg(cfg);PROP=planificar(D.cfg,D.empleados,D.salidas,D.permisos);pintar();return}
    if(t.closest('[data-vpl-csv]')&&PROP){descargar('propuesta_vacaciones.csv',csv([['Código','Nombre','Área','Desde','Hasta','Días hábiles','Observación'],...PROP.map(x=>{const e=emp(x.codigo);return [x.codigo,e.nombre,e.area,F.cr(x.desde),F.cr(x.hasta),x.dias,x.sinEspacio?'Sin espacio':x.fueraDeMeta?'Después de la meta':'']})]),'text/csv;charset=utf-8');return}
    if(t.closest('[data-vpl-apl]')&&PROP){const prev=D.salidas.filter(v=>v.origen==='plan'&&v.estado==='Planificada');
      if(!confirm(`Se agregarán ${PROP.filter(x=>x.desde).length} salidas como «Planificada».`+(prev.length?` Antes se quitan ${prev.length} planificadas de una propuesta anterior (las aprobadas o disfrutadas se mantienen).`:'')+' ¿Continuar?'))return;
      const resto=D.salidas.filter(v=>!(v.origen==='plan'&&v.estado==='Planificada')),nueva=planificar(D.cfg,D.empleados,resto,D.permisos);
      const ops=[...prev.map(v=>({c:'salidas',op:'del',id:v.id})),...nueva.filter(x=>x.desde).map(x=>({c:'salidas',op:'set',data:{codigo:x.codigo,desde:x.desde,hasta:x.hasta,dias:x.dias,estado:'Planificada',origen:'plan',nota:x.fueraDeMeta?'Después de la meta':''}}))];
      for(let i=0;i<ops.length;i+=180){if(!await guardar(ops.slice(i,i+180)))return}
      PROP=null;VISTA='cal';calMes=D.cfg.plan.inicio.slice(0,7);pintar();toast('Propuesta aplicada');return}
    // Calendario
    if((b=t.closest('[data-vc-m]'))){let [y,m]=calMes.split('-').map(Number);m+=Number(b.dataset.vcM);if(m<1){m=12;y--}if(m>12){m=1;y++}calMes=`${y}-${String(m).padStart(2,'0')}`;pintar();return}
    if(t.closest('[data-vc-hoy]')){calMes=F.hoy().slice(0,7);pintar();return}
    // Ajustes
    if((b=t.closest('[data-va-wd]'))){const cfg=copiaCfg(),d=Number(b.dataset.vaWd);cfg.workDays=cfg.workDays.includes(d)?cfg.workDays.filter(x=>x!==d):[...cfg.workDays,d];if(!cfg.workDays.length)return;await guardarCfg(cfg,'Días laborales guardados');return}
    if((b=t.closest('[data-va-bdel]'))){const cfg=copiaCfg();cfg.bloqueos.splice(Number(b.dataset.vaBdel),1);await guardarCfg(cfg,'Temporada quitada');return}
    if(t.closest('[data-va-badd]')){const d=$v('#va-bd').value,h=$v('#va-bh').value;if(!d||!h||h<d){toast('Revise las fechas de la temporada');return}const cfg=copiaCfg();cfg.bloqueos.push({desde:d,hasta:h,motivo:$v('#va-bm').value.trim()||'Bloqueado'});await guardarCfg(cfg,'Temporada agregada');return}
    if((b=t.closest('[data-va-fdel]'))){const cfg=copiaCfg();cfg.feriados=cfg.feriados.filter(f=>f.fecha!==b.dataset.vaFdel);await guardarCfg(cfg,'Feriado quitado');return}
    if(t.closest('[data-va-fadd]')){const d=$v('#va-fd').value;if(!d){toast('Escoja la fecha del feriado');return}const cfg=copiaCfg();cfg.feriados.push({fecha:d,nombre:$v('#va-fn').value.trim()||'Feriado'});await guardarCfg(cfg,'Feriado agregado');return}
    if((b=t.closest('[data-va-tdel]'))){const cfg=copiaCfg(),i=Number(b.dataset.vaTdel);if(!confirm(`¿Quitar el tipo «${cfg.tiposPermiso[i]}»? Los registros que ya lo usan no cambian.`))return;cfg.tiposPermiso.splice(i,1);await guardarCfg(cfg,'Tipo quitado');return}
    if(t.closest('[data-va-tadd]')){const n=$v('#va-tn').value.trim();if(!n||D.cfg.tiposPermiso.includes(n))return;const cfg=copiaCfg();cfg.tiposPermiso.push(n);await guardarCfg(cfg,'Tipo agregado');return}
    if((b=t.closest('[data-va-jdel]'))){const [a,c]=b.dataset.vaJdel.split('|'),cfg=copiaCfg();cfg.jefes=cfg.jefes||{};cfg.jefes[a]=(cfg.jefes[a]||[]).filter(x=>x!==c);if(!cfg.jefes[a].length)delete cfg.jefes[a];await guardarCfg(cfg,'Jefe quitado');return}
    if(t.closest('[data-va-desc]')){const o={version:1,empleados:D.empleados,salidas:D.salidas,cfg:D.cfg,actualizado:D.actualizado,permisos:D.permisos,solicitudes:D.solicitudes};descargar(`respaldo_vacaciones_${F.hoy()}.json`,JSON.stringify(o,null,1),'application/json');return}
    if(t.closest('[data-va-hist]')){historial();return}
  });
  BOX.addEventListener('input',ev=>{const id=ev.target.id;
    if(id==='vac-cq'){fColab.q=ev.target.value;vColab($v('#vac-cont'))}
    else if(id==='vs-q'){fSal.q=ev.target.value;vSalidas($v('#vac-cont'))}
    else if(id==='vp-q'){fPer.q=ev.target.value;vPerm($v('#vac-cont'))}});
  BOX.addEventListener('change',async ev=>{const t=ev.target,id=t.id;
    if(id==='vac-ca'){fColab.area=t.value;vColab($v('#vac-cont'))}
    else if(id==='vac-co'){fColab.orden=t.value;vColab($v('#vac-cont'))}
    else if(id==='vac-ci'){fColab.inact=t.checked;vColab($v('#vac-cont'))}
    else if(id==='vs-e'){fSal.estado=t.value;vSalidas($v('#vac-cont'))}
    else if(id==='vs-m'){fSal.mes=t.value;vSalidas($v('#vac-cont'))}
    else if(id==='vp-t'){fPer.tipo=t.value;vPerm($v('#vac-cont'))}
    else if(id==='vp-m'){fPer.mes=t.value;vPerm($v('#vac-cont'))}
    else if(id==='vp-p'){fPer.pend=t.checked;vPerm($v('#vac-cont'))}
    else if(t.dataset.vsEst){const v=D.salidas.find(x=>x.id===t.dataset.vsEst);if(v)await guardar([{c:'salidas',op:'set',data:{...v,estado:t.value}}],'Estado cambiado')}
    else if(id==='vc-area'){calArea=t.value;pintar()}
    else if(id==='vc-perm'){calPerm=t.checked;pintar()}
    else if(['vpl-ini','vpl-meta','vpl-bq','vpl-sep'].includes(id)){const cfg=copiaCfg();if(id==='vpl-ini'&&t.value)cfg.plan.inicio=t.value;if(id==='vpl-meta'&&t.value)cfg.plan.meta=t.value;if(id==='vpl-bq')cfg.plan.bloqueMax=Math.max(1,Number(t.value)||12);if(id==='vpl-sep')cfg.plan.separacion=Math.max(0,Number(t.value)||0);await guardarCfg(cfg)}
    else if(t.dataset.vaJadd!==undefined&&t.value){const cfg=copiaCfg(),a=t.dataset.vaJadd;cfg.jefes=cfg.jefes||{};cfg.jefes[a]=[...(cfg.jefes[a]||[]),t.value];await guardarCfg(cfg,'Jefe agregado')}
    else if(t.dataset.vplMax){const cfg=copiaCfg();cfg.plan.maxArea[t.dataset.vplMax]=Math.max(1,Number(t.value)||1);await guardarCfg(cfg)}
    else if(id==='va-carg'){const f=t.files[0];if(!f)return;let d;try{d=JSON.parse(await f.text())}catch(e){toast('Ese archivo no se pudo leer');return}
      if(!d||!Array.isArray(d.empleados)||!Array.isArray(d.salidas)){toast('Ese archivo no es un respaldo de vacaciones');return}
      if(!confirm(`El respaldo trae ${d.empleados.length} colaboradores, ${d.salidas.length} vacaciones y ${(d.permisos||[]).length} permisos. Reemplaza lo que hay ahora (las solicitudes y los usuarios unidos se conservan, y lo de ahora queda guardado por si hay que volver). ¿Continuar?`))return;
      try{const r=await llamar('apiVacImportar',d);D=r.datos;pintar();toast('Respaldo cargado')}catch(e){toast(msgErr(e))}}
  });
}

/* ===================== Mis vacaciones (todos los colaboradores) ===================== */
let MBOX=null,MCTX=null,MD=null,MERR='',MCARGA=null;
async function mCargar(){try{const r=await MCTX.gcall('apiVacMias',MCTX.token(),MCTX.actor());if(!r||r.ok===false)throw r;MD=r;MERR=''}catch(e){MERR=msgErr(e&&(e.error?e:{error:e.code}))}MCARGA=null;mPintar()}
function mJefeHtml(){
  const l=(MD&&MD.porFirmar)||[];if(!l.length)return '';
  return `<div class="panel" style="margin-bottom:14px;border-color:var(--t-warn-b)"><h3 style="font-size:22px;margin-bottom:6px">✍ Para firmar como jefe inmediato (${l.length})</h3>
    <div class="note" style="margin-bottom:6px">Solicitudes de su área. Después de su firma pasan a Recursos Humanos y a Gerencia.</div>
    ${l.map(s=>`<div style="border-top:1px solid var(--line);padding:10px 0;display:grid;gap:4px">
      <div><b>${esc(s.nombre)}</b> <span class="note">${esc(s.puesto||'')}</span></div>
      <div>Del <b>${F.cr(s.desde)}</b> al <b>${F.cr(s.hasta)}</b> · <b>${num(s.dias)}</b> días hábiles${s.motivo?' · '+esc(s.motivo):''}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn primary" data-mj-firmar="${s.id}">✍ Firmar como jefe</button><button type="button" class="btn danger" data-mj-rech="${s.id}">Rechazar</button></div></div>`).join('')}</div>`;
}
function mJefeFirmar(id){
  const s=(MD.porFirmar||[]).find(x=>x.id===id);if(!s)return;
  const b=hoja(`<div><div class="eyebrow">Firma del jefe inmediato</div><h3 style="font-size:22px">${esc(s.nombre)}</h3><div class="note">Del ${F.cr(s.desde)} al ${F.cr(s.hasta)} · ${num(s.dias)} días hábiles${s.motivo?' · '+esc(s.motivo):''}</div></div>
    <div id="mj-pad"></div><div class="err" id="mj-err" role="alert"></div>
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="mj-ok">Firmar</button></div>`,560);
  const pad=firmaPad(b.querySelector('#mj-pad'));
  b.querySelector('#mj-ok').onclick=async()=>{const er=b.querySelector('#mj-err');er.textContent='';if(pad.vacia()){er.textContent='Firme en el recuadro.';return}
    const bt=b.querySelector('#mj-ok');bt.disabled=true;
    try{const r=await MCTX.gcall('apiVacFirmar',MCTX.token(),id,'jefe',pad.png(),MCTX.actor());if(!r||r.ok===false)throw r;cerrarHoja();MCTX.toast('Firmado. Ahora pasa a Recursos Humanos.');mCargar()}
    catch(x){bt.disabled=false;er.textContent=msgErr(x&&x.error?x:{error:x&&x.code})}};
}
function mJefeRechazar(id){
  const s=(MD.porFirmar||[]).find(x=>x.id===id);if(!s)return;
  const b=hoja(`<div><div class="eyebrow">Rechazar solicitud</div><h3 style="font-size:22px">${esc(s.nombre)}</h3><div class="note">Del ${F.cr(s.desde)} al ${F.cr(s.hasta)}</div></div>
    <label class="field"><span>Motivo (lo verá el colaborador)</span><textarea id="mj-m" rows="3" maxlength="300"></textarea></label><div class="err" id="mj-err2" role="alert"></div>
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn danger" id="mj-rok">Rechazar</button></div>`,520);
  b.querySelector('#mj-rok').onclick=async()=>{const m=b.querySelector('#mj-m').value.trim(),er=b.querySelector('#mj-err2');if(!m){er.textContent='Escriba el motivo.';return}
    try{const r=await MCTX.gcall('apiVacRechazar',MCTX.token(),id,m,MCTX.actor());if(!r||r.ok===false)throw r;cerrarHoja();MCTX.toast('Solicitud rechazada');mCargar()}catch(x){er.textContent=msgErr(x&&x.error?x:{error:x&&x.code})}};
}
function mPintar(){
  if(!MBOX)return;css();
  if(!MD){MBOX.innerHTML=`<div class="panel"><div class="note">${MERR?esc(MERR):'Cargando sus vacaciones…'}</div>${MERR?'<button class="btn" data-mv-reint style="margin-top:10px">Intentar de nuevo</button>':''}</div>`;return}
  if(!MD.vinculado){MBOX.innerHTML=`${mJefeHtml()}<div class="panel" style="max-width:640px"><h2 style="font-size:28px">Mis vacaciones</h2><div class="vac-aviso">Su usuario (${esc(MD.nombre)}) todavía no está unido a su expediente de Planillas. Avísele a <b>David en Recursos Humanos</b> para que lo una, y aquí va a ver su saldo y podrá pedir vacaciones.</div></div>`;return}
  const e={...MD.empleado},cfg={...MD.cfg,plan:{}},c=makeCal(cfg),h=F.hoy();
  const saldo=saldoEn(c,e,MD.salidas,h,MD.permisos);
  const futuras=MD.salidas.filter(v=>v.estado!=='Anulada'&&v.hasta>=h).sort((a,b)=>a.desde<b.desde?-1:1);
  const pasadas=MD.salidas.filter(v=>v.estado!=='Anulada'&&v.hasta<h).sort((a,b)=>a.desde<b.desde?1:-1).slice(0,8);
  const sols=[...MD.solicitudes].sort((a,b)=>b.creada-a.creada);
  const progr=futuras.reduce((a,v)=>a+c.habilesEntre(F.max(v.desde,F.add(h,1)),v.hasta),0);
  const paso=(s)=>s.estado===PEND_JEFE?'Esperando la firma de su jefe inmediato':s.estado===PEND_RRHH?'Esperando la firma de Recursos Humanos':s.estado===PEND_GER?'RRHH ya firmó · esperando a Gerencia':s.estado==='Aprobada'?'¡Aprobada! Ya puede imprimir la boleta':s.estado==='Rechazada'?'Rechazada'+(s.rechazo?': '+s.rechazo.motivo:''):s.estado;
  MBOX.innerHTML=`${mJefeHtml()}<div class="eyebrow">${esc(e.nombre)} · ${esc(e.puesto||'')}</div><h2 style="font-size:30px;margin:2px 0 12px">Mis vacaciones</h2>
    <div class="kpis">
      <div class="kpi"><div class="v ${saldo<0?'vac-alto':''}">${num(saldo)}</div><div class="l">Días disponibles hoy</div></div>
      <div class="kpi"><div class="v">${num(progr)}</div><div class="l">Días ya programados</div></div>
      ${futuras.length?(()=>{const fin=futuras.map(v=>v.hasta).sort().pop(),q=saldoEn(c,e,MD.salidas,fin,MD.permisos);return `<div class="kpi"><div class="v ${q<0?'vac-alto':''}">${num(q)}</div><div class="l">Le quedan al terminar lo programado (${F.cr(fin)})</div></div>`})():''}
      <div class="kpi"><div class="v">${sols.filter(s=>esPend(s.estado)).length}</div><div class="l">Solicitudes en trámite</div></div>
    </div>
    <div style="margin:14px 0"><button type="button" class="btn primary big" data-mv-sol>🌴 Solicitar vacaciones</button></div>
    <div class="note" style="margin-bottom:10px">Se gana 1 día por cada mes trabajado. Los días se cuentan hábiles: no cuentan domingos ni feriados. Su saldo sale del cálculo de Planillas del ${F.cr(e.corte)}.</div>
    <div class="vac-g2" style="margin-top:0">
      <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">Mis solicitudes</h3>
        ${sols.length?sols.map(s=>`<div style="border-top:1px solid var(--line);padding:10px 0;display:grid;gap:4px">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Del ${F.cr(s.desde)} al ${F.cr(s.hasta)} · ${num(s.dias)} días</b>${est(s.estado)}</div>
          <div class="note">${esc(paso(s))}${s.motivo?' · '+esc(s.motivo):''}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">${s.estado==='Aprobada'?`<button type="button" class="btn small" data-mv-bol="${s.id}">🖨 Boleta</button>`:''}${esPend(s.estado)?`<button type="button" class="btn small danger" data-mv-ret="${s.id}">Retirar solicitud</button>`:''}</div></div>`).join(''):'<div class="note">Todavía no ha solicitado vacaciones desde aquí.</div>'}</div>
      <div class="panel"><h3 style="font-size:22px;margin-bottom:8px">Mis vacaciones programadas</h3>
        ${futuras.length?`<table><tr><th>Desde</th><th>Hasta</th><th class="n">Días</th><th>Estado</th></tr>${futuras.map(v=>`<tr><td>${F.cr(v.desde)}</td><td>${F.cr(v.hasta)}</td><td class="n">${num(v.dias)}</td><td>${est(v.estado)}</td></tr>`).join('')}</table>`:'<div class="note">No tiene vacaciones programadas.</div>'}
        ${pasadas.length?`<h3 style="font-size:18px;margin:14px 0 6px">Las últimas que tomó</h3><table>${pasadas.map(v=>`<tr><td>${F.cr(v.desde)} al ${F.cr(v.hasta)}</td><td class="n">${num(v.dias)} días</td></tr>`).join('')}</table>`:''}</div>
    </div>`;
}
function mSolicitar(){
  const e=MD.empleado,cfg={...MD.cfg,plan:{}},c=makeCal(cfg),h=F.hoy(),saldo=saldoEn(c,e,MD.salidas,h,MD.permisos);
  let desde='',hasta='';
  const b=hoja(`<div><div class="eyebrow">Mis vacaciones</div><h3 style="font-size:24px">Solicitar vacaciones</h3><div class="note">Tiene <b>${num(saldo)}</b> días disponibles hoy.</div></div>
    <div id="ms-cal"></div>
    <div class="vac-form"><label class="field"><span>Desde</span><input type="date" id="ms-d" min="${F.add(h,-30)}"></label><label class="field"><span>Hasta</span><input type="date" id="ms-h" min="${F.add(h,-30)}"></label></div>
    <div id="ms-res" class="note" style="min-height:22px"></div>
    <label class="field"><span>Motivo</span><textarea id="ms-mot" rows="2" maxlength="300" placeholder="Ej. viaje familiar, trámite, descanso"></textarea></label>
    <div><b>Su firma</b><div id="ms-pad" style="margin-top:6px"></div></div>
    <div class="err" id="ms-err" role="alert"></div>
    <div class="actions"><span style="flex:1"></span><button type="button" class="btn" data-vx>Cancelar</button><button type="button" class="btn primary" id="ms-ok">Enviar solicitud</button></div>`,620);
  const g=s=>b.querySelector(s),pad=firmaPad(g('#ms-pad'));
  const marcas=MD.salidas.filter(v=>v.estado!=='Anulada').map(v=>({desde:v.desde,hasta:v.hasta,cls:'tuyo',titulo:'Ya tiene vacaciones'})).concat(MD.solicitudes.filter(s=>esPend(s.estado)).map(s=>({desde:s.desde,hasta:s.hasta,cls:'tuyo',titulo:'Solicitud en trámite'})));
  const res=()=>{g('#ms-d').value=desde;g('#ms-h').value=hasta;if(!desde||!hasta||hasta<desde){g('#ms-res').textContent='Escoja las fechas en el calendario.';return}
    const dias=c.habilesEntre(desde,hasta),antes=saldoEn(c,e,MD.salidas,F.add(desde,-1),MD.permisos),blq=cfg.bloqueos.find(x=>x.desde<=hasta&&x.hasta>=desde);
    g('#ms-res').innerHTML=`<b style="font-size:16px">${dias} días hábiles</b> · del ${fechaLarga(desde)} al ${fechaLarga(hasta)} · regresa el ${fechaLarga(c.sigHabil(F.add(hasta,1)))} · le quedarían <b class="${antes-dias<0?'vac-alto':''}">${num(antes-dias)}</b> días`+
      (antes-dias<0?'<div class="vac-aviso">Está pidiendo más días de los que tiene. Igual puede enviarla: Gerencia decide.</div>':'')+(blq?`<div class="vac-aviso">Esas fechas caen en temporada alta (${esc(blq.motivo)}). Igual puede enviarla: Gerencia decide.</div>`:'')+(dias<1?'<div class="vac-aviso bad">En esas fechas no hay días hábiles.</div>':'')};
  const sel=selectorFechas(g('#ms-cal'),{cfg,marcas,min:F.add(h,-30),cambio:(a,z)=>{desde=a;hasta=z;res()}});
  g('#ms-d').onchange=()=>{desde=g('#ms-d').value;if(!hasta||hasta<desde)hasta=desde;sel.poner(desde,hasta);res()};
  g('#ms-h').onchange=()=>{hasta=g('#ms-h').value;if(!desde||desde>hasta)desde=hasta;sel.poner(desde,hasta);res()};
  res();
  g('#ms-ok').onclick=async()=>{const er=g('#ms-err');er.textContent='';
    if(!desde||!hasta||hasta<desde){er.textContent='Escoja las fechas.';return}if(c.habilesEntre(desde,hasta)<1){er.textContent='En esas fechas no hay días hábiles.';return}
    if(pad.vacia()){er.textContent='Falta su firma: firme en el recuadro.';return}
    const bt=g('#ms-ok');bt.disabled=true;
    try{const r=await MCTX.gcall('apiVacSolicitar',MCTX.token(),{desde,hasta,motivo:g('#ms-mot').value.trim(),firma:pad.png()},MCTX.actor());if(!r||r.ok===false)throw r;
      cerrarHoja();MCTX.toast('Solicitud enviada. Aquí mismo va a ver cuando firmen su jefe, RRHH y Gerencia.');mCargar()}
    catch(x){bt.disabled=false;er.textContent=msgErr(x&&x.error?x:{error:x&&x.code})}};
}
async function mBoleta(id){
  const s=MD.solicitudes.find(x=>x.id===id);if(!s)return;
  const w=window.open('','_blank');if(!w){MCTX.toast('El navegador bloqueó la ventana de la boleta.');return}w.document.write('<p style="font-family:Arial">Preparando la boleta…</p>');
  let firmas={};try{const r=await MCTX.gcall('apiVacFirmas',MCTX.token(),id,MCTX.actor());if(r&&r.ok!==false)firmas=r.firmas||{}}catch(e){}
  const e=MD.empleado,cfg={...MD.cfg,plan:{}},c=makeCal(cfg),antes=saldoEn(c,e,MD.salidas.filter(v=>v.solicitudId!==s.id),F.add(s.desde,-1),MD.permisos);
  w.document.open();w.document.write(boletaHtml({e,desde:s.desde,hasta:s.hasta,dias:s.dias,antes,regresa:c.sigHabil(F.add(s.hasta,1)),nota:'',motivo:s.motivo,estado:s.estado,firmas,quien:s.firmas,logo:MCTX.logo?MCTX.logo():''}));w.document.close();
}
function mEventos(){
  MBOX.addEventListener('click',async ev=>{const t=ev.target;let b;
    if(t.closest('[data-mv-reint]')){MD=null;MERR='';mPintar();mCargar();return}
    if(t.closest('[data-mv-sol]')){mSolicitar();return}
    if((b=t.closest('[data-mj-firmar]'))){mJefeFirmar(b.dataset.mjFirmar);return}
    if((b=t.closest('[data-mj-rech]'))){mJefeRechazar(b.dataset.mjRech);return}
    if((b=t.closest('[data-mv-bol]'))){mBoleta(b.dataset.mvBol);return}
    if((b=t.closest('[data-mv-ret]'))){if(!confirm('¿Retirar esta solicitud?'))return;try{const r=await MCTX.gcall('apiVacRetirar',MCTX.token(),b.dataset.mvRet,MCTX.actor());if(!r||r.ok===false)throw r;MCTX.toast('Solicitud retirada');mCargar()}catch(x){MCTX.toast(msgErr(x&&x.error?x:{error:x&&x.code}))}}
  });
}

window.VacacionesModulo={
  mostrar(box,ctx){
    CTX=ctx;
    if(BOX!==box){BOX=box;eventos();try{VISTA=sessionStorage.getItem('despacho.vac.vista')||'resumen'}catch(e){}}
    pintar();
    if(!CARGA)CARGA=cargar();   // siempre trae lo último al abrir la pestaña
  },
  mias(box,ctx){
    MCTX=ctx;if(!CTX)CTX=ctx;
    if(MBOX!==box){MBOX=box;mEventos()}
    mPintar();
    if(!MCARGA)MCARGA=mCargar();
  },
  _motor:{F,makeCal,acumulaciones,saldoEn,planificar,sugerirMaximos}
};
})();
