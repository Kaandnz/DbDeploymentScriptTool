using System.Reflection;
using System.Text.Json;
using GecisNotlari.Data;
using GecisNotlari.Endpoints;
using GecisNotlari.Platform;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.Extensions.FileProviders;
using Photino.NET;

namespace GecisNotlari;

public static class Program
{
    private static readonly FileExtensionContentTypeProvider ContentTypes = new();

    [STAThread]
    public static void Main(string[] args)
    {
        var apiOnly = args.Contains("--api-only")
            || string.Equals(Environment.GetEnvironmentVariable("GECIS_API_ONLY"), "1", StringComparison.Ordinal);
        var portArg = GetArgValue(args, "--port");
        var devUiUrl = GetArgValue(args, "--dev-ui");
        var dbPathArg = GetArgValue(args, "--db");

        var port = int.TryParse(portArg, out var parsedPort) ? parsedPort : (apiOnly ? 5178 : 0);

        var contentRoot = AppContext.BaseDirectory;
        var wwwrootPath = ResolveWwwroot(contentRoot);

        var builder = WebApplication.CreateBuilder(new WebApplicationOptions
        {
            Args = args,
            ContentRootPath = contentRoot,
            WebRootPath = wwwrootPath
        });

        builder.Logging.ClearProviders();
        if (apiOnly)
        {
            builder.Logging.AddSimpleConsole(o =>
            {
                o.SingleLine = true;
                o.TimestampFormat = "HH:mm:ss ";
            });
        }

        builder.WebHost.UseUrls($"http://127.0.0.1:{port}");

        builder.Services.ConfigureHttpJsonOptions(options =>
        {
            options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase;
            options.SerializerOptions.WriteIndented = false;
        });

        var database = new SqliteDatabase(dbPathArg);
        builder.Services.AddSingleton(database);

        var app = builder.Build();

        app.MapGecisNotlariApi();

        // Prefer disk wwwroot (dev/hot rebuilds), fall back to embedded resources for true single-file Windows .exe / macOS .app
        if (Directory.Exists(wwwrootPath) && File.Exists(Path.Combine(wwwrootPath, "index.html")))
        {
            var fileProvider = new PhysicalFileProvider(wwwrootPath);
            app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = fileProvider });
            app.UseStaticFiles(new StaticFileOptions { FileProvider = fileProvider });
            app.MapFallback(async context =>
            {
                if (context.Request.Path.StartsWithSegments("/api"))
                {
                    context.Response.StatusCode = StatusCodes.Status404NotFound;
                    return;
                }
                context.Response.ContentType = "text/html; charset=utf-8";
                await context.Response.SendFileAsync(Path.Combine(wwwrootPath, "index.html"));
            });
        }
        else
        {
            MapEmbeddedWwwroot(app);
        }

        if (apiOnly)
        {
            app.StartAsync().GetAwaiter().GetResult();
            var url = app.Urls.FirstOrDefault() ?? $"http://127.0.0.1:{port}";
            Console.WriteLine($"GecisNotlari API listening on {url} (DB: {database.DbPath})");
            app.WaitForShutdown();
            return;
        }

        // Start embedded Kestrel in background, run Photino native desktop window on main thread
        app.StartAsync().GetAwaiter().GetResult();
        var serverUrl = app.Urls.First();
        var uiUrl = !string.IsNullOrWhiteSpace(devUiUrl) ? devUiUrl : serverUrl;

        try
        {
            var window = new PhotinoWindow()
                .SetTitle("Geçiş Notları")
                .SetUseOsDefaultSize(false)
                .SetSize(1340, 860)
                .SetMinSize(960, 620)
                .Center()
                .SetResizable(true)
#if DEBUG
                .SetDevToolsEnabled(true)
#else
                .SetDevToolsEnabled(false)
#endif
                .RegisterWindowCreatedHandler((_, _) => MacMenuFix.InstallEditMenu())
                .Load(uiUrl);

            MacMenuFix.InstallEditMenu();
            window.WaitForClose();
        }
        finally
        {
            app.StopAsync().GetAwaiter().GetResult();
            app.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
    }

    private static void MapEmbeddedWwwroot(WebApplication app)
    {
        var assembly = Assembly.GetExecutingAssembly();
        var resourceMap = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var name in assembly.GetManifestResourceNames())
        {
            var normalized = name.Replace('\\', '/');
            resourceMap[normalized] = name;
        }

        app.MapFallback(async context =>
        {
            if (context.Request.Path.StartsWithSegments("/api"))
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }

            var reqPath = (context.Request.Path.Value ?? "/").TrimStart('/');
            if (string.IsNullOrEmpty(reqPath)) reqPath = "index.html";

            var key = $"wwwroot/{reqPath}";
            if (!resourceMap.TryGetValue(key, out var actualResource))
            {
                key = "wwwroot/index.html";
                reqPath = "index.html";
                if (!resourceMap.TryGetValue(key, out actualResource))
                {
                    context.Response.StatusCode = StatusCodes.Status404NotFound;
                    return;
                }
            }

            if (!ContentTypes.TryGetContentType(reqPath, out var mime))
            {
                mime = reqPath.EndsWith(".woff2", StringComparison.OrdinalIgnoreCase)
                    ? "font/woff2"
                    : "application/octet-stream";
            }

            context.Response.ContentType = mime;
            await using var stream = assembly.GetManifestResourceStream(actualResource)!;
            await stream.CopyToAsync(context.Response.Body);
        });
    }

    private static string ResolveWwwroot(string baseDir)
    {
        var besideExe = Path.Combine(baseDir, "wwwroot");
        if (Directory.Exists(besideExe))
            return besideExe;

        var inProject = Path.GetFullPath(Path.Combine(baseDir, "..", "..", "..", "wwwroot"));
        if (Directory.Exists(inProject))
            return inProject;

        return besideExe;
    }

    private static string? GetArgValue(string[] args, string flag)
    {
        for (var i = 0; i < args.Length - 1; i++)
        {
            if (string.Equals(args[i], flag, StringComparison.OrdinalIgnoreCase))
                return args[i + 1];
        }
        return null;
    }
}
