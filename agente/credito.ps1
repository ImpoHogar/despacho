# Despacho y Rutas - credito de los clientes de Interakzion (lo llama agente.ps1)
# Por cada cliente de Bodega y Perfumeria lee:
#   - tabla201 (clientes): limite de credito (TOPE), Bloqueado (BLOQUEO1) y Permitir Factura (PERMITIR)
#   - tabla202 (cuentas por cobrar): facturas pendientes, monto y vencimiento
#   - tabla203 (recibos parciales) y tabla204 (notas de credito) aplicados a cada factura
# Saldo de cada factura = monto - recibos - notas de credito (igual que el Estado de Cuenta de Interakzion).
# Manda por cliente: limite, bloqueado, permitir, saldo, vencido, dias de la factura mas atrasada y
# cuantas vencidas. Con eso la herramienta aprueba sola los pedidos a los que les alcanza el credito.
# Lo manda cuando cambia alguna de esas tablas, o cada 10 minutos. Solo LEE: no cambia nada en Interakzion.
param($cfg, [string]$aqui)
$ErrorActionPreference = 'Stop'
$enc = [Text.Encoding]::GetEncoding(1252)
$inv = [Globalization.CultureInfo]::InvariantCulture

function CJson([string]$s) {
  $sb = New-Object Text.StringBuilder; [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') } elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32 -or $c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) } else { [void]$sb.Append($ch) }
  }
  [void]$sb.Append('"'); return $sb.ToString()
}
# Busca la tabla en la carpeta sin importar mayusculas o minusculas
function CBuscar([string]$dir, [string]$nombre) {
  $p = Join-Path $dir $nombre
  if (Test-Path -LiteralPath $p) { return $p }
  foreach ($f in (Get-ChildItem -LiteralPath $dir -File)) { if ($f.Name -ieq $nombre) { return $f.FullName } }
  return $null
}
# Lee la tabla entera (solo lectura, sin bloquearla) y devuelve los campos y los registros en bruto
function CLeer([string]$ruta) {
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
    [void]$fs.Seek([int64]$hl, [IO.SeekOrigin]::Begin)
    $buf = $br.ReadBytes([int]$n * $rl)
    return @{ campos = $campos; rl = $rl; buf = $buf; n = [int]($buf.Length / $rl) }
  } finally { $fs.Close() }
}
function CTxt($t, [int]$b, [string]$k) {
  $c = $t.campos[$k]; if (-not $c) { return '' }
  return $enc.GetString($t.buf, $b + $c[0], $c[1]).Replace([char]0, ' ').Trim()
}
function CNum($t, [int]$b, [string]$k) {
  $s = CTxt $t $b $k
  if (-not $s) { return [double]0 }
  $v = [double]0
  if ([double]::TryParse($s, [Globalization.NumberStyles]::Float, $inv, [ref]$v)) { return $v }
  return [double]0
}
function CCod([string]$s) { $s = ($s -replace '\.0+$', '').Trim(); if ($s -match '^[0-9]+$') { $s = $s.TrimStart('0') } else { $s = '' }; return $s }
function CMarca($t, [int]$b, [string]$k) {
  $c = $t.campos[$k]; if (-not $c) { return $false }
  for ($i = 0; $i -lt $c[1]; $i++) { if ($t.buf[$b + $c[0] + $i] -eq 42) { return $true } }   # '*'
  return $false
}
function CFaltan($t, [string[]]$ks, [string]$tabla) {
  foreach ($k in $ks) { if (-not $t.campos.ContainsKey($k)) { throw ('falta el campo ' + $k + ' en ' + $tabla) } }
}

# ---- Una sola vez cada 10 minutos, o antes si cambio alguna de las tablas ----
$fuentes = @()
foreach ($s in $cfg.sistemas) {
  $ruta = $null
  foreach ($t in @($s.tablas)) { if (Test-Path -LiteralPath $t) { $ruta = $t; break } }
  if (-not $ruta) { continue }
  $dir = Split-Path -Parent $ruta
  $tb = @{}
  foreach ($nm in 'tabla201.dbf', 'tabla202.dbf', 'tabla203.dbf', 'tabla204.dbf') { $tb[$nm] = CBuscar $dir $nm }
  if (-not ($tb['tabla201.dbf'] -and $tb['tabla202.dbf'])) { continue }
  $pref = ''; if ($s.depto -eq 'P') { $pref = 'P' }
  $fuentes += ,@{ nombre = $s.nombre; pref = $pref; tb = $tb }
}
if (-not $fuentes.Count) { return ' | credito: no encuentro las tablas de clientes' }
$marcaArch = Join-Path $aqui 'credito.marca'
$marca = ($fuentes | ForEach-Object { $f = $_; ($f.tb.Values | Where-Object { $_ } | Sort-Object | ForEach-Object { (Get-Item -LiteralPath $_).LastWriteTimeUtc.Ticks }) -join ',' }) -join '|'
$previa = ''; $edad = 999
if (Test-Path -LiteralPath $marcaArch) { $previa = (Get-Content -LiteralPath $marcaArch -Raw -Encoding UTF8).Trim(); $edad = ((Get-Date) - (Get-Item -LiteralPath $marcaArch).LastWriteTime).TotalMinutes }
if ($marca -eq $previa -and $edad -lt 10) { return '' }

$hoy = (Get-Date).ToString('yyyyMMdd')
$hoyD = [DateTime]::ParseExact($hoy, 'yyyyMMdd', $inv)
$sb = New-Object Text.StringBuilder
[void]$sb.Append('{"fn":"apiInteraCredito","args":[' + (CJson $cfg.clave) + ',{"pc":' + (CJson $env:COMPUTERNAME) + ',"c":[')
$primero = $true; $res = @()
foreach ($f in $fuentes) {
  # Recibos parciales y notas de credito por factura (cliente|factura)
  $ab = @{}
  if ($f.tb['tabla203.dbf']) {
    $t = CLeer $f.tb['tabla203.dbf']; CFaltan $t @('CODIGO', 'FACTURA', 'ABONO') 'tabla203'
    for ($i = 0; $i -lt $t.n; $i++) {
      $b = $i * $t.rl; if ($t.buf[$b] -eq 42) { continue }
      $fa = CCod (CTxt $t $b 'FACTURA'); if (-not $fa) { continue }
      $k = (CCod (CTxt $t $b 'CODIGO')) + '|' + $fa
      $ab[$k] = [double]$ab[$k] + (CNum $t $b 'ABONO')
    }
  }
  if ($f.tb['tabla204.dbf']) {
    $t = CLeer $f.tb['tabla204.dbf']; CFaltan $t @('CODCLI', 'NUMFAC', 'MONTONOTA') 'tabla204'
    for ($i = 0; $i -lt $t.n; $i++) {
      $b = $i * $t.rl; if ($t.buf[$b] -eq 42) { continue }
      $fa = CCod (CTxt $t $b 'NUMFAC'); if (-not $fa) { continue }
      $k = (CCod (CTxt $t $b 'CODCLI')) + '|' + $fa
      $ab[$k] = [double]$ab[$k] + (CNum $t $b 'MONTONOTA')
    }
  }
  # Facturas pendientes
  $sal = @{}
  $t = CLeer $f.tb['tabla202.dbf']; CFaltan $t @('CODIGO', 'FACTURA', 'MONTO', 'FECHA_VEN', 'FECHACAN') 'tabla202'
  for ($i = 0; $i -lt $t.n; $i++) {
    $b = $i * $t.rl; if ($t.buf[$b] -eq 42) { continue }
    if ((CTxt $t $b 'FECHACAN') -match '[1-9]') { continue }   # ya cancelada
    $cod = CCod (CTxt $t $b 'CODIGO'); if (-not $cod) { continue }
    $fa = CCod (CTxt $t $b 'FACTURA')
    $pend = (CNum $t $b 'MONTO') - [double]$ab[$cod + '|' + $fa]
    if ($pend -le 0.005) { continue }
    $x = $sal[$cod]; if (-not $x) { $x = @{ s = [double]0; v = [double]0; dv = 0; nv = 0 }; $sal[$cod] = $x }
    $x.s += $pend
    $fv = CTxt $t $b 'FECHA_VEN'
    if ($fv -match '^[0-9]{8}$' -and $fv -lt $hoy) {
      $x.v += $pend; $x.nv++
      $d = [int]($hoyD - [DateTime]::ParseExact($fv, 'yyyyMMdd', $inv)).TotalDays
      if ($d -gt $x.dv) { $x.dv = $d }
    }
  }
  # Clientes
  $t = CLeer $f.tb['tabla201.dbf']; CFaltan $t @('CODIGO', 'TOPE') 'tabla201'
  $nc = 0
  for ($i = 0; $i -lt $t.n; $i++) {
    $b = $i * $t.rl; if ($t.buf[$b] -eq 42) { continue }
    $cod = CCod (CTxt $t $b 'CODIGO'); if (-not $cod) { continue }
    $x = $sal[$cod]; if (-not $x) { $x = @{ s = [double]0; v = [double]0; dv = 0; nv = 0 } }
    $bl = 0; if (CMarca $t $b 'BLOQUEO1') { $bl = 1 }
    $pe = 0; if (CMarca $t $b 'PERMITIR') { $pe = 1 }
    if (-not $primero) { [void]$sb.Append(',') }; $primero = $false
    [void]$sb.Append('{"k":' + (CJson ($f.pref + $cod)) + ',"t":' + (CNum $t $b 'TOPE').ToString('0.##', $inv) + ',"b":' + $bl + ',"p":' + $pe +
      ',"s":' + ([Math]::Round($x.s, 2)).ToString('0.##', $inv) + ',"v":' + ([Math]::Round($x.v, 2)).ToString('0.##', $inv) + ',"dv":' + $x.dv + ',"nv":' + $x.nv + '}')
    $nc++
  }
  $res += ($f.nombre + ' ' + $nc)
}
[void]$sb.Append(']}]}')
if ($env:CREDITO_PRUEBA) { Set-Content -LiteralPath $env:CREDITO_PRUEBA -Encoding UTF8 -Value $sb.ToString(); return ' | credito (prueba) ' + ($res -join ', ') }
$cuerpo = [Text.Encoding]::UTF8.GetBytes($sb.ToString())
$r = Invoke-RestMethod -Uri $cfg.url -Method Post -Body $cuerpo -ContentType 'text/plain; charset=utf-8' -TimeoutSec 120
if ($r.ok -and $r.r.ok) {
  Set-Content -LiteralPath $marcaArch -Encoding UTF8 -Value $marca
  $m = ' | credito de clientes ' + $r.r.n
  if ($r.r.auto -and $r.r.auto.aprobadas) { $m += (', aprobados solos ' + $r.r.auto.aprobadas) }
  return $m
}
$e = $r.e; if (-not $e) { $e = $r.r.error }
return (' | ERROR credito: ' + $e)
