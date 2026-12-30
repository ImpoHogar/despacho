# Despacho y Rutas - agente de Interakzion (versión 5.21)
# 5.21 (30 dic 2026): LECTURA RÁPIDA. Las tablas se leen con un lector compilado (C#) en vez de campo por campo
# en PowerShell, que era lo que hacía tardar cada vuelta 30 a 55 s. Si el lector no se puede compilar en la
# computadora, el agente sigue leyendo como antes (nada deja de funcionar).
# 5.20 (30 dic 2026): DOS VELOCIDADES. La parte rápida (proformas y su detalle) se queda corriendo y revisa
# cada 25 segundos; si las tablas de Interakzion no cambiaron, no lee nada más. La parte lenta (crédito,
# copia para Gerencia, clientes, tiempos, recuperación y actualizar) corre aparte, en otro proceso, cada 3
# minutos, para que nunca frene a la rápida. Así un cambio en Interakzion llega al panel en 20 a 40 segundos.
# Cada minuto lee las proformas de Interakzion (Bodega y Perfumería) y las manda a la herramienta,
# con su número de factura, monto y plazo (contado o crédito, de cuentas por cobrar) cuando ya se facturó.
# Cuando cambia la tabla de clientes (o cada 30 minutos) manda también los clientes, para que
# Despacho tenga los clientes nuevos y los cambios de nombre, teléfono y dirección, y el vendedor asignado
# (para avisarle cuando un pedido de su cliente lleva días sin alistarse).
# Cada 5 minutos corre también «tiempos.ps1»: tiempos de alisto y chequeo de Interakzion, con quién
# alistó y quién chequeó y las unidades de cada proforma (para el reporte de Alisto). Va aparte: si
# algo falla ahí, las proformas y los clientes se siguen mandando igual.
# Una vez al día (desde las 6 a. m.) corre «recuperacion.ps1»: clientes en fuga, en caída y perdidos de
# Perfumería y Bodega, para el módulo «Recuperación de clientes». Va aparte: si falla, lo demás sigue igual.
# Cada 15 minutos corre «actualizar.ps1»: si Luis publicó una versión nueva del agente, se actualiza
# solo (con respaldo de la versión anterior). Va aparte: si falla, el agente sigue igual.
# Cada minuto corre también «detalle.ps1»: artículos, cantidades y ubicaciones de las proformas que faltan
# por alistar o chequear (módulo Alisto). Va aparte: si falla, lo demás se sigue mandando igual.
# Desde la 5.2 corre también «credito.ps1» (si está): límite, bloqueo y saldo al día de cada cliente
# (facturas pendientes menos recibos y notas de crédito), para que la herramienta apruebe sola los
# pedidos a los que les alcanza el crédito. Va aparte: si falla, lo demás se sigue mandando igual.
# Solo LEE las tablas: no cambia nada en Interakzion.
# Lo corre la tarea programada "Despacho y Rutas - Interakzion".

param([string]$modo = 'rapido')
$ErrorActionPreference = 'Stop'
$aqui = Split-Path -Parent $MyInvocation.MyCommand.Path
# Freno (5.8, 9 dic 2026): nunca corren dos vueltas a la vez. Si la anterior sigue trabajando, esta se sale y la
# siguiente (al minuto) vuelve a intentar. Si una vuelta se quedo pegada mas de 15 minutos, se cierra y se sigue.
$lenta = ($modo -eq 'lento')
$una = ($modo -eq 'una')   # 5.21: el instalador hace una sola vuelta y termina (antes se quedaba 12 minutos)
$mtx = New-Object System.Threading.Mutex($false, $(if ($lenta) { 'Local\DespachoInterakzionLenta' } else { 'Local\DespachoInterakzionAgente' }))
$tengo = $false
try { $tengo = $mtx.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $tengo = $true }
$vueltaArch = Join-Path $aqui $(if ($lenta) { 'lenta_vuelta.marca' } else { 'vuelta.marca' })
if (-not $tengo) {
  $vieja = $null
  try { $vieja = Get-Content -LiteralPath $vueltaArch -Raw -ErrorAction Stop | ConvertFrom-Json } catch { $vieja = $null }
  if ($vieja -and $vieja.pid -and ((Get-Date) - [datetime]$vieja.ini).TotalMinutes -ge 15) {
    $pv = Get-Process -Id ([int]$vieja.pid) -ErrorAction SilentlyContinue
    if ($pv -and $pv.ProcessName -match 'powershell|pwsh') { try { $pv.Kill(); [void]$pv.WaitForExit(10000) } catch {} }
    try { $tengo = $mtx.WaitOne(5000) } catch [System.Threading.AbandonedMutexException] { $tengo = $true }
  }
  if (-not $tengo) { exit }
}
Set-Content -LiteralPath $vueltaArch -Encoding ASCII -Value ('{"pid":' + $PID + ',"ini":"' + (Get-Date).ToString('s') + '"}')
$cfg = Get-Content (Join-Path $aqui 'config.json') -Raw -Encoding UTF8 | ConvertFrom-Json
# Desde la version 5.1 (dic 2026) el servidor de Despacho esta en Cloudflare (la clave del agente es la misma)
$cfg.url = 'https://relleno-bodega.impoh.workers.dev/dr/exec'
# 5.9 (11 dic 2026): para que corra aunque la sesion este bloqueada o cerrada. Sin sesion no existen las unidades
# de red (Y:, Z:), asi que a cada tabla se le agrega el mismo camino por \\Servidor. Primero prueba la unidad y si no esta usa \\Servidor.
$mapaRed = @{ 'Y' = '\\Servidor\interakzion'; 'Z' = '\\Servidor\local' }
try { Get-ChildItem -LiteralPath 'HKCU:\Network' -ErrorAction Stop | ForEach-Object { $rp = [string](Get-ItemProperty -LiteralPath $_.PSPath -ErrorAction SilentlyContinue).RemotePath; if ($rp) { $mapaRed[$_.PSChildName.ToUpper()] = $rp } } } catch {}
foreach ($s0 in @($cfg.sistemas)) {
  $nuevas = New-Object Collections.ArrayList
  foreach ($t0 in @($s0.tablas)) {
    [void]$nuevas.Add([string]$t0)
    if ([string]$t0 -match '^([A-Za-z]):\\(.*)$') { $l0 = $matches[1].ToUpper(); if ($mapaRed.ContainsKey($l0)) { [void]$nuevas.Add($mapaRed[$l0].TrimEnd('\') + '\' + $matches[2]) } }
  }
  $s0.tablas = @($nuevas)
}
$log = Join-Path $aqui 'estado.txt'

try { [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12 } catch {}
try { [Text.Encoding]::RegisterProvider([Text.CodePagesEncodingProvider]::Instance) } catch {}
$amsg = ''
# 5.20: la actualización automática corre en la parte lenta
if ($lenta) { try { $amsg = [string](& (Join-Path $aqui 'actualizar.ps1') $aqui) } catch { $amsg = (' | ERROR actualizando: ' + $_.Exception.Message) } }
$enc = [Text.Encoding]::GetEncoding(1252)
# 5.21: lector compilado de tablas DBF (solo lectura). Si no compila, $script:dbfRapido queda en falso y se lee como antes.
$script:dbfRapido = $false
if (-not ('DespachoDbf' -as [type])) {
  try { Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;

public class DespachoDbfFilas {
    public List<string[]> Vals = new List<string[]>();
    public List<long> Pos = new List<long>();
    public long N;
    public bool Falta;   // falta algún campo pedido
    public bool[] Hay;   // qué campos pedidos existen en la tabla
}

public static class DespachoDbf {
    public static Encoding Enc = Encoding.GetEncoding(1252);

    class Cab { public long N; public int Hl; public int Rl; public Dictionary<string, int[]> Campos = new Dictionary<string, int[]>(StringComparer.OrdinalIgnoreCase); }

    static Cab LeerCab(FileStream fs) {
        var br = new BinaryReader(fs);
        byte[] h = br.ReadBytes(32);
        var c = new Cab();
        c.N = BitConverter.ToUInt32(h, 4); c.Hl = BitConverter.ToUInt16(h, 8); c.Rl = BitConverter.ToUInt16(h, 10);
        int off = 1;
        while (true) {
            byte[] fd = br.ReadBytes(32);
            if (fd.Length < 32 || fd[0] == 13) break;
            string nom = Encoding.ASCII.GetString(fd, 0, 11).Split('\0')[0];
            if (!c.Campos.ContainsKey(nom)) c.Campos[nom] = new int[] { off, fd[16], fd[11] };
            off += fd[16];
        }
        long disp = (fs.Length - c.Hl) / Math.Max(1, c.Rl);
        if (disp < c.N) c.N = disp;
        return c;
    }

    // Igual que Campo/Limpiar de PowerShell: campos V (varchar) cortados a su largo, \0 -> espacio,
    // sin caracteres de control, sin espacios a los lados.
    static string Valor(byte[] buf, int b, int[] c) {
        if (c == null) return "";
        string s = Enc.GetString(buf, b + c[0], c[1]);
        if (c[2] == 'V' && s.Length > 0) {
            int L = (int)s[s.Length - 1];
            if (L < c[1]) {
                string resto = s.Substring(L, s.Length - 1 - L);
                if (resto.Trim(' ', '\0') == "") s = s.Substring(0, L);
            }
        }
        var sb = new StringBuilder(s.Length);
        foreach (char ch0 in s) { char ch = ch0 == '\0' ? ' ' : ch0; if (ch >= 32 && ch != 127) sb.Append(ch); }
        return sb.ToString().Trim();
    }

    // Número de documento como lo usa el agente: sin ".00" al final y sin ceros a la izquierda
    public static string Doc(string s) {
        s = (s ?? "").Trim();
        int p = s.IndexOf('.');
        if (p >= 0) { bool ceros = true; for (int i = p + 1; i < s.Length; i++) if (s[i] != '0') { ceros = false; break; } if (ceros && p + 1 < s.Length) s = s.Substring(0, p); }
        return s.TrimStart('0');
    }

    static int[][] Indices(Cab c, string[] campos, DespachoDbfFilas r) {
        var ix = new int[campos.Length][];
        r.Hay = new bool[campos.Length];
        for (int i = 0; i < campos.Length; i++) { int[] v; if (c.Campos.TryGetValue(campos[i], out v)) { ix[i] = v; r.Hay[i] = true; } else ix[i] = null; }
        return ix;
    }

    public static bool Tiene(string ruta, string campo) {
        using (var fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite)) { return LeerCab(fs).Campos.ContainsKey(campo); }
    }

    // Los últimos registros de la tabla (al menos «ultimos» registros y al menos «minBytes» bytes), sin los borrados.
    // ultimos <= 0: toda la tabla.
    public static DespachoDbfFilas Ultimos(string ruta, string[] campos, long ultimos, long minBytes) {
        var r = new DespachoDbfFilas();
        using (var fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 16)) {
            Cab c = LeerCab(fs); r.N = c.N;
            int[][] ix = Indices(c, campos, r);
            long cuantos = c.N;
            if (ultimos > 0) { cuantos = Math.Max(ultimos, minBytes / Math.Max(1, c.Rl)); if (cuantos > c.N) cuantos = c.N; }
            long ini = c.N - cuantos;
            fs.Seek(c.Hl + ini * c.Rl, SeekOrigin.Begin);
            byte[] buf = LeerTodo(fs, (int)(cuantos * c.Rl));
            int nreg = buf.Length / c.Rl;
            for (int i = 0; i < nreg; i++) {
                int b = i * c.Rl;
                if (buf[b] == 42) continue;
                var v = new string[campos.Length];
                for (int k = 0; k < campos.Length; k++) v[k] = Valor(buf, b, ix[k]);
                r.Vals.Add(v); r.Pos.Add(ini + i);
            }
        }
        return r;
    }

    // Detalle de proformas (tabla103c): de la más nueva hacia atrás, en bloques, hasta que un bloque entero sea
    // anterior a «minFecha». Solo devuelve las líneas cuyo «campoDoc» (normalizado con Doc) esté en «docs».
    // El primer valor de cada fila es siempre el documento normalizado.
    public static DespachoDbfFilas HaciaAtras(string ruta, string[] campos, string campoDoc, HashSet<string> docs, string campoFecha, string minFecha, int bloque, long tope) {
        var r = new DespachoDbfFilas();
        using (var fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite, 1 << 16)) {
            Cab c = LeerCab(fs); r.N = c.N;
            int[][] ix = Indices(c, campos, r);
            int[] cd; c.Campos.TryGetValue(campoDoc, out cd);
            int[] cfch; c.Campos.TryGetValue(campoFecha, out cfch);
            if (cd == null) { r.Falta = true; return r; }
            long fin = c.N, leidos = 0;
            var bloques = new List<DespachoDbfFilas>();
            while (fin > 0 && leidos < tope) {
                long ini = Math.Max(0, fin - bloque);
                fs.Seek(c.Hl + ini * c.Rl, SeekOrigin.Begin);
                byte[] buf = LeerTodo(fs, (int)((fin - ini) * c.Rl));
                bool todoViejo = true;
                var parte = new DespachoDbfFilas();
                int nreg = buf.Length / c.Rl;
                for (int i = 0; i < nreg; i++) {
                    int b = i * c.Rl;
                    if (cfch != null) { string f = Valor(buf, b, cfch); if (f.Length > 0 && string.CompareOrdinal(f, minFecha) >= 0) todoViejo = false; }
                    if (buf[b] == 42) continue;
                    string doc = Doc(Enc.GetString(buf, b + cd[0], cd[1]).Trim('\0', ' '));
                    if (doc.Length == 0 || !docs.Contains(doc)) continue;
                    var v = new string[campos.Length + 1];
                    v[0] = doc;
                    for (int k = 0; k < campos.Length; k++) v[k + 1] = Valor(buf, b, ix[k]);
                    parte.Vals.Add(v); parte.Pos.Add(ini + i);
                }
                bloques.Add(parte);
                leidos += fin - ini; fin = ini;
                if (todoViejo) break;
            }
            // en el mismo orden en que los recorría la versión anterior: el bloque más nuevo primero
            for (int j = 0; j < bloques.Count; j++) { r.Vals.AddRange(bloques[j].Vals); r.Pos.AddRange(bloques[j].Pos); }
        }
        return r;
    }

    // Texto JSON con comillas, igual que Json-Texto de PowerShell (\uXXXX para lo que no es ASCII imprimible)
    public static string Json(string s) {
        if (s == null) s = "";
        var sb = new StringBuilder(s.Length + 8); sb.Append('"');
        foreach (char ch in s) {
            int c = ch;
            if (ch == '"') sb.Append("\\\"");
            else if (ch == '\\') sb.Append("\\\\");
            else if (c < 32 || c > 126) sb.Append("\\u").Append(c.ToString("x4"));
            else sb.Append(ch);
        }
        sb.Append('"'); return sb.ToString();
    }

    static byte[] LeerTodo(FileStream fs, int cant) {
        byte[] buf = new byte[Math.Max(0, cant)];
        int hecho = 0;
        while (hecho < buf.Length) { int k = fs.Read(buf, hecho, buf.Length - hecho); if (k <= 0) break; hecho += k; }
        if (hecho < buf.Length) Array.Resize(ref buf, hecho);
        return buf;
    }
}
'@ -ErrorAction Stop } catch { $script:dbfError = $_.Exception.Message }
}
if ('DespachoDbf' -as [type]) { try { [DespachoDbf]::Enc = $enc; $script:dbfRapido = $true } catch {} }

function Limpiar([string]$s) {
  if ($null -eq $s) { return '' }
  $sb = New-Object Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) { if ([int]$ch -ge 32 -and [int]$ch -ne 127) { [void]$sb.Append($ch) } }
  return $sb.ToString().Trim()
}

# 5.13 (15 dic 2026): el Mensaje de la proforma (NOTAFAC) se manda en todas, no solo en COLABORADORES (ej. «timbrado y etiquetas»)
# 5.12 (15 dic 2026): sucursales de los clientes (SUCURSALES.DBF: CODCLI + CODIGO -> NOMBRE). Ej. Vision Macrocomos 2 = ESTE.
# 5.19 (29 dic 2026): manda también a quién está asignada cada proforma en «Proformado» (USU_ALISTO) y la hora de la
#   asignación (bitácora movs_usu, «Asigna Usu Alisto»), para la vista Asignaciones del Panel de pedidos. Solo lectura.
# 5.17 (28 dic 2026): corre también «copia.ps1» (si está): copia completa de Interakzion (solo lectura) para las consultas de Gerencia en Despacho
function Leer-Sucursales([string]$ruta) {
  $m = @{}
  if (-not (Test-Path -LiteralPath $ruta)) { return $m }
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16], [char]$fd[11]); $off += [int]$fd[16]
    }
    if (-not ($campos.ContainsKey('CODCLI') -and $campos.ContainsKey('CODIGO') -and $campos.ContainsKey('NOMBRE'))) { return $m }
    [void]$fs.Seek([int64]$hl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]$n * $rl)
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }
      $v = @{}
      foreach ($k in 'CODCLI', 'CODIGO', 'NOMBRE') {
        $c = $campos[$k]; $t = $enc.GetString($buf, $b + $c[0], $c[1])
        if ($c[2] -eq 'V' -and $t.Length -gt 0) {
          $L = [int][char]$t[$t.Length - 1]
          if ($L -lt $c[1]) { $resto = $t.Substring($L, $t.Length - 1 - $L); if ($resto.Trim(' ', [char]0) -eq '') { $t = $t.Substring(0, $L) } }
        }
        $v[$k] = (Limpiar $t.Replace([char]0, ' '))
      }
      $cc = ($v['CODCLI'] -replace '\.0+$', ''); $cs = ($v['CODIGO'] -replace '\.0+$', '')
      if ($cc -match '^[0-9]+$' -and $cs -match '^[0-9]+$' -and $v['NOMBRE']) { $m[([int]$cc).ToString() + '|' + ([int]$cs).ToString()] = $v['NOMBRE'] }
    }
  } finally { $fs.Close() }
  return $m
}

function Leer-Proformas([string]$ruta, [string]$dep, [int]$ultimos, [string]$desde, $plazos, $sucs, $asg) {
  if ($script:dbfRapido) { return (Leer-Proformas-Rapido $ruta $dep $ultimos $desde $plazos $sucs $asg) }
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16], [char]$fd[11]); $off += [int]$fd[16]
    }
    foreach ($k in 'FACTURA', 'CODIGO', 'NOMBRE', 'EST_BODEGA', 'FECHACREA') { if (-not $campos.ContainsKey($k)) { throw "Falta el campo $k en $ruta" } }
    # 5.10 (15 dic 2026): en Perfumeria Interakzion reescribe mucho las proformas y las facturadas de hace unos dias quedan
    # muy atras en la tabla; se leen al menos los ultimos 6 MB para no perderlas (luego se filtran por fecha igual que antes).
    $ultimos = [Math]::Max([int64]$ultimos, [int64][Math]::Floor(6MB / [Math]::Max(1, $rl)))
    $ini = [Math]::Max(0, [int64]$n - $ultimos)
    [void]$fs.Seek([int64]$hl + $ini * $rl, [IO.SeekOrigin]::Begin)
    $cant = [int]($n - $ini)
    $buf = $br.ReadBytes($cant * $rl)
    $out = New-Object Collections.ArrayList
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }   # registro borrado
      $get = {
        param($k)
        if (-not $campos.ContainsKey($k)) { return '' }
        $c = $campos[$k]; $s = $enc.GetString($buf, $b + $c[0], $c[1])
        if ($c[2] -eq 'V' -and $s.Length -gt 0) {
          $L = [int][char]$s[$s.Length - 1]
          if ($L -lt $c[1]) { $resto = $s.Substring($L, $s.Length - 1 - $L); if ($resto.Trim(' ', [char]0) -eq '') { $s = $s.Substring(0, $L) } }
        }
        return (Limpiar $s.Replace([char]0, ' '))
      }
      # 5.16 (21 dic 2026): numero de cotizacion (COTIZA), para buscar por cotizacion en la Consulta de proformas
      $ct = ''; if ($campos.ContainsKey('COTIZA')) { $ct = ((& $get 'COTIZA') -replace '\.0+$', '').Trim().TrimStart('0'); if ($ct -notmatch '^[0-9]+$') { $ct = '' } }
      $num = (& $get 'FACTURA'); if ($num) { $num = ($num -replace '\.0+$', '').TrimStart('0') }
      if (-not $num) {
        # cotizacion que todavia no es proforma: solo numero, cliente y fecha
        if ($ct -and $null -ne $script:cotPend -and -not ($campos.ContainsKey('SERIE2') -and (& $get 'SERIE2') -eq 'NUL') -and (& $get 'EST_BODEGA') -match '^Cotiz' -and (& $get 'FECHACREA') -ge $desde) {
          [void]$script:cotPend.Add(@{ ct = $ct; d = $dep; c = ((& $get 'CODIGO') -replace '\.0+$', ''); nm = (& $get 'NOMBRE'); f = (& $get 'FECHACREA') })
        }
        continue
      }
      # Proformas anuladas en Interakzion (SERIE2 = NUL): Interakzion les deja el último estado de bodega, pero ya no existen
      if ($campos.ContainsKey('SERIE2') -and (& $get 'SERIE2') -eq 'NUL') { continue }
      $est = (& $get 'EST_BODEGA')
      $fec = (& $get 'FECHACREA')
      $vivo = @('Proformado', 'En Alisto', 'Chequeo', 'En Chequeo', 'Listo') -contains $est
      if (-not $vivo -and $fec -lt $desde) { continue }
      $cj = (& $get 'CAJAS'); if (-not $cj) { $cj = '0' }
      $fa = ((& $get 'NROFAC') -replace '\.0+$', '').TrimStart('0')
      $mo = (& $get 'MONTO')
      # 5.11: quien esta alistando (USU_ALISTO), para que el Panel de pedidos diga «Alistando por»
      # 5.19: también en «Proformado» (a quién se la asignaron) y la hora de la última asignación en Interakzion
      $ua = ''; if ($vivo -and $campos.ContainsKey('USU_ALISTO')) { $ua = ((& $get 'USU_ALISTO') -replace '\.0+$', '').Trim(); if ($ua -eq '0') { $ua = '' } }
      $at = ''; if ($ua -and $asg -and $asg.ContainsKey($num)) { $at = $asg[$num] }
      $pl = ''
      if ($fa -and $plazos -and $plazos.ContainsKey($fa)) { $pl = $plazos[$fa] }
      $cod = ((& $get 'CODIGO') -replace '\.0+$', '')
      # 5.12: sucursal del cliente a la que va el pedido (Vision, El Rey, Auto Mercado...)
      $sn = ''
      if ($campos.ContainsKey('SUCURSAL')) {
        $su = ((& $get 'SUCURSAL') -replace '\.0+$', '').Trim()
        if ($su -match '^[0-9]+$' -and [int]$su -gt 0 -and $cod -match '^[0-9]+$') {
          $kk = ([int]$cod).ToString() + '|' + ([int]$su).ToString()
          if ($sucs -and $sucs.ContainsKey($kk)) { $sn = $sucs[$kk] } else { $sn = 'Sucursal ' + ([int]$su).ToString() }
        }
      }
      [void]$out.Add(@{ n = $num; d = $dep; c = $cod; nm = (& $get 'NOMBRE'); e = $est; f = $fec; h = ((& $get 'HORA') -replace '[^0-9:]', ''); cj = ($cj -replace '\.0+$', ''); fa = $fa; mo = $mo; pl = $pl; ms = (& $get 'NOTAFAC'); ua = $ua; at = $at; sn = $sn; ct = $ct })
    }
    return $out
  } finally { $fs.Close() }
}


# Plazo de cada factura (cuentas por cobrar): 0 = contado, 1 o más = crédito. Solo las últimas.
function Leer-Plazos([string]$ruta, [int]$ultimos) {
  if ($script:dbfRapido -and (Test-Path -LiteralPath $ruta)) { return (Leer-Plazos-Rapido $ruta $ultimos) }
  $res = @{}
  if (-not (Test-Path -LiteralPath $ruta)) { return $res }
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16]); $off += [int]$fd[16]
    }
    if (-not ($campos.ContainsKey('FACTURA') -and $campos.ContainsKey('PLAZO'))) { return $res }
    $ini = [Math]::Max(0, [int64]$n - $ultimos)
    [void]$fs.Seek([int64]$hl + $ini * $rl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]($n - $ini) * $rl)
    $cf = $campos['FACTURA']; $cp = $campos['PLAZO']
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }
      $fac = ($enc.GetString($buf, $b + $cf[0], $cf[1]).Trim([char]0, ' ') -replace '\.0+$', '').TrimStart('0')
      if (-not $fac) { continue }
      $pl = ($enc.GetString($buf, $b + $cp[0], $cp[1]).Trim([char]0, ' ') -replace '\.0+$', '')
      if (-not $pl) { $pl = '0' }
      $res[$fac] = $pl
    }
  } finally { $fs.Close() }
  return $res
}

# 5.19: hora de la última asignación de alisto de cada proforma (movs_usu: SERIE PRO, SERIE2 USU = «Asigna Usu Alisto»).
# Lee solo los últimos registros. Devuelve FACTURA -> 'aaaammdd hh:mm:ss'.
function Leer-AsigIk([string]$ruta, [int]$ultimos) {
  if ($script:dbfRapido -and (Test-Path -LiteralPath $ruta)) { return (Leer-AsigIk-Rapido $ruta $ultimos) }
  $res = @{}
  if (-not (Test-Path -LiteralPath $ruta)) { return $res }
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16]); $off += [int]$fd[16]
    }
    foreach ($k in 'DOCUMENTO', 'SERIE', 'SERIE2', 'FECHA', 'HORA') { if (-not $campos.ContainsKey($k)) { return $res } }
    $disp = [int64](($fs.Length - $hl) / $rl); if ($disp -lt $n) { $n = $disp }
    $ini = [Math]::Max(0, [int64]$n - $ultimos)
    [void]$fs.Seek([int64]$hl + $ini * $rl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]($n - $ini) * $rl)
    $g = { param($k, $b) $c = $campos[$k]; $enc.GetString($buf, $b + $c[0], $c[1]).Trim([char]0, ' ') }
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }
      if ((& $g 'SERIE' $b) -ne 'PRO' -or (& $g 'SERIE2' $b).ToUpper() -ne 'USU') { continue }
      $doc = ((& $g 'DOCUMENTO' $b) -replace '\.0+$', '').TrimStart('0'); if (-not $doc) { continue }
      $fe = (& $g 'FECHA' $b) -replace '[^0-9]', ''; $ho = (& $g 'HORA' $b) -replace '[^0-9:]', ''
      if ($fe.Length -eq 8) { $res[$doc] = $fe + ' ' + $ho }
    }
  } finally { $fs.Close() }
  return $res
}


# ---------- 5.21: versiones rápidas (mismo resultado que las de arriba, con el lector compilado) ----------
function Leer-Proformas-Rapido([string]$ruta, [string]$dep, [int]$ultimos, [string]$desde, $plazos, $sucs, $asg) {
  $C = [string[]]@('FACTURA', 'CODIGO', 'NOMBRE', 'EST_BODEGA', 'FECHACREA', 'COTIZA', 'SERIE2', 'CAJAS', 'NROFAC', 'MONTO', 'USU_ALISTO', 'HORA', 'SUCURSAL', 'NOTAFAC')
  $r = [DespachoDbf]::Ultimos($ruta, $C, [int64]$ultimos, [int64]6MB)
  for ($k = 0; $k -lt 5; $k++) { if (-not $r.Hay[$k]) { throw ('Falta el campo ' + $C[$k] + ' en ' + $ruta) } }
  $hayCot = $r.Hay[5]; $haySerie2 = $r.Hay[6]; $hayUa = $r.Hay[10]; $haySuc = $r.Hay[12]
  $vivos = @('Proformado', 'En Alisto', 'Chequeo', 'En Chequeo', 'Listo')
  $out = New-Object Collections.ArrayList
  foreach ($v in $r.Vals) {
    $ct = ''; if ($hayCot) { $ct = ($v[5] -replace '\.0+$', '').Trim().TrimStart('0'); if ($ct -notmatch '^[0-9]+$') { $ct = '' } }
    $num = $v[0]; if ($num) { $num = ($num -replace '\.0+$', '').TrimStart('0') }
    if (-not $num) {
      if ($ct -and $null -ne $script:cotPend -and -not ($haySerie2 -and $v[6] -eq 'NUL') -and $v[3] -match '^Cotiz' -and $v[4] -ge $desde) {
        [void]$script:cotPend.Add(@{ ct = $ct; d = $dep; c = ($v[1] -replace '\.0+$', ''); nm = $v[2]; f = $v[4] })
      }
      continue
    }
    if ($haySerie2 -and $v[6] -eq 'NUL') { continue }
    $est = $v[3]; $fec = $v[4]
    $vivo = $vivos -contains $est
    if (-not $vivo -and $fec -lt $desde) { continue }
    $cj = $v[7]; if (-not $cj) { $cj = '0' }
    $fa = ($v[8] -replace '\.0+$', '').TrimStart('0')
    $ua = ''; if ($vivo -and $hayUa) { $ua = ($v[10] -replace '\.0+$', '').Trim(); if ($ua -eq '0') { $ua = '' } }
    $at = ''; if ($ua -and $asg -and $asg.ContainsKey($num)) { $at = $asg[$num] }
    $pl = ''; if ($fa -and $plazos -and $plazos.ContainsKey($fa)) { $pl = $plazos[$fa] }
    $cod = ($v[1] -replace '\.0+$', '')
    $sn = ''
    if ($haySuc) {
      $su = ($v[12] -replace '\.0+$', '').Trim()
      if ($su -match '^[0-9]+$' -and [int]$su -gt 0 -and $cod -match '^[0-9]+$') {
        $kk = ([int]$cod).ToString() + '|' + ([int]$su).ToString()
        if ($sucs -and $sucs.ContainsKey($kk)) { $sn = $sucs[$kk] } else { $sn = 'Sucursal ' + ([int]$su).ToString() }
      }
    }
    [void]$out.Add(@{ n = $num; d = $dep; c = $cod; nm = $v[2]; e = $est; f = $fec; h = ($v[11] -replace '[^0-9:]', ''); cj = ($cj -replace '\.0+$', ''); fa = $fa; mo = $v[9]; pl = $pl; ms = $v[13]; ua = $ua; at = $at; sn = $sn; ct = $ct })
  }
  return $out
}
function Leer-Plazos-Rapido([string]$ruta, [int]$ultimos) {
  $res = @{}
  $r = [DespachoDbf]::Ultimos($ruta, [string[]]@('FACTURA', 'PLAZO'), [int64]$ultimos, [int64]0)
  if (-not ($r.Hay[0] -and $r.Hay[1])) { return $res }
  foreach ($v in $r.Vals) {
    $fac = [DespachoDbf]::Doc($v[0]); if (-not $fac) { continue }
    $pl = ($v[1] -replace '\.0+$', ''); if (-not $pl) { $pl = '0' }
    $res[$fac] = $pl
  }
  return $res
}
function Leer-AsigIk-Rapido([string]$ruta, [int]$ultimos) {
  $res = @{}
  $r = [DespachoDbf]::Ultimos($ruta, [string[]]@('DOCUMENTO', 'SERIE', 'SERIE2', 'FECHA', 'HORA'), [int64]$ultimos, [int64]0)
  foreach ($h in $r.Hay) { if (-not $h) { return $res } }
  foreach ($v in $r.Vals) {
    if ($v[1] -ne 'PRO' -or $v[2].ToUpper() -ne 'USU') { continue }
    $doc = [DespachoDbf]::Doc($v[0]); if (-not $doc) { continue }
    $fe = $v[3] -replace '[^0-9]', ''; $ho = $v[4] -replace '[^0-9:]', ''
    if ($fe.Length -eq 8) { $res[$doc] = $fe + ' ' + $ho }
  }
  return $res
}

# Vendedores de Bodega: TABLA60 (NUMERO -> NOMBRE). En Perfumería el vendedor viene escrito en AGENTE.
function Leer-Vendedores([string]$ruta) {
  $m = @{}
  if (-not (Test-Path -LiteralPath $ruta)) { return $m }
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16]); $off += [int]$fd[16]
    }
    if (-not ($campos.ContainsKey('NUMERO') -and $campos.ContainsKey('NOMBRE'))) { return $m }
    [void]$fs.Seek([int64]$hl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]$n * $rl)
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }
      $cn = $campos['NUMERO']; $cm = $campos['NOMBRE']
      $num = ($enc.GetString($buf, $b + $cn[0], $cn[1]).Replace([char]0, ' ').Trim() -replace '\.0+$', '')
      if ($num -match '^[0-9]+$') { $m[[int]$num] = (Limpiar $enc.GetString($buf, $b + $cm[0], $cm[1]).Replace([char]0, ' ')) }
    }
  } finally { $fs.Close() }
  return $m
}

function Leer-Clientes([string]$ruta, [string]$pref) {
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
  try {
    $br = New-Object IO.BinaryReader($fs)
    $h = $br.ReadBytes(32)
    $n = [BitConverter]::ToUInt32($h, 4); $hl = [BitConverter]::ToUInt16($h, 8); $rl = [BitConverter]::ToUInt16($h, 10)
    $campos = @{}; $off = 1
    while ($true) {
      $fd = $br.ReadBytes(32)
      if ($fd.Length -lt 32 -or $fd[0] -eq 13) { break }
      $nom = [Text.Encoding]::ASCII.GetString($fd, 0, 11).Split([char]0)[0]
      $campos[$nom] = @($off, [int]$fd[16], [char]$fd[11]); $off += [int]$fd[16]
    }
    foreach ($k in 'CODIGO', 'NOMBRE') { if (-not $campos.ContainsKey($k)) { throw "Falta el campo $k en $ruta" } }
    $v60 = @{}; if ($pref -ne 'P') { try { $v60 = Leer-Vendedores (Join-Path (Split-Path -Parent $ruta) 'TABLA60.DBF') } catch { $v60 = @{} } }
    [void]$fs.Seek([int64]$hl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]$n * $rl)
    $out = New-Object Collections.ArrayList
    for ($i = 0; $i -lt [int]($buf.Length / $rl); $i++) {
      $b = $i * $rl
      if ($buf[$b] -eq 42) { continue }
      $get = {
        param($k)
        if (-not $campos.ContainsKey($k)) { return '' }
        $c = $campos[$k]; $s = $enc.GetString($buf, $b + $c[0], $c[1])
        if ($c[2] -eq 'V' -and $s.Length -gt 0) {
          $L = [int][char]$s[$s.Length - 1]
          if ($L -lt $c[1]) { $resto = $s.Substring($L, $s.Length - 1 - $L); if ($resto.Trim(' ', [char]0) -eq '') { $s = $s.Substring(0, $L) } }
        }
        return (Limpiar $s.Replace([char]0, ' '))
      }
      $cod = ((& $get 'CODIGO') -replace '\.0+$', '').Trim()
      if ($cod -notmatch '^[0-9]+$') { continue }
      $cod = $cod.TrimStart('0'); if (-not $cod) { continue }
      $ve = ''
      if ($pref -eq 'P') { $ve = & $get 'AGENTE' }
      else { $vn = ((& $get 'VENDEDOR') -replace '\.0+$', '').Trim(); if ($vn -match '^[0-9]+$' -and $v60.ContainsKey([int]$vn)) { $ve = $v60[[int]$vn] } }
      [void]$out.Add(@{ k = ($pref + $cod); ve = $ve; nm = (& $get 'NOMBRE'); d1 = (& $get 'DIRECCION1'); d2 = (& $get 'DIRECCION2'); t = (& $get 'TELEFONO'); z = (& $get 'CCODIGZONA'); f = (& $get 'FECHA') })
    }
    return $out
  } finally { $fs.Close() }
}

# 5.20: $enHist = también al historial (la rápida anota en el historial a lo más una vez por minuto);
# $enEstado = también en estado.txt (la lenta no lo toca, así estado.txt siempre muestra la última vuelta rápida)
function Anotar([string]$linea, [bool]$enHist = $true, [bool]$enEstado = $true) {
  $txt = (Get-Date).ToString('yyyy-MM-dd HH:mm:ss') + ' ' + $linea
  if ($enEstado) { try { Set-Content -Path $log -Encoding UTF8 -Value $txt } catch {} }
  if (-not $enHist) { return }
  try {
    $hist = Join-Path $aqui 'historial.txt'
    Add-Content -Path $hist -Encoding UTF8 -Value $txt
    if ((Get-Item $hist).Length -gt 300KB) { $l = Get-Content $hist -Encoding UTF8; Set-Content -Path $hist -Encoding UTF8 -Value ($l | Select-Object -Last 1500) }
  } catch {}
}

function Json-Texto([string]$s) {
  if ($script:dbfRapido) { return [DespachoDbf]::Json($s) }   # 5.21
  $sb = New-Object Text.StringBuilder; [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') } elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32 -or $c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) } else { [void]$sb.Append($ch) }
  }
  [void]$sb.Append('"'); return $sb.ToString()
}

# ================= 5.20: dos velocidades =================
function Ruta-Tabla($s) { foreach ($t in @($s.tablas)) { if (Test-Path -LiteralPath $t) { return $t } }; return $null }

# Huella de las tablas que usa la parte rápida: si ninguna cambió (fecha y tamaño), no se lee nada
function Firma-Rapida {
  $p = @()
  foreach ($s in $cfg.sistemas) {
    $r = Ruta-Tabla $s; if (-not $r) { $p += 'x'; continue }
    $dir = Split-Path -Parent $r
    foreach ($f in @($r, (Join-Path $dir 'TABLA202.DBF'), (Join-Path $dir 'movs_usu.dbf'), (Join-Path $dir 'SUCURSALES.DBF'))) {
      try { $it = Get-Item -LiteralPath $f -ErrorAction Stop; $p += ($it.LastWriteTimeUtc.Ticks.ToString() + ':' + $it.Length) } catch { $p += '-' }
    }
  }
  return ($p -join '|')
}

# Lee las proformas de Bodega y Perfumería y las manda (igual que antes de la 5.20)
function Enviar-Proformas {
  $desde = (Get-Date).AddDays(-[int]$cfg.dias).ToString('yyyyMMdd')
  $todo = New-Object Collections.ArrayList
  $script:cotPend = New-Object Collections.ArrayList
  $resumen = @()
  $tablasCli = @()
  foreach ($s in $cfg.sistemas) {
    $ruta = $null
    foreach ($t in @($s.tablas)) { if (Test-Path -LiteralPath $t) { $ruta = $t; break } }
    if (-not $ruta) { throw ('No encuentro la tabla de ' + $s.nombre + ' (' + (@($s.tablas) -join ' o ') + ')') }
    $plazos = @{}
    try { $plazos = Leer-Plazos (Join-Path (Split-Path -Parent $ruta) 'TABLA202.DBF') 6000 } catch { $plazos = @{} }
    $sucs = @{}
    try { $sucs = Leer-Sucursales (Join-Path (Split-Path -Parent $ruta) 'SUCURSALES.DBF') } catch { $sucs = @{} }
    $asg = @{}
    try { $asg = Leer-AsigIk (Join-Path (Split-Path -Parent $ruta) 'movs_usu.dbf') 8000 } catch { $asg = @{} }
    $lista = Leer-Proformas $ruta $s.depto ([int]$cfg.ultimos) $desde $plazos $sucs $asg
    foreach ($x in $lista) { [void]$todo.Add($x) }
    $resumen += ('{0}: {1}' -f $s.nombre, $lista.Count)
    $tc = Join-Path (Split-Path -Parent $ruta) 'tabla201.dbf'
    if (Test-Path -LiteralPath $tc) { $tablasCli += ,@($tc, $(if ($s.depto -eq 'P') { 'P' } else { '' }), $s.nombre) }
  }
  $sb = New-Object Text.StringBuilder
  [void]$sb.Append('{"fn":"apiInteraSync","args":[' + (Json-Texto $cfg.clave) + ',{"pc":' + (Json-Texto $env:COMPUTERNAME) + ',"p":[')
  $primero = $true
  foreach ($x in $todo) {
    if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
    [void]$sb.Append('{"n":' + (Json-Texto $x.n) + ',"d":' + (Json-Texto $x.d) + ',"c":' + (Json-Texto $x.c) + ',"nm":' + (Json-Texto $x.nm) + ',"e":' + (Json-Texto $x.e) + ',"f":' + (Json-Texto $x.f) + ',"h":' + (Json-Texto $x.h) + ',"cj":' + (Json-Texto $x.cj) + ',"fa":' + (Json-Texto $x.fa) + ',"mo":' + (Json-Texto $x.mo) + ',"pl":' + (Json-Texto $x.pl) + $(if ($x.ms) { ',"ms":' + (Json-Texto $x.ms) } else { '' }) + $(if ($x.ua) { ',"ua":' + (Json-Texto $x.ua) } else { '' }) + $(if ($x.at) { ',"at":' + (Json-Texto $x.at) } else { '' }) + $(if ($x.sn) { ',"sn":' + (Json-Texto $x.sn) } else { '' }) + $(if ($x.ct) { ',"ct":' + (Json-Texto $x.ct) } else { '' }) + '}')
  }
  [void]$sb.Append('],"cot":[')
  $primero = $true
  foreach ($x in $script:cotPend) {
    if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
    [void]$sb.Append('{"ct":' + (Json-Texto $x.ct) + ',"d":' + (Json-Texto $x.d) + ',"c":' + (Json-Texto $x.c) + ',"nm":' + (Json-Texto $x.nm) + ',"f":' + (Json-Texto $x.f) + '}')
  }
  [void]$sb.Append(']}]}')
  $cuerpo = [Text.Encoding]::UTF8.GetBytes($sb.ToString())
  $r = Invoke-RestMethod -Uri $cfg.url -Method Post -Body $cuerpo -ContentType 'text/plain; charset=utf-8' -TimeoutSec 60
  if (-not ($r.ok -and $r.r.ok)) {
    $e = $r.e; if (-not $e) { $e = $r.r.error }
    throw ('del servidor (proformas): ' + $e)
  }
  $msg = 'OK - ' + ($resumen -join ' | ') + ' - proformas enviadas ' + $r.r.n
  if ($r.r.fac -and $r.r.fac.cambios) { $msg += (' | pedidos actualizados con factura/monto ' + $r.r.fac.cambios) }
  $script:todo = $todo
  return $msg
}

# La parte lenta corre en otro proceso (sin ventana), cada 3 minutos, si no está corriendo ya
function Lanzar-Lenta {
  $lm = Join-Path $aqui 'lenta.marca'
  if ((Test-Path -LiteralPath $lm) -and ((Get-Date) - (Get-Item -LiteralPath $lm).LastWriteTime).TotalMinutes -lt 3) { return }
  Set-Content -LiteralPath $lm -Encoding ASCII -Value (Get-Date).ToString('s')
  Start-Process -FilePath 'powershell.exe' -WindowStyle Hidden -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $aqui 'agente.ps1') + '"'), '-modo', 'lento')
}

if ($lenta) {
  # ---------------- PARTE LENTA ----------------
  try {
    $t0 = Get-Date
    $tablasCli = @()
    foreach ($s in $cfg.sistemas) {
      $ruta = Ruta-Tabla $s
      if ($ruta) { $tc = Join-Path (Split-Path -Parent $ruta) 'tabla201.dbf'; if (Test-Path -LiteralPath $tc) { $tablasCli += ,@($tc, $(if ($s.depto -eq 'P') { 'P' } else { '' }), $s.nombre) } }
    }
    $msg = 'OK (lenta)'
    # ---- Crédito de los clientes (aprobación automática por crédito): va aparte ----
    $rcred = Join-Path $aqui 'credito.ps1'
    if (Test-Path -LiteralPath $rcred) { try { $cmsg = & $rcred $cfg $aqui; if ($cmsg) { $msg += [string]$cmsg } } catch { $msg += (' | ERROR credito: ' + $_.Exception.Message) } }

    # ---- Copia completa de Interakzion para las consultas de Gerencia (5.17, 28 dic 2026): va aparte ----
    # Solo lee. La primera copia de las tablas grandes se hace de noche; despues, solo lo nuevo.
    $rcop = Join-Path $aqui 'copia.ps1'
    if (Test-Path -LiteralPath $rcop) { try { $pmsg = & $rcop $cfg $aqui; if ($pmsg) { $msg += [string]$pmsg } } catch { $msg += (' | ERROR copia: ' + $_.Exception.Message) } }

    # ---- Clientes: cuando cambia la tabla o cada 30 minutos ----
    $marcaArch = Join-Path $aqui 'clientes.marca'
    $marca = ($tablasCli | ForEach-Object { (Get-Item -LiteralPath $_[0]).LastWriteTimeUtc.Ticks }) -join '|'
    $previa = ''; $edad = 999
    if (Test-Path $marcaArch) { $previa = (Get-Content $marcaArch -Raw -Encoding UTF8).Trim(); $edad = ((Get-Date) - (Get-Item $marcaArch).LastWriteTime).TotalMinutes }
    if ($tablasCli.Count -and ($marca -ne $previa -or $edad -ge 30)) {
      $cl = New-Object Collections.ArrayList
      foreach ($tc in $tablasCli) { foreach ($x in (Leer-Clientes $tc[0] $tc[1])) { [void]$cl.Add($x) } }
      $sb = New-Object Text.StringBuilder
      [void]$sb.Append('{"fn":"apiInteraClientes","args":[' + (Json-Texto $cfg.clave) + ',{"pc":' + (Json-Texto $env:COMPUTERNAME) + ',"c":[')
      $primero = $true
      foreach ($x in $cl) {
        if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
        [void]$sb.Append('{"k":' + (Json-Texto $x.k) + ',"nm":' + (Json-Texto $x.nm) + ',"d1":' + (Json-Texto $x.d1) + ',"d2":' + (Json-Texto $x.d2) + ',"t":' + (Json-Texto $x.t) + ',"z":' + (Json-Texto $x.z) + ',"f":' + (Json-Texto $x.f) + ',"ve":' + (Json-Texto $x.ve) + '}')
      }
      [void]$sb.Append(']}]}')
      $cuerpo = [Text.Encoding]::UTF8.GetBytes($sb.ToString())
      $r2 = Invoke-RestMethod -Uri $cfg.url -Method Post -Body $cuerpo -ContentType 'text/plain; charset=utf-8' -TimeoutSec 120
      if ($r2.ok -and $r2.r.ok) {
        Set-Content -Path $marcaArch -Encoding UTF8 -Value $marca
        $msg += (' | clientes revisados ' + $r2.r.recibidos + ', nuevos ' + $r2.r.nuevos + ', actualizados ' + $r2.r.cambiados)
      } else {
        $e = $r2.e; if (-not $e) { $e = $r2.r.error }
        $msg += (' | ERROR clientes: ' + $e)
      }
    }
    try { $tmsg = & (Join-Path $aqui 'tiempos.ps1') $cfg $aqui; if ($tmsg) { $msg += [string]$tmsg } } catch { $msg += (' | ERROR tiempos: ' + $_.Exception.Message) }
    try { $rmsg = & (Join-Path $aqui 'recuperacion.ps1') $cfg $aqui; if ($rmsg) { $msg += [string]$rmsg } } catch { $msg += (' | ERROR recuperación: ' + $_.Exception.Message) }
    $msg += (' | la lenta duró ' + [int]((Get-Date) - $t0).TotalSeconds + ' s')
    Anotar ($msg + $amsg) $true $false
  } catch {
    Anotar ('ERROR (lenta): ' + $_.Exception.Message + $amsg) $true $false
  }
  exit
}

# ---------------- PARTE RÁPIDA: revisa cada 25 s durante 12 minutos (la tarea la vuelve a abrir) ----------------
$CADA = 25
$fin = (Get-Date).AddMinutes(12)
$firmaPrev = ''; $ultEnvio = [datetime]::MinValue; $ultHist = [datetime]::MinValue
$script:todo = $null
while ($true) {
  $t0 = Get-Date
  try { Set-Content -LiteralPath $vueltaArch -Encoding ASCII -Value ('{"pid":' + $PID + ',"ini":"' + $t0.ToString('s') + '"}') } catch {}
  try { Lanzar-Lenta } catch {}
  $firma = ''
  try { $firma = Firma-Rapida } catch { $firma = [guid]::NewGuid().ToString() }
  if ($firma -ne $firmaPrev -or ($t0 - $ultEnvio).TotalSeconds -ge 180) {
    try {
      $msg = Enviar-Proformas
      $t1 = Get-Date
    # ---- Detalle de proformas para el módulo Alisto: artículos, cantidades y ubicaciones (va aparte) ----
    $rdet = Join-Path $aqui 'detalle.ps1'
    if (Test-Path -LiteralPath $rdet) { try { $dmsg = & $rdet $cfg $aqui $script:todo; if ($dmsg) { $msg += [string]$dmsg } } catch { $msg += (' | ERROR detalle: ' + $_.Exception.Message) } }
      $t2 = Get-Date
      $firmaPrev = $firma; $ultEnvio = $t0
      $msg += (' | rápida: proformas ' + [Math]::Round(($t1 - $t0).TotalSeconds, 1) + ' s, detalle ' + [Math]::Round(($t2 - $t1).TotalSeconds, 1) + ' s')
      $h = (($t0 - $ultHist).TotalSeconds -ge 60)
      Anotar $msg $h
      if ($h) { $ultHist = $t0 }
    } catch {
      Anotar ('ERROR: ' + $_.Exception.Message)
    }
  }
  if ($una -or (Get-Date) -ge $fin) { break }
  $esp = $CADA - ((Get-Date) - $t0).TotalSeconds
  if ($esp -gt 0) { Start-Sleep -Milliseconds ([int]($esp * 1000)) }
}
