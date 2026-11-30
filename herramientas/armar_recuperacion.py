"""Arma recuperacion.js (módulo «Recuperación de clientes») desde herramientas/recuperacion/."""
import json, os
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recuperacion')
css = open(os.path.join(d, 'estilos.css'), encoding='utf-8').read()
log = open(os.path.join(d, 'logica.js'), encoding='utf-8').read()
log += open(os.path.join(d, 'sinmov.js'), encoding='utf-8').read()
sh = open(os.path.join(d, 'shell.js'), encoding='utf-8').read()
sh = sh.replace('const CSS=/*CSS*/"";', 'const CSS=' + json.dumps(css, ensure_ascii=False) + ';').replace('/*LOGICA*/', log)
open(os.path.join(d, '..', '..', 'recuperacion.js'), 'w', encoding='utf-8').write(sh)
print('recuperacion.js', len(sh))
