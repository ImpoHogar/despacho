/* Despacho y Rutas — copia de la página en el aparato (Luis, 24 dic 2026).
   Si el aparato se enciende sin internet, la herramienta abre con la última versión que se guardó.
   Siempre se intenta primero internet (así llegan las actualizaciones); la copia se usa solo si no hay señal.
   Las llamadas al servidor (datos) no pasan por aquí: esas las maneja la herramienta con su propia cola. */
const CACHE="despacho-pagina-v1";
const ESPERA_MS=6000;
self.addEventListener("install",e=>{self.skipWaiting();e.waitUntil(caches.open(CACHE).then(c=>c.addAll(["./"]).catch(()=>{})))});
self.addEventListener("activate",e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k!==CACHE)await caches.delete(k);await self.clients.claim()})())});
const conTiempo=(p,ms)=>new Promise((ok,no)=>{const t=setTimeout(()=>no(new Error("tiempo")),ms);p.then(r=>{clearTimeout(t);ok(r)},e=>{clearTimeout(t);no(e)})});
async function redPrimero(req,clave){
  const c=await caches.open(CACHE);
  try{const r=await conTiempo(fetch(req),ESPERA_MS);if(r&&r.ok)c.put(clave||req,r.clone()).catch(()=>{});return r}
  catch(e){const m=await c.match(clave||req,{ignoreSearch:true});if(m)return m;throw e}
}
self.addEventListener("fetch",e=>{
  const req=e.request;if(req.method!=="GET")return;
  const u=new URL(req.url);
  // La página misma (index.html), por cualquier dirección de la carpeta
  if(req.mode==="navigate"&&u.origin===location.origin){e.respondWith(redPrimero(req,new URL("./",location.href).href));return}
  // Pestañas que viven aparte y librerías de afuera (códigos de barras, PDF, letras)
  const propio=u.origin===location.origin&&/\/(inventario|recuperacion|vacaciones)\.js$/.test(u.pathname);
  const afuera=/^(cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/.test(u.hostname);
  if(propio||afuera)e.respondWith(redPrimero(req));
});
