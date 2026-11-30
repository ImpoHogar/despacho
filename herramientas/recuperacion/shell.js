/* Despacho y Rutas · módulo «Recuperación de clientes» (solo Ventas y administración).
   Los datos los calcula el agente de Interakzion una vez al día; la gestión queda en el servidor con quién la hizo.
   Este archivo lo arma herramientas/armar_recuperacion.py (estilos.css + logica.js + shell.js). */
(function(){
"use strict";
const CSS=/*CSS*/"";
let R=null,CTX=null,TOKEN=null,GER=false,PROMOS=null,DATA={},GES={},INFO={},PERMITIDOS=[],CARGADO={};
const $id=i=>R?R.querySelector('#rc-'+i):null;
const hoyCR=()=>new Date(Date.now()-6*3600e3).toISOString().slice(0,10);
const COD={PERFUMERIA:'P',BODEGA:'B'},DEP={P:'PERFUMERIA',B:'BODEGA'};
const ERR={SIN_PERMISO:'No tiene permiso para este departamento',SESION:'Su sesión venció',DATOS:'Datos incompletos',RED:'Sin conexión con el servidor'};
const msgErr=e=>ERR[(e&&(e.error||e.code))]||String((e&&(e.error||e.code||e.detalle))||e||'error');
/*LOGICA*/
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
  PERMITIDOS=(r.deptos||[]).map(d=>DEP[d]);GER=r.gerencia===true;INFO[dept]=r.info||null;GES[dept]=r.gestion||{};
  if(!r.datos){DATA[dept]=null;renderDept();renderInfo();$id('kpis').innerHTML='';$id('tabs').innerHTML='';$id('ctrls').style.display='none';$id('note').style.display='none';
    $id('tablezone').innerHTML='<div class="empty">Todavía no hay datos de '+(dept==='PERFUMERIA'?'Perfumería':'Bodega')+'. El agente de Interakzion los manda cada mañana desde las 6 a. m.</div>';return}
  try{DATA[dept]=JSON.parse(r.datos);if(r.gerencia!==true)delete DATA[dept].saldo}catch(e){$id('tablezone').innerHTML='<div class="empty">Los datos llegaron dañados. Avísele a Luis Emilio.</div>';return}
  CARGADO[dept]=true;TODAY=hoyCR();$id('note').style.display='';renderInfo();renderAll();if(GER&&PROMOS===null)cargarPromos()}
async function cargarPromos(){if(!GER)return;let r;try{r=await CTX.gcall('apiRecPromos',CTX.token(),CTX.actor())}catch(e){r=e}
  if(!r||r.ok===false||r.code)return;PROMOS=r.promos||[];renderDept();if(st.vista==='apr')renderAll()}
async function gestionarEn(d,cod,accion,valor){let r;const pr=(PROMOS||[]).find(x=>x.depto===d&&x.cod===cod)||{};
  try{r=await CTX.gcall('apiRecGestion',CTX.token(),{depto:d,cod:cod,nom:((pr.promo||{}).info||{}).a||cod.slice(2),accion:accion,valor:valor==null?'':valor},CTX.actor())}catch(e){r=e}
  if(!r||r.ok===false||r.code){CTX.toast('No se guardó: '+msgErr(r));return null}
  if(GES[DEP[d]])GES[DEP[d]][cod]=r.gestion||{};pr.promo=(r.gestion||{}).promo;return r}
async function gestionar(cod,accion,valor,cb,sinRender){
  const x=/^a:/.test(cod)?{nom:((smItems().find(i=>'a:'+i.c===cod))||{}).a||cod.slice(2)}:(idxDept()[cod]||recMin(cod));let r;
  try{r=await CTX.gcall('apiRecGestion',CTX.token(),{depto:COD[st.dept],cod:cod,nom:x.nom,accion:accion,valor:valor==null?'':valor},CTX.actor())}catch(e){r=e}
  if(!r||r.ok===false||r.code){CTX.toast('No se guardó: '+msgErr(r));return}
  G()[cod]=r.gestion||{};if(cb)cb();if(!sinRender)renderAll();return r}
const HTML=`<div class="rc-head"><h1>Ventas</h1>
<div class="sub"><span id="rc-sub">Clientes que dejaron de comprar y a quién escribirle primero</span> — datos del <span id="rc-gen"></span> · se actualizan solos cada mañana</div></div>
<div class="secbar" id="rc-secbar"></div>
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
    PROMOS=null;cargar(st.dept,TODAY!==hoyCR())},
  recargar(){CARGADO={};if(R)cargar(st.dept,true)}
};
})();
