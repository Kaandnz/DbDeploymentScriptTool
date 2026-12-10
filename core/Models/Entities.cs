namespace GecisNotlari.Models;

public static class DomainValues
{
    public static readonly HashSet<string> Phases = ["pre", "during", "post"];
    public static readonly HashSet<string> Kinds = ["sql", "sp", "sql_job", "cli", "config", "manual"];
    public static readonly HashSet<string> Statuses = ["pending", "stage_ok", "live_ok"];
    public static readonly HashSet<string> Languages = ["sql", "pgsql", "bash", "powershell", "json", "yaml", "text"];

    public static string NormalizePhase(string? value) =>
        value is not null && Phases.Contains(value.Trim().ToLowerInvariant())
            ? value.Trim().ToLowerInvariant()
            : "post";

    public static string NormalizeKind(string? value) =>
        value is not null && Kinds.Contains(value.Trim().ToLowerInvariant())
            ? value.Trim().ToLowerInvariant()
            : "sql";

    public static string NormalizeStatus(string? value) =>
        value is not null && Statuses.Contains(value.Trim().ToLowerInvariant())
            ? value.Trim().ToLowerInvariant()
            : "pending";

    public static string NormalizeLanguage(string? value, string kind)
    {
        if (value is not null && Languages.Contains(value.Trim().ToLowerInvariant()))
            return value.Trim().ToLowerInvariant();

        return kind switch
        {
            "sql" or "sp" or "sql_job" => "sql",
            "cli" => "bash",
            "config" => "json",
            _ => "text"
        };
    }

    public static string NormalizeTargetDb(string? value) =>
        string.IsNullOrWhiteSpace(value) ? "MSSQL" : value.Trim();
}

public sealed record RepositoryDto(
    string Id,
    string Name,
    string Description,
    string Color,
    string RepoUrl,
    string CreatedAt,
    string UpdatedAt,
    int PendingCount,
    int StageOkCount,
    int LiveOkCount,
    int PreActiveCount,
    int DuringActiveCount,
    int PostActiveCount,
    int DestructiveActiveCount
);

public sealed record CreateRepoRequest(
    string Name,
    string? Description,
    string? Color,
    string? RepoUrl
);

public sealed record UpdateRepoRequest(
    string Name,
    string? Description,
    string? Color,
    string? RepoUrl
);

public sealed record ReleaseNoteDto(
    string Id,
    string RepoId,
    string RepoName,
    string RepoColor,
    string Title,
    string Description,
    string Phase,
    string Kind,
    string Status,
    string TargetDb,
    string ScriptContent,
    string ScriptLanguage,
    string RollbackContent,
    bool IsDestructive,
    string WarningNote,
    string TicketUrl,
    string BranchName,
    int SortOrder,
    string? StageCompletedAt,
    string? LiveCompletedAt,
    string CreatedAt,
    string UpdatedAt
);

public sealed record CreateNoteRequest(
    string RepoId,
    string Title,
    string? Description,
    string? Phase,
    string? Kind,
    string? Status,
    string? TargetDb,
    string? ScriptContent,
    string? ScriptLanguage,
    string? RollbackContent,
    bool IsDestructive,
    string? WarningNote,
    string? TicketUrl,
    string? BranchName,
    int? SortOrder
);

public sealed record UpdateNoteRequest(
    string RepoId,
    string Title,
    string? Description,
    string? Phase,
    string? Kind,
    string? Status,
    string? TargetDb,
    string? ScriptContent,
    string? ScriptLanguage,
    string? RollbackContent,
    bool IsDestructive,
    string? WarningNote,
    string? TicketUrl,
    string? BranchName,
    int? SortOrder
);

public sealed record UpdateStatusRequest(string Status);

public sealed record ReorderNotesRequest(
    string Phase,
    List<string> OrderedIds
);

public sealed record ReleaseChecklistRequest(
    List<string>? RepoIds,
    bool IncludeStageOk = true
);

public sealed record ReleaseRunItemSnapshot(
    string NoteId,
    string RepoName,
    string RepoColor,
    string Title,
    string Phase,
    string Kind,
    string TargetDb,
    string Status,
    string ScriptContent,
    string ScriptLanguage,
    string RollbackContent,
    bool IsDestructive,
    string WarningNote,
    string TicketUrl,
    string BranchName
);

public sealed record ReleaseRunDto(
    string Id,
    string Title,
    string Summary,
    List<string> RepoNames,
    List<ReleaseRunItemSnapshot> Items,
    int TotalCount,
    int CompletedCount,
    string CompletedAt
);

public sealed record CreateReleaseRunRequest(
    string? Title,
    string? Summary,
    List<ReleaseRunItemSnapshot> Items
);

public sealed record BackupRepoItem(
    string Id,
    string Name,
    string Description,
    string Color,
    string RepoUrl,
    string CreatedAt,
    string UpdatedAt
);

public sealed record BackupNoteItem(
    string Id,
    string RepoId,
    string Title,
    string Description,
    string Phase,
    string Kind,
    string Status,
    string? TargetDb,
    string ScriptContent,
    string ScriptLanguage,
    string RollbackContent,
    bool IsDestructive,
    string WarningNote,
    string TicketUrl,
    string BranchName,
    int SortOrder,
    string? StageCompletedAt,
    string? LiveCompletedAt,
    string CreatedAt,
    string UpdatedAt
);

public sealed record BackupPayload(
    int Version,
    string ExportedAt,
    List<BackupRepoItem> Repositories,
    List<BackupNoteItem> Notes,
    List<ReleaseRunDto>? ReleaseRuns = null
);

public sealed record ImportBackupRequest(
    string? Mode,
    BackupPayload Payload
);

public sealed record ImportBackupResult(
    int ImportedRepos,
    int ImportedNotes
);

public sealed record OpenExternalRequest(string Url);

public sealed record HealthResponse(
    string Status,
    string DbPath,
    int RepoCount,
    int ActiveNoteCount,
    int LiveNoteCount,
    int ReleaseRunCount
);
