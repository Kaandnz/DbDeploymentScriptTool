using System.Diagnostics;
using GecisNotlari.Data;
using GecisNotlari.Models;
using Microsoft.Data.Sqlite;

namespace GecisNotlari.Endpoints;

public static class ApiEndpoints
{
    public static void MapGecisNotlariApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

        api.MapGet("/health", (SqliteDatabase db) => Results.Ok(db.GetHealth()));
        api.MapGet("/meta/target-dbs", (SqliteDatabase db) => Results.Ok(db.GetTargetDatabases()));

        // Repositories
        api.MapGet("/repos", (SqliteDatabase db) => Results.Ok(db.GetRepositories()));

        api.MapGet("/repos/{id}", (string id, SqliteDatabase db) =>
        {
            var repo = db.GetRepositoryById(id);
            return repo is null ? Results.NotFound(new { error = "Repo bulunamadı." }) : Results.Ok(repo);
        });

        api.MapPost("/repos", (CreateRepoRequest req, SqliteDatabase db) =>
        {
            if (string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Repo adı zorunludur." });

            try
            {
                var created = db.CreateRepository(req);
                return Results.Created($"/api/repos/{created.Id}", created);
            }
            catch (SqliteException ex) when (ex.SqliteErrorCode == 19)
            {
                return Results.Conflict(new { error = "Bu isimde bir repo zaten kayıtlı." });
            }
        });

        api.MapPut("/repos/{id}", (string id, UpdateRepoRequest req, SqliteDatabase db) =>
        {
            if (string.IsNullOrWhiteSpace(req.Name))
                return Results.BadRequest(new { error = "Repo adı zorunludur." });

            try
            {
                var updated = db.UpdateRepository(id, req);
                return updated is null ? Results.NotFound(new { error = "Repo bulunamadı." }) : Results.Ok(updated);
            }
            catch (SqliteException ex) when (ex.SqliteErrorCode == 19)
            {
                return Results.Conflict(new { error = "Bu isimde başka bir repo zaten kayıtlı." });
            }
        });

        api.MapDelete("/repos/{id}", (string id, SqliteDatabase db) =>
        {
            var deleted = db.DeleteRepository(id);
            return deleted ? Results.NoContent() : Results.NotFound(new { error = "Repo bulunamadı." });
        });

        // Release Notes
        api.MapGet("/notes", (
            string? repoId,
            string? status,
            string? phase,
            string? kind,
            string? q,
            SqliteDatabase db) =>
        {
            var notes = db.GetNotes(repoId, status, phase, kind, q);
            return Results.Ok(notes);
        });

        api.MapGet("/notes/{id}", (string id, SqliteDatabase db) =>
        {
            var note = db.GetNoteById(id);
            return note is null ? Results.NotFound(new { error = "Geçiş notu bulunamadı." }) : Results.Ok(note);
        });

        api.MapPost("/notes", (CreateNoteRequest req, SqliteDatabase db) =>
        {
            if (string.IsNullOrWhiteSpace(req.RepoId))
                return Results.BadRequest(new { error = "Repo seçimi zorunludur." });
            if (string.IsNullOrWhiteSpace(req.Title))
                return Results.BadRequest(new { error = "Başlık zorunludur." });
            if (db.GetRepositoryById(req.RepoId.Trim()) is null)
                return Results.BadRequest(new { error = "Seçilen repo bulunamadı." });

            var created = db.CreateNote(req);
            return Results.Created($"/api/notes/{created.Id}", created);
        });

        api.MapPut("/notes/{id}", (string id, UpdateNoteRequest req, SqliteDatabase db) =>
        {
            if (string.IsNullOrWhiteSpace(req.RepoId))
                return Results.BadRequest(new { error = "Repo seçimi zorunludur." });
            if (string.IsNullOrWhiteSpace(req.Title))
                return Results.BadRequest(new { error = "Başlık zorunludur." });

            var updated = db.UpdateNote(id, req);
            return updated is null ? Results.NotFound(new { error = "Geçiş notu bulunamadı." }) : Results.Ok(updated);
        });

        api.MapPatch("/notes/reorder", (ReorderNotesRequest req, SqliteDatabase db) =>
        {
            if (req.OrderedIds is null || req.OrderedIds.Count == 0)
                return Results.BadRequest(new { error = "Sıralanacak not bulunamadı." });

            db.ReorderNotes(req.Phase, req.OrderedIds);
            return Results.Ok(new { reordered = req.OrderedIds.Count });
        });

        api.MapPatch("/notes/{id}/status", (string id, UpdateStatusRequest req, SqliteDatabase db) =>
        {
            if (string.IsNullOrWhiteSpace(req.Status) || !DomainValues.Statuses.Contains(req.Status.Trim().ToLowerInvariant()))
                return Results.BadRequest(new { error = "Geçersiz durum değeri." });

            var updated = db.UpdateNoteStatus(id, req.Status);
            return updated is null ? Results.NotFound(new { error = "Geçiş notu bulunamadı." }) : Results.Ok(updated);
        });

        api.MapPost("/notes/{id}/duplicate", (string id, SqliteDatabase db) =>
        {
            var copy = db.DuplicateNote(id);
            return copy is null ? Results.NotFound(new { error = "Geçiş notu bulunamadı." }) : Results.Created($"/api/notes/{copy.Id}", copy);
        });

        api.MapDelete("/notes/{id}", (string id, SqliteDatabase db) =>
        {
            var deleted = db.DeleteNote(id);
            return deleted ? Results.NoContent() : Results.NotFound(new { error = "Geçiş notu bulunamadı." });
        });

        // Multi-repo Release Checklist Mode
        api.MapPost("/release/checklist", (ReleaseChecklistRequest req, SqliteDatabase db) =>
        {
            var items = db.GetReleaseChecklist(req.RepoIds, req.IncludeStageOk);
            return Results.Ok(items);
        });

        // Historical Release Runs (Geçmiş Geçiş Raporları)
        api.MapGet("/release-runs", (SqliteDatabase db) => Results.Ok(db.GetReleaseRuns()));

        api.MapPost("/release-runs", (CreateReleaseRunRequest req, SqliteDatabase db) =>
        {
            if (req.Items is null || req.Items.Count == 0)
                return Results.BadRequest(new { error = "Raporlanacak en az bir geçiş adımı gerekli." });

            var created = db.CreateReleaseRun(req);
            return Results.Created($"/api/release-runs/{created.Id}", created);
        });

        api.MapDelete("/release-runs/{id}", (string id, SqliteDatabase db) =>
        {
            var deleted = db.DeleteReleaseRun(id);
            return deleted ? Results.NoContent() : Results.NotFound(new { error = "Geçiş raporu bulunamadı." });
        });

        // Backup Export / Import
        api.MapGet("/backup/export", (SqliteDatabase db) => Results.Ok(db.ExportBackup()));

        api.MapPost("/backup/import", (ImportBackupRequest req, SqliteDatabase db) =>
        {
            if (req.Payload is null)
                return Results.BadRequest(new { error = "Geçersiz yedek dosyası." });

            var result = db.ImportBackup(req);
            return Results.Ok(result);
        });

        // Explicit demo data seeding
        api.MapPost("/demo/seed", (SqliteDatabase db) =>
        {
            var result = db.SeedDemoData();
            return Results.Ok(result);
        });

        // Safely open http/https ticket & PR links in system default browser
        api.MapPost("/system/open-external", (OpenExternalRequest req) =>
        {
            if (string.IsNullOrWhiteSpace(req.Url)
                || !Uri.TryCreate(req.Url.Trim(), UriKind.Absolute, out var uri)
                || (uri.Scheme != Uri.UriSchemeHttp && uri.Scheme != Uri.UriSchemeHttps))
            {
                return Results.BadRequest(new { error = "Yalnızca http ve https bağlantıları açılabilir." });
            }

            try
            {
                Process.Start(new ProcessStartInfo
                {
                    FileName = uri.ToString(),
                    UseShellExecute = true
                });
                return Results.Ok(new { opened = true });
            }
            catch (Exception ex)
            {
                return Results.Problem($"Bağlantı açılamadı: {ex.Message}");
            }
        });
    }
}
