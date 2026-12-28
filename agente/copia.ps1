# Despacho y Rutas - copia completa de Interakzion para las consultas de Gerencia (lo llama agente.ps1)
# Luis, 28 dic 2026: el asistente de Despacho debe «responder todo de la empresa».
#
# SOLO LEE las tablas de Interakzion (abiertas compartidas, sin bloquearlas). Nunca escribe en Interakzion.
# Manda a la base de CONSULTAS de Despacho (en Cloudflare) las mismas tablas y columnas que copia
# AI BUSINESS HUB, con todo su historial:
#   - La primera copia de las tablas grandes se manda por partes y SOLO DE NOCHE (9 p. m. a 5 a. m.).
#   - Despues, cada minuto, solo los registros nuevos (los que Interakzion agrego al final de cada tabla).
#   - Las tablas chicas (clientes, articulos, saldos...) se repasan enteras cuando cambian (cada 10 minutos
#     como mucho), y las grandes se repasan una vez cada noche: se compara la huella de cada bloque de
#     1000 registros y solo se mandan los bloques que cambiaron (un saldo que bajo, una factura anulada...).
# De la tabla de usuarios (tabla02) se leen SOLO los bytes de numero, nombre y grupo: la clave nunca se lee.
# Lleva su avance en «copia.estado». Si algo falla, lo demas del agente sigue igual y aqui se reintenta.
param($cfg, [string]$aqui)
$ErrorActionPreference = 'Stop'

$inicio = Get-Date
$hora = $inicio.Hour
$noche = ($hora -ge 21 -or $hora -lt 5)
$limiteSeg = 45; if ($noche) { $limiteSeg = 200 }
# Solo para la prueba en la computadora de Luis (nunca se usa en el agente normal)
if ($env:DESPACHO_COPIA_PRUEBA -match '^noche(\d*)$') { $noche = $true; $limiteSeg = 600; if ($matches[1]) { $limiteSeg = [int]$matches[1] } }
$TAM = 1000                 # registros por bloque (huella)
$LOTE = 5000                # registros por envio
$TAM_CHICA = 8MB              # tablas de hasta este tamano: se repasan enteras cuando cambian
$urlIk = ([string]$cfg.url) -replace '/exec$', '/ik/lote'
if ($urlIk -notmatch '/ik/lote$') { return ' | copia: no se pudo armar la direccion del servidor' }

# Tablas y columnas (las mismas de AI BUSINESS HUB). La clave de cada una es el nombre con que se guarda.
$TABLAS = [ordered]@{
  'tabla01'         = @('CODIGO','ARTICULO','FAMILIA','CANTIDAD','APARTADO','RESERVADO','PCOSTO','PVENTA','PCREDITO','IMPUESTO','STOCKMIN','STOCKMAX','FECHAENTRA','UBICA','ESTANTE','MODELO','TAMANO','CONCENTRA','GENERO','ESTADO','ULTMODIF')
  'tabla01b'        = @('CODIGO','CANTIDAD','BODEGA')
  'tabla18'         = @('CODIGO','DESCRIP')
  'tabla10'         = @('CODIGO','NOMBRE','DESCRIP')
  'tabla60'         = @('NUMERO','NOMBRE')
  'tabla201'        = @('CODIGO','NOMBRE','RAZON','CEDULA','TELEFONO','TELEFONO2','TELEFONO3','EMAIL','CONTACTO','DIRECCION1','DIRECCION2','TOPE','PLAZO','BLOQUEADO','BLOQUEO1','PERMITIR','SALDO','SALDOVEN','VENDEDOR','AGENTE','ULTFECHA','EST_CLI','ESTADO','ULTMODIF')
  'tabla260c'       = @('FACTURA','CODIGO','NOMBRE','FECHACREA','HORA','SUBTOTAL','DESCUENTO','IMPUESTO','MONTO','ESTADO','EST_BODEGA','NOTAFAC','USUARIOFAC','VENDEDOR','BODEGA','CAJAS','PRIORIDAD','ENPAUSA','NROFAC','ULTMODIF','COTIZA','SERIE','SERIE2','PROF_MADRE','USU_ALISTO','FECHAFAC')
  'tabla103c'       = @('FACTURA','CODIGO','ARTICULO','CANTIDAD','CANTALISTO','CANTCHEQUE','PVENTA','DESCUENTO','PTOTAL','PCOSTO','FECHA')
  'tabla250'        = @('SERIE','FACTURA','CODIGO','NOMBRE','FECHACREA','HORA','TIPO','ESTADO','PLAZO','FECHAVEN','SUBTOTAL','DESCUENTO','IMPUESTO','MONTO','SALDO','VENDEDOR','USUARIOFAC','SUCURSAL','NUMNOTA','NRODOC','FECHANOTA','MENSNOTA','MENSNOTA2','USUARIORES','SERIE2','FECHAFAC','NOTAFAC')
  'tabla103'        = @('SERIE','FACTURA','CODIGO','ARTICULO','CANTIDAD','PVENTA','DESCUENTO','PTOTAL','PCOSTO','DEVOL','FECHA','COD_CLIENT','VENDEDOR','APLICA','MONTODESC')
  'tabla202'        = @('CODIGO','NOMBRE','FACTURA','FECHA_HIZO','FECHA_VEN','PLAZO','MONTO','ABONOS','SALDO','VENDEDOR')
  'tabla203'        = @('CODIGO','NOMBRE','FECHA','ABONO','RECIBO','FACTURA','MONTOFAC','SALDO')
  'usuarios'        = @('CODIGO','USUARIO','GRUPNOM')
  'movs_usu'        = @('TIPOMOV','FECHA','HORA','DOCUMENTO','CODIGO','DESCRIP','SERIE','SERIE2','CODUSU')
  'tiempoalisto'    = @('FACTURA','INICIO','FIN','SERIE')
  'error_alisto'    = @('CODIGO','ARTICULO','CANTIANT','CANTIACT','FACTURA','SERIE','FECHA','HORA','CODUSU')
  'chofer'          = @('NUMERO','NOMBRE')
  'enc_transporte'  = @('BOLETA','FECHACREA','HORA','CODUSU','CHOFER','ESTADO')
  'transporte'      = @('BOLETA','FECHACREA','HORA','FACTURA','NOMBRE','MONTO','NOMBODEGA','SECTOR','BODEGA','CAJAS','SUC','TIPOFAC','ESTADO','MENSAJE')
  'tabla104'        = @('USUARIO','CODIGO','CANTIDAD','FACTURA','ARTICULO','PTOTAL','PCOSTO','SERIE','FECHA','MOTIVO1','MOTIVO2')
  'tabla301'        = @('CODIGO','NOMBRE','RAZON','CEDULA','TELEFONO','EMAIL','CONTACTO','AGENTE','PLAZO','PAIS','MONEDA','FECHA')
  'tabla350'        = @('CODIGO','NOMBRE','FACTURA','FECHA','FECHAFAC','FECHAVEN','PLAZO','SUBTOTAL','IMPUESTO','DESCUENTO','FLETE','MONTOFAC','MONTONOT','SERIE','TIPO','MONEDA','DOLAR','USUARIOFAC','NOTAFAC')
  'tabla313'        = @('ARTICULO','CANTIDAD','PCOSTO','TOTAL','FECHAENTRA','CODIGO','PROVEDOR','FACTURA','DESCUENTO','FLETE','IMPUESTO')
  'tabla313excel'   = @('ARTICULO','CANTIDAD','PCOSTO','TOTAL','FECHAENTRA','CODIGO','PROVEDOR','FACTURA','DESCUENTO','FLETE','IMPUESTO')
  'fac_transito'    = @('CODIGO','FACTURA','USUARIO','NOTA','FECHA','HORA','NROFAC','FECHAENTRA','NRODOC','REVISAR','CHEQUEO')
  'det_factransito' = @('CODIGO','CANTIDAD','FACTURA','ARTICULO','PVENTA','PROVE','DIFE','CANTIDAD2')
  'tabla210'        = @('CODIGO','NOMBRE','FECHA','FACTURA','FECHA_HIZO','FECHA_VEN','MONTOFAC','MONTOABO','RECIBO','SERIE','CHEQUE','USUARIOCAN','AGENTE')
  'pagos'           = @('DOCUMENTO','SERIE','TIPO','DETALLE','BANCO','FECHA','MONTO')
  'bancos'          = @('CODIGO','BANCO')
  'tabla551'        = @('EMPRESA','FACTURA','SUBTOTAL','IMPUESTO','MONTO','FECHA','SERIE','MENSAJE','TIPOGAS')
  'tabla550'        = @('CODIGO','RAZON')
  'tabla250b'       = @('ORIGEN','DESTINO','NOMBRE','TRASLADO','FECHACREA','MONTOCOSTO','MONTOVENTA','USUARIOFAC')
  'enc_comision'    = @('NCOMISION','FECHAINI','FECHAFIN','AGENTE','MONTO','FECHACREA','PORCE')
  'metas_comision2' = @('COD_CLIENT','COD_AGENTE','COD_CATEG','META','ENE','FEB','MAR','ABR','MAY','JUN','JUL','AGO','SET','OCT','NOV','DIC')
  'planimetria'     = @('CODIGO','ESTANTE','PRINCIPAL')
  'tabla04'         = @('ID_TIPO','CODIGO','PVENTA','ULTMODIF')
  'tomadet'         = @('CODTOMA','CODIGO','ARTICULO','TOMA','CANTIDAD','DIFERENCIA','PCOSTO','DIFCOSTO','UBICA')
  'sucursales'      = @('CODCLI','CODIGO','NOMBRE')
  'cotiza'          = @('COTIZA','CODIGO','NOMBRE','FECHACREA','HORA','MONTO','VENDEDOR','EST_BODEGA')
  'cotiza_det'      = @('COTIZA','CODIGO','ARTICULO','CANTIDAD','PVENTA','PTOTAL','FECHA','COD_CLIENT')
  'preingreso'      = @('FACTURA','CODIGO','NOMBRE','USUARIO','NOTA','FECHA','HORA','NROFAC')
  'det_preingreso'  = @('FACTURA','CODIGO','ARTICULO','CANTIDAD')
  'tabla15'         = @('CODIGO','ARTICULO','CANTIDAD','PCOSTO','PVENTA','FECHAENTRA','DOCUMENTO','SERIE','SERIE2','CODUSU','USUARIO','HORA','BODEGA','BODEGA2','CODEMPRE','NOMEMPRE','COSTOPROV')
}
# Nombre del archivo en Interakzion cuando es distinto del nombre con que se guarda
$ARCHIVO = @{ 'usuarios' = 'tabla02' }
# Tablas de las que solo se leen los bytes de las columnas pedidas (nunca el registro entero)
$SOLO_CAMPOS = @('usuarios')
# Tablas que nunca se copian, aunque alguien las agregue arriba por error
$PROHIBIDAS = @('tabla02', 'tabla09', 'empresa', 'tabla23', 'usuario')

# ---- El lector (C#): lee los .dbf por rangos, sin cargar la tabla entera ----
if (-not ('IkHist' -as [type])) {
  $codigo = @'
// Despacho y Rutas - lector de historial de Interakzion (lo usa historial.ps1)
// SOLO LEE las tablas .dbf (abiertas compartidas, sin bloquearlas). Nunca escribe en Interakzion.
// Arma lotes de registros (solo las columnas pedidas) en JSON comprimido, y huellas (MD5) por bloque
// para saber qué bloques cambiaron desde la última revisión.
// Escrito para C# 5 / .NET Framework 4 (el que trae PowerShell 5.1 de Windows).
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;

public class IkCampo
{
    public string Nombre;
    public char Tipo;
    public int Off;
    public int Largo;
    public int Dec;
}

public class IkTabla
{
    public int N;          // registros disponibles (los que ya están completos en el archivo)
    public int Hl;         // largo del encabezado
    public int Rl;         // largo de cada registro
    public string Firma;   // estructura: si cambia, la copia se rehace
    public List<IkCampo> Campos = new List<IkCampo>();
    public Dictionary<string, IkCampo> PorNombre = new Dictionary<string, IkCampo>(StringComparer.OrdinalIgnoreCase);
}

public static class IkHist
{
    static readonly Encoding W = Encoding.GetEncoding(1252);
    static readonly CultureInfo Inv = CultureInfo.InvariantCulture;
    const long JD_UNIX = 2440588;

    public static FileStream AbrirArchivo(string ruta)
    {
        return new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16);
    }

    public static IkTabla Abrir(string ruta)
    {
        using (FileStream fs = AbrirArchivo(ruta))
        {
            byte[] h = new byte[32];
            if (fs.Read(h, 0, 32) < 32) throw new Exception("encabezado incompleto");
            IkTabla t = new IkTabla();
            long n = BitConverter.ToUInt32(h, 4);
            t.Hl = BitConverter.ToUInt16(h, 8);
            t.Rl = BitConverter.ToUInt16(h, 10);
            if (t.Rl <= 0 || t.Hl < 33) throw new Exception("encabezado no válido");
            byte[] d = new byte[t.Hl - 32];
            int leidos = 0;
            while (leidos < d.Length) { int k = fs.Read(d, leidos, d.Length - leidos); if (k <= 0) break; leidos += k; }
            StringBuilder firma = new StringBuilder();
            firma.Append(t.Rl);
            int off = 1;
            for (int i = 0; i + 32 <= leidos && d[i] != 0x0D; i += 32)
            {
                IkCampo c = new IkCampo();
                c.Nombre = Encoding.ASCII.GetString(d, i, 11).Split('\0')[0].Trim().ToUpperInvariant();
                c.Tipo = (char)d[i + 11];
                c.Largo = d[i + 16];
                c.Dec = d[i + 17];
                if (c.Tipo == 'C') { c.Largo += 256 * c.Dec; c.Dec = 0; }
                c.Off = off;
                off += c.Largo;
                t.Campos.Add(c);
                if (!t.PorNombre.ContainsKey(c.Nombre)) t.PorNombre[c.Nombre] = c;
                firma.Append('|').Append(c.Nombre).Append(':').Append(c.Tipo).Append(c.Largo).Append('.').Append(c.Dec);
            }
            t.Firma = firma.ToString();
            // Solo los registros que ya están completos (Interakzion puede estar agregando uno en este momento)
            long disp = (fs.Length - t.Hl) / t.Rl;
            if (disp < 0) disp = 0;
            t.N = (int)Math.Min(n, disp);
            return t;
        }
    }

    // Tipos de las columnas pedidas, en JSON: {"CODIGO":"N","NOMBRE":"V",...}. Las que no existen van con "".
    public static string Tipos(IkTabla t, string[] campos)
    {
        StringBuilder sb = new StringBuilder("{");
        for (int i = 0; i < campos.Length; i++)
        {
            if (i > 0) sb.Append(',');
            IkCampo c;
            string tp = t.PorNombre.TryGetValue(campos[i], out c) ? c.Tipo.ToString() : "";
            sb.Append('"').Append(campos[i].ToUpperInvariant()).Append("\":\"").Append(tp).Append('"');
        }
        return sb.Append('}').ToString();
    }

    static void Texto(StringBuilder sb, string s)
    {
        sb.Append('"');
        foreach (char ch in s)
        {
            if (ch == '"') sb.Append("\\\"");
            else if (ch == '\\') sb.Append("\\\\");
            else if (ch < ' ') sb.Append(' ');
            else sb.Append(ch);
        }
        sb.Append('"');
    }

    // Igual que la plataforma: caracteres de control → espacio, espacios repetidos → uno, sin espacios a los lados
    static string Limpio(string s)
    {
        StringBuilder r = new StringBuilder(s.Length);
        bool esp = false;
        foreach (char ch in s)
        {
            bool blanco = ch < ' ' || ch == '\u007f' || char.IsWhiteSpace(ch);
            if (blanco) { if (!esp && r.Length > 0) { r.Append(' '); } esp = true; }
            else { r.Append(ch); esp = false; }
        }
        string x = r.ToString();
        return x.TrimEnd(' ');
    }

    static void Numero(StringBuilder sb, double v)
    {
        if (double.IsNaN(v) || double.IsInfinity(v)) { sb.Append("null"); return; }
        sb.Append(v.ToString("R", Inv));
    }

    // Escribe el valor de un campo en JSON
    static void Valor(StringBuilder sb, byte[] r, int b, IkCampo c)
    {
        if (c == null) { sb.Append("null"); return; }
        int o = b + c.Off, L = c.Largo;
        switch (c.Tipo)
        {
            case 'C':
            {
                string s = Limpio(W.GetString(r, o, L));
                if (s.Length == 0) sb.Append("null"); else Texto(sb, s);
                return;
            }
            case 'V':
            {
                // Varchar de Visual FoxPro: si es más corto que el ancho, el último byte guarda el largo
                // y lo demás va relleno (mismo criterio que la plataforma)
                int largo = L;
                int ult = r[o + L - 1];
                if (ult < L)
                {
                    bool relleno = true;
                    for (int i = ult; i < L - 1; i++) { byte x = r[o + i]; if (x != 0 && x != 0x20) { relleno = false; break; } }
                    if (relleno) largo = ult;
                }
                string s = Limpio(W.GetString(r, o, largo));
                if (s.Length == 0) sb.Append("null"); else Texto(sb, s);
                return;
            }
            case 'N':
            case 'F':
            {
                string s = Encoding.ASCII.GetString(r, o, L).Trim().Trim('\0');
                double v;
                if (s.Length == 0 || s.Trim('*', '.').Length == 0 || !double.TryParse(s, NumberStyles.Float, Inv, out v)) { sb.Append("null"); return; }
                Numero(sb, v);
                return;
            }
            case 'D':
            {
                string s = Encoding.ASCII.GetString(r, o, Math.Min(L, 8)).Trim();
                if (s.Length != 8 || s == "00000000") { sb.Append("null"); return; }
                int y, m, d;
                if (!int.TryParse(s.Substring(0, 4), out y) || !int.TryParse(s.Substring(4, 2), out m) || !int.TryParse(s.Substring(6, 2), out d)
                    || y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) { sb.Append("null"); return; }
                sb.Append('"').Append(s.Substring(0, 4)).Append('-').Append(s.Substring(4, 2)).Append('-').Append(s.Substring(6, 2)).Append('"');
                return;
            }
            case 'T':
            {
                if (L < 8) { sb.Append("null"); return; }
                int jd = BitConverter.ToInt32(r, o), ms = BitConverter.ToInt32(r, o + 4);
                if (jd <= 0) { sb.Append("null"); return; }
                DateTime dt;
                try { dt = new DateTime(1970, 1, 1).AddDays(jd - JD_UNIX).AddMilliseconds(ms); }
                catch { sb.Append("null"); return; }
                if (dt.Year < 1900 || dt.Year > 2100) { sb.Append("null"); return; }
                sb.Append('"').Append(dt.ToString("yyyy-MM-dd HH:mm:ss", Inv)).Append('"');
                return;
            }
            case 'L':
            {
                char ch = char.ToUpperInvariant((char)r[o]);
                if (ch == 'T' || ch == 'Y') sb.Append('1'); else if (ch == 'F' || ch == 'N') sb.Append('0'); else sb.Append("null");
                return;
            }
            case 'I':
                if (L >= 4) sb.Append(BitConverter.ToInt32(r, o).ToString(Inv)); else sb.Append("null");
                return;
            case 'Y':
                if (L >= 8) Numero(sb, BitConverter.ToInt64(r, o) / 10000.0); else sb.Append("null");
                return;
            case 'B':
                if (L >= 8) Numero(sb, BitConverter.ToDouble(r, o)); else sb.Append("null");
                return;
            default:
                // memo, general, binarios: no se copian
                sb.Append("null");
                return;
        }
    }

    static string Huella(MD5 md5, byte[] buf, int ini, int largo)
    {
        byte[] h = md5.ComputeHash(buf, ini, largo);
        StringBuilder s = new StringBuilder(32);
        for (int i = 0; i < 8; i++) s.Append(h[i].ToString("x2"));   // 16 hex bastan para comparar
        return s.ToString();
    }

    static byte[] LeerRango(FileStream fs, IkTabla t, int desde, int cuantos)
    {
        byte[] buf = new byte[(long)cuantos * t.Rl];
        fs.Seek((long)t.Hl + (long)desde * t.Rl, SeekOrigin.Begin);
        int leidos = 0;
        while (leidos < buf.Length) { int k = fs.Read(buf, leidos, buf.Length - leidos); if (k <= 0) break; leidos += k; }
        if (leidos < buf.Length) throw new Exception("no se pudo leer el rango completo");
        return buf;
    }

    // Huellas de los bloques [primerBloque, primerBloque+cuantosBloques): "h0,h1,..." (el último puede ir incompleto)
    public static string Huellas(string ruta, IkTabla t, int tamBloque, int primerBloque, int cuantosBloques)
    {
        StringBuilder sb = new StringBuilder();
        using (FileStream fs = AbrirArchivo(ruta))
        using (MD5 md5 = MD5.Create())
        {
            for (int b = primerBloque; b < primerBloque + cuantosBloques; b++)
            {
                int desde = b * tamBloque;
                if (desde >= t.N) break;
                int cuantos = Math.Min(tamBloque, t.N - desde);
                byte[] buf = LeerRango(fs, t, desde, cuantos);
                if (sb.Length > 0) sb.Append(',');
                sb.Append(Huella(md5, buf, 0, buf.Length)).Append(':').Append(cuantos);
            }
        }
        return sb.ToString();
    }

    // Lote: registros [desde, desde+cuantos) con solo las columnas pedidas, en JSON [[r,borrado,v1,v2,...],...]
    // comprimido (gzip) y en base64. En «huellas» devuelve la huella de cada bloque del rango (desde debe estar alineado).
    public static string Lote(string ruta, IkTabla t, string[] campos, int desde, int cuantos, int tamBloque, out string huellas)
    {
        if (desde < 0 || desde > t.N) throw new Exception("rango fuera de la tabla");
        if (desde + cuantos > t.N) cuantos = t.N - desde;
        IkCampo[] cs = new IkCampo[campos.Length];
        for (int i = 0; i < campos.Length; i++) { IkCampo c; cs[i] = t.PorNombre.TryGetValue(campos[i], out c) ? c : null; }
        byte[] buf;
        using (FileStream fs = AbrirArchivo(ruta)) { buf = LeerRango(fs, t, desde, cuantos); }
        StringBuilder hs = new StringBuilder();
        using (MD5 md5 = MD5.Create())
        {
            for (int i = 0; i < cuantos; i += tamBloque)
            {
                int k = Math.Min(tamBloque, cuantos - i);
                if (hs.Length > 0) hs.Append(',');
                hs.Append(Huella(md5, buf, i * t.Rl, k * t.Rl)).Append(':').Append(k);
            }
        }
        huellas = hs.ToString();
        StringBuilder sb = new StringBuilder(cuantos * 64 + 16);
        sb.Append('[');
        for (int i = 0; i < cuantos; i++)
        {
            int b = i * t.Rl;
            if (i > 0) sb.Append(',');
            sb.Append('[').Append((desde + i).ToString(Inv)).Append(',').Append(buf[b] == 0x2A ? '1' : '0');
            for (int j = 0; j < cs.Length; j++) { sb.Append(','); Valor(sb, buf, b, cs[j]); }
            sb.Append(']');
        }
        sb.Append(']');
        return Comprimir(sb.ToString());
    }

    // Para tablas con datos que nunca se deben leer (usuarios y claves): se leen SOLO los bytes de las columnas
    // pedidas, registro por registro; el resto del registro nunca se carga. Sin huellas.
    public static string LoteSoloCampos(string ruta, IkTabla t, string[] campos)
    {
        IkCampo[] cs = new IkCampo[campos.Length];
        for (int i = 0; i < campos.Length; i++) { IkCampo c; cs[i] = t.PorNombre.TryGetValue(campos[i], out c) ? c : null; }
        StringBuilder sb = new StringBuilder("[");
        using (FileStream fs = AbrirArchivo(ruta))
        {
            byte[] marca = new byte[1];
            for (int i = 0; i < t.N; i++)
            {
                long b = (long)t.Hl + (long)i * t.Rl;
                fs.Seek(b, SeekOrigin.Begin);
                if (fs.Read(marca, 0, 1) < 1) break;
                if (i > 0) sb.Append(',');
                sb.Append('[').Append(i.ToString(Inv)).Append(',').Append(marca[0] == 0x2A ? '1' : '0');
                for (int j = 0; j < cs.Length; j++)
                {
                    sb.Append(',');
                    if (cs[j] == null) { sb.Append("null"); continue; }
                    // Un registro «falso» del tamaño justo: el campo queda en su misma posición relativa
                    byte[] r = new byte[cs[j].Off + cs[j].Largo];
                    fs.Seek(b + cs[j].Off, SeekOrigin.Begin);
                    int leidos = 0;
                    while (leidos < cs[j].Largo) { int k = fs.Read(r, cs[j].Off + leidos, cs[j].Largo - leidos); if (k <= 0) break; leidos += k; }
                    Valor(sb, r, 0, cs[j]);
                }
                sb.Append(']');
            }
        }
        sb.Append(']');
        return Comprimir(sb.ToString());
    }

    public static string Comprimir(string json)
    {
        byte[] datos = Encoding.UTF8.GetBytes(json);
        using (MemoryStream ms = new MemoryStream())
        {
            using (GZipStream gz = new GZipStream(ms, CompressionMode.Compress, true)) { gz.Write(datos, 0, datos.Length); }
            return Convert.ToBase64String(ms.ToArray());
        }
    }
}
'@
  Add-Type -TypeDefinition $codigo -Language CSharp
}

function JTexto([string]$s) {
  $sb = New-Object Text.StringBuilder; [void]$sb.Append('"')
  foreach ($ch in $s.ToCharArray()) {
    $c = [int]$ch
    if ($ch -eq '"') { [void]$sb.Append('\"') } elseif ($ch -eq '\') { [void]$sb.Append('\\') }
    elseif ($c -lt 32 -or $c -gt 126) { [void]$sb.Append(('\u{0:x4}' -f $c)) } else { [void]$sb.Append($ch) }
  }
  [void]$sb.Append('"'); return $sb.ToString()
}
function Queda() { return ($limiteSeg - ((Get-Date) - $inicio).TotalSeconds) }

# ---- Avance guardado ----
$estArch = Join-Path $aqui 'copia.estado'
$est = @{}
if (Test-Path -LiteralPath $estArch) {
  try {
    $j = Get-Content -LiteralPath $estArch -Raw -Encoding UTF8 | ConvertFrom-Json
    foreach ($p in $j.PSObject.Properties) {
      $v = $p.Value
      $est[$p.Name] = @{ f = [string]$v.f; n = [int]$v.n; h = [string]$v.h; rev = [int64]$v.rev; rp = [int]$v.rp; mt = [int64]$v.mt; c = [bool]$v.c }
    }
  } catch { $est = @{} }
}
function Guardar() {
  $o = [ordered]@{}
  foreach ($k in ($est.Keys | Sort-Object)) { $o[$k] = $est[$k] }
  $tmp = $estArch + '.tmp'
  Set-Content -LiteralPath $tmp -Encoding UTF8 -Value ($o | ConvertTo-Json -Depth 4 -Compress)
  [IO.File]::Copy($tmp, $estArch, $true)
  Remove-Item -LiteralPath $tmp -Force -ErrorAction SilentlyContinue
}

# Manda un lote; devuelve las huellas de sus bloques
function Mandar([string]$sis, [string]$nombre, [string]$ruta, $t, [string[]]$campos, [int]$desde, [int]$cuantos, [bool]$reset, [bool]$solo) {
  $huellas = ''
  if ($solo) { $z = [IkHist]::LoteSoloCampos($ruta, $t, $campos) }
  else { $z = [IkHist]::Lote($ruta, $t, $campos, $desde, $cuantos, $TAM, [ref]$huellas) }
  $cs = ($campos | ForEach-Object { JTexto $_ }) -join ','
  $cuerpo = '{"clave":' + (JTexto $cfg.clave) + ',"pc":' + (JTexto $env:COMPUTERNAME) + ',"sis":"' + $sis + '","tabla":' + (JTexto $nombre) +
    ',"campos":[' + $cs + '],"tipos":' + [IkHist]::Tipos($t, $campos) + ',"desde":' + $desde + ',"total":' + $t.N +
    ',"reset":' + $(if ($reset) { 'true' } else { 'false' }) + ',"z":"' + $z + '"}'
  $r = Invoke-RestMethod -Uri $urlIk -Method Post -Body ([Text.Encoding]::UTF8.GetBytes($cuerpo)) -ContentType 'application/json; charset=utf-8' -TimeoutSec 120
  if (-not $r -or -not $r.ok) { throw ('el servidor no recibio ' + $nombre + ': ' + $(if ($r) { $r.e } else { 'sin respuesta' })) }
  return $huellas
}

# ---- Las tablas de cada sistema ----
$fuentes = @()
foreach ($s in @($cfg.sistemas)) {
  $ruta0 = $null
  foreach ($t0 in @($s.tablas)) { if (Test-Path -LiteralPath $t0) { $ruta0 = $t0; break } }
  if (-not $ruta0) { continue }
  $sis = 'B'; if ($s.depto -eq 'P') { $sis = 'P' }
  $fuentes += ,@{ sis = $sis; dir = (Split-Path -Parent $ruta0) }
}
if (-not $fuentes.Count) { return ' | copia: no encuentro las tablas' }

$enviados = 0; $tablasHechas = 0; $pendientes = 0; $deNoche = 0; $errores = @()
# Primero las chicas (rapidas), despues las grandes
$orden = @()
foreach ($f in $fuentes) {
  foreach ($nombre in $TABLAS.Keys) {
    $arch = $nombre; if ($ARCHIVO.ContainsKey($nombre)) { $arch = $ARCHIVO[$nombre] }
    $fi = $null
    # En Windows el nombre no distingue mayusculas; las otras formas son por si acaso
    foreach ($nm in @(($arch + '.dbf'), ($arch + '.DBF'), ($arch.ToUpperInvariant() + '.DBF'))) {
      $p = Join-Path $f.dir $nm
      if (Test-Path -LiteralPath $p -PathType Leaf) { $fi = Get-Item -LiteralPath $p; break }
    }
    if (-not $fi) { continue }
    $orden += ,@{ sis = $f.sis; nombre = $nombre; arch = $arch; ruta = $fi.FullName; tam = $fi.Length }
  }
}
$orden = $orden | Sort-Object { $_.tam }

foreach ($x in $orden) {
  if ((Queda) -lt 5) { $pendientes++; continue }
  $sis = $x.sis; $nombre = $x.nombre; $ruta = $x.ruta
  if ((($PROHIBIDAS -contains $nombre) -or ($PROHIBIDAS -contains $x.arch)) -and -not ($SOLO_CAMPOS -contains $nombre)) { continue }
  $campos = [string[]]$TABLAS[$nombre]
  $clave = $sis + '|' + $nombre
  $solo = $SOLO_CAMPOS -contains $nombre
  $chica = ($x.tam -le $TAM_CHICA)
  try {
    $t = [IkHist]::Abrir($ruta)
    $mt = (Get-Item -LiteralPath $ruta).LastWriteTimeUtc.Ticks
    $e = $est[$clave]
    $reset = $false
    if (-not $e -or $e.f -ne $t.Firma -or $t.N -lt $e.n) {
      # Primera vez, cambio la estructura o la compactaron: se copia de nuevo desde el principio
      $e = @{ f = $t.Firma; n = 0; h = ''; rev = 0; rp = 0; mt = 0; c = $false }
      $est[$clave] = $e; $reset = $true
    }
    # Las grandes que todavia no tienen su primera copia completa: solo de noche
    if (-not $chica -and -not $e.c -and -not $noche) { $deNoche++; continue }

    if ($solo) {
      # Tabla de usuarios: se manda entera (es chiquita), solo numero, nombre y grupo, cuando cambia
      if ($reset -or $e.mt -ne $mt) {
        [void](Mandar $sis $nombre $ruta $t $campos 0 $t.N $true $true)
        $e.n = $t.N; $e.mt = $mt; $e.rev = [DateTime]::UtcNow.Ticks; $e.c = $true; $enviados += $t.N; Guardar
      }
      $tablasHechas++; continue
    }

    $hs = New-Object System.Collections.Generic.List[string]
    if ($e.h) { $hs.AddRange([string[]]($e.h -split ',')) }

    # 1) Los registros nuevos (o la primera copia), por lotes alineados a los bloques
    while ($e.n -lt $t.N) {
      if ((Queda) -lt 5) { $pendientes++; break }
      $desde = [int]([math]::Floor($e.n / $TAM) * $TAM)
      $cuantos = [math]::Min($LOTE, $t.N - $desde)
      $h = Mandar $sis $nombre $ruta $t $campos $desde $cuantos $reset $false
      $reset = $false
      $b0 = [int]($desde / $TAM); $i = 0
      foreach ($hh in ($h -split ',')) { $bi = $b0 + $i; while ($hs.Count -le $bi) { $hs.Add('') }; $hs[$bi] = $hh; $i++ }
      $e.n = $desde + $cuantos; $e.h = ($hs -join ','); $enviados += $cuantos
      Guardar
    }
    if ($e.n -lt $t.N) { continue }
    if (-not $e.c) { $e.c = $true; $e.mt = (Get-Item -LiteralPath $ruta).LastWriteTimeUtc.Ticks; $e.rev = [DateTime]::UtcNow.Ticks; Guardar }

    # 2) Repaso: las chicas cuando cambian (cada 10 min como mucho); las grandes una vez por noche
    $ahora = [DateTime]::UtcNow.Ticks
    $toca = $false
    if ($chica) { $toca = ($mt -ne $e.mt -and ($ahora - $e.rev) -gt [TimeSpan]::FromMinutes(10).Ticks) }
    else { $toca = ($noche -and ($ahora - $e.rev) -gt [TimeSpan]::FromHours(18).Ticks) }
    if ($toca) {
      $bloques = [int][math]::Ceiling($t.N / $TAM)
      $b = $e.rp; if ($b -ge $bloques) { $b = 0 }
      while ($b -lt $bloques) {
        if ((Queda) -lt 5) { $pendientes++; break }
        $paso = [math]::Min(200, $bloques - $b)
        $nuevas = [IkHist]::Huellas($ruta, $t, $TAM, $b, $paso) -split ','
        for ($i = 0; $i -lt $nuevas.Count; $i++) {
          $bi = $b + $i
          $vieja = ''; if ($bi -lt $hs.Count) { $vieja = $hs[$bi] }
          if ($nuevas[$i] -ne $vieja) {
            if ((Queda) -lt 5) { break }
            $desde = $bi * $TAM
            $h = Mandar $sis $nombre $ruta $t $campos $desde ([math]::Min($TAM, $t.N - $desde)) $false $false
            while ($hs.Count -le $bi) { $hs.Add('') }
            $hs[$bi] = $h; $enviados += [math]::Min($TAM, $t.N - $desde)
          }
        }
        if ((Queda) -lt 5) { $e.rp = $b; $e.h = ($hs -join ','); Guardar; break }
        $b += $paso; $e.rp = $b; $e.h = ($hs -join ','); Guardar
      }
      if ($b -ge $bloques) { $e.rp = 0; $e.rev = $ahora; $e.mt = $mt; $e.h = ($hs -join ','); Guardar }
    }
    $tablasHechas++
  } catch {
    $errores += ($sis + ' ' + $nombre + ': ' + $_.Exception.Message)
  }
}

$msg = ''
if ($enviados) { $msg = ' | copia: ' + $enviados + ' registros mandados' }
if ($pendientes) { $msg += ' | copia: ' + $pendientes + ' tablas siguen en la proxima vuelta' }
if ($deNoche) { $msg += ' | copia: ' + $deNoche + ' tablas grandes esperan la noche para su primera copia' }
if ($errores.Count) { $msg += ' | ERROR copia: ' + (($errores | Select-Object -First 3) -join '; ') }
return $msg
