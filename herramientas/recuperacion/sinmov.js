
/* ===== «Mercadería sin movimiento»: bodega principal, a costo. Se ve dentro del mismo módulo (Ventas y Gerencia). ===== */
const NIV=[['todos','Todos'],['60','60 a 89 días'],['90','90 a 179 días'],['180','180 días o más'],['nunca','Nunca vendido'],['rc','⚠️ Recompra'],['promo','🏷️ Promoción']];
let sm={niv:'todos',q:'',verMov:false,abierto:null};
function smG(c){return G()['a:'+c]||{}}
function smMoviendo(c){const g=smG(c);return g.moviendo===TODAY}
function smPromo(c){const g=smG(c);return g.promo||null}
function smItems(){const s=DATA[st.dept]&&DATA[st.dept].sinmov;return s?s.items:[]}
function smFiltra(){let r=smItems();
  r=r.filter(x=>sm.verMov?smMoviendo(x.c):!smMoviendo(x.c));
  if(sm.niv==='rc')r=r.filter(x=>x.rc);else if(sm.niv==='promo')r=r.filter(x=>smPromo(x.c));else if(sm.niv!=='todos')r=r.filter(x=>x.niv===sm.niv);
  if(sm.q){const q=sm.q.toLowerCase();r=r.filter(x=>x.a.toLowerCase().includes(q)||x.c.includes(q))}
  return r}
function smDias(x){return x.d==null?'<span class="dias-hi">nunca</span>':`<span class="${x.d>=180?'dias-hi':''}">${x.d} d</span>`}
function smPromoBadge(p){if(!p)return '';
  if(p.estado==='aprobada')return `<span class="badge b-recu">🏷️ Aceptada · ${money(p.precio)}</span>`;
  if(p.estado==='rechazada')return `<span class="badge b-noco">🏷️ Rechazada${p.motivo?': '+esc(p.motivo):''}</span>`;
  return `<span class="badge b-pend">🏷️ Propuesta · ${money(p.precio)}</span>`}
function smMargen(precio,costo){return costo>0?Math.round(100*(precio-costo)/precio):null}
function smAccPromo(x,p){const c=esc(x.c);
  const quien=p?`<div class="muted" style="font-size:11px">propuso ${esc(p.por||'—')} · ${p.fecha||''}${p.nota?' · «'+esc(p.nota)+'»':''}${p.resp?' · respondió '+esc(p.resp):''}</div>`:'';
  if(!p)return `<button class="act" data-smprop="${c}">🏷️ Proponer promoción</button>`;
  if(GER&&p.estado==='pedida')return `${smPromoBadge(p)} <button class="act" data-irapr="1">revisar en Aprobaciones →</button>${quien}`;
  if(GER)return `${smPromoBadge(p)} <button class="act" data-smquitar="${c}">quitar</button>${quien}`;
  if(p.estado==='rechazada')return `${smPromoBadge(p)} <button class="act" data-smprop="${c}">proponer otra</button>${quien}`;
  return smPromoBadge(p)+quien}
function smForm(x){const m=x.pv?smMargen(x.pv,x.costo):null;
  return `<tr class="det"><td colspan="10"><div class="estadobox" style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
    <b>🏷️ Proponer promoción</b><span>Último precio de venta: <b>${x.pv?money(x.pv):'—'}</b>${m!=null?' ('+m+' % de margen)':''}</span><span>Costo: <b>${money(x.costo)}</b></span>
    <label style="margin:0">Precio propuesto ₡ <input id="rc-smpr" type="number" min="1" step="1" style="width:120px" inputmode="numeric"></label>
    <input id="rc-smnota" placeholder="¿Por qué? (opcional)" style="min-width:220px;flex:1" maxlength="200">
    <span id="rc-smmg" class="muted"></span>
    <button class="btn" id="rc-smenviar" style="background:var(--fuego);color:#fff;border-color:var(--fuego)">Enviar a Gerencia</button> <button class="act" id="rc-smcancel">cancelar</button></div></td></tr>`}
function renderSinMov(){
  const s=DATA[st.dept].sinmov,k=s.kpi,N=k.niveles,tot=Object.values(N).reduce((a,x)=>a+x.v,0);
  $id('ctrls').style.display='none';$id('tabs').innerHTML='';
  $id('kpis').innerHTML=`
  <div class="kpi fuego"><div class="n">${money(Math.round(tot))}</div><div class="l">Plata parada a costo · ${Math.round(100*tot/(k.stock||1))} % del inventario de la bodega principal</div></div>
  <div class="kpi"><div class="n">${N['60'].n+N['90'].n}</div><div class="l">60 a 179 días sin venderse · ${money(Math.round(N['60'].v+N['90'].v))}</div></div>
  <div class="kpi rojo"><div class="n">${N['180'].n+N['nunca'].n}</div><div class="l">180 días o más, o nunca vendido · ${money(Math.round(N['180'].v+N['nunca'].v))}</div></div>
  <div class="kpi az"><div class="n">${k.nrec}</div><div class="l">⚠️ Recompra: entró mercadería sin estarse vendiendo · ${money(Math.round(k.vrec))}</div></div>`;
  const cnt=key=>{const all=smItems().filter(x=>!smMoviendo(x.c));if(key==='todos')return all.length;if(key==='rc')return all.filter(x=>x.rc).length;if(key==='promo')return all.filter(x=>smPromo(x.c)).length;return all.filter(x=>x.niv===key).length};
  const r=smFiltra();const nm=smItems().filter(x=>smMoviendo(x.c)).length;
  let h=`<div class="tabs">${NIV.map(([kk,l])=>`<button data-niv="${kk}" class="${kk===sm.niv?'on':''}">${l} · ${cnt(kk)}</button>`).join('')}</div>
  <div class="note">${sm.verMov?'Artículos que hoy alguien marcó «Ya se está moviendo». Mañana vuelven a la lista si siguen sin venderse.':'Artículos de la bodega principal con stock que no se venden hace 60 días o más. Lo que entró hace menos de 30 días y nunca se ha vendido todavía no sale. Se actualiza cada mañana.'}</div>
  <div class="ctrls" style="display:flex"><input type="search" id="rc-smq" placeholder="Buscar artículo o código…" value="${esc(sm.q)}"><button class="btn" id="rc-smcsv">⬇ Exportar a Excel (CSV)</button><div class="sp"></div><button class="btn" id="rc-smmov">${sm.verMov?'← Volver a la lista':'Ya se están moviendo ('+nm+')'}</button></div>
  <table><thead><tr><th>#</th><th>Artículo</th><th class="num">Unid.</th><th class="num">Costo unit.</th><th class="num">Plata parada</th><th class="num">Sin venderse</th><th>Última venta</th><th>Entró</th><th class="num" title="Clientes distintos que lo compraron en los últimos 18 meses">Lo compraban</th><th>Acción</th></tr></thead><tbody>`;
  if(!r.length)h+='<tr><td colspan="10" class="empty">Sin artículos en esta lista.</td></tr>';
  r.slice(0,400).forEach((x,i)=>{const p=smPromo(x.c);
    h+=`<tr><td class="muted">${i+1}</td><td class="cli">${esc(x.a)}${x.rc?' <span class="badge b-noco" title="Entró mercadería en los últimos 30 días aunque no se estaba vendiendo">⚠️ recompra</span>':''}<div class="muted" style="font-weight:400">${esc(x.c)}</div></td>
      <td class="num">${x.q}</td><td class="num money">${money(x.costo)}</td><td class="num money" style="font-weight:700">${money(x.v)}</td><td class="num">${smDias(x)}</td>
      <td>${x.u||'<span class="muted">—</span>'}</td><td>${x.fe||'<span class="muted">—</span>'}</td><td class="num">${x.n||'<span class="muted">0</span>'}</td>
      <td style="white-space:nowrap">${smAccPromo(x,p)}<br>${sm.verMov?`<button class="act" data-smdes="${esc(x.c)}">↩︎ deshacer</button>`:`<button class="act" data-smmov="${esc(x.c)}">✅ Ya se está moviendo</button>`}</td></tr>`;if(sm.abierto===x.c)h+=smForm(x)});
  h+='</tbody></table>'+(r.length>400?`<div class="muted" style="padding:8px">Se muestran los primeros 400 de ${r.length}. Use el buscador o expórtelos.</div>`:'');
  $id('note').textContent='';$id('note').style.display='none';
  $id('tablezone').innerHTML=h;
  const Z=$id('tablezone');
  Z.querySelectorAll('[data-niv]').forEach(b=>b.onclick=()=>{sm.niv=b.dataset.niv;renderSinMov()});
  const q=Z.querySelector('#rc-smq');q.oninput=()=>{sm.q=q.value;const pos=q.selectionStart;renderSinMov();const q2=$id('tablezone').querySelector('#rc-smq');q2.focus();q2.setSelectionRange(pos,pos)};
  Z.querySelector('#rc-smmov').onclick=()=>{sm.verMov=!sm.verMov;renderSinMov()};
  Z.querySelector('#rc-smcsv').onclick=()=>{const H=['codigo','articulo','unidades','costo_unitario','ultimo_precio_venta','plata_parada','dias_sin_venderse','ultima_venta','entro','clientes_que_lo_compraban','recompra','promocion'];
    const L=[H.join(',')].concat(r.map(x=>{const p=smPromo(x.c);return [x.c,'"'+x.a.replace(/"/g,'')+'"',x.q,x.costo,x.pv||'',x.v,x.d==null?'nunca':x.d,x.u,x.fe,x.n,x.rc?'si':'',p?p.estado+' '+(p.precio||''):''].join(',')}));
    const blob=new Blob(['﻿'+L.join('\n')],{type:'text/csv;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='sin_movimiento_'+st.dept+'.csv';a.click()};
  Z.querySelectorAll('[data-smprop]').forEach(b=>b.onclick=()=>{sm.abierto=b.dataset.smprop;renderSinMov();const i=$id('tablezone').querySelector('#rc-smpr');if(i)i.focus()});
  const fx=sm.abierto&&smItems().find(i=>i.c===sm.abierto);
  if(fx){const pr=Z.querySelector('#rc-smpr'),mg=Z.querySelector('#rc-smmg');
    pr.oninput=()=>{const n=Number(pr.value);const m=n>0?smMargen(n,fx.costo):null;mg.innerHTML=m==null?'':(m<0?'<b style="color:var(--rojo)">por debajo del costo</b>':'margen '+m+' %')};
    Z.querySelector('#rc-smcancel').onclick=()=>{sm.abierto=null;renderSinMov()};
    Z.querySelector('#rc-smenviar').onclick=()=>{const n=Math.round(Number(pr.value));if(!(n>0)){CTX.toast('Ponga el precio que propone');pr.focus();return}
      if(n<fx.costo&&!confirm('Ese precio está por debajo del costo ('+money(fx.costo)+'). ¿Enviarlo igual a Gerencia?'))return;
      gestionar('a:'+fx.c,'promo',{precio:n,nota:Z.querySelector('#rc-smnota').value.trim(),info:{a:fx.a,costo:fx.costo,pv:fx.pv,q:fx.q,d:fx.d,v:fx.v}},null,true).then(r=>{if(r){sm.abierto=null;CTX.toast('Promoción enviada a Gerencia')}renderSinMov()})}}
  Z.querySelectorAll('[data-irapr]').forEach(b=>b.onclick=()=>{st.vista='apr';renderAll()});
  Z.querySelectorAll('[data-smok]').forEach(b=>b.onclick=()=>{const x=smItems().find(i=>i.c===b.dataset.smok),p=smPromo(b.dataset.smok);const m=smMargen(p.precio,x.costo);
    if(!confirm('¿Aceptar la promoción de «'+x.a+'» a '+money(p.precio)+'?\nCosto: '+money(x.costo)+' · margen '+m+' %'+(x.pv?'\nÚltimo precio de venta: '+money(x.pv):'')))return;
    gestionar('a:'+b.dataset.smok,'promoAprobar','',null,true).then(()=>renderSinMov())});
  Z.querySelectorAll('[data-smno]').forEach(b=>b.onclick=()=>{const t=prompt('¿Por qué la rechaza? (opcional, lo ve el vendedor)','');if(t==null)return;gestionar('a:'+b.dataset.smno,'promoRechazar',t.trim(),null,true).then(()=>renderSinMov())});
  Z.querySelectorAll('[data-smquitar]').forEach(b=>b.onclick=()=>{if(confirm('¿Quitar la promoción de este artículo?'))gestionar('a:'+b.dataset.smquitar,'promoQuitar','',null,true).then(()=>renderSinMov())});
  Z.querySelectorAll('[data-smmov]').forEach(b=>b.onclick=()=>gestionar('a:'+b.dataset.smmov,'moviendo','',null,true).then(()=>renderSinMov()));
  Z.querySelectorAll('[data-smdes]').forEach(b=>b.onclick=()=>gestionar('a:'+b.dataset.smdes,'nomoviendo','',null,true).then(()=>renderSinMov()));
}

/* ===== Aprobaciones (solo Gerencia): promociones propuestas en los dos departamentos ===== */
function aprPend(){return (PROMOS||[]).filter(x=>x.promo&&x.promo.estado==='pedida').length}
function renderAprob(){
  $id('ctrls').style.display='none';$id('tabs').innerHTML='';$id('note').style.display='none';$id('season').style.display='none';
  if(PROMOS===null){$id('kpis').innerHTML='';$id('tablezone').innerHTML='<div class="empty">Cargando aprobaciones…</div>';cargarPromos();return}
  const pen=PROMOS.filter(x=>x.promo.estado==='pedida').sort((a,b)=>(a.promo.ts||0)-(b.promo.ts||0));
  const res=PROMOS.filter(x=>x.promo.estado!=='pedida').sort((a,b)=>String(b.promo.respFecha||'').localeCompare(String(a.promo.respFecha||''))).slice(0,40);
  const ac=PROMOS.filter(x=>x.promo.estado==='aprobada');
  $id('kpis').innerHTML=`<div class="kpi rojo"><div class="n">${pen.length}</div><div class="l">Propuestas esperando su respuesta</div></div>
   <div class="kpi"><div class="n">${money(pen.reduce((a,x)=>a+((x.promo.info||{}).v||0),0))}</div><div class="l">Plata parada (a costo) de lo que está por revisar</div></div>
   <div class="kpi verde"><div class="n">${ac.length}</div><div class="l">Promociones aceptadas</div></div>
   <div class="kpi"><div class="n">${PROMOS.filter(x=>x.promo.estado==='rechazada').length}</div><div class="l">Rechazadas</div></div>`;
  const fila=(x,botones)=>{const p=x.promo,i=p.info||{},m=i.costo?smMargen(p.precio,i.costo):null,mu=i.pv&&i.costo?smMargen(i.pv,i.costo):null;
    return `<tr><td>${x.depto==='P'?'Perfumería':'Bodega'}</td><td class="cli">${esc(i.a||x.cod.slice(2))}<div class="muted" style="font-weight:400">${esc(x.cod.slice(2))} · ${i.q||0} unid. · ${i.d==null?'nunca vendido':i.d+' días sin venderse'}</div></td>
      <td class="num money">${money(i.costo)}</td><td class="num money">${i.pv?money(i.pv):'—'}${mu!=null?'<div class="muted">'+mu+' %</div>':''}</td>
      <td class="num money" style="font-weight:700">${money(p.precio)}${m!=null?`<div style="color:${m<0?'var(--rojo)':m<10?'var(--ambar)':'var(--verde)'}">${m<0?'bajo costo':m+' % margen'}</div>`:''}</td>
      <td>${esc(p.por||'—')}<div class="muted">${p.fecha||''}</div></td><td>${p.nota?esc(p.nota):'<span class="muted">—</span>'}</td><td style="white-space:nowrap">${botones}</td></tr>`};
  const head=`<table><thead><tr><th>Depto.</th><th>Artículo</th><th class="num">Costo</th><th class="num">Último precio</th><th class="num">Propuesto</th><th>Propuso</th><th>Por qué</th><th></th></tr></thead><tbody>`;
  let h='<h4 class="aprt">Por revisar</h4>'+head+(pen.length?pen.map(x=>fila(x,`<button class="btn" style="background:var(--verde);color:#fff;border-color:var(--verde)" data-aok="${x.depto}|${esc(x.cod)}">✓ Aceptar</button> <button class="btn" style="color:var(--rojo)" data-ano="${x.depto}|${esc(x.cod)}">✕ Rechazar</button>`)).join(''):'<tr><td colspan="8" class="empty">No hay propuestas esperando. 👍</td></tr>')+'</tbody></table>';
  h+='<h4 class="aprt">Ya respondidas</h4>'+head+(res.length?res.map(x=>fila(x,smPromoBadge(x.promo)+`<div class="muted" style="font-size:11px">${esc(x.promo.resp||'')} · ${x.promo.respFecha||''}</div><button class="act" data-aquitar="${x.depto}|${esc(x.cod)}">quitar</button>`)).join(''):'<tr><td colspan="8" class="empty">Todavía no ha respondido ninguna.</td></tr>')+'</tbody></table>';
  $id('tablezone').innerHTML=h;const Z=$id('tablezone');
  const sp=v=>{const k=v.indexOf('|');return [v.slice(0,k),v.slice(k+1)]};
  Z.querySelectorAll('[data-aok]').forEach(b=>b.onclick=async()=>{const [d,c]=sp(b.dataset.aok);b.disabled=true;if(await gestionarEn(d,c,'promoAprobar',''))CTX.toast('Promoción aceptada');renderAll()});
  Z.querySelectorAll('[data-ano]').forEach(b=>b.onclick=async()=>{const [d,c]=sp(b.dataset.ano);const t=prompt('¿Por qué la rechaza? (opcional, lo ve el vendedor)','');if(t==null)return;b.disabled=true;if(await gestionarEn(d,c,'promoRechazar',t.trim()))CTX.toast('Promoción rechazada');renderAll()});
  Z.querySelectorAll('[data-aquitar]').forEach(b=>b.onclick=async()=>{const [d,c]=sp(b.dataset.aquitar);if(!confirm('¿Quitar esta promoción? El artículo vuelve a quedar sin promoción.'))return;if(await gestionarEn(d,c,'promoQuitar',''))PROMOS=PROMOS.filter(x=>!(x.depto===d&&x.cod===c));renderAll()});
}
