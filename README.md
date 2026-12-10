<div align="center">

<img src="docs/assets/app-icon.png" alt="Geçiş Notları İkonu" width="108" height="108" />

# Geçiş Notları

**Çoklu repoda çalışan geliştiriciler için yerel, hızlı ve hatasız canlı geçiş (*production release*) script & kontrol listesi masaüstü uygulaması.**

[![.NET 10](https://img.shields.io/badge/.NET-10.0-512BD4?style=flat-square&logo=dotnet&logoColor=white)](https://dotnet.microsoft.com/)
[![React 19](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![SQLite](https://img.shields.io/badge/SQLite-Local%20First-003B57?style=flat-square&logo=sqlite&logoColor=white)](https://www.sqlite.org/)
[![Platform](https://img.shields.io/badge/Platform-macOS%20%7C%20Windows-1C2127?style=flat-square)](#paketleme-mac-app--windows-tek-dosya-exe)

<br />

<img src="docs/screenshots/workspace-light.png" alt="Geçiş Notları — Ana Çalışma Ekranı (Açık Tema)" width="100%" />

</div>

---

## Neden Geçiş Notları?

Birden fazla repoda aynı anda geliştirme yaparken canlı geçiş (*deployment*) gününde manuel çalıştırılması gereken **SQL scriptleri**, **Stored Procedure güncellemeleri**, **SQL Agent Job kurulumları**, **appsettings/env değişiklikleri** ve **cache/kuyruk adımları** klasik not uygulamalarının içinde kolayca kaybolur.

**Geçiş Notları**, tam olarak canlı geçiş anı için tasarlandı:
- Çalışırken 5 saniyede notunu düş (`⌘N` / `Ctrl+N`), hedef veritabanını (`MSSQL`, `PostgreSQL`, `Redis`...) ve çalışma aşamasını (`PRE → DEPLOY → POST`) belirle.
- Stored Procedure güncellemelerinde canlıdaki **eski yedeği** sakla ve birebir **VS Code Side-by-Side Diff** ile farkları doğrula.
- Canlı geçiş günü çıkacak repoları seç, **Canlı Geçiş Modu**'nda adım adım kopyala, onaylayarak işaretle ve geçiş raporunu tarihçeye kaydet.
- **%100 Yerel & Offline:** Bulut zorunluluğu yok; her cihazda tek bir `SQLite` dosyası + tek tık JSON yedekleme.

---

## Ekran Görüntüleri

<table>
  <tr>
    <td width="50%">
      <strong>VS Code / SSMS Side-by-Side SP Karşılaştırma (Diff)</strong><br />
      Eski SP yedeği ile yeni SP arasındaki tüm farkları yan yana veya satır içi gör, sağ panelde canlı düzenle.
      <br /><br />
      <img src="docs/screenshots/sp-diff.png" alt="Stored Procedure Karşılaştırma (Diff)" width="100%" />
    </td>
    <td width="50%">
      <strong>Koyu Tema + SQL Server Agent Job Editörü</strong><br />
      Offline Monaco Editor (VS Code Dark+ / Light+), MSSQL T-SQL & PostgreSQL renklendirme, otomatik tamamlama ve tam ekran <code>Büyüt</code> modu.
      <br /><br />
      <img src="docs/screenshots/workspace-dark.png" alt="Koyu Tema ve SQL Job Editörü" width="100%" />
    </td>
  </tr>
  <tr>
    <td width="50%">
      <strong>Odaklanmış Canlı Geçiş Modu</strong><br />
      Canlıya çıkacak repoları seç; tüm adımlar <code>PRE → DEPLOY → POST</code> sırasıyla birleşsin. Kopyala, Diff gör, Markdown çıkar ve raporla.
      <br /><br />
      <img src="docs/screenshots/release-mode.png" alt="Canlı Geçiş Kontrol Listesi" width="100%" />
    </td>
    <td width="50%">
      <strong>Geçiş Geçmişi (Release Log)</strong><br />
      Tamamlanan canlı geçişleri snapshot olarak sakla; geçmişte hangi repoda hangi DB'ye ne atıldığını tek tıkla incele.
      <br /><br />
      <img src="docs/screenshots/release-history.png" alt="Geçiş Geçmişi" width="100%" />
    </td>
  </tr>
</table>

<details>
<summary><strong>Stage / Canlı OK Güvenlik Onay Penceresi</strong> (Yanlışlıkla arşivlemeyi önler)</summary>
<br />
<img src="docs/screenshots/confirm-dialog.png" alt="Stage / Canlı OK Onay Penceresi" width="85%" />
</details>

---

## Öne Çıkan Özellikler

| Özellik | Açıklama |
| --- | --- |
| **Repo & Hedef DB Etiketi** | Her repo için bekleyen iş sayısı, riskli adım uyarısı ve varsayılan `MSSQL` olmak üzere özelleştirilebilir hedef DB/ortam etiketi (`MSSQL-Core`, `PG-Billing`, `Redis-Prod`...). |
| **Aşama Omurgası (`PRE → DEPLOY → POST`)** | Deploy öncesi, sırası ve sonrası sıralama + **sürükle-bırak** ile tam çalışma sırasını kilitleme. |
| **VS Code (Monaco) Editör + Tam Ekran** | Tamamen offline Monaco Editor (`VS Code Dark+` / `Light+`), **MSSQL (T-SQL)** ve **PostgreSQL** renklendirme, IntelliSense otomatik tamamlama, `⌘F` bul/değiştir ve tek tık tam ekran `Büyüt` modu. |
| **SP & SQL Job + Diff Karşılaştırma** | `SQL`, `SP`, `JOB`, `CLI`, `CFG`, `ADIM` iş türleri; SP ve SQL Job için hazır şablonlar; **Eski Yedek / Rollback** sekmesi ve yan yana **Karşılaştır (Diff)** görünümü. |
| **Güvenli Yaşam Döngüsü** | `Bekliyor` → `Test / Stage OK` → `Canlı OK` geçişlerinde hedef DB ve risk uyarısıyla onay penceresi; kopyalama sonrası hızlı durum ilerletme. |
| **Canlı Geçiş Modu & Tarihçe** | Çoklu repo seçimi, canlı ilerleme çubuğu, tek tık **Markdown Kopyala** (Slack/Teams uyumlu) ve kalıcı **Geçiş Geçmişi** raporları. |
| **Yerel SQLite + JSON Yedekleme** | Ekstra servis veya kurulum gerektirmez. İstediğin zaman JSON yedek dışa/içe aktarabilirsin. |
| **Claude & Gemini MCP + Skill** | Başka bir repoda Claude/Gemini ile SP veya SQL yazarken *"geçiş notlarına ekle"* de; AI `.sql` dosyasını klasöre yazarken aynı anda eski SP yedeği + yeni SP'yi Diff'e hazır halde uygulamaya kaydeder. |

---

## Claude & Gemini MCP Entegrasyonu

Başka bir projede **Claude Code / Claude Desktop** veya **Gemini CLI / Antigravity** ile çalışırken canlı geçiş scriptlerini doğrudan **Geçiş Notları**'na kaydetmek için tek komutla MCP sunucusunu (`GecisNotlari.Mcp`) ve `gecis-notlari` Skill'ini kurabilirsin:

```bash
# macOS
./scripts/install-mcp.sh

# Windows (PowerShell)
.\scripts\install-mcp.ps1
```

Ayrıntılı MCP araç listesi ve manuel `mcp_config.json` örnekleri için: [docs/mcp-setup.md](docs/mcp-setup.md)

---

## Mimari

Uygulama Electron şişkinliği olmadan, tek bir `.NET 10` süreci içinde gömülü **ASP.NET Core Minimal API**, yerel **SQLite** ve işletim sisteminin yerel WebView motorunu (`Photino.NET`) çalıştırır:

```mermaid
flowchart LR
    UI["React 19 + TypeScript + Tailwind v4\nMonaco Editor & Side-by-Side Diff"]
    Host["Photino.NET Masaüstü Kabuğu\nmacOS WKWebView (+ AppKit NSMenu) / Windows WebView2"]
    API["Gömülü ASP.NET Core Minimal API\n(127.0.0.1 ephemeral port)"]
    DB[("Yerel SQLite\ngecis-notlari.db")]

    Host --> UI
    UI <-->|"JSON REST /api/*"| API
    API <-->|"Microsoft.Data.Sqlite (WAL)"| DB
```

### Proje Yapısı

```text
├── backend/                  # C# (.NET 10) Masaüstü kabuğu + Minimal API + SQLite
│   ├── Program.cs            # Gömülü Kestrel + PhotinoWindow + Single-File embedded UI
│   ├── Data/SqliteDatabase.cs
│   ├── Endpoints/ApiEndpoints.cs
│   ├── Models/Entities.cs
│   ├── Platform/MacMenuFix.cs # macOS native AppKit Edit menüsü (⌘A/⌘C/⌘V/⌘X/⌘Z)
│   └── Assets/               # AppIcon.icns, app.ico, AppIcon-1024.png
├── frontend/                 # React 19 + TypeScript + Tailwind v4 + Monaco Editor
│   └── src/
│       ├── components/       # Sidebar, NoteList, NoteDetail, DiffCodeEditor, ReleaseMode, ReleaseHistory...
│       ├── utils/            # monacoSetup.ts (T-SQL / PG), format.ts
│       └── styles/tokens.css # Açık ("Uçuş Kontrol Defteri") & Koyu tema tokenları
├── scripts/                  # İkon üretimi + macOS .app & Windows tek dosya .exe paketleme
└── docs/                     # Ekran görüntüleri ve görseller
```

---

## Klavye Kısayolları

| Kısayol (macOS / Windows) | İşlev |
| --- | --- |
| `⌘N` / `Ctrl+N` | Yeni geçiş notu ekle (Quick Capture) |
| `⌘K` / `Ctrl+K` | Komut paleti (not, repo ve hızlı işlemler) |
| `⌘⇧R` / `Ctrl+Shift+R` | Canlı Geçiş Modu'nu aç / kapat |
| `⌘⇧C` / `Ctrl+Shift+C` | Aktif scripti panoya kopyala |
| `⌘S` / `Ctrl+S` | Anında kaydet (otomatik kayıt da aktiftir) |
| `⌘F` / `Ctrl+F` | Kod editörü içinde bul / değiştir |
| `Esc` | Tam ekran kod/karşılaştırma görünümünü veya pencereyi kapat |
| `↑` / `↓` | Not listesinde hızlı gezinme |

---

## Kurulum ve Çalıştırma

### Gereksinimler
- [.NET 10 SDK](https://dotnet.microsoft.com/download)
- [Node.js 20+](https://nodejs.org/)

### Masaüstü Uygulamasını Çalıştır

```bash
# 1. Ön yüzü kur ve backend/wwwroot içine derle
npm --prefix frontend install
npm --prefix frontend run build

# 2. Masaüstü uygulamasını başlat (macOS & Windows)
dotnet run --project backend/GecisNotlari.csproj
```

### Geliştirme Modu (Vite HMR + C# API)

İki ayrı terminalde:

```bash
# Terminal 1: C# Minimal API + SQLite
dotnet run --project backend/GecisNotlari.csproj -- --api-only --port 5178

# Terminal 2: React Vite Dev Server (http://localhost:5173)
npm --prefix frontend run dev
```

*(İstersen Photino penceresini doğrudan Vite HMR'a bağlayabilirsin: `dotnet run --project backend/GecisNotlari.csproj -- --dev-ui http://localhost:5173`)*

---

## Paketleme (Mac `.app` & Windows Tek Dosya `.exe`)

### macOS (`dist/Geçiş Notları.app`)

```bash
# Apple Silicon (M1 / M2 / M3 / M4)
./scripts/package-mac.sh osx-arm64

# Intel Mac
./scripts/package-mac.sh osx-x64
```

Oluşan `dist/Geçiş Notları.app` uygulamasını doğrudan `/Applications` klasörüne veya Dock'a sürükleyip çift tıklayarak çalıştırabilirsin.

### Windows (`dist/windows/GecisNotlari.exe`)

```bash
# macOS / Linux üzerinden Windows x64 tek dosya .exe üretme
./scripts/package-win.sh win-x64
```

Windows PowerShell üzerinden:

```powershell
.\scripts\package-win.ps1
```

Üretilen tek dosya **`GecisNotlari.exe`**, özel ikonu ve gömülü arayüzüyle herhangi bir Windows bilgisayarda ekstra kurulum olmadan doğrudan çalışır.

---

## Veri Konumu

- **macOS:** `~/.local/share/GecisNotlari/gecis-notlari.db`
- **Windows:** `%LOCALAPPDATA%\GecisNotlari\gecis-notlari.db`
- Özel konum için `GECIS_DB_PATH` ortam değişkeni veya `--db /yol/dosya.db` parametresi kullanılabilir.
