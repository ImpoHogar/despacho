# Arma prueba.html: la herramienta igual a index.html, pero conectada a la COPIA en Cloudflare (no toca lo real).
# Guarda sesión y datos del navegador aparte (llaves «CF::») para no mezclarse con la herramienta real.
import re
CF = 'https://relleno-bodega.impoh.workers.dev/dr/exec'
idx = open('index.html', encoding='utf-8').read()
m = re.search(r'var URL_GAS = "([^"]+)";', idx); assert m
idx = idx.replace(m.group(0), 'var URL_GAS = "%s";' % CF, 1)
caja = '''<script>
/* PRUEBA EN CLOUDFLARE: almacenamiento del navegador aparte (llaves «CF::») */
(function(){var PFX="CF::";function caja(b){return{getItem:function(k){return b.getItem(PFX+k)},setItem:function(k,v){b.setItem(PFX+k,String(v))},removeItem:function(k){b.removeItem(PFX+k)},
clear:function(){var q=[];for(var i=0;i<b.length;i++){var k=b.key(i);if(k&&k.indexOf(PFX)===0)q.push(k)}q.forEach(function(k){b.removeItem(k)})},
key:function(i){var q=[];for(var j=0;j<b.length;j++){var k=b.key(j);if(k&&k.indexOf(PFX)===0)q.push(k.slice(PFX.length))}return q[i]===undefined?null:q[i]},
get length(){var n=0;for(var j=0;j<b.length;j++){var k=b.key(j);if(k&&k.indexOf(PFX)===0)n++}return n}}}
try{Object.defineProperty(window,"localStorage",{value:caja(window.localStorage),configurable:true})}catch(e){}
try{Object.defineProperty(window,"sessionStorage",{value:caja(window.sessionStorage),configurable:true})}catch(e){}})();
</script>'''
a = idx.index('<script id="puente-gas">')
idx = idx[:a] + caja + idx[a:]
idx = idx.replace('<title>Despacho y Rutas</title>', '<title>PRUEBA CLOUDFLARE · Despacho y Rutas</title>', 1)
banda = '''<div id="cf-banda" style="position:sticky;top:0;z-index:999;background:#0e7490;color:#fff;font:600 14px/1.3 Barlow,system-ui,sans-serif;padding:7px 14px;text-align:center">
PRUEBA EN CLOUDFLARE · es una copia de los datos: lo que haga aquí NO llega a la herramienta real</div>'''
k = idx.index('<header class="top">'); idx = idx[:k] + banda + idx[k:]
# la pantalla de entrada también lleva la banda
idx = idx.replace('el.innerHTML=`<form class="ca-card" autocomplete="off">', 'el.innerHTML=`<div style="position:fixed;top:0;left:0;right:0;background:#0e7490;color:#fff;font:600 14px Barlow,system-ui,sans-serif;padding:7px;text-align:center">PRUEBA EN CLOUDFLARE · copia de los datos, no toca lo real</div><form class="ca-card" autocomplete="off">', 1)
open('prueba.html', 'w', encoding='utf-8').write(idx)
print('prueba.html', len(idx))
