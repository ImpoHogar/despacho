# Despacho y Rutas - «Recuperación de clientes»: cálculo diario.
# Una vez al día (desde las 6 a. m.) calcula, para Perfumería y Bodega por separado, los clientes en fuga,
# en caída y perdidos, lo que más compraban, lo que les acaba de entrar (oportunidades) y lo que viene en
# camino, y lo manda a la herramienta. El cálculo está en «Recuperacion.cs» (se compila aquí mismo).
# Si falla, lo vuelve a intentar en 30 minutos (máximo 4 veces por día). Solo LEE las tablas de Interakzion.
param($cfg, [string]$aqui)
$ErrorActionPreference = 'Stop'
function Json-Texto([string]$s) {
  $sb = New-Object Text.StringBuilder; [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') } elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32 -or $c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) } else { [void]$sb.Append($ch) }
  }
  [void]$sb.Append('"'); return $sb.ToString()
}
$hoy = Get-Date
if ($hoy.Hour -lt 6) { return '' }
$marca = Join-Path $aqui 'recuperacion.marca'
$dia = $hoy.ToString('yyyy-MM-dd'); $intentos = 0
if (Test-Path -LiteralPath $marca) {
  $m = (Get-Content -LiteralPath $marca -Raw).Trim() -split '\|'
  if ($m[0] -eq $dia) {
    if ($m.Count -gt 1 -and $m[1] -eq 'ok') { return '' }
    $intentos = [int]$m[2]
    if ($intentos -ge 4) { return '' }
    if (((Get-Date) - (Get-Item -LiteralPath $marca).LastWriteTime).TotalMinutes -lt 30) { return '' }
  }
}
Set-Content -LiteralPath $marca -Encoding ASCII -Value ($dia + '|intento|' + ($intentos + 1))
if (-not ('Recuperacion' -as [type])) {
  $fuente = Get-Content -LiteralPath (Join-Path $aqui 'Recuperacion.cs') -Raw -Encoding UTF8
  if ($PSVersionTable.PSVersion.Major -le 5) { Add-Type -TypeDefinition $fuente -Language CSharp -ReferencedAssemblies 'System.Core' }
  else { Add-Type -TypeDefinition $fuente -Language CSharp }
}
$msg = ''; $hechos = 0
foreach ($s in $cfg.sistemas) {
  $ruta = $null
  foreach ($t0 in @($s.tablas)) { if (Test-Path -LiteralPath $t0) { $ruta = $t0; break } }
  if (-not $ruta) { continue }
  $dir = Split-Path -Parent $ruta
  $esP = ($s.depto -eq 'P')
  $reloj = [Diagnostics.Stopwatch]::StartNew()
  $datos = [Recuperacion]::Generar($dir, $dia, (-not $esP), $esP, 15)
  $seg = [Math]::Round($reloj.Elapsed.TotalSeconds)
  $cuerpo = '{"fn":"apiInteraRecuperacion","args":[' + (Json-Texto $cfg.clave) + ',{"pc":' + (Json-Texto $env:COMPUTERNAME) + ',"depto":' + (Json-Texto $s.depto) + ',"hoy":' + (Json-Texto $dia) + ',"datos":' + $datos + '}]}'
  $r = Invoke-RestMethod -Uri $cfg.url -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($cuerpo)) -ContentType 'text/plain; charset=utf-8' -TimeoutSec 180
  if ($r.ok -and $r.r.ok) { $hechos++; $msg += (' | recuperación ' + $s.depto + ': ' + $r.r.nfuga + ' en fuga (' + $seg + ' s)') }
  else { $e = $r.e; if (-not $e) { $e = $r.r.error }; throw ('el servidor no aceptó la recuperación de ' + $s.depto + ': ' + $e) }
}
if ($hechos -gt 0) { Set-Content -LiteralPath $marca -Encoding ASCII -Value ($dia + '|ok|' + ($intentos + 1)) }
return $msg
