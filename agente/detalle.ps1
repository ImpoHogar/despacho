# Despacho y Rutas - detalle de proformas para el módulo Alisto (lo llama agente.ps1 cada minuto)
# Para cada proforma que falta alistar o chequear (Proformado, En Alisto, Chequeo o Listo, de las últimas
# semanas) lee sus artículos y cantidades (tabla103c) y la ubicación de cada artículo en la bodega
# (PLANIMETRIA: la principal y las demás). 5.21: con el lector compilado de agente.ps1 si está cargado. Desde la 5.0 también el precio, el total de la línea, el I.V.,
# el impuesto y el descuento (para la hoja de proforma), en el orden de la proforma.
# Solo manda a la herramienta las proformas que cambiaron;
# cada hora manda todo de nuevo. Solo LEE las tablas: no cambia nada en Interakzion.
param($cfg, [string]$aqui, $todo)
$ErrorActionPreference = 'Stop'
$enc = [Text.Encoding]::GetEncoding(1252)
$inv = [Globalization.CultureInfo]::InvariantCulture
function Limpiar([string]$s) {
  if ($null -eq $s) { return '' }
  $sb = New-Object Text.StringBuilder
  foreach ($ch in $s.ToCharArray()) { if ([int]$ch -ge 32 -and [int]$ch -ne 127) { [void]$sb.Append($ch) } }
  return $sb.ToString().Trim()
}
$jsonRapido = [bool]('DespachoDbf' -as [type])   # 5.21
function Json-Texto([string]$s) {
  if ($jsonRapido) { return [DespachoDbf]::Json($s) }
  $sb = New-Object Text.StringBuilder; [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') } elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32 -or $c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) } else { [void]$sb.Append($ch) }
  }
  [void]$sb.Append('"'); return $sb.ToString()
}
function Abrir-Tabla([string]$ruta) {
  $fs = [IO.File]::Open($ruta, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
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
  return @{ fs = $fs; br = $br; n = $n; hl = $hl; rl = $rl; campos = $campos }
}
function Campo($t, $buf, [int]$b, [string]$k) {
  if (-not $t.campos.ContainsKey($k)) { return '' }
  $c = $t.campos[$k]; $s = $enc.GetString($buf, $b + $c[0], $c[1])
  if ($c[2] -eq 'V' -and $s.Length -gt 0) {
    $L = [int][char]$s[$s.Length - 1]
    if ($L -lt $c[1]) { $resto = $s.Substring($L, $s.Length - 1 - $L); if ($resto.Trim(' ', [char]0) -eq '') { $s = $s.Substring(0, $L) } }
  }
  return (Limpiar $s.Replace([char]0, ' '))
}
function Numero([string]$s) { $v = 0.0; [void][double]::TryParse($s, [Globalization.NumberStyles]::Float, $inv, [ref]$v); return $v }
function Num2($v) { return ([Math]::Round([double]$v, 2)).ToString($inv) }
$sha = [Security.Cryptography.SHA1]::Create()
function Huella([string]$s) { return [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($s))).Replace('-', '') }

# ---------- Qué proformas se buscan ----------
$dias = 21; if ($cfg.detDias) { $dias = [int]$cfg.detDias }
$corte = (Get-Date).AddDays(-$dias).ToString('yyyyMMdd')
$vivos = @('Proformado', 'En Alisto', 'Chequeo', 'En Chequeo', 'Listo')
$quiero = @{}
# 5.7: solo las que faltan alistar; el servidor guarda 30 dias los productos de las que ya se facturaron
# 5.14 (18 dic 2026): también las facturadas de los últimos 30 días, para la «Consulta de proformas» de Ventas.
# 5.15: cada facturada se lee UNA sola vez (queda anotada en detalle_fac.estado); así la vuelta no relee 30 días cada vez.
$corteFac = (Get-Date).AddDays(-30).ToString('yyyyMMdd')
$facArch = Join-Path $aqui 'detalle_fac.estado'
$facEnv = @{}
if (Test-Path -LiteralPath $facArch) {
  try { $o = Get-Content -LiteralPath $facArch -Raw -Encoding UTF8 | ConvertFrom-Json; foreach ($pp in $o.PSObject.Properties) { $facEnv[$pp.Name] = [string]$pp.Value } } catch { $facEnv = @{} }
} else {
  # primera vez: las que ya mandó la 5.14 cuentan como enviadas
  $ea0 = Join-Path $aqui 'detalle.estado'
  if (Test-Path -LiteralPath $ea0) { try { $o = Get-Content -LiteralPath $ea0 -Raw -Encoding UTF8 | ConvertFrom-Json; foreach ($pp in $o.PSObject.Properties) { $facEnv[$pp.Name] = (Get-Date).ToString('yyyyMMdd') } } catch {} }
}
$facNuevas = @{}
foreach ($x in $todo) {
  $e0 = [string]$x.e; $k0 = [string]$x.d + '|' + [string]$x.n
  if (($vivos -contains $e0) -and ([string]$x.f -ge $corte)) { $quiero[$k0] = [string]$x.f }
  elseif (($e0 -match '^Factur') -and ([string]$x.f -ge $corteFac) -and -not $facEnv.ContainsKey($k0)) { $quiero[$k0] = [string]$x.f; $facNuevas[$k0] = [string]$x.f }
}

$textos = @{}
foreach ($s in $cfg.sistemas) {
  $ruta = $null
  foreach ($t0 in @($s.tablas)) { if (Test-Path -LiteralPath $t0) { $ruta = $t0; break } }
  if (-not $ruta) { continue }
  $dir = Split-Path -Parent $ruta
  $dep = [string]$s.depto
  $minF = $null
  foreach ($k in @($quiero.Keys)) { if ($k.StartsWith($dep + '|')) { $f = $quiero[$k]; if ($null -eq $minF -or $f -lt $minF) { $minF = $f } } }
  if ($null -eq $minF) { continue }

  # ---- Ubicaciones (PLANIMETRIA): la principal (marcada con X) y las demás ----
  $pla = @{}
  $rp = Join-Path $dir 'PLANIMETRIA.DBF'
  $rapido = [bool]('DespachoDbf' -as [type])   # 5.21: lector compilado que carga agente.ps1
  if ($rapido -and (Test-Path -LiteralPath $rp)) {
    $r = [DespachoDbf]::Ultimos($rp, [string[]]@('CODIGO', 'ESTANTE', 'PRINCIPAL'), [int64]0, [int64]0)
    foreach ($v in $r.Vals) {
      $cod = $v[0]; if (-not $cod) { continue }
      $est = $v[1]; if (-not $est) { continue }
      $pri = ($v[2] -ne '')
      $u = $pla[$cod]
      if ($null -eq $u) { $u = @{ p = ''; o = (New-Object Collections.ArrayList) }; $pla[$cod] = $u }
      if ($pri -and -not $u.p) { $u.p = $est }
      elseif ($u.o -notcontains $est) { [void]$u.o.Add($est) }
    }
  } elseif (Test-Path -LiteralPath $rp) {
    $t = Abrir-Tabla $rp
    try {
      [void]$t.fs.Seek([int64]$t.hl, [IO.SeekOrigin]::Begin)
      $buf = $t.br.ReadBytes([int]$t.n * $t.rl)
      for ($i = 0; $i -lt [int]($buf.Length / $t.rl); $i++) {
        $b = $i * $t.rl
        if ($buf[$b] -eq 42) { continue }
        $cod = Campo $t $buf $b 'CODIGO'; if (-not $cod) { continue }
        $est = Campo $t $buf $b 'ESTANTE'; if (-not $est) { continue }
        $pri = ((Campo $t $buf $b 'PRINCIPAL') -ne '')
        $u = $pla[$cod]
        if ($null -eq $u) { $u = @{ p = ''; o = (New-Object Collections.ArrayList) }; $pla[$cod] = $u }
        if ($pri -and -not $u.p) { $u.p = $est }
        elseif ($u.o -notcontains $est) { [void]$u.o.Add($est) }
      }
    } finally { $t.fs.Close() }
  }

  # ---- Artículos de cada proforma (tabla103c), de la más nueva hacia atrás ----
  $lineas = @{}
  $rd = Join-Path $dir 'tabla103c.dbf'
  if (-not (Test-Path -LiteralPath $rd)) { continue }
  if ($rapido) {
    # 5.21: el lector compilado recorre la tabla y devuelve solo las líneas de las proformas que se buscan
    $docs = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($k in @($quiero.Keys)) { if ($k.StartsWith($dep + '|')) { [void]$docs.Add($k.Substring($dep.Length + 1)) } }
    $r = [DespachoDbf]::HaciaAtras($rd, [string[]]@('SERIE', 'CODIGO', 'CANTIDAD', 'PVENTA', 'PTOTAL', 'IMP', 'MONTODESC', 'IMPU', 'ARTICULO'), 'FACTURA', $docs, 'FECHA', [string]$minF, 4000, [int64]150000)
    if ($r.Falta -or -not ($r.Hay[1] -and $r.Hay[2])) { throw ('Falta el campo FACTURA, CODIGO o CANTIDAD en ' + $rd) }
    for ($j = 0; $j -lt $r.Vals.Count; $j++) {
      $v = $r.Vals[$j]
      if ($v[1].ToUpper() -eq 'COT') { continue }
      $cod = $v[2]; if (-not $cod) { continue }
      $key = $dep + '|' + $v[0]
      $q = Numero $v[3]; $pv = Numero $v[4]; $pt = Numero $v[5]; $im = Numero $v[6]; $ds = Numero $v[7]; $iv = $v[8]
      $pos = [int64]$r.Pos[$j]
      $L = $lineas[$key]
      if ($null -eq $L) { $L = @{}; $lineas[$key] = $L }
      $ln = $L[$cod]
      if ($null -ne $ln) {
        $ln[2] = [double]$ln[2] + $q; $ln[4] = [double]$ln[4] + $pt; $ln[6] = [double]$ln[6] + $im; $ln[7] = [double]$ln[7] + $ds
        if ($pos -lt [int64]$ln[8]) { $ln[8] = $pos }
      } else { $L[$cod] = @($cod, $v[9], $q, $pv, $pt, $iv, $im, $ds, $pos) }
    }
  } else {
  $t = Abrir-Tabla $rd
  try {
    foreach ($k in 'FACTURA', 'CODIGO', 'CANTIDAD') { if (-not $t.campos.ContainsKey($k)) { throw ('Falta el campo ' + $k + ' en ' + $rd) } }
    $cf = $t.campos['FACTURA']
    $bloque = 4000; $tope = 150000; $fin = [int64]$t.n; $leidos = 0
    while ($fin -gt 0 -and $leidos -lt $tope) {
      $ini = [Math]::Max([int64]0, $fin - $bloque)
      [void]$t.fs.Seek([int64]$t.hl + $ini * $t.rl, [IO.SeekOrigin]::Begin)
      $buf = $t.br.ReadBytes([int]($fin - $ini) * $t.rl)
      $todoViejo = $true
      for ($i = 0; $i -lt [int]($buf.Length / $t.rl); $i++) {
        $b = $i * $t.rl
        $fec = Campo $t $buf $b 'FECHA'
        if ($fec -and $fec -ge $minF) { $todoViejo = $false }
        if ($buf[$b] -eq 42) { continue }   # registro borrado
        $fac = ($enc.GetString($buf, $b + $cf[0], $cf[1]).Trim([char]0, ' ') -replace '\.0+$', '').TrimStart('0')
        if (-not $fac) { continue }
        $key = $dep + '|' + $fac
        if (-not $quiero.ContainsKey($key)) { continue }
        if ((Campo $t $buf $b 'SERIE').ToUpper() -eq 'COT') { continue }
        $cod = Campo $t $buf $b 'CODIGO'; if (-not $cod) { continue }
        $q = Numero (Campo $t $buf $b 'CANTIDAD')
        $pv = Numero (Campo $t $buf $b 'PVENTA'); $pt = Numero (Campo $t $buf $b 'PTOTAL')
        $im = Numero (Campo $t $buf $b 'IMP'); $ds = Numero (Campo $t $buf $b 'MONTODESC')
        $iv = Campo $t $buf $b 'IMPU'
        $pos = [int64]$ini + $i
        $L = $lineas[$key]
        if ($null -eq $L) { $L = @{}; $lineas[$key] = $L }
        $ln = $L[$cod]
        if ($null -ne $ln) {
          $ln[2] = [double]$ln[2] + $q; $ln[4] = [double]$ln[4] + $pt; $ln[6] = [double]$ln[6] + $im; $ln[7] = [double]$ln[7] + $ds
          if ($pos -lt [int64]$ln[8]) { $ln[8] = $pos }
        } else { $L[$cod] = @($cod, (Campo $t $buf $b 'ARTICULO'), $q, $pv, $pt, $iv, $im, $ds, $pos) }
      }
      $leidos += ($fin - $ini); $fin = $ini
      if ($todoViejo) { break }
    }
  } finally { $t.fs.Close() }
  }

  foreach ($key in @($lineas.Keys)) {
    $L = $lineas[$key]; $partes = New-Object Collections.ArrayList
    foreach ($cod in @($L.Keys | Sort-Object { [int64]$L[$_][8] })) {   # en el orden en que se digitó la proforma
      $ln = $L[$cod]; $u = $pla[$cod]; $p = ''; $os = ''
      if ($null -ne $u) { $p = [string]$u.p; $os = (@($u.o) | ForEach-Object { Json-Texto ([string]$_) }) -join ',' }
      [void]$partes.Add('[' + (Json-Texto $cod) + ',' + (Json-Texto ([string]$ln[1])) + ',' + ([double]$ln[2]).ToString($inv) + ',' + (Json-Texto $p) + ',[' + $os + '],' +
        (Num2 $ln[3]) + ',' + (Num2 $ln[4]) + ',' + (Json-Texto ([string]$ln[5])) + ',' + (Num2 $ln[6]) + ',' + (Num2 $ln[7]) + ']')
    }
    $textos[$key] = '{"k":' + (Json-Texto $key) + ',"l":[' + ($partes -join ',') + ']}'
  }
}

# ---------- Qué cambió desde el último envío ----------
$estArch = Join-Path $aqui 'detalle.estado'
$marca = Join-Path $aqui 'detalle.marca'
$prev = @{}
if (Test-Path -LiteralPath $estArch) {
  try { $o = Get-Content -LiteralPath $estArch -Raw -Encoding UTF8 | ConvertFrom-Json; foreach ($pp in $o.PSObject.Properties) { $prev[$pp.Name] = [string]$pp.Value } } catch { $prev = @{} }
}
$completo = (-not (Test-Path -LiteralPath $marca)) -or ($prev.Count -eq 0)
if (-not $completo) { $completo = (((Get-Date) - (Get-Item -LiteralPath $marca).LastWriteTime).TotalMinutes -ge 60) }
$huellas = @{}; $cambian = New-Object Collections.ArrayList
foreach ($key in @($textos.Keys)) {
  $h = Huella $textos[$key]; $huellas[$key] = $h
  if ($completo -or $prev[$key] -ne $h) { [void]$cambian.Add($key) }
}
$quitadas = 0
foreach ($key in @($prev.Keys)) { if (-not $huellas.ContainsKey($key)) { $quitadas++ } }
if (-not $completo -and $cambian.Count -eq 0 -and $quitadas -eq 0) {
  if ($facNuevas.Count) { foreach ($k0 in @($facNuevas.Keys)) { $facEnv[$k0] = $facNuevas[$k0] }; Set-Content -LiteralPath $facArch -Encoding UTF8 -Value ('{' + ((@($facEnv.Keys) | ForEach-Object { (Json-Texto $_) + ':' + (Json-Texto $facEnv[$_]) }) -join ',') + '}') }
  return (' | detalle: ' + $textos.Count + ' proformas, sin cambios')
}

$sb = New-Object Text.StringBuilder
[void]$sb.Append('{"fn":"apiInteraDetalle","args":[' + (Json-Texto $cfg.clave) + ',{"pc":' + (Json-Texto $env:COMPUTERNAME) + ',"todo":' + $(if ($completo) { 'true' } else { 'false' }) + ',"k":[')
[void]$sb.Append((@($textos.Keys) | ForEach-Object { Json-Texto $_ }) -join ',')
[void]$sb.Append('],"p":[')
[void]$sb.Append((@($cambian) | ForEach-Object { $textos[$_] }) -join ',')
[void]$sb.Append(']}]}')
$cuerpo = [Text.Encoding]::UTF8.GetBytes($sb.ToString())
$r = Invoke-RestMethod -Uri $cfg.url -Method Post -Body $cuerpo -ContentType 'text/plain; charset=utf-8' -TimeoutSec 120
if (-not ($r.ok -and $r.r.ok)) {
  $e = $r.e; if (-not $e) { $e = $r.r.error }
  return (' | ERROR detalle: ' + $e)
}
$js = '{' + ((@($huellas.Keys) | ForEach-Object { (Json-Texto $_) + ':' + (Json-Texto $huellas[$_]) }) -join ',') + '}'
Set-Content -LiteralPath $estArch -Encoding UTF8 -Value $js
if ($completo) { Set-Content -LiteralPath $marca -Encoding ASCII -Value (Get-Date).ToString('s') }
# 5.15: anotar las facturadas ya leídas (aunque no tuvieran líneas) y olvidar las de más de 30 días
foreach ($k0 in @($facNuevas.Keys)) { $facEnv[$k0] = $facNuevas[$k0] }
foreach ($k0 in @($facEnv.Keys)) { if ([string]$facEnv[$k0] -lt $corteFac) { $facEnv.Remove($k0) } }
Set-Content -LiteralPath $facArch -Encoding UTF8 -Value ('{' + ((@($facEnv.Keys) | ForEach-Object { (Json-Texto $_) + ':' + (Json-Texto $facEnv[$_]) }) -join ',') + '}')
return (' | detalle: ' + $textos.Count + ' proformas, enviadas ' + $cambian.Count + $(if ($quitadas) { ', quitadas ' + $quitadas } else { '' }))
