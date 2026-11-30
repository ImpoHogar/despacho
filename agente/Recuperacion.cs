// Despacho y Rutas - cálculo diario de «Recuperación de clientes» (misma lógica que el HTML del 28/11/2026).
// Solo LEE las tablas de Interakzion (tabla250, tabla201, tabla01, tabla103, TABLA60, FAC_TRANSITO, DET_FACTRANSITO).
// Escrito en C# 5 para que Windows PowerShell 5.1 lo compile con Add-Type.
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

public static class RecuDbf
{
    public sealed class Tabla
    {
        public string Ruta; public int N; public int Hl; public int Rl;
        public Dictionary<string, int> Idx = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
        public List<char> Tipo = new List<char>(); public List<int> Off = new List<int>(); public List<int> Len = new List<int>();
    }
    static readonly Encoding Enc = Encoding.GetEncoding(1252);

    public static string Buscar(string dir, string nombre)
    {
        string p = Path.Combine(dir, nombre);
        if (File.Exists(p)) return p;
        foreach (string f in Directory.GetFiles(dir))
            if (string.Equals(Path.GetFileName(f), nombre, StringComparison.OrdinalIgnoreCase)) return f;
        return null;
    }

    public static Tabla Abrir(string ruta)
    {
        Tabla t = new Tabla(); t.Ruta = ruta;
        using (FileStream fs = new FileStream(ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
        {
            byte[] h = new byte[32]; fs.Read(h, 0, 32);
            t.N = BitConverter.ToInt32(h, 4); t.Hl = BitConverter.ToUInt16(h, 8); t.Rl = BitConverter.ToUInt16(h, 10);
            int off = 1; byte[] d = new byte[32];
            while (true)
            {
                if (fs.Read(d, 0, 32) < 32 || d[0] == 0x0D) break;
                int z = 0; while (z < 11 && d[z] != 0) z++;
                string nm = Encoding.ASCII.GetString(d, 0, z);
                t.Idx[nm] = t.Tipo.Count; t.Tipo.Add((char)d[11]); t.Off.Add(off); t.Len.Add(d[16]); off += d[16];
            }
        }
        return t;
    }

    // Recorre todos los registros vivos; el lector recibe el búfer y el inicio del registro.
    public static void Recorrer(Tabla t, Action<byte[], int> fila)
    {
        using (FileStream fs = new FileStream(t.Ruta, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete, 1 << 16))
        {
            fs.Seek(t.Hl, SeekOrigin.Begin);
            int porBloque = Math.Max(1, (4 << 20) / Math.Max(1, t.Rl));
            byte[] buf = new byte[porBloque * t.Rl];
            int quedan = t.N;
            while (quedan > 0)
            {
                int k = Math.Min(quedan, porBloque), lee = 0, q = k * t.Rl;
                while (lee < q) { int r = fs.Read(buf, lee, q - lee); if (r <= 0) break; lee += r; }
                int regs = lee / t.Rl;
                for (int i = 0; i < regs; i++) { int b = i * t.Rl; if (buf[b] != 0x2A) fila(buf, b); }
                if (regs < k) break;
                quedan -= k;
            }
        }
    }

    public static string Txt(Tabla t, byte[] buf, int b, string campo)
    {
        int i; if (!t.Idx.TryGetValue(campo, out i)) return "";
        int o = b + t.Off[i], l = t.Len[i];
        if (t.Tipo[i] == 'V' && l > 1)
        {
            int n = buf[o + l - 1];
            if (n < l)
            {
                bool vacio = true;
                for (int j = n; j < l - 1; j++) if (buf[o + j] != 32 && buf[o + j] != 0) { vacio = false; break; }
                if (vacio) l = n;
            }
        }
        string s = Enc.GetString(buf, o, l);
        StringBuilder sb = new StringBuilder(s.Length);
        foreach (char c in s) if (c >= 32) sb.Append(c);
        return sb.ToString().Trim();
    }
    public static double Num(Tabla t, byte[] buf, int b, string campo)
    {
        string s = Txt(t, buf, b, campo); double v;
        return double.TryParse(s, NumberStyles.Float, CultureInfo.InvariantCulture, out v) ? v : 0;
    }
    public static string Fecha(Tabla t, byte[] buf, int b, string campo)
    {
        string s = Txt(t, buf, b, campo);
        if (s.Length != 8 || s.Trim('0').Length == 0) return "";
        return s.Substring(0, 4) + "-" + s.Substring(4, 2) + "-" + s.Substring(6, 2);
    }
}

public static class Recuperacion
{
    sealed class Cli { public string Nom = "", Tel1 = "", Tel2 = "", Tel3 = "", Agente = ""; public double Saldo; public int Ven; }
    sealed class Art { public double Cant; public double Costo; public string Fe = ""; public string Nom = ""; }
    sealed class Linea { public string F; public string C; public double Q; }

    static string Limpia(string s) { return (s ?? "").Trim(); }
    static string Tel8(string s)
    {
        StringBuilder sb = new StringBuilder(); foreach (char c in s ?? "") if (c >= '0' && c <= '9') sb.Append(c);
        return sb.Length == 8 ? sb.ToString() : "";
    }
    static DateTime D(string s) { return DateTime.ParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture); }
    static double Mediana(List<double> v)
    {
        if (v.Count == 0) return 0; List<double> s = v.OrderBy(x => x).ToList(); int m = s.Count / 2;
        return s.Count % 2 == 1 ? s[m] : (s[m - 1] + s[m]) / 2.0;
    }
    static long R(double x) { return (long)Math.Round(x, MidpointRounding.ToEven); }
    static string J(string s)
    {
        StringBuilder sb = new StringBuilder("\"");
        foreach (char c in s ?? "")
        {
            if (c == '"') sb.Append("\\\""); else if (c == '\\') sb.Append("\\\\");
            else if (c < 32) sb.Append(' ');
            else if (c > 126) sb.Append("\\u").Append(((int)c).ToString("x4"));
            else sb.Append(c);
        }
        return sb.Append('"').ToString();
    }

    // dir: carpeta de tablas; hoy: yyyy-MM-dd; bodega: true usa TABLA60 para el vendedor; transito: lee FAC_TRANSITO.
    // «Mercadería sin movimiento»: bodega principal (tabla01.CANTIDAD), a costo; 60/90/180 días sin venderse o nunca vendido.
    // Lo que entró hace menos de 30 días y nunca se ha vendido no sale todavía. Si entró hace menos de 30 días
    // y ya llevaba 60+ días sin venderse, sale con la marca «recompra».
    static string SinMovimiento(Dictionary<string, Art> art, Dictionary<string, string> ultArt, Dictionary<string, double> ultPv, Dictionary<string, HashSet<int>> cliArt, DateTime H)
    {
        List<KeyValuePair<double, string>> items = new List<KeyValuePair<double, string>>();
        string[] niv = new string[] { "60", "90", "180", "nunca" };
        int[] n = new int[4]; double[] v = new double[4]; double[] u = new double[4];
        double totV = 0; int totN = 0, nRec = 0; double vRec = 0;
        foreach (KeyValuePair<string, Art> kv in art)
        {
            Art a = kv.Value; if (a.Cant <= 0) continue;
            double val = a.Cant * a.Costo; totV += val; totN++;
            int de = a.Fe == "" ? -1 : (int)(H - D(a.Fe)).TotalDays;
            string uf; bool vendio = ultArt.TryGetValue(kv.Key, out uf);
            if (!vendio && de >= 0 && de < 30) continue;
            int ds = vendio ? (int)(H - D(uf)).TotalDays : -1;
            int i = !vendio ? 3 : ds >= 180 ? 2 : ds >= 90 ? 1 : ds >= 60 ? 0 : -1;
            if (i < 0) continue;
            bool rec = de >= 0 && de < 30;
            n[i]++; v[i] += val; u[i] += a.Cant; if (rec) { nRec++; vRec += val; }
            HashSet<int> hs; int nc = cliArt.TryGetValue(kv.Key, out hs) ? hs.Count : 0;
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"c\":").Append(J(kv.Key)).Append(",\"a\":").Append(J(a.Nom == "" ? kv.Key : a.Nom)).Append(",\"q\":").Append(R(a.Cant))
              .Append(",\"costo\":").Append(R(a.Costo)).Append(",\"pv\":").Append(ultPv.ContainsKey(kv.Key) ? R(ultPv[kv.Key]) : 0).Append(",\"v\":").Append(R(val)).Append(",\"niv\":").Append(J(niv[i]))
              .Append(",\"d\":").Append(vendio ? ds.ToString() : "null").Append(",\"u\":").Append(J(vendio ? uf : ""))
              .Append(",\"e\":").Append(de >= 0 ? de.ToString() : "null").Append(",\"fe\":").Append(J(a.Fe))
              .Append(",\"rc\":").Append(rec ? "true" : "false").Append(",\"n\":").Append(nc).Append('}');
            items.Add(new KeyValuePair<double, string>(R(val), sb.ToString()));
        }
        StringBuilder r = new StringBuilder();
        r.Append("{\"items\":[").Append(string.Join(",", items.OrderByDescending(x => x.Key).Select(x => x.Value).ToArray())).Append("],\"kpi\":{\"stock\":").Append(R(totV))
         .Append(",\"nstock\":").Append(totN).Append(",\"nrec\":").Append(nRec).Append(",\"vrec\":").Append(R(vRec)).Append(",\"niveles\":{");
        for (int i = 0; i < 4; i++) { if (i > 0) r.Append(','); r.Append(J(niv[i])).Append(":{\"n\":").Append(n[i]).Append(",\"v\":").Append(R(v[i])).Append(",\"u\":").Append(R(u[i])).Append('}'); }
        r.Append("}}}");
        return r.ToString();
    }

    public static string Generar(string dir, string hoy, bool bodega, bool transito, int ventana)
    {
        DateTime H = D(hoy); string lim = H.AddDays(-ventana).ToString("yyyy-MM-dd");
        // Facturas (TIPO = FAC)
        Dictionary<int, List<KeyValuePair<string, double>>> fac = new Dictionary<int, List<KeyValuePair<string, double>>>();
        RecuDbf.Tabla t = RecuDbf.Abrir(RecuDbf.Buscar(dir, "tabla250.dbf"));
        RecuDbf.Recorrer(t, (buf, b) =>
        {
            if (RecuDbf.Txt(t, buf, b, "TIPO") != "FAC") return;
            string f = RecuDbf.Fecha(t, buf, b, "FECHACREA"); if (f == "" || string.CompareOrdinal(f, hoy) > 0) return;
            int cod = (int)RecuDbf.Num(t, buf, b, "CODIGO"); List<KeyValuePair<string, double>> l;
            if (!fac.TryGetValue(cod, out l)) { l = new List<KeyValuePair<string, double>>(); fac[cod] = l; }
            l.Add(new KeyValuePair<string, double>(f, RecuDbf.Num(t, buf, b, "MONTO")));
        });
        // Clientes
        Dictionary<int, Cli> cli = new Dictionary<int, Cli>();
        RecuDbf.Tabla tc = RecuDbf.Abrir(RecuDbf.Buscar(dir, "tabla201.dbf"));
        RecuDbf.Recorrer(tc, (buf, b) =>
        {
            Cli c = new Cli();
            c.Nom = RecuDbf.Txt(tc, buf, b, "NOMBRE"); c.Tel1 = RecuDbf.Txt(tc, buf, b, "TELEFONO"); c.Tel2 = RecuDbf.Txt(tc, buf, b, "TELEFONO2");
            c.Tel3 = RecuDbf.Txt(tc, buf, b, "TELEFONO3"); c.Agente = RecuDbf.Txt(tc, buf, b, "AGENTE"); c.Saldo = RecuDbf.Num(tc, buf, b, "SALDO");
            c.Ven = (int)RecuDbf.Num(tc, buf, b, "VENDEDOR");
            cli[(int)RecuDbf.Num(tc, buf, b, "CODIGO")] = c;
        });
        Dictionary<int, string> v60 = null;
        if (bodega)
        {
            v60 = new Dictionary<int, string>(); string p60 = RecuDbf.Buscar(dir, "TABLA60.DBF");
            if (p60 != null) { RecuDbf.Tabla t6 = RecuDbf.Abrir(p60); RecuDbf.Recorrer(t6, (buf, b) => { v60[(int)RecuDbf.Num(t6, buf, b, "NUMERO")] = RecuDbf.Txt(t6, buf, b, "NOMBRE"); }); }
        }
        Func<Cli, string> vend = c =>
        {
            if (c == null) return "";
            if (v60 == null) { string a = Limpia(c.Agente); return a.ToUpperInvariant() == "BODEGA" ? "Otros" : a; }
            string nm; if (!v60.TryGetValue(c.Ven, out nm)) nm = "";
            string u = nm.ToUpperInvariant();
            return (u == "" || u == "IMPOHOGAR" || u == "INACTIVO" || u == "PROSPECTO" || u == "BODEGA") ? "Otros" : nm;
        };
        // Artículos (existencia y última entrada)
        Dictionary<string, Art> art = new Dictionary<string, Art>();
        RecuDbf.Tabla ta = RecuDbf.Abrir(RecuDbf.Buscar(dir, "tabla01.dbf"));
        RecuDbf.Recorrer(ta, (buf, b) =>
        {
            Art a = new Art(); a.Cant = RecuDbf.Num(ta, buf, b, "CANTIDAD"); a.Fe = RecuDbf.Fecha(ta, buf, b, "FECHAENTRA");
            a.Costo = RecuDbf.Num(ta, buf, b, "PCOSTO"); a.Nom = Limpia(RecuDbf.Txt(ta, buf, b, "ARTICULO"));
            art[RecuDbf.Txt(ta, buf, b, "CODIGO")] = a;
        });
        HashSet<string> nuevos = new HashSet<string>();
        foreach (KeyValuePair<string, Art> kv in art)
            if (string.CompareOrdinal(kv.Value.Fe, lim) > 0 && string.CompareOrdinal(kv.Value.Fe, hoy) <= 0 && kv.Value.Cant > 0) nuevos.Add(kv.Key);
        // Líneas de factura por cliente
        Dictionary<int, Dictionary<string, double>> lin = new Dictionary<int, Dictionary<string, double>>();
        Dictionary<string, string> nom = new Dictionary<string, string>();
        Dictionary<int, List<Linea>> ult = new Dictionary<int, List<Linea>>();
        Dictionary<string, string> ultArt = new Dictionary<string, string>(); Dictionary<string, double> ultPv = new Dictionary<string, double>(); Dictionary<string, HashSet<int>> cliArt = new Dictionary<string, HashSet<int>>();
        string lim18 = H.AddDays(-548).ToString("yyyy-MM-dd");
        RecuDbf.Tabla tl = RecuDbf.Abrir(RecuDbf.Buscar(dir, "tabla103.dbf"));
        RecuDbf.Recorrer(tl, (buf, b) =>
        {
            string f = RecuDbf.Fecha(tl, buf, b, "FECHA"); if (f == "" || string.CompareOrdinal(f, hoy) > 0) return;
            int k = (int)RecuDbf.Num(tl, buf, b, "COD_CLIENT"); string c = RecuDbf.Txt(tl, buf, b, "CODIGO");
            Dictionary<string, double> m; if (!lin.TryGetValue(k, out m)) { m = new Dictionary<string, double>(); lin[k] = m; }
            double v; m.TryGetValue(c, out v); m[c] = v + RecuDbf.Num(tl, buf, b, "PTOTAL");
            nom[c] = RecuDbf.Txt(tl, buf, b, "ARTICULO");
            List<Linea> u; if (!ult.TryGetValue(k, out u)) { u = new List<Linea>(); ult[k] = u; }
            Linea li = new Linea(); li.F = f; li.C = c; li.Q = RecuDbf.Num(tl, buf, b, "CANTIDAD"); u.Add(li);
            if (li.Q > 0)
            {
                string ya; if (!ultArt.TryGetValue(c, out ya) || string.CompareOrdinal(f, ya) >= 0) { ultArt[c] = f; double pvl = RecuDbf.Num(tl, buf, b, "PVENTA"); if (pvl > 0) ultPv[c] = pvl; }
                if (string.CompareOrdinal(f, lim18) >= 0) { HashSet<int> hs; if (!cliArt.TryGetValue(c, out hs)) { hs = new HashSet<int>(); cliArt[c] = hs; } hs.Add(k); }
            }
        });
        // Tránsitos
        Dictionary<string, string> trans = new Dictionary<string, string>();
        if (transito)
        {
            string pf = RecuDbf.Buscar(dir, "FAC_TRANSITO.DBF"), pd = RecuDbf.Buscar(dir, "DET_FACTRANSITO.DBF");
            if (pf != null && pd != null)
            {
                Dictionary<int, string> ft = new Dictionary<int, string>();
                RecuDbf.Tabla tf = RecuDbf.Abrir(pf);
                RecuDbf.Recorrer(tf, (buf, b) => { ft[(int)RecuDbf.Num(tf, buf, b, "FACTURA")] = RecuDbf.Fecha(tf, buf, b, "FECHAENTRA").Replace("-", ""); });
                RecuDbf.Tabla td = RecuDbf.Abrir(pd);
                RecuDbf.Recorrer(td, (buf, b) =>
                {
                    string c = RecuDbf.Txt(td, buf, b, "CODIGO"); string fe;
                    if (!ft.TryGetValue((int)RecuDbf.Num(td, buf, b, "FACTURA"), out fe)) fe = "";
                    string ya;
                    if (!trans.TryGetValue(c, out ya)) trans[c] = fe;
                    else if (fe != "" && (ya == "" || string.CompareOrdinal(fe, ya) < 0)) trans[c] = fe;
                });
            }
        }
        // Clasificación
        Dictionary<string, List<Dictionary<string, object>>> listas = new Dictionary<string, List<Dictionary<string, object>>>();
        listas["fuga"] = new List<Dictionary<string, object>>(); listas["caida"] = new List<Dictionary<string, object>>(); listas["perdidos"] = new List<Dictionary<string, object>>(); listas["saldo"] = new List<Dictionary<string, object>>();
        StringBuilder ventas = new StringBuilder(), clientes = new StringBuilder(); int activos = 0;
        StringBuilder[] salida = new StringBuilder[] { new StringBuilder(), new StringBuilder(), new StringBuilder(), new StringBuilder() };
        List<KeyValuePair<double, string>>[] orden = new List<KeyValuePair<double, string>>[] { new List<KeyValuePair<double, string>>(), new List<KeyValuePair<double, string>>(), new List<KeyValuePair<double, string>>(), new List<KeyValuePair<double, string>>() };
        string[] nombres = new string[] { "fuga", "caida", "perdidos", "saldo" };
        double plata = 0, msaldo = 0; int nops = 0, ntr = 0;
        foreach (KeyValuePair<int, List<KeyValuePair<string, double>>> kv in fac)
        {
            int cod = kv.Key; List<KeyValuePair<string, double>> L = kv.Value; Cli c; cli.TryGetValue(cod, out c);
            string nm = c != null ? Limpia(c.Nom) : ""; if (nm == "") nm = "cliente " + cod;
            List<string> fs = L.Select(x => x.Key).OrderBy(x => x, StringComparer.Ordinal).ToList();
            int n = L.Count; double tot = L.Sum(x => x.Value);
            int dias = (int)(H - D(fs[fs.Count - 1])).TotalDays;
            if (ventas.Length > 0) ventas.Append(','); ventas.Append(J(cod.ToString())).Append(':').Append(J(fs[fs.Count - 1]));
            if (clientes.Length > 0) clientes.Append(',');
            clientes.Append(J(cod.ToString())).Append(":{\"nom\":").Append(J(nm)).Append(",\"vend\":").Append(J(vend(c))).Append(",\"tel\":").Append(J(c != null ? Tel8(c.Tel1) : "")).Append('}');
            if (dias <= 30) activos++;
            if (n < 3 || nm.ToUpperInvariant().Contains("EL REY")) continue;
            double saldo = c != null ? c.Saldo : 0;
            int rec = fs.Count(f => (H - D(f)).TotalDays < 90), prev = fs.Count(f => { double dd = (H - D(f)).TotalDays; return dd >= 90 && dd < 180; });
            int cual;
            if (dias > 30 && dias <= 365 && saldo <= 0) cual = 0;
            else if (dias > 365 && saldo <= 0) cual = 2;
            else if (dias <= 30 && prev > 0 && rec / 90.0 < 0.5 * prev / 90.0) cual = 1;
            else if (dias > 30 && saldo > 0) cual = 3;
            else continue;
            double span = Math.Max((D(fs[fs.Count - 1]) - D(fs[0])).TotalDays, 91.25), valor = tot / span * 365;
            List<double> gaps = new List<double>(); for (int i = 1; i < fs.Count; i++) gaps.Add((D(fs[i]) - D(fs[i - 1])).TotalDays);
            double score = cual == 3 ? saldo : valor * (cual == 0 ? Math.Exp(-dias / 180.0) : cual == 2 ? Math.Exp(-dias / 400.0) : 1);
            if (cual == 3) msaldo += R(saldo);
            Dictionary<string, double> m0; if (!lin.TryGetValue(cod, out m0)) m0 = new Dictionary<string, double>();
            List<KeyValuePair<string, double>> prod = m0.OrderByDescending(x => x.Value).ToList();
            Func<string, int> st = k => { Art a; return art.TryGetValue(k, out a) ? (int)a.Cant : 0; };
            Func<string, string> nmA = k => { string s; return nom.TryGetValue(k, out s) ? s : k; };
            StringBuilder sb = new StringBuilder();
            sb.Append("{\"cod\":").Append(J(cod.ToString())).Append(",\"nom\":").Append(J(nm)).Append(",\"tel\":").Append(J(c != null ? Tel8(c.Tel1) : ""))
              .Append(",\"vend\":").Append(J(vend(c))).Append(",\"n\":").Append(n).Append(",\"total\":").Append(R(tot)).Append(",\"dias\":").Append(dias)
              .Append(",\"gapm\":").Append(gaps.Count > 0 ? R(Mediana(gaps)) : 0).Append(",\"valor\":").Append(R(valor))
              .Append(",\"ticket\":").Append(R(Mediana(L.Select(x => x.Value).ToList()))).Append(",\"saldo\":").Append(R(saldo));
            List<string> tels = new List<string>();
            if (c != null) foreach (string x in new string[] { c.Tel1, c.Tel2, c.Tel3 }) { string tt = Tel8(x); if (tt != "" && !tels.Contains(tt)) tels.Add(tt); }
            sb.Append(",\"tels\":[").Append(string.Join(",", tels.Select(J).ToArray())).Append("],\"ult\":").Append(J(fs[fs.Count - 1])).Append(",\"prim\":").Append(J(fs[0]))
              .Append(",\"score\":").Append(R(score));
            sb.Append(",\"top\":[").Append(string.Join(",", prod.Take(5).Select(p => "{\"a\":" + J(nmA(p.Key)) + ",\"m\":" + R(p.Value) + "}").ToArray())).Append(']');
            List<Linea> ul; if (!ult.TryGetValue(cod, out ul)) ul = new List<Linea>();
            string uf = ul.Count > 0 ? ul.Max(x => x.F) : fs[fs.Count - 1];
            List<string> ordenUlt = new List<string>(); Dictionary<string, double> cant = new Dictionary<string, double>();
            foreach (Linea x in ul) if (x.F == uf) { double q; if (!cant.TryGetValue(x.C, out q)) ordenUlt.Add(x.C); cant[x.C] = q + x.Q; }
            sb.Append(",\"last\":{\"f\":").Append(J(uf)).Append(",\"items\":[").Append(string.Join(",", ordenUlt.Take(10).Select(k => "{\"a\":" + J(nmA(k)) + ",\"c\":" + R(cant[k]) + "}").ToArray())).Append("]}");
            List<KeyValuePair<string, double>> sur = prod.Take(12).ToList();
            sb.Append(",\"surtir\":{\"disp\":").Append(sur.Count(p => st(p.Key) > 0)).Append(",\"total\":").Append(sur.Count).Append(",\"items\":[")
              .Append(string.Join(",", sur.Select(p => "{\"a\":" + J(nmA(p.Key)) + ",\"m\":" + R(p.Value) + ",\"stock\":" + Math.Max(0, st(p.Key)) + "}").ToArray())).Append("]}");
            List<KeyValuePair<string, double>> ops = prod.Where(p => nuevos.Contains(p.Key)).ToList();
            sb.Append(",\"ops\":[").Append(string.Join(",", ops.Select(p => "{\"a\":" + J(nmA(p.Key)) + ",\"m\":" + R(p.Value) + ",\"stock\":" + st(p.Key) + "}").ToArray())).Append(']');
            List<KeyValuePair<string, double>> tr = prod.Where(p => trans.ContainsKey(p.Key)).ToList();
            sb.Append(",\"trans\":[").Append(string.Join(",", tr.Select(p => "{\"a\":" + J(nmA(p.Key)) + ",\"fe\":" + J(trans[p.Key]) + ",\"m\":" + R(p.Value) + "}").ToArray())).Append(']');
            if (cual == 0)
            {
                sb.Append(",\"heat\":").Append(R(score * (1 + Math.Log(1 + ops.Count))));
                plata += R(valor); if (ops.Count > 0) nops++; if (tr.Count > 0) ntr++;
            }
            sb.Append('}');
            orden[cual].Add(new KeyValuePair<double, string>(R(score), sb.ToString()));
        }
        StringBuilder res = new StringBuilder();
        res.Append("{\"hoy\":").Append(J(hoy)).Append(",\"activos\":").Append(activos).Append(",\"ventana\":").Append(ventana)
           .Append(",\"ningresos\":").Append(nuevos.Count).Append(",\"ntransito\":").Append(trans.Count);
        for (int i = 0; i < 4; i++)
            res.Append(",\"").Append(nombres[i]).Append("\":[").Append(string.Join(",", orden[i].OrderByDescending(x => x.Key).Select(x => x.Value).ToArray())).Append(']');
        res.Append(",\"sinmov\":").Append(SinMovimiento(art, ultArt, ultPv, cliArt, H));
        res.Append(",\"ventas\":{").Append(ventas).Append("},\"clientes\":{").Append(clientes).Append('}');
        res.Append(",\"kpi\":{\"nfuga\":").Append(orden[0].Count).Append(",\"plata\":").Append(R(plata)).Append(",\"ncaida\":").Append(orden[1].Count)
           .Append(",\"nperd\":").Append(orden[2].Count).Append(",\"nops\":").Append(nops).Append(",\"ntrans\":").Append(ntr).Append(",\"nsaldo\":").Append(orden[3].Count).Append(",\"msaldo\":").Append(R(msaldo)).Append("}}");
        return res.ToString();
    }
}
