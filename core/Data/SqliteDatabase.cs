using System.Text.Json;
using GecisNotlari.Models;
using Microsoft.Data.Sqlite;

namespace GecisNotlari.Data;

public sealed class SqliteDatabase
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private readonly string _connectionString;

    public string DbPath { get; }

    public SqliteDatabase(string? customPath = null)
    {
        var envPath = Environment.GetEnvironmentVariable("GECIS_DB_PATH");
        if (!string.IsNullOrWhiteSpace(customPath))
        {
            DbPath = Path.GetFullPath(customPath);
        }
        else if (!string.IsNullOrWhiteSpace(envPath))
        {
            DbPath = Path.GetFullPath(envPath);
        }
        else
        {
            var localAppData = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            if (string.IsNullOrWhiteSpace(localAppData))
            {
                localAppData = Path.Combine(
                    Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
                    ".local",
                    "share");
            }
            DbPath = Path.Combine(localAppData, "GecisNotlari", "gecis-notlari.db");
        }

        var dir = Path.GetDirectoryName(DbPath);
        if (!string.IsNullOrWhiteSpace(dir))
        {
            Directory.CreateDirectory(dir);
        }

        _connectionString = new SqliteConnectionStringBuilder
        {
            DataSource = DbPath,
            Mode = SqliteOpenMode.ReadWriteCreate,
            ForeignKeys = true,
            Pooling = true
        }.ToString();

        InitializeSchema();
    }

    private SqliteConnection OpenConnection()
    {
        var conn = new SqliteConnection(_connectionString);
        conn.Open();
        using var pragma = conn.CreateCommand();
        pragma.CommandText = "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;";
        pragma.ExecuteNonQuery();
        return conn;
    }

    private void InitializeSchema()
    {
        using var conn = OpenConnection();
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = """
                CREATE TABLE IF NOT EXISTS repositories (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    description TEXT NOT NULL DEFAULT '',
                    color TEXT NOT NULL DEFAULT '#34668C',
                    repo_url TEXT NOT NULL DEFAULT '',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS release_notes (
                    id TEXT PRIMARY KEY,
                    repo_id TEXT NOT NULL,
                    title TEXT NOT NULL,
                    description TEXT NOT NULL DEFAULT '',
                    phase TEXT NOT NULL DEFAULT 'post',
                    kind TEXT NOT NULL DEFAULT 'sql',
                    status TEXT NOT NULL DEFAULT 'pending',
                    target_db TEXT NOT NULL DEFAULT 'MSSQL',
                    script_content TEXT NOT NULL DEFAULT '',
                    script_language TEXT NOT NULL DEFAULT 'sql',
                    rollback_content TEXT NOT NULL DEFAULT '',
                    is_destructive INTEGER NOT NULL DEFAULT 0,
                    warning_note TEXT NOT NULL DEFAULT '',
                    ticket_url TEXT NOT NULL DEFAULT '',
                    branch_name TEXT NOT NULL DEFAULT '',
                    sort_order INTEGER NOT NULL DEFAULT 0,
                    stage_completed_at TEXT NULL,
                    live_completed_at TEXT NULL,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (repo_id) REFERENCES repositories(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS release_runs (
                    id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    summary TEXT NOT NULL DEFAULT '',
                    repo_names_json TEXT NOT NULL DEFAULT '[]',
                    items_snapshot_json TEXT NOT NULL DEFAULT '[]',
                    total_count INTEGER NOT NULL DEFAULT 0,
                    completed_count INTEGER NOT NULL DEFAULT 0,
                    completed_at TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_notes_repo_status ON release_notes(repo_id, status);
                CREATE INDEX IF NOT EXISTS idx_notes_phase_status ON release_notes(phase, status);
                CREATE INDEX IF NOT EXISTS idx_runs_completed ON release_runs(completed_at DESC);
                """;
            cmd.ExecuteNonQuery();
        }

        // Safe additive migration for databases created before target_db existed
        EnsureColumnExists(conn, "release_notes", "target_db", "TEXT NOT NULL DEFAULT 'MSSQL'");
    }

    private static void EnsureColumnExists(SqliteConnection conn, string table, string column, string definition)
    {
        using var check = conn.CreateCommand();
        check.CommandText = $"PRAGMA table_info({table});";
        using var reader = check.ExecuteReader();
        while (reader.Read())
        {
            if (string.Equals(reader.GetString(1), column, StringComparison.OrdinalIgnoreCase))
                return;
        }

        using var alter = conn.CreateCommand();
        alter.CommandText = $"ALTER TABLE {table} ADD COLUMN {column} {definition};";
        alter.ExecuteNonQuery();
    }

    private static string NowIso() => DateTime.UtcNow.ToString("O");

    public HealthResponse GetHealth()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT
                (SELECT COUNT(*) FROM repositories),
                (SELECT COUNT(*) FROM release_notes WHERE status IN ('pending', 'stage_ok')),
                (SELECT COUNT(*) FROM release_notes WHERE status = 'live_ok'),
                (SELECT COUNT(*) FROM release_runs);
            """;
        using var reader = cmd.ExecuteReader();
        reader.Read();
        return new HealthResponse(
            "ok",
            DbPath,
            reader.GetInt32(0),
            reader.GetInt32(1),
            reader.GetInt32(2),
            reader.GetInt32(3));
    }

    public List<string> GetTargetDatabases()
    {
        var defaults = new List<string> { "MSSQL", "PostgreSQL", "Redis", "RabbitMQ", "Uygulama / Config" };
        var seen = new HashSet<string>(defaults, StringComparer.OrdinalIgnoreCase);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT DISTINCT target_db FROM release_notes WHERE TRIM(target_db) <> '' ORDER BY target_db COLLATE NOCASE ASC;";
        using var reader = cmd.ExecuteReader();
        var custom = new List<string>();
        while (reader.Read())
        {
            var val = reader.GetString(0).Trim();
            if (!string.IsNullOrWhiteSpace(val) && seen.Add(val))
            {
                custom.Add(val);
            }
        }

        // Put MSSQL first, then user's custom target DBs, then remaining defaults
        var result = new List<string> { "MSSQL" };
        result.AddRange(custom);
        result.AddRange(defaults.Skip(1));
        return result;
    }

    public List<RepositoryDto> GetRepositories()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT
                r.id,
                r.name,
                r.description,
                r.color,
                r.repo_url,
                r.created_at,
                r.updated_at,
                COALESCE(SUM(CASE WHEN n.status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
                COALESCE(SUM(CASE WHEN n.status = 'stage_ok' THEN 1 ELSE 0 END), 0) AS stage_ok_count,
                COALESCE(SUM(CASE WHEN n.status = 'live_ok' THEN 1 ELSE 0 END), 0) AS live_ok_count,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'pre' THEN 1 ELSE 0 END), 0) AS pre_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'during' THEN 1 ELSE 0 END), 0) AS during_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'post' THEN 1 ELSE 0 END), 0) AS post_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.is_destructive = 1 THEN 1 ELSE 0 END), 0) AS destructive_active
            FROM repositories r
            LEFT JOIN release_notes n ON n.repo_id = r.id
            GROUP BY r.id
            ORDER BY (pending_count + stage_ok_count) DESC, r.name COLLATE NOCASE ASC;
            """;

        var list = new List<RepositoryDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadRepository(reader));
        }
        return list;
    }

    public RepositoryDto? GetRepositoryById(string id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT
                r.id,
                r.name,
                r.description,
                r.color,
                r.repo_url,
                r.created_at,
                r.updated_at,
                COALESCE(SUM(CASE WHEN n.status = 'pending' THEN 1 ELSE 0 END), 0) AS pending_count,
                COALESCE(SUM(CASE WHEN n.status = 'stage_ok' THEN 1 ELSE 0 END), 0) AS stage_ok_count,
                COALESCE(SUM(CASE WHEN n.status = 'live_ok' THEN 1 ELSE 0 END), 0) AS live_ok_count,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'pre' THEN 1 ELSE 0 END), 0) AS pre_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'during' THEN 1 ELSE 0 END), 0) AS during_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.phase = 'post' THEN 1 ELSE 0 END), 0) AS post_active,
                COALESCE(SUM(CASE WHEN n.status IN ('pending','stage_ok') AND n.is_destructive = 1 THEN 1 ELSE 0 END), 0) AS destructive_active
            FROM repositories r
            LEFT JOIN release_notes n ON n.repo_id = r.id
            WHERE r.id = $id
            GROUP BY r.id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadRepository(reader) : null;
    }

    public RepositoryDto? GetRepositoryByName(string name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT id FROM repositories WHERE name = $name COLLATE NOCASE LIMIT 1;";
        cmd.Parameters.AddWithValue("$name", name.Trim());
        var id = cmd.ExecuteScalar() as string;
        return id is null ? null : GetRepositoryById(id);
    }

    public RepositoryDto GetOrCreateRepository(string name, string? description = null, string? color = null, string? repoUrl = null)
    {
        var existing = GetRepositoryByName(name);
        if (existing is not null) return existing;

        string[] palette = ["#C86419", "#2364AA", "#1F7A52", "#7A548E", "#9A6B2F", "#2E7D87", "#A6423A", "#52606D"];
        var count = GetRepositories().Count;
        var chosenColor = string.IsNullOrWhiteSpace(color) ? palette[count % palette.Length] : color.Trim();
        return CreateRepository(new CreateRepoRequest(name.Trim(), description, chosenColor, repoUrl));
    }

    public RepositoryDto CreateRepository(CreateRepoRequest req)
    {
        var id = Guid.NewGuid().ToString("N");
        var now = NowIso();
        var name = req.Name.Trim();
        var desc = req.Description?.Trim() ?? string.Empty;
        var color = string.IsNullOrWhiteSpace(req.Color) ? "#34668C" : req.Color.Trim();
        var repoUrl = req.RepoUrl?.Trim() ?? string.Empty;

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO repositories (id, name, description, color, repo_url, created_at, updated_at)
            VALUES ($id, $name, $desc, $color, $url, $now, $now);
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$desc", desc);
        cmd.Parameters.AddWithValue("$color", color);
        cmd.Parameters.AddWithValue("$url", repoUrl);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();

        return GetRepositoryById(id)!;
    }

    public RepositoryDto? UpdateRepository(string id, UpdateRepoRequest req)
    {
        var now = NowIso();
        var name = req.Name.Trim();
        var desc = req.Description?.Trim() ?? string.Empty;
        var color = string.IsNullOrWhiteSpace(req.Color) ? "#34668C" : req.Color.Trim();
        var repoUrl = req.RepoUrl?.Trim() ?? string.Empty;

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE repositories
            SET name = $name, description = $desc, color = $color, repo_url = $url, updated_at = $now
            WHERE id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$name", name);
        cmd.Parameters.AddWithValue("$desc", desc);
        cmd.Parameters.AddWithValue("$color", color);
        cmd.Parameters.AddWithValue("$url", repoUrl);
        cmd.Parameters.AddWithValue("$now", now);

        var rows = cmd.ExecuteNonQuery();
        return rows > 0 ? GetRepositoryById(id) : null;
    }

    public bool DeleteRepository(string id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM repositories WHERE id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public List<ReleaseNoteDto> GetNotes(
        string? repoId = null,
        string? statusFilter = null,
        string? phase = null,
        string? kind = null,
        string? query = null)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();

        var clauses = new List<string>();
        if (!string.IsNullOrWhiteSpace(repoId))
        {
            clauses.Add("n.repo_id = $repoId");
            cmd.Parameters.AddWithValue("$repoId", repoId.Trim());
        }

        var normalizedStatus = statusFilter?.Trim().ToLowerInvariant();
        if (string.IsNullOrWhiteSpace(normalizedStatus) || normalizedStatus == "active")
        {
            clauses.Add("n.status IN ('pending', 'stage_ok')");
        }
        else if (normalizedStatus is "pending" or "stage_ok" or "live_ok")
        {
            clauses.Add("n.status = $status");
            cmd.Parameters.AddWithValue("$status", normalizedStatus);
        }

        if (!string.IsNullOrWhiteSpace(phase) && DomainValues.Phases.Contains(phase.Trim().ToLowerInvariant()))
        {
            clauses.Add("n.phase = $phase");
            cmd.Parameters.AddWithValue("$phase", phase.Trim().ToLowerInvariant());
        }

        if (!string.IsNullOrWhiteSpace(kind) && DomainValues.Kinds.Contains(kind.Trim().ToLowerInvariant()))
        {
            clauses.Add("n.kind = $kind");
            cmd.Parameters.AddWithValue("$kind", kind.Trim().ToLowerInvariant());
        }

        if (!string.IsNullOrWhiteSpace(query))
        {
            var pattern = $"%{query.Trim()}%";
            clauses.Add("""
                (n.title LIKE $q
                 OR n.description LIKE $q
                 OR n.target_db LIKE $q
                 OR n.script_content LIKE $q
                 OR n.rollback_content LIKE $q
                 OR n.warning_note LIKE $q
                 OR n.branch_name LIKE $q
                 OR r.name LIKE $q)
                """);
            cmd.Parameters.AddWithValue("$q", pattern);
        }

        var where = clauses.Count > 0 ? "WHERE " + string.Join(" AND ", clauses) : string.Empty;
        var orderBy = normalizedStatus == "live_ok"
            ? "ORDER BY COALESCE(n.live_completed_at, n.updated_at) DESC"
            : """
              ORDER BY
                CASE n.phase WHEN 'pre' THEN 1 WHEN 'during' THEN 2 ELSE 3 END ASC,
                n.sort_order ASC,
                n.created_at ASC
              """;

        cmd.CommandText = $"""
            SELECT
                n.id, n.repo_id, r.name AS repo_name, r.color AS repo_color,
                n.title, n.description, n.phase, n.kind, n.status, n.target_db,
                n.script_content, n.script_language, n.rollback_content,
                n.is_destructive, n.warning_note, n.ticket_url, n.branch_name,
                n.sort_order, n.stage_completed_at, n.live_completed_at,
                n.created_at, n.updated_at
            FROM release_notes n
            INNER JOIN repositories r ON r.id = n.repo_id
            {where}
            {orderBy};
            """;

        var list = new List<ReleaseNoteDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadNote(reader));
        }
        return list;
    }

    public ReleaseNoteDto? GetNoteById(string id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT
                n.id, n.repo_id, r.name AS repo_name, r.color AS repo_color,
                n.title, n.description, n.phase, n.kind, n.status, n.target_db,
                n.script_content, n.script_language, n.rollback_content,
                n.is_destructive, n.warning_note, n.ticket_url, n.branch_name,
                n.sort_order, n.stage_completed_at, n.live_completed_at,
                n.created_at, n.updated_at
            FROM release_notes n
            INNER JOIN repositories r ON r.id = n.repo_id
            WHERE n.id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        using var reader = cmd.ExecuteReader();
        return reader.Read() ? ReadNote(reader) : null;
    }

    public ReleaseNoteDto CreateNote(CreateNoteRequest req)
    {
        var id = Guid.NewGuid().ToString("N");
        var now = NowIso();
        var phase = DomainValues.NormalizePhase(req.Phase);
        var kind = DomainValues.NormalizeKind(req.Kind);
        var status = DomainValues.NormalizeStatus(req.Status);
        var targetDb = DomainValues.NormalizeTargetDb(req.TargetDb);
        var lang = DomainValues.NormalizeLanguage(req.ScriptLanguage, kind);

        string? stageAt = status is "stage_ok" or "live_ok" ? now : null;
        string? liveAt = status == "live_ok" ? now : null;

        using var conn = OpenConnection();

        var sortOrder = req.SortOrder;
        if (!sortOrder.HasValue)
        {
            using var maxCmd = conn.CreateCommand();
            maxCmd.CommandText = "SELECT COALESCE(MAX(sort_order), 0) + 1 FROM release_notes WHERE phase = $phase;";
            maxCmd.Parameters.AddWithValue("$phase", phase);
            sortOrder = Convert.ToInt32(maxCmd.ExecuteScalar());
        }

        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO release_notes (
                id, repo_id, title, description, phase, kind, status, target_db,
                script_content, script_language, rollback_content,
                is_destructive, warning_note, ticket_url, branch_name,
                sort_order, stage_completed_at, live_completed_at,
                created_at, updated_at
            ) VALUES (
                $id, $repoId, $title, $desc, $phase, $kind, $status, $targetDb,
                $script, $lang, $rollback,
                $destructive, $warning, $ticket, $branch,
                $sortOrder, $stageAt, $liveAt,
                $now, $now
            );
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$repoId", req.RepoId.Trim());
        cmd.Parameters.AddWithValue("$title", req.Title.Trim());
        cmd.Parameters.AddWithValue("$desc", req.Description ?? string.Empty);
        cmd.Parameters.AddWithValue("$phase", phase);
        cmd.Parameters.AddWithValue("$kind", kind);
        cmd.Parameters.AddWithValue("$status", status);
        cmd.Parameters.AddWithValue("$targetDb", targetDb);
        cmd.Parameters.AddWithValue("$script", req.ScriptContent ?? string.Empty);
        cmd.Parameters.AddWithValue("$lang", lang);
        cmd.Parameters.AddWithValue("$rollback", req.RollbackContent ?? string.Empty);
        cmd.Parameters.AddWithValue("$destructive", req.IsDestructive ? 1 : 0);
        cmd.Parameters.AddWithValue("$warning", req.WarningNote?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$ticket", req.TicketUrl?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$branch", req.BranchName?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$sortOrder", sortOrder.Value);
        cmd.Parameters.AddWithValue("$stageAt", (object?)stageAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$liveAt", (object?)liveAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();

        return GetNoteById(id)!;
    }

    public ReleaseNoteDto? UpdateNote(string id, UpdateNoteRequest req)
    {
        var existing = GetNoteById(id);
        if (existing is null) return null;

        var now = NowIso();
        var phase = DomainValues.NormalizePhase(req.Phase);
        var kind = DomainValues.NormalizeKind(req.Kind);
        var status = DomainValues.NormalizeStatus(req.Status);
        var targetDb = DomainValues.NormalizeTargetDb(req.TargetDb);
        var lang = DomainValues.NormalizeLanguage(req.ScriptLanguage, kind);

        var (stageAt, liveAt) = ResolveStatusTimestamps(status, existing.StageCompletedAt, existing.LiveCompletedAt, now);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE release_notes
            SET repo_id = $repoId,
                title = $title,
                description = $desc,
                phase = $phase,
                kind = $kind,
                status = $status,
                target_db = $targetDb,
                script_content = $script,
                script_language = $lang,
                rollback_content = $rollback,
                is_destructive = $destructive,
                warning_note = $warning,
                ticket_url = $ticket,
                branch_name = $branch,
                sort_order = $sortOrder,
                stage_completed_at = $stageAt,
                live_completed_at = $liveAt,
                updated_at = $now
            WHERE id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$repoId", req.RepoId.Trim());
        cmd.Parameters.AddWithValue("$title", req.Title.Trim());
        cmd.Parameters.AddWithValue("$desc", req.Description ?? string.Empty);
        cmd.Parameters.AddWithValue("$phase", phase);
        cmd.Parameters.AddWithValue("$kind", kind);
        cmd.Parameters.AddWithValue("$status", status);
        cmd.Parameters.AddWithValue("$targetDb", targetDb);
        cmd.Parameters.AddWithValue("$script", req.ScriptContent ?? string.Empty);
        cmd.Parameters.AddWithValue("$lang", lang);
        cmd.Parameters.AddWithValue("$rollback", req.RollbackContent ?? string.Empty);
        cmd.Parameters.AddWithValue("$destructive", req.IsDestructive ? 1 : 0);
        cmd.Parameters.AddWithValue("$warning", req.WarningNote?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$ticket", req.TicketUrl?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$branch", req.BranchName?.Trim() ?? string.Empty);
        cmd.Parameters.AddWithValue("$sortOrder", req.SortOrder ?? existing.SortOrder);
        cmd.Parameters.AddWithValue("$stageAt", (object?)stageAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$liveAt", (object?)liveAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$now", now);

        cmd.ExecuteNonQuery();
        return GetNoteById(id);
    }

    public ReleaseNoteDto? UpdateNoteStatus(string id, string newStatus)
    {
        var existing = GetNoteById(id);
        if (existing is null) return null;

        var now = NowIso();
        var status = DomainValues.NormalizeStatus(newStatus);
        var (stageAt, liveAt) = ResolveStatusTimestamps(status, existing.StageCompletedAt, existing.LiveCompletedAt, now);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            UPDATE release_notes
            SET status = $status,
                stage_completed_at = $stageAt,
                live_completed_at = $liveAt,
                updated_at = $now
            WHERE id = $id;
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$status", status);
        cmd.Parameters.AddWithValue("$stageAt", (object?)stageAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$liveAt", (object?)liveAt ?? DBNull.Value);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();

        return GetNoteById(id);
    }

    public void ReorderNotes(string phase, List<string> orderedIds)
    {
        var normalizedPhase = DomainValues.NormalizePhase(phase);
        var now = NowIso();

        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();

        for (var i = 0; i < orderedIds.Count; i++)
        {
            using var cmd = conn.CreateCommand();
            cmd.Transaction = tx;
            cmd.CommandText = """
                UPDATE release_notes
                SET phase = $phase, sort_order = $order, updated_at = $now
                WHERE id = $id;
                """;
            cmd.Parameters.AddWithValue("$phase", normalizedPhase);
            cmd.Parameters.AddWithValue("$order", i + 1);
            cmd.Parameters.AddWithValue("$now", now);
            cmd.Parameters.AddWithValue("$id", orderedIds[i]);
            cmd.ExecuteNonQuery();
        }

        tx.Commit();
    }

    public ReleaseNoteDto? DuplicateNote(string id)
    {
        var existing = GetNoteById(id);
        if (existing is null) return null;

        return CreateNote(new CreateNoteRequest(
            RepoId: existing.RepoId,
            Title: $"{existing.Title} (Kopya)",
            Description: existing.Description,
            Phase: existing.Phase,
            Kind: existing.Kind,
            Status: "pending",
            TargetDb: existing.TargetDb,
            ScriptContent: existing.ScriptContent,
            ScriptLanguage: existing.ScriptLanguage,
            RollbackContent: existing.RollbackContent,
            IsDestructive: existing.IsDestructive,
            WarningNote: existing.WarningNote,
            TicketUrl: existing.TicketUrl,
            BranchName: existing.BranchName,
            SortOrder: null
        ));
    }

    public bool DeleteNote(string id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM release_notes WHERE id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public List<ReleaseNoteDto> GetReleaseChecklist(List<string>? repoIds, bool includeStageOk)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();

        var clauses = new List<string>
        {
            includeStageOk
                ? "n.status IN ('pending', 'stage_ok')"
                : "n.status = 'pending'"
        };

        if (repoIds is { Count: > 0 })
        {
            var paramNames = new List<string>();
            for (var i = 0; i < repoIds.Count; i++)
            {
                var p = $"$r{i}";
                paramNames.Add(p);
                cmd.Parameters.AddWithValue(p, repoIds[i].Trim());
            }
            clauses.Add($"n.repo_id IN ({string.Join(", ", paramNames)})");
        }

        cmd.CommandText = $"""
            SELECT
                n.id, n.repo_id, r.name AS repo_name, r.color AS repo_color,
                n.title, n.description, n.phase, n.kind, n.status, n.target_db,
                n.script_content, n.script_language, n.rollback_content,
                n.is_destructive, n.warning_note, n.ticket_url, n.branch_name,
                n.sort_order, n.stage_completed_at, n.live_completed_at,
                n.created_at, n.updated_at
            FROM release_notes n
            INNER JOIN repositories r ON r.id = n.repo_id
            WHERE {string.Join(" AND ", clauses)}
            ORDER BY
                CASE n.phase WHEN 'pre' THEN 1 WHEN 'during' THEN 2 ELSE 3 END ASC,
                n.sort_order ASC,
                r.name COLLATE NOCASE ASC,
                n.created_at ASC;
            """;

        var list = new List<ReleaseNoteDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadNote(reader));
        }
        return list;
    }

    // Release Runs (Geçmiş Geçiş Raporları)
    public List<ReleaseRunDto> GetReleaseRuns()
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            SELECT id, title, summary, repo_names_json, items_snapshot_json,
                   total_count, completed_count, completed_at
            FROM release_runs
            ORDER BY completed_at DESC;
            """;

        var list = new List<ReleaseRunDto>();
        using var reader = cmd.ExecuteReader();
        while (reader.Read())
        {
            list.Add(ReadReleaseRun(reader));
        }
        return list;
    }

    public ReleaseRunDto CreateReleaseRun(CreateReleaseRunRequest req)
    {
        var id = Guid.NewGuid().ToString("N");
        var now = NowIso();
        var items = req.Items ?? [];
        var repoNames = items
            .Select(i => i.RepoName)
            .Where(n => !string.IsNullOrWhiteSpace(n))
            .Distinct(StringComparer.OrdinalIgnoreCase)
            .OrderBy(n => n, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var totalCount = items.Count;
        var completedCount = items.Count(i => string.Equals(i.Status, "live_ok", StringComparison.OrdinalIgnoreCase));

        var defaultTitle = $"{DateTime.Now:dd MMMM yyyy · HH:mm} Canlı Geçişi";
        var title = string.IsNullOrWhiteSpace(req.Title) ? defaultTitle : req.Title.Trim();
        var summary = req.Summary?.Trim() ?? string.Empty;

        var repoNamesJson = JsonSerializer.Serialize(repoNames, JsonOpts);
        var itemsJson = JsonSerializer.Serialize(items, JsonOpts);

        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = """
            INSERT INTO release_runs (
                id, title, summary, repo_names_json, items_snapshot_json,
                total_count, completed_count, completed_at
            ) VALUES (
                $id, $title, $summary, $reposJson, $itemsJson,
                $total, $completed, $now
            );
            """;
        cmd.Parameters.AddWithValue("$id", id);
        cmd.Parameters.AddWithValue("$title", title);
        cmd.Parameters.AddWithValue("$summary", summary);
        cmd.Parameters.AddWithValue("$reposJson", repoNamesJson);
        cmd.Parameters.AddWithValue("$itemsJson", itemsJson);
        cmd.Parameters.AddWithValue("$total", totalCount);
        cmd.Parameters.AddWithValue("$completed", completedCount);
        cmd.Parameters.AddWithValue("$now", now);
        cmd.ExecuteNonQuery();

        return new ReleaseRunDto(id, title, summary, repoNames, items, totalCount, completedCount, now);
    }

    public bool DeleteReleaseRun(string id)
    {
        using var conn = OpenConnection();
        using var cmd = conn.CreateCommand();
        cmd.CommandText = "DELETE FROM release_runs WHERE id = $id;";
        cmd.Parameters.AddWithValue("$id", id);
        return cmd.ExecuteNonQuery() > 0;
    }

    public BackupPayload ExportBackup()
    {
        using var conn = OpenConnection();
        var repos = new List<BackupRepoItem>();
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = "SELECT id, name, description, color, repo_url, created_at, updated_at FROM repositories ORDER BY name ASC;";
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                repos.Add(new BackupRepoItem(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6)));
            }
        }

        var notes = new List<BackupNoteItem>();
        using (var cmd = conn.CreateCommand())
        {
            cmd.CommandText = """
                SELECT id, repo_id, title, description, phase, kind, status, target_db,
                       script_content, script_language, rollback_content,
                       is_destructive, warning_note, ticket_url, branch_name,
                       sort_order, stage_completed_at, live_completed_at,
                       created_at, updated_at
                FROM release_notes
                ORDER BY created_at ASC;
                """;
            using var reader = cmd.ExecuteReader();
            while (reader.Read())
            {
                notes.Add(new BackupNoteItem(
                    reader.GetString(0),
                    reader.GetString(1),
                    reader.GetString(2),
                    reader.GetString(3),
                    reader.GetString(4),
                    reader.GetString(5),
                    reader.GetString(6),
                    reader.GetString(7),
                    reader.GetString(8),
                    reader.GetString(9),
                    reader.GetString(10),
                    reader.GetInt32(11) != 0,
                    reader.GetString(12),
                    reader.GetString(13),
                    reader.GetString(14),
                    reader.GetInt32(15),
                    reader.IsDBNull(16) ? null : reader.GetString(16),
                    reader.IsDBNull(17) ? null : reader.GetString(17),
                    reader.GetString(18),
                    reader.GetString(19)));
            }
        }

        var runs = GetReleaseRuns();
        return new BackupPayload(2, NowIso(), repos, notes, runs);
    }

    public ImportBackupResult ImportBackup(ImportBackupRequest req)
    {
        var replace = string.Equals(req.Mode, "replace", StringComparison.OrdinalIgnoreCase);
        using var conn = OpenConnection();
        using var tx = conn.BeginTransaction();

        if (replace)
        {
            using var clear = conn.CreateCommand();
            clear.Transaction = tx;
            clear.CommandText = "DELETE FROM release_notes; DELETE FROM repositories; DELETE FROM release_runs;";
            clear.ExecuteNonQuery();
        }

        var repoIdMap = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var importedRepos = 0;

        foreach (var r in req.Payload.Repositories)
        {
            if (string.IsNullOrWhiteSpace(r.Name)) continue;

            using var findByName = conn.CreateCommand();
            findByName.Transaction = tx;
            findByName.CommandText = "SELECT id FROM repositories WHERE name = $name;";
            findByName.Parameters.AddWithValue("$name", r.Name.Trim());
            var existingId = findByName.ExecuteScalar() as string;

            if (existingId is not null)
            {
                repoIdMap[r.Id] = existingId;
                continue;
            }

            var targetId = string.IsNullOrWhiteSpace(r.Id) ? Guid.NewGuid().ToString("N") : r.Id.Trim();
            using var insertRepo = conn.CreateCommand();
            insertRepo.Transaction = tx;
            insertRepo.CommandText = """
                INSERT OR REPLACE INTO repositories (id, name, description, color, repo_url, created_at, updated_at)
                VALUES ($id, $name, $desc, $color, $url, $createdAt, $updatedAt);
                """;
            insertRepo.Parameters.AddWithValue("$id", targetId);
            insertRepo.Parameters.AddWithValue("$name", r.Name.Trim());
            insertRepo.Parameters.AddWithValue("$desc", r.Description ?? string.Empty);
            insertRepo.Parameters.AddWithValue("$color", string.IsNullOrWhiteSpace(r.Color) ? "#34668C" : r.Color);
            insertRepo.Parameters.AddWithValue("$url", r.RepoUrl ?? string.Empty);
            insertRepo.Parameters.AddWithValue("$createdAt", string.IsNullOrWhiteSpace(r.CreatedAt) ? NowIso() : r.CreatedAt);
            insertRepo.Parameters.AddWithValue("$updatedAt", string.IsNullOrWhiteSpace(r.UpdatedAt) ? NowIso() : r.UpdatedAt);
            insertRepo.ExecuteNonQuery();

            repoIdMap[r.Id] = targetId;
            importedRepos++;
        }

        var importedNotes = 0;
        foreach (var n in req.Payload.Notes)
        {
            if (string.IsNullOrWhiteSpace(n.Title)) continue;
            if (!repoIdMap.TryGetValue(n.RepoId, out var mappedRepoId)) continue;

            var kind = DomainValues.NormalizeKind(n.Kind);
            using var insertNote = conn.CreateCommand();
            insertNote.Transaction = tx;
            insertNote.CommandText = """
                INSERT OR REPLACE INTO release_notes (
                    id, repo_id, title, description, phase, kind, status, target_db,
                    script_content, script_language, rollback_content,
                    is_destructive, warning_note, ticket_url, branch_name,
                    sort_order, stage_completed_at, live_completed_at,
                    created_at, updated_at
                ) VALUES (
                    $id, $repoId, $title, $desc, $phase, $kind, $status, $targetDb,
                    $script, $lang, $rollback,
                    $destructive, $warning, $ticket, $branch,
                    $sortOrder, $stageAt, $liveAt,
                    $createdAt, $updatedAt
                );
                """;
            insertNote.Parameters.AddWithValue("$id", string.IsNullOrWhiteSpace(n.Id) ? Guid.NewGuid().ToString("N") : n.Id.Trim());
            insertNote.Parameters.AddWithValue("$repoId", mappedRepoId);
            insertNote.Parameters.AddWithValue("$title", n.Title.Trim());
            insertNote.Parameters.AddWithValue("$desc", n.Description ?? string.Empty);
            insertNote.Parameters.AddWithValue("$phase", DomainValues.NormalizePhase(n.Phase));
            insertNote.Parameters.AddWithValue("$kind", kind);
            insertNote.Parameters.AddWithValue("$status", DomainValues.NormalizeStatus(n.Status));
            insertNote.Parameters.AddWithValue("$targetDb", DomainValues.NormalizeTargetDb(n.TargetDb));
            insertNote.Parameters.AddWithValue("$script", n.ScriptContent ?? string.Empty);
            insertNote.Parameters.AddWithValue("$lang", DomainValues.NormalizeLanguage(n.ScriptLanguage, kind));
            insertNote.Parameters.AddWithValue("$rollback", n.RollbackContent ?? string.Empty);
            insertNote.Parameters.AddWithValue("$destructive", n.IsDestructive ? 1 : 0);
            insertNote.Parameters.AddWithValue("$warning", n.WarningNote ?? string.Empty);
            insertNote.Parameters.AddWithValue("$ticket", n.TicketUrl ?? string.Empty);
            insertNote.Parameters.AddWithValue("$branch", n.BranchName ?? string.Empty);
            insertNote.Parameters.AddWithValue("$sortOrder", n.SortOrder);
            insertNote.Parameters.AddWithValue("$stageAt", (object?)n.StageCompletedAt ?? DBNull.Value);
            insertNote.Parameters.AddWithValue("$liveAt", (object?)n.LiveCompletedAt ?? DBNull.Value);
            insertNote.Parameters.AddWithValue("$createdAt", string.IsNullOrWhiteSpace(n.CreatedAt) ? NowIso() : n.CreatedAt);
            insertNote.Parameters.AddWithValue("$updatedAt", string.IsNullOrWhiteSpace(n.UpdatedAt) ? NowIso() : n.UpdatedAt);
            insertNote.ExecuteNonQuery();
            importedNotes++;
        }

        if (req.Payload.ReleaseRuns is { Count: > 0 })
        {
            foreach (var run in req.Payload.ReleaseRuns)
            {
                using var insertRun = conn.CreateCommand();
                insertRun.Transaction = tx;
                insertRun.CommandText = """
                    INSERT OR REPLACE INTO release_runs (
                        id, title, summary, repo_names_json, items_snapshot_json,
                        total_count, completed_count, completed_at
                    ) VALUES (
                        $id, $title, $summary, $reposJson, $itemsJson,
                        $total, $completed, $completedAt
                    );
                    """;
                insertRun.Parameters.AddWithValue("$id", string.IsNullOrWhiteSpace(run.Id) ? Guid.NewGuid().ToString("N") : run.Id);
                insertRun.Parameters.AddWithValue("$title", run.Title);
                insertRun.Parameters.AddWithValue("$summary", run.Summary ?? string.Empty);
                insertRun.Parameters.AddWithValue("$reposJson", JsonSerializer.Serialize(run.RepoNames ?? [], JsonOpts));
                insertRun.Parameters.AddWithValue("$itemsJson", JsonSerializer.Serialize(run.Items ?? [], JsonOpts));
                insertRun.Parameters.AddWithValue("$total", run.TotalCount);
                insertRun.Parameters.AddWithValue("$completed", run.CompletedCount);
                insertRun.Parameters.AddWithValue("$completedAt", string.IsNullOrWhiteSpace(run.CompletedAt) ? NowIso() : run.CompletedAt);
                insertRun.ExecuteNonQuery();
            }
        }

        tx.Commit();
        return new ImportBackupResult(importedRepos, importedNotes);
    }

    public ImportBackupResult SeedDemoData()
    {
        var existing = GetRepositories();
        if (existing.Count > 0)
        {
            return new ImportBackupResult(0, 0);
        }

        var odeme = CreateRepository(new CreateRepoRequest(
            "odeme-api",
            "Sanal POS, iade ve taksit servisi (.NET 8)",
            "#C86419",
            "https://github.com/ornek-ekip/odeme-api"));

        var siparis = CreateRepository(new CreateRepoRequest(
            "siparis-servisi",
            "Sipariş yaşam döngüsü ve stok kilitleme API",
            "#2364AA",
            "https://github.com/ornek-ekip/siparis-servisi"));

        var worker = CreateRepository(new CreateRepoRequest(
            "bildirim-worker",
            "RabbitMQ e-posta / SMS / webhook kuyruk tüketicisi",
            "#1F7A52",
            "https://github.com/ornek-ekip/bildirim-worker"));

        var panel = CreateRepository(new CreateRepoRequest(
            "admin-panel",
            "Operasyon yönetim ekranı (React)",
            "#7A548E",
            "https://github.com/ornek-ekip/admin-panel"));

        CreateNote(new CreateNoteRequest(
            RepoId: siparis.Id,
            Title: "dbo.usp_GetPendingOrders stored procedure güncelle",
            Description: "Timeout düşürmek için WITH (NOLOCK) ve @MaxRows parametresi eklendi. Canlıya almadan önce Karşılaştır sekmesinden farkı doğrula.",
            Phase: "pre",
            Kind: "sp",
            Status: "pending",
            TargetDb: "MSSQL-Core",
            ScriptContent: """
                CREATE OR ALTER PROCEDURE dbo.usp_GetPendingOrders
                    @MerchantId INT,
                    @MaxRows INT = 200
                AS
                BEGIN
                    SET NOCOUNT ON;

                    SELECT TOP (@MaxRows)
                        o.OrderId,
                        o.OrderNumber,
                        o.TotalAmount,
                        o.Status,
                        o.CreatedAt
                    FROM dbo.Orders o WITH (NOLOCK)
                    WHERE o.MerchantId = @MerchantId
                      AND o.Status IN (N'PENDING', N'CANCELLING')
                    ORDER BY o.CreatedAt ASC;
                END
                GO
                """,
            ScriptLanguage: "sql",
            RollbackContent: """
                CREATE OR ALTER PROCEDURE dbo.usp_GetPendingOrders
                    @MerchantId INT
                AS
                BEGIN
                    SET NOCOUNT ON;

                    SELECT
                        o.OrderId,
                        o.OrderNumber,
                        o.TotalAmount,
                        o.Status,
                        o.CreatedAt
                    FROM dbo.Orders o
                    WHERE o.MerchantId = @MerchantId
                      AND o.Status = N'PENDING'
                    ORDER BY o.CreatedAt DESC;
                END
                GO
                """,
            IsDestructive: false,
            WarningNote: "Mevcut prod SP yedeği Rollback sekmesinde kayıtlı; Karşılaştır sekmesinden kontrol et.",
            TicketUrl: "https://github.com/ornek-ekip/siparis-servisi/pull/291",
            BranchName: "perf/usp-pending-orders",
            SortOrder: 1));

        CreateNote(new CreateNoteRequest(
            RepoId: odeme.Id,
            Title: "payment_transactions tablosuna idempotency_key indeksi ekle",
            Description: "Yeni deploy öncesi unique indeks hazır olmalı. CONCURRENTLY ile canlı trafiği kilitlemeden aç.",
            Phase: "pre",
            Kind: "sql",
            Status: "stage_ok",
            TargetDb: "PG-Billing",
            ScriptContent: """
                CREATE UNIQUE INDEX CONCURRENTLY IF NOT EXISTS ux_payment_tx_idempotency
                ON payment_transactions (merchant_id, idempotency_key)
                WHERE idempotency_key IS NOT NULL;
                """,
            ScriptLanguage: "pgsql",
            RollbackContent: """
                DROP INDEX CONCURRENTLY IF EXISTS ux_payment_tx_idempotency;
                """,
            IsDestructive: false,
            WarningNote: "Transaction bloğu dışında çalıştır (CONCURRENTLY).",
            TicketUrl: "https://github.com/ornek-ekip/odeme-api/pull/418",
            BranchName: "feat/idempotent-pos-retry",
            SortOrder: 2));

        CreateNote(new CreateNoteRequest(
            RepoId: odeme.Id,
            Title: "Production appsettings içine PosTimeoutSeconds ve FallbackBank ekle",
            Description: "Key Vault / Kubernetes secret güncellenmeden pod restart etme.",
            Phase: "during",
            Kind: "config",
            Status: "pending",
            TargetDb: "Uygulama / Config",
            ScriptContent: """
                {
                  "PosGateway": {
                    "TimeoutSeconds": 18,
                    "FallbackBankCode": "GARANTI_V2",
                    "EnableIdempotencyCheck": true
                  }
                }
                """,
            ScriptLanguage: "json",
            RollbackContent: """
                {
                  "PosGateway": {
                    "TimeoutSeconds": 30,
                    "EnableIdempotencyCheck": false
                  }
                }
                """,
            IsDestructive: false,
            WarningNote: "Secret güncellendikten sonra rollout restart yap.",
            TicketUrl: "https://github.com/ornek-ekip/odeme-api/pull/418",
            BranchName: "feat/idempotent-pos-retry",
            SortOrder: 1));

        CreateNote(new CreateNoteRequest(
            RepoId: siparis.Id,
            Title: "Gece02_StokMutabakat SQL Agent Job kurulumu",
            Description: "Her gece 02:15'te stok farklarını temizleyen SQL Server Agent Job tanımı.",
            Phase: "post",
            Kind: "sql_job",
            Status: "pending",
            TargetDb: "MSSQL-Core",
            ScriptContent: """
                USE msdb;
                GO

                EXEC dbo.sp_add_job
                    @job_name = N'Gece02_StokMutabakat',
                    @enabled = 1,
                    @description = N'Her gece 02:15 stok rezervasyon temizliği';

                EXEC dbo.sp_add_jobstep
                    @job_name = N'Gece02_StokMutabakat',
                    @step_name = N'RunReconciliation',
                    @subsystem = N'TSQL',
                    @database_name = N'CoreDb',
                    @command = N'EXEC dbo.usp_CleanupExpiredReservations @MinutesOld = 45;';

                EXEC dbo.sp_add_schedule
                    @schedule_name = N'Daily_0215',
                    @freq_type = 4,
                    @freq_interval = 1,
                    @active_start_time = 021500;

                EXEC dbo.sp_attach_schedule
                    @job_name = N'Gece02_StokMutabakat',
                    @schedule_name = N'Daily_0215';

                EXEC dbo.sp_add_jobserver
                    @job_name = N'Gece02_StokMutabakat';
                GO
                """,
            ScriptLanguage: "sql",
            RollbackContent: """
                USE msdb;
                GO
                EXEC dbo.sp_delete_job @job_name = N'Gece02_StokMutabakat', @delete_unused_schedule = 1;
                GO
                """,
            IsDestructive: false,
            WarningNote: "SQL Server Agent servisinin prod sunucuda aktif olduğunu doğrula.",
            TicketUrl: "https://github.com/ornek-ekip/siparis-servisi/pull/299",
            BranchName: "feat/nightly-stock-job",
            SortOrder: 1));

        CreateNote(new CreateNoteRequest(
            RepoId: worker.Id,
            Title: "Dead-letter kuyruğundaki SMS şablonlarını yeniden işle",
            Description: "Yeni worker ayağa kalktıktan sonra dünkü bozuk şablon yüzünden DLQ'ya düşen mesajları geri bas.",
            Phase: "post",
            Kind: "cli",
            Status: "pending",
            TargetDb: "RabbitMQ-Prod",
            ScriptContent: """
                kubectl -n prod exec deploy/bildirim-worker -- \
                  dotnet BildirimWorker.dll replay-dlq \
                  --queue sms.notifications.dlq \
                  --since 2026-12-09T18:00:00Z \
                  --batch-size 100
                """,
            ScriptLanguage: "bash",
            RollbackContent: """
                # Replay yarıda kesmek için consumer'ı geçici duraklat:
                kubectl -n prod scale deploy/bildirim-worker --replicas=0
                """,
            IsDestructive: true,
            WarningNote: "Tek kez çalıştır (idempotent değil, çift SMS gönderebilir).",
            TicketUrl: "https://github.com/ornek-ekip/bildirim-worker/pull/104",
            BranchName: "fix/sms-template-utf8",
            SortOrder: 2));

        CreateNote(new CreateNoteRequest(
            RepoId: siparis.Id,
            Title: "Redis fiyat-kuralları önbelleğini temizle",
            Description: "Yeni kampanya hesaplama modeli eski cache anahtarlarıyla çakışıyor; geçiş sonrası prefix temizle.",
            Phase: "post",
            Kind: "cli",
            Status: "stage_ok",
            TargetDb: "Redis-Prod",
            ScriptContent: """
                redis-cli -h redis-prod.internal --scan --pattern 'pricing:v2:*' \
                  | xargs -r -n 200 redis-cli -h redis-prod.internal UNLINK
                """,
            ScriptLanguage: "bash",
            RollbackContent: "# Önbellek otomatik yeniden dolar, rollback gerekmez.",
            IsDestructive: false,
            WarningNote: "FLUSHDB asla kullanma, sadece pricing:v2:* sil.",
            TicketUrl: "https://github.com/ornek-ekip/siparis-servisi/pull/295",
            BranchName: "feat/tier-campaign-cache",
            SortOrder: 3));

        CreateNote(new CreateNoteRequest(
            RepoId: panel.Id,
            Title: "Hangfire üzerinde GeceMutabakatJob tekrarlı görevini aç",
            Description: "Yeni mutabakat endpoint'i canlıya çıktıktan sonra operasyon panelinden cron job'ı aktif et ve ilk tetiklemeyi izle.",
            Phase: "post",
            Kind: "manual",
            Status: "pending",
            TargetDb: "Uygulama / Config",
            ScriptContent: """
                1. https://admin.internal/hangfire/recurring adresini aç
                2. 'GeceMutabakatJob' satırını seç -> 'Trigger now' ile kuru kontrol yap
                3. Sonuç 0 hata dönüyorsa cron ifadesini '0 2 * * *' olarak etkin bırak
                """,
            ScriptLanguage: "text",
            RollbackContent: "Hangfire panelinden 'GeceMutabakatJob' görevini Pause/Remove yap.",
            IsDestructive: false,
            WarningNote: "",
            TicketUrl: "https://github.com/ornek-ekip/admin-panel/pull/177",
            BranchName: "feat/nightly-reconciliation-ui",
            SortOrder: 4));

        var archivedNote = CreateNote(new CreateNoteRequest(
            RepoId: odeme.Id,
            Title: "Eski V1 taksit oran tablosunu temizle",
            Description: "Geçen haftaki geçişte yeni oran tablosuna taşındı ve canlıda doğrulandı.",
            Phase: "post",
            Kind: "sql",
            Status: "live_ok",
            TargetDb: "MSSQL-Core",
            ScriptContent: """
                DELETE FROM dbo.InstallmentRatesLegacy
                WHERE ValidUntil < '2026-11-01';
                """,
            ScriptLanguage: "sql",
            RollbackContent: "-- Yedek tablosu: dbo.InstallmentRatesLegacy_Bak_20261201",
            IsDestructive: false,
            WarningNote: "",
            TicketUrl: "https://github.com/ornek-ekip/odeme-api/pull/402",
            BranchName: "chore/cleanup-v1-rates",
            SortOrder: 1));

        // Seed 1 historical Release Run so user can immediately preview Geçiş Geçmişi
        CreateReleaseRun(new CreateReleaseRunRequest(
            Title: "03 Aralık 2026 · Ödeme & V1 Temizlik Geçişi",
            Summary: "Sorunsuz tamamlandı, 12 dk sürdü.",
            Items:
            [
                new ReleaseRunItemSnapshot(
                    NoteId: archivedNote.Id,
                    RepoName: archivedNote.RepoName,
                    RepoColor: archivedNote.RepoColor,
                    Title: archivedNote.Title,
                    Phase: archivedNote.Phase,
                    Kind: archivedNote.Kind,
                    TargetDb: archivedNote.TargetDb,
                    Status: "live_ok",
                    ScriptContent: archivedNote.ScriptContent,
                    ScriptLanguage: archivedNote.ScriptLanguage,
                    RollbackContent: archivedNote.RollbackContent,
                    IsDestructive: false,
                    WarningNote: "",
                    TicketUrl: archivedNote.TicketUrl,
                    BranchName: archivedNote.BranchName)
            ]));

        return new ImportBackupResult(4, 8);
    }

    private static (string? StageAt, string? LiveAt) ResolveStatusTimestamps(
        string status,
        string? existingStageAt,
        string? existingLiveAt,
        string now)
    {
        return status switch
        {
            "pending" => (null, null),
            "stage_ok" => (existingStageAt ?? now, null),
            "live_ok" => (existingStageAt ?? now, existingLiveAt ?? now),
            _ => (existingStageAt, existingLiveAt)
        };
    }

    private static RepositoryDto ReadRepository(SqliteDataReader r) => new(
        Id: r.GetString(0),
        Name: r.GetString(1),
        Description: r.GetString(2),
        Color: r.GetString(3),
        RepoUrl: r.GetString(4),
        CreatedAt: r.GetString(5),
        UpdatedAt: r.GetString(6),
        PendingCount: r.GetInt32(7),
        StageOkCount: r.GetInt32(8),
        LiveOkCount: r.GetInt32(9),
        PreActiveCount: r.GetInt32(10),
        DuringActiveCount: r.GetInt32(11),
        PostActiveCount: r.GetInt32(12),
        DestructiveActiveCount: r.GetInt32(13));

    private static ReleaseNoteDto ReadNote(SqliteDataReader r) => new(
        Id: r.GetString(0),
        RepoId: r.GetString(1),
        RepoName: r.GetString(2),
        RepoColor: r.GetString(3),
        Title: r.GetString(4),
        Description: r.GetString(5),
        Phase: r.GetString(6),
        Kind: r.GetString(7),
        Status: r.GetString(8),
        TargetDb: r.GetString(9),
        ScriptContent: r.GetString(10),
        ScriptLanguage: r.GetString(11),
        RollbackContent: r.GetString(12),
        IsDestructive: r.GetInt32(13) != 0,
        WarningNote: r.GetString(14),
        TicketUrl: r.GetString(15),
        BranchName: r.GetString(16),
        SortOrder: r.GetInt32(17),
        StageCompletedAt: r.IsDBNull(18) ? null : r.GetString(18),
        LiveCompletedAt: r.IsDBNull(19) ? null : r.GetString(19),
        CreatedAt: r.GetString(20),
        UpdatedAt: r.GetString(21));

    private static ReleaseRunDto ReadReleaseRun(SqliteDataReader r)
    {
        var repoNames = JsonSerializer.Deserialize<List<string>>(r.GetString(3), JsonOpts) ?? [];
        var items = JsonSerializer.Deserialize<List<ReleaseRunItemSnapshot>>(r.GetString(4), JsonOpts) ?? [];
        return new ReleaseRunDto(
            Id: r.GetString(0),
            Title: r.GetString(1),
            Summary: r.GetString(2),
            RepoNames: repoNames,
            Items: items,
            TotalCount: r.GetInt32(5),
            CompletedCount: r.GetInt32(6),
            CompletedAt: r.GetString(7));
    }
}
