# MCP Sunucusu & Skill Kurulumu (Claude / Gemini / Antigravity)

**Geçiş Notları**, standart **Model Context Protocol (MCP)** (`stdio` / JSON-RPC 2.0) sunucusu (`GecisNotlari.Mcp`) ve hazır **`gecis-notlari` Skill'i** ile gelir.

Başka bir repoda Claude veya Gemini ile çalışırken *"bunu geçiş notlarına ekle"* dediğinde:
- AI normalde yaptığı gibi `.sql` dosyasını çalışma klasörüne yine yazar,
- Aynı anda yerel SQLite veritabanına (`gecis-notlari.db`) repo adı, branch, hedef DB (`MSSQL` / `PostgreSQL`...), aşama (`PRE`/`DEPLOY`/`POST`), tür (`SP`/`SQL`/`JOB`...) ve **eski SP yedeği**yle birlikte kaydeder,
- Masaüstü uygulaması kapalı olsa bile çalışır; açıkken pencereye döndüğün an yeni not otomatik ekrana düşer.

---

## Tek Komutla Kurulum

### macOS

```bash
chmod +x scripts/install-mcp.sh
./scripts/install-mcp.sh
```

Bu script:
1. `GecisNotlari.Mcp` tek dosya binary'sini `~/.local/bin/gecis-notlari-mcp` konumuna kurar.
2. `skills/gecis-notlari/SKILL.md` dosyasını Antigravity/Gemini (`~/.gemini/config/skills/gecis-notlari/`) ve Claude Code (`~/.claude/skills/gecis-notlari/`) dizinlerine kopyalar.
3. Kurulu olan MCP config dosyalarına `gecis-notlari` girişini ekler.

### Windows (PowerShell)

```powershell
.\scripts\install-mcp.ps1
```

---

## Manuel MCP Yapılandırması

### Claude Code
```bash
# macOS
claude mcp add --scope user gecis-notlari -- ~/.local/bin/gecis-notlari-mcp

# Windows
claude mcp add --scope user gecis-notlari -- "%LOCALAPPDATA%\GecisNotlari\mcp\GecisNotlari.Mcp.exe"
```

### Antigravity (`~/.gemini/antigravity/mcp_config.json`) / Gemini CLI (`~/.gemini/settings.json`) / Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "gecis-notlari": {
      "command": "/Users/KULLANICI/.local/bin/gecis-notlari-mcp",
      "args": []
    }
  }
}
```

---

## Sunulan MCP Araçları

| Araç | Görev |
| --- | --- |
| `list_repositories` | Kayıtlı repoları ve aktif iş sayılarını listeler. |
| `list_target_databases` | Kayıtlı hedef DB / ortam etiketlerini döner (varsayılan `MSSQL`). |
| `add_release_note` | Yeni geçiş notu ekler (`scriptFilePath` & `rollbackFilePath` ile doğrudan `.sql` dosyasından okuyabilir; SP için eski SP'yi `rollbackContent`'e yazar → Diff anında hazır). |
| `update_release_note` | Mevcut notu kısmi günceller (revizelerde eski SP yedeğini korur). |
| `list_release_notes` | Repo/durum/aşama/tür bazlı bekleyen veya arşivlenmiş notları listeler. |
| `get_release_note` | Tek bir notun tam script ve rollback detaylarını döner. |
| `get_release_checklist` | Seçili repolar için `PRE → DEPLOY → POST` kontrol listesi + Markdown üretir. |
