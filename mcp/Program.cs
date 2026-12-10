using System.Text;
using GecisNotlari.Data;

namespace GecisNotlari.Mcp;

public static class Program
{
    public static async Task<int> Main(string[] args)
    {
        // Crucial for MCP stdio on Windows and macOS: UTF-8 without BOM
        Console.InputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);
        Console.OutputEncoding = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false);

        string? dbPathArg = null;
        for (var i = 0; i < args.Length - 1; i++)
        {
            if (string.Equals(args[i], "--db", StringComparison.OrdinalIgnoreCase))
            {
                dbPathArg = args[i + 1];
                break;
            }
        }

        var db = new SqliteDatabase(dbPathArg);
        var server = new McpServer(db);
        await server.RunAsync(Console.In, Console.Out);
        return 0;
    }
}
