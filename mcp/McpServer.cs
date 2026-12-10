using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using GecisNotlari.Data;
using GecisNotlari.Models;

namespace GecisNotlari.Mcp;

/// <summary>
/// Zero-dependency Model Context Protocol (MCP) JSON-RPC 2.0 server over stdio.
/// Reads newline-delimited JSON-RPC messages from stdin and writes responses to stdout.
/// All diagnostics strictly go to stderr so stdout stays valid JSON-RPC.
/// </summary>
public sealed class McpServer
{
    private static readonly JsonSerializerOptions JsonOut = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = false
    };

    private static readonly JsonSerializerOptions PrettyJson = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        WriteIndented = true
    };

    private static readonly HashSet<string> SupportedProtocolVersions =
    [
        "2024-11-05",
        "2025-03-26",
        "2025-06-18"
    ];

    private readonly SqliteDatabase _db;

    public McpServer(SqliteDatabase db)
    {
        _db = db;
    }

    public async Task RunAsync(TextReader input, TextWriter output)
    {
        while (true)
        {
            var line = await input.ReadLineAsync();
            if (line is null)
                break;

            if (string.IsNullOrWhiteSpace(line))
                continue;

            JsonNode? response = null;
            try
            {
                using var doc = JsonDocument.Parse(line);
                response = HandleMessage(doc.RootElement);
            }
            catch (JsonException ex)
            {
                response = MakeError(null, -32700, $"Parse error: {ex.Message}");
            }
            catch (Exception ex)
            {
                Console.Error.WriteLine($"[gecis-notlari-mcp] unhandled error: {ex}");
                response = MakeError(null, -32603, $"Internal error: {ex.Message}");
            }

            if (response is not null)
            {
                await output.WriteLineAsync(response.ToJsonString(JsonOut));
                await output.FlushAsync();
            }
        }
    }

    private JsonNode? HandleMessage(JsonElement root)
    {
        var hasId = root.TryGetProperty("id", out var idElem)
            && idElem.ValueKind is JsonValueKind.Number or JsonValueKind.String;
        JsonNode? idNode = hasId ? JsonNode.Parse(idElem.GetRawText()) : null;

        if (!root.TryGetProperty("method", out var methodElem) || methodElem.ValueKind != JsonValueKind.String)
        {
            return hasId ? MakeError(idNode, -32600, "Invalid Request: missing method") : null;
        }

        var method = methodElem.GetString()!;
        var hasParams = root.TryGetProperty("params", out var paramsElem) && paramsElem.ValueKind == JsonValueKind.Object;

        // Notifications have no id and expect no reply
        if (!hasId)
        {
            return null;
        }

        return method switch
        {
            "initialize" => HandleInitialize(idNode, hasParams ? paramsElem : default),
            "ping" => MakeResult(idNode, new JsonObject()),
            "tools/list" => MakeResult(idNode, new JsonObject { ["tools"] = BuildToolDefinitions() }),
            "tools/call" => HandleToolCall(idNode, hasParams ? paramsElem : default),
            "resources/list" => MakeResult(idNode, new JsonObject { ["resources"] = new JsonArray() }),
            "prompts/list" => MakeResult(idNode, new JsonObject { ["prompts"] = new JsonArray() }),
            _ => MakeError(idNode, -32601, $"Method not found: {method}")
        };
    }

    private static JsonNode HandleInitialize(JsonNode? id, JsonElement paramsElem)
    {
        var negotiated = "2024-11-05";
        if (paramsElem.ValueKind == JsonValueKind.Object
            && paramsElem.TryGetProperty("protocolVersion", out var pv)
            && pv.ValueKind == JsonValueKind.String)
        {
            var requested = pv.GetString();
            if (!string.IsNullOrWhiteSpace(requested) && SupportedProtocolVersions.Contains(requested))
            {
                negotiated = requested;
            }
        }

        var result = new JsonObject
        {
            ["protocolVersion"] = negotiated,
            ["capabilities"] = new JsonObject
            {
                ["tools"] = new JsonObject { ["listChanged"] = false }
            },
            ["serverInfo"] = new JsonObject
            {
                ["name"] = "gecis-notlari",
                ["version"] = "1.0.0"
            },
            ["instructions"] =
                "Geçiş Notları MCP sunucusu: Çoklu repodaki canlı geçiş (production release) SQL, Stored Procedure (eski SP yedeği + Diff destekli), SQL Job, CLI, Config ve manuel adımlarını yerel SQLite veritabanına kaydeder ve sorgular."
        };

        return MakeResult(id, result);
    }

    private JsonNode HandleToolCall(JsonNode? id, JsonElement paramsElem)
    {
        if (paramsElem.ValueKind != JsonValueKind.Object
            || !paramsElem.TryGetProperty("name", out var nameElem)
            || nameElem.ValueKind != JsonValueKind.String)
        {
            return MakeError(id, -32602, "Invalid params: missing tool name");
        }

        var toolName = nameElem.GetString()!;
        JsonElement args = default;
        if (paramsElem.TryGetProperty("arguments", out var argsElem) && argsElem.ValueKind == JsonValueKind.Object)
        {
            args = argsElem;
        }

        try
        {
            var textResult = toolName switch
            {
                "list_repositories" => ToolListRepositories(),
                "list_target_databases" => ToolListTargetDatabases(),
                "add_release_note" => ToolAddReleaseNote(args),
                "update_release_note" => ToolUpdateReleaseNote(args),
                "list_release_notes" => ToolListReleaseNotes(args),
                "get_release_note" => ToolGetReleaseNote(args),
                "get_release_checklist" => ToolGetReleaseChecklist(args),
                _ => throw new ArgumentException($"Bilinmeyen araç: {toolName}")
            };

            return MakeToolResult(id, textResult, isError: false);
        }
        catch (Exception ex)
        {
            return MakeToolResult(id, $"Hata: {ex.Message}", isError: true);
        }
    }

    private string ToolListRepositories()
    {
        var repos = _db.GetRepositories();
        var payload = new
        {
            dbPath = _db.DbPath,
            count = repos.Count,
            repositories = repos.Select(r => new
            {
                r.Id,
                r.Name,
                r.Description,
                r.Color,
                r.RepoUrl,
                r.PendingCount,
                r.StageOkCount,
                activeCount = r.PendingCount + r.StageOkCount,
                r.LiveOkCount,
                r.DestructiveActiveCount
            })
        };
        return JsonSerializer.Serialize(payload, PrettyJson);
    }

    private string ToolListTargetDatabases()
    {
        var dbs = _db.GetTargetDatabases();
        return JsonSerializer.Serialize(new { defaultTargetDb = "MSSQL", targetDatabases = dbs }, PrettyJson);
    }

    private string ToolAddReleaseNote(JsonElement args)
    {
        var repoName = GetString(args, "repoName");
        if (string.IsNullOrWhiteSpace(repoName))
            throw new ArgumentException("'repoName' zorunludur (örn. aktif git repo adı).");

        var title = GetString(args, "title");
        if (string.IsNullOrWhiteSpace(title))
            throw new ArgumentException("'title' zorunludur.");

        var kind = DomainValues.NormalizeKind(GetString(args, "kind"));
        var phase = DomainValues.NormalizePhase(GetString(args, "phase"));
        var targetDb = DomainValues.NormalizeTargetDb(GetString(args, "targetDb"));

        var scriptContent = ResolveTextOrFile(args, "scriptContent", "scriptFilePath");
        var rollbackContent = ResolveTextOrFile(args, "rollbackContent", "rollbackFilePath");

        var explicitLang = GetString(args, "scriptLanguage");
        var scriptLanguage = ResolveSmartLanguage(explicitLang, kind, targetDb, scriptContent);

        var isDestructive = GetBool(args, "isDestructive") ?? false;
        var warningNote = GetString(args, "warningNote") ?? string.Empty;
        var description = GetString(args, "description") ?? string.Empty;
        var branchName = GetString(args, "branchName") ?? string.Empty;
        var ticketUrl = GetString(args, "ticketUrl") ?? string.Empty;

        var repo = _db.GetOrCreateRepository(
            repoName,
            description: GetString(args, "repoDescription"),
            color: GetString(args, "repoColor"),
            repoUrl: GetString(args, "repoUrl"));

        var created = _db.CreateNote(new CreateNoteRequest(
            RepoId: repo.Id,
            Title: title,
            Description: description,
            Phase: phase,
            Kind: kind,
            Status: "pending",
            TargetDb: targetDb,
            ScriptContent: scriptContent,
            ScriptLanguage: scriptLanguage,
            RollbackContent: rollbackContent,
            IsDestructive: isDestructive,
            WarningNote: warningNote,
            TicketUrl: ticketUrl,
            BranchName: branchName,
            SortOrder: null));

        var hasDiffReady = !string.IsNullOrWhiteSpace(created.ScriptContent)
            && !string.IsNullOrWhiteSpace(created.RollbackContent);

        var summary = new
        {
            saved = true,
            noteId = created.Id,
            repoId = created.RepoId,
            repoName = created.RepoName,
            title = created.Title,
            phase = created.Phase,
            kind = created.Kind,
            targetDb = created.TargetDb,
            scriptLanguage = created.ScriptLanguage,
            status = created.Status,
            isDestructive = created.IsDestructive,
            hasScript = !string.IsNullOrWhiteSpace(created.ScriptContent),
            hasRollbackOrOldBackup = !string.IsNullOrWhiteSpace(created.RollbackContent),
            hasDiffReady,
            branchName = created.BranchName,
            dbPath = _db.DbPath
        };

        return JsonSerializer.Serialize(summary, PrettyJson);
    }

    private string ToolUpdateReleaseNote(JsonElement args)
    {
        var noteId = GetString(args, "noteId");
        if (string.IsNullOrWhiteSpace(noteId))
            throw new ArgumentException("'noteId' zorunludur.");

        var existing = _db.GetNoteById(noteId.Trim())
            ?? throw new ArgumentException($"Geçiş notu bulunamadı: {noteId}");

        var repoId = existing.RepoId;
        var repoName = GetString(args, "repoName");
        if (!string.IsNullOrWhiteSpace(repoName))
        {
            var repo = _db.GetOrCreateRepository(repoName);
            repoId = repo.Id;
        }

        var kind = HasProp(args, "kind") ? DomainValues.NormalizeKind(GetString(args, "kind")) : existing.Kind;
        var phase = HasProp(args, "phase") ? DomainValues.NormalizePhase(GetString(args, "phase")) : existing.Phase;
        var targetDb = HasProp(args, "targetDb") ? DomainValues.NormalizeTargetDb(GetString(args, "targetDb")) : existing.TargetDb;

        var scriptContent = (HasProp(args, "scriptContent") || HasProp(args, "scriptFilePath"))
            ? ResolveTextOrFile(args, "scriptContent", "scriptFilePath")
            : existing.ScriptContent;

        var rollbackContent = (HasProp(args, "rollbackContent") || HasProp(args, "rollbackFilePath"))
            ? ResolveTextOrFile(args, "rollbackContent", "rollbackFilePath")
            : existing.RollbackContent;

        var scriptLanguage = HasProp(args, "scriptLanguage")
            ? ResolveSmartLanguage(GetString(args, "scriptLanguage"), kind, targetDb, scriptContent)
            : existing.ScriptLanguage;

        var updated = _db.UpdateNote(existing.Id, new UpdateNoteRequest(
            RepoId: repoId,
            Title: GetString(args, "title") ?? existing.Title,
            Description: HasProp(args, "description") ? (GetString(args, "description") ?? string.Empty) : existing.Description,
            Phase: phase,
            Kind: kind,
            Status: existing.Status,
            TargetDb: targetDb,
            ScriptContent: scriptContent,
            ScriptLanguage: scriptLanguage,
            RollbackContent: rollbackContent,
            IsDestructive: GetBool(args, "isDestructive") ?? existing.IsDestructive,
            WarningNote: HasProp(args, "warningNote") ? (GetString(args, "warningNote") ?? string.Empty) : existing.WarningNote,
            TicketUrl: HasProp(args, "ticketUrl") ? (GetString(args, "ticketUrl") ?? string.Empty) : existing.TicketUrl,
            BranchName: HasProp(args, "branchName") ? (GetString(args, "branchName") ?? string.Empty) : existing.BranchName,
            SortOrder: existing.SortOrder));

        if (updated is null)
            throw new InvalidOperationException("Not güncellenemedi.");

        var summary = new
        {
            updated = true,
            noteId = updated.Id,
            repoName = updated.RepoName,
            title = updated.Title,
            phase = updated.Phase,
            kind = updated.Kind,
            targetDb = updated.TargetDb,
            status = updated.Status,
            hasDiffReady = !string.IsNullOrWhiteSpace(updated.ScriptContent)
                && !string.IsNullOrWhiteSpace(updated.RollbackContent)
        };

        return JsonSerializer.Serialize(summary, PrettyJson);
    }

    private string ToolListReleaseNotes(JsonElement args)
    {
        string? repoId = GetString(args, "repoId");
        var repoName = GetString(args, "repoName");
        if (string.IsNullOrWhiteSpace(repoId) && !string.IsNullOrWhiteSpace(repoName))
        {
            var repo = _db.GetRepositoryByName(repoName);
            if (repo is null)
            {
                return JsonSerializer.Serialize(new { count = 0, notes = Array.Empty<object>(), message = $"'{repoName}' adında kayıtlı repo yok." }, PrettyJson);
            }
            repoId = repo.Id;
        }

        var status = GetString(args, "status") ?? "active";
        var phase = GetString(args, "phase");
        var kind = GetString(args, "kind");
        var query = GetString(args, "query");
        var includeScripts = GetBool(args, "includeScripts") ?? false;

        var notes = _db.GetNotes(repoId, status, phase, kind, query);
        var items = notes.Select(n => includeScripts
            ? (object)n
            : new
            {
                n.Id,
                n.RepoName,
                n.Title,
                n.Phase,
                n.Kind,
                n.TargetDb,
                n.Status,
                n.IsDestructive,
                n.WarningNote,
                n.BranchName,
                n.TicketUrl,
                hasRollback = !string.IsNullOrWhiteSpace(n.RollbackContent),
                n.UpdatedAt
            });

        return JsonSerializer.Serialize(new { count = notes.Count, notes = items }, PrettyJson);
    }

    private string ToolGetReleaseNote(JsonElement args)
    {
        var noteId = GetString(args, "noteId");
        if (string.IsNullOrWhiteSpace(noteId))
            throw new ArgumentException("'noteId' zorunludur.");

        var note = _db.GetNoteById(noteId.Trim())
            ?? throw new ArgumentException($"Geçiş notu bulunamadı: {noteId}");

        return JsonSerializer.Serialize(note, PrettyJson);
    }

    private string ToolGetReleaseChecklist(JsonElement args)
    {
        var includeStageOk = GetBool(args, "includeStageOk") ?? true;
        List<string>? repoIds = null;

        if (args.ValueKind == JsonValueKind.Object
            && args.TryGetProperty("repoNames", out var namesElem)
            && namesElem.ValueKind == JsonValueKind.Array)
        {
            repoIds = [];
            foreach (var item in namesElem.EnumerateArray())
            {
                var name = item.GetString();
                if (string.IsNullOrWhiteSpace(name)) continue;
                var repo = _db.GetRepositoryByName(name);
                if (repo is not null) repoIds.Add(repo.Id);
            }
            if (repoIds.Count == 0)
            {
                return JsonSerializer.Serialize(new { count = 0, items = Array.Empty<object>(), markdown = "Seçilen repolarda bekleyen geçiş adımı yok." }, PrettyJson);
            }
        }

        var items = _db.GetReleaseChecklist(repoIds, includeStageOk);
        var md = BuildChecklistMarkdown(items);

        return JsonSerializer.Serialize(new
        {
            count = items.Count,
            repos = items.Select(i => i.RepoName).Distinct().OrderBy(x => x).ToList(),
            items = items.Select(i => new
            {
                i.Id,
                i.RepoName,
                i.Phase,
                i.Kind,
                i.TargetDb,
                i.Status,
                i.Title,
                i.IsDestructive,
                i.WarningNote,
                hasRollback = !string.IsNullOrWhiteSpace(i.RollbackContent)
            }),
            markdown = md
        }, PrettyJson);
    }

    private static string ResolveTextOrFile(JsonElement args, string textProp, string fileProp)
    {
        var direct = GetString(args, textProp);
        if (!string.IsNullOrEmpty(direct))
            return direct;

        var filePath = GetString(args, fileProp);
        if (!string.IsNullOrWhiteSpace(filePath))
        {
            var expanded = filePath.Trim();
            if (expanded.StartsWith("~/"))
            {
                expanded = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                    expanded[2..]);
            }
            if (!File.Exists(expanded))
                throw new FileNotFoundException($"Dosya bulunamadı: {expanded}");
            return File.ReadAllText(expanded, Encoding.UTF8);
        }

        return string.Empty;
    }

    private static string ResolveSmartLanguage(string? explicitLang, string kind, string targetDb, string content)
    {
        if (!string.IsNullOrWhiteSpace(explicitLang) && DomainValues.Languages.Contains(explicitLang.Trim().ToLowerInvariant()))
            return explicitLang.Trim().ToLowerInvariant();

        if (kind is "sql" or "sp" or "sql_job")
        {
            var dbLower = targetDb.ToLowerInvariant();
            if (dbLower.Contains("pg") || dbLower.Contains("postgres")
                || content.Contains("CONCURRENTLY", StringComparison.OrdinalIgnoreCase)
                || content.Contains("RETURNING ", StringComparison.OrdinalIgnoreCase)
                || content.Contains("ILIKE", StringComparison.OrdinalIgnoreCase))
            {
                return "pgsql";
            }
            return "sql";
        }

        return DomainValues.NormalizeLanguage(null, kind);
    }

    private static string BuildChecklistMarkdown(List<ReleaseNoteDto> items)
    {
        if (items.Count == 0) return "Bekleyen canlı geçiş adımı bulunmuyor.";

        var sb = new StringBuilder();
        sb.AppendLine("# Canlı Geçiş Kontrol Listesi");
        sb.AppendLine();

        (string Code, string Label, string Key)[] phases =
        [
            ("PRE", "Deploy Öncesi", "pre"),
            ("DEPLOY", "Deploy Sırası", "during"),
            ("POST", "Deploy Sonrası", "post")
        ];

        foreach (var (code, label, key) in phases)
        {
            var group = items.Where(i => i.Phase == key).ToList();
            if (group.Count == 0) continue;

            sb.AppendLine($"## {code} — {label}");
            foreach (var n in group)
            {
                var warn = n.IsDestructive ? " **[RİSKLİ]**" : "";
                sb.AppendLine($"- [ ] **`{n.RepoName}`** [{n.Kind.ToUpperInvariant()}] `{n.TargetDb}` — {n.Title}{warn}");
            }
            sb.AppendLine();
        }

        return sb.ToString().TrimEnd();
    }

    private static bool HasProp(JsonElement obj, string name) =>
        obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(name, out var prop) && prop.ValueKind != JsonValueKind.Null;

    private static string? GetString(JsonElement obj, string name) =>
        obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(name, out var prop) && prop.ValueKind == JsonValueKind.String
            ? prop.GetString()
            : null;

    private static bool? GetBool(JsonElement obj, string name) =>
        obj.ValueKind == JsonValueKind.Object && obj.TryGetProperty(name, out var prop)
            && prop.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? prop.GetBoolean()
            : null;

    private static JsonObject MakeResult(JsonNode? id, JsonNode result) => new()
    {
        ["jsonrpc"] = "2.0",
        ["id"] = id?.DeepClone(),
        ["result"] = result
    };

    private static JsonObject MakeToolResult(JsonNode? id, string text, bool isError) => MakeResult(id, new JsonObject
    {
        ["content"] = new JsonArray
        {
            new JsonObject
            {
                ["type"] = "text",
                ["text"] = text
            }
        },
        ["isError"] = isError
    });

    private static JsonObject MakeError(JsonNode? id, int code, string message) => new()
    {
        ["jsonrpc"] = "2.0",
        ["id"] = id?.DeepClone(),
        ["error"] = new JsonObject
        {
            ["code"] = code,
            ["message"] = message
        }
    };

    private static JsonArray BuildToolDefinitions() =>
    [
        ToolDef(
            "list_repositories",
            "Geçiş Notları uygulamasındaki kayıtlı repoları ve her repodaki bekleyen / stage / canlı iş sayılarını listeler. Yeni not eklemeden önce mevcut repo adını eşleştirmek için kullan.",
            new JsonObject { ["type"] = "object", ["properties"] = new JsonObject() }),

        ToolDef(
            "list_target_databases",
            "Uygulamada kayıtlı hedef veritabanı / ortam etiketlerini (örn. MSSQL, MSSQL-Core, PG-Billing, Redis-Prod) listeler. Varsayılan hedef DB 'MSSQL'dir.",
            new JsonObject { ["type"] = "object", ["properties"] = new JsonObject() }),

        ToolDef(
            "add_release_note",
            "Geçiş Notları uygulamasına yeni canlı geçiş notu ekler (SQL, Stored Procedure, SQL Job, CLI, Config veya Manuel adım). Repo yoksa otomatik oluşturur. SP güncellemelerinde eski SP'yi rollbackContent (veya rollbackFilePath) alanına, yeni SP'yi scriptContent (veya scriptFilePath) alanına yaz; böylece uygulamada yan yana VS Code Diff otomatik hazır olur.",
            new JsonObject
            {
                ["type"] = "object",
                ["required"] = new JsonArray("repoName", "title"),
                ["properties"] = new JsonObject
                {
                    ["repoName"] = Prop("string", "Repo / servis adı (örn. odeme-api, siparis-servisi). Mevcut repolarla büyük/küçük harf duyarsız eşleşir; yoksa otomatik oluşturulur."),
                    ["title"] = Prop("string", "Kısa ve net geçiş adımı başlığı (örn. 'dbo.usp_GetOrders SP güncelle')."),
                    ["phase"] = PropEnum("string", ["pre", "during", "post"], "Çalıştırma aşaması: 'pre' (kod çıkmadan önce), 'during' (yayın anında config/env), 'post' (kod çıktıktan sonra). Varsayılan 'post'."),
                    ["kind"] = PropEnum("string", ["sql", "sp", "sql_job", "cli", "config", "manual"], "İş türü: sql, sp (Stored Procedure), sql_job (SQL Agent Job), cli, config, manual. Varsayılan 'sql'."),
                    ["targetDb"] = Prop("string", "Hedef veritabanı / ortam etiketi (varsayılan 'MSSQL'; örn. 'MSSQL-Core', 'PG-Billing', 'Redis-Prod')."),
                    ["scriptContent"] = Prop("string", "Canlıda çalıştırılacak yeni SQL, SP, SQL Job, CLI komutu veya config içeriği. scriptFilePath yerine doğrudan metin olarak verilebilir."),
                    ["scriptFilePath"] = Prop("string", "Opsiyonel: Diske yazılmış .sql / script dosyasının mutlak yolu. Verilirse dosya içeriği doğrudan okunup scriptContent olarak kaydedilir."),
                    ["rollbackContent"] = Prop("string", "Opsiyonel: Geri alma (rollback) scripti veya SP güncellemelerinde canlıdaki ESKİ Stored Procedure yedeği (Diff karşılaştırması için)."),
                    ["rollbackFilePath"] = Prop("string", "Opsiyonel: Eski SP yedeğinin veya rollback scriptinin diskteki dosya yolu."),
                    ["scriptLanguage"] = PropEnum("string", ["sql", "pgsql", "bash", "powershell", "json", "yaml", "text"], "Kod renklendirme dili. Boş bırakılırsa kind ve targetDb'ye göre otomatik seçilir."),
                    ["description"] = Prop("string", "Ön koşullar, neden gerektiği ve çalışma notları."),
                    ["isDestructive"] = Prop("boolean", "Yıkıcı / riskli işlemse true (örn. büyük UPDATE/DELETE, DROP, TRUNCATE, idempotent olmayan replay)."),
                    ["warningNote"] = Prop("string", "Canlı geçiş sırasında mutlaka görülmesi gereken kısa uyarı (örn. 'Önce yedek al, tek kez çalıştır')."),
                    ["branchName"] = Prop("string", "İlgili git branch adı (örn. feat/order-sp-perf)."),
                    ["ticketUrl"] = Prop("string", "İlgili PR veya Jira/Azure DevOps linki.")
                }
            }),

        ToolDef(
            "update_release_note",
            "Mevcut bir geçiş notunu günceller (yalnızca gönderilen alanları değiştirir). Aynı SP veya script üzerinde revize yapıldığında ikinci kayıt açmak yerine bunu kullan; rollbackContent gönderilmezse mevcut eski SP yedeği korunur.",
            new JsonObject
            {
                ["type"] = "object",
                ["required"] = new JsonArray("noteId"),
                ["properties"] = new JsonObject
                {
                    ["noteId"] = Prop("string", "Güncellenecek geçiş notunun ID'si."),
                    ["repoName"] = Prop("string", "Opsiyonel yeni repo adı."),
                    ["title"] = Prop("string", "Opsiyonel yeni başlık."),
                    ["phase"] = PropEnum("string", ["pre", "during", "post"], "Opsiyonel yeni aşama."),
                    ["kind"] = PropEnum("string", ["sql", "sp", "sql_job", "cli", "config", "manual"], "Opsiyonel yeni iş türü."),
                    ["targetDb"] = Prop("string", "Opsiyonel yeni hedef DB / ortam."),
                    ["scriptContent"] = Prop("string", "Opsiyonel güncel script/SP içeriği."),
                    ["scriptFilePath"] = Prop("string", "Opsiyonel güncel script dosya yolu."),
                    ["rollbackContent"] = Prop("string", "Opsiyonel güncel eski yedek / rollback içeriği."),
                    ["rollbackFilePath"] = Prop("string", "Opsiyonel güncel rollback dosya yolu."),
                    ["scriptLanguage"] = PropEnum("string", ["sql", "pgsql", "bash", "powershell", "json", "yaml", "text"], "Opsiyonel kod dili."),
                    ["description"] = Prop("string", "Opsiyonel açıklama."),
                    ["isDestructive"] = Prop("boolean", "Opsiyonel risk durumu."),
                    ["warningNote"] = Prop("string", "Opsiyonel uyarı notu."),
                    ["branchName"] = Prop("string", "Opsiyonel branch adı."),
                    ["ticketUrl"] = Prop("string", "Opsiyonel PR / Ticket linki.")
                }
            }),

        ToolDef(
            "list_release_notes",
            "Geçiş Notları'ndaki bekleyen, Stage OK veya arşivlenmiş (Canlı OK) notları filtreleyerek listeler.",
            new JsonObject
            {
                ["type"] = "object",
                ["properties"] = new JsonObject
                {
                    ["repoName"] = Prop("string", "Belirli bir repoya göre filtrele."),
                    ["status"] = PropEnum("string", ["active", "pending", "stage_ok", "live_ok", "all"], "Durum filtresi (varsayılan 'active' = pending + stage_ok)."),
                    ["phase"] = PropEnum("string", ["pre", "during", "post"], "Aşama filtresi."),
                    ["kind"] = PropEnum("string", ["sql", "sp", "sql_job", "cli", "config", "manual"], "Tür filtresi."),
                    ["query"] = Prop("string", "Başlık, script, hedef DB veya branch içinde arama."),
                    ["includeScripts"] = Prop("boolean", "true ise tam script ve rollback metinlerini de döndürür (varsayılan false).")
                }
            }),

        ToolDef(
            "get_release_note",
            "Belirli bir geçiş notunun tam detaylarını (scriptContent ve rollbackContent dahil) getirir.",
            new JsonObject
            {
                ["type"] = "object",
                ["required"] = new JsonArray("noteId"),
                ["properties"] = new JsonObject
                {
                    ["noteId"] = Prop("string", "Geçiş notu ID'si.")
                }
            }),

        ToolDef(
            "get_release_checklist",
            "Seçili repolar (veya tüm aktif repolar) için PRE -> DEPLOY -> POST sırasıyla canlı geçiş kontrol listesini ve paylaşılabilir Markdown özetini üretir.",
            new JsonObject
            {
                ["type"] = "object",
                ["properties"] = new JsonObject
                {
                    ["repoNames"] = new JsonObject
                    {
                        ["type"] = "array",
                        ["items"] = new JsonObject { ["type"] = "string" },
                        ["description"] = "Dahil edilecek repo adları (boş bırakılırsa aktif işi olan tüm repolar)."
                    },
                    ["includeStageOk"] = Prop("boolean", "Stage OK adımlarını dahil et (varsayılan true).")
                }
            })
    ];

    private static JsonObject ToolDef(string name, string description, JsonObject inputSchema) => new()
    {
        ["name"] = name,
        ["description"] = description,
        ["inputSchema"] = inputSchema
    };

    private static JsonObject Prop(string type, string description) => new()
    {
        ["type"] = type,
        ["description"] = description
    };

    private static JsonObject PropEnum(string type, string[] values, string description)
    {
        var arr = new JsonArray();
        foreach (var v in values) arr.Add(v);
        return new JsonObject
        {
            ["type"] = type,
            ["enum"] = arr,
            ["description"] = description
        };
    }
}
