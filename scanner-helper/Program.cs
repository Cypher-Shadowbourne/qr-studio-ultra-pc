using System.Text.Json;
using NAPS2.Scan;
using NAPS2.Images;
using NAPS2.Images.Gdi;

namespace ScannerHelper;

class Program
{
    static async Task Main(string[] args)
    {
        if (args.Length == 0)
        {
            PrintUsage();
            return;
        }

        string command = args[0].ToLower();

        try
        {
            switch (command)
            {
                case "list":
                    await ListDevices();
                    break;
                case "scan":
                    await Scan(args);
                    break;
                default:
                    PrintError("Unknown command", $"The command '{command}' is not recognized.");
                    break;
            }
        }
        catch (Exception ex)
        {
            PrintError("Unexpected error", ex.Message + "\n" + ex.StackTrace);
        }
    }

    static void PrintUsage()
    {
        Console.WriteLine("Scanner Helper for QR Studio Ultra");
        Console.WriteLine("Usage:");
        Console.WriteLine("  scanner-helper list");
        Console.WriteLine("  scanner-helper scan --device <id> --driver <twain|wia> --output <path> [--source <Flatbed|Feeder>] [--resolution <dpi>] [--color <Color|Grayscale|BlackAndWhite>]");
    }

    static async Task ListDevices()
    {
        using var scanningContext = new ScanningContext(new GdiImageContext());
        // For TWAIN support on Windows
        scanningContext.SetUpWin32Worker();
        
        var controller = new ScanController(scanningContext);
        var devices = await controller.GetDeviceList();

        var result = new
        {
            ok = true,
            devices = devices.Select(d => new
            {
                id = d.Id,
                name = d.Name,
                driver = d.Driver.ToString().ToLower()
            }).ToList()
        };

        Console.WriteLine(JsonSerializer.Serialize(result));
    }

    static async Task Scan(string[] args)
    {
        string? deviceId = null;
        string? driverStr = null;
        string? outputPath = null;
        string sourceStr = "Flatbed";
        int resolution = 200;
        string colorModeStr = "Color";

        for (int i = 1; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--device": deviceId = args[++i]; break;
                case "--driver": driverStr = args[++i]; break;
                case "--output": outputPath = args[++i]; break;
                case "--source": sourceStr = args[++i]; break;
                case "--resolution": int.TryParse(args[++i], out resolution); break;
                case "--color": colorModeStr = args[++i]; break;
            }
        }

        if (string.IsNullOrEmpty(deviceId) || string.IsNullOrEmpty(outputPath))
        {
            PrintError("Missing arguments", "--device and --output are required.");
            return;
        }

        using var scanningContext = new ScanningContext(new GdiImageContext());
        scanningContext.SetUpWin32Worker();
        var controller = new ScanController(scanningContext);
        var devices = await controller.GetDeviceList();

        var device = devices.FirstOrDefault(d => d.Id == deviceId);
        if (device == null)
        {
            PrintError("Device not found", $"Could not find scanner with ID: {deviceId}");
            return;
        }

        var options = new ScanOptions
        {
            Device = device,
            Dpi = resolution,
            PaperSource = sourceStr.ToLower() == "feeder" ? PaperSource.Feeder : PaperSource.Flatbed,
            BitDepth = colorModeStr.ToLower() switch
            {
                "grayscale" => BitDepth.Grayscale8,
                "blackandwhite" => BitDepth.BlackAndWhite1,
                _ => BitDepth.Color24
            }
        };

        try
        {
            string? savedPath = null;
            await foreach (var image in controller.Scan(options))
            {
                image.Save(outputPath);
                savedPath = outputPath;
                break; // Only scan the first page for QR detection
            }

            if (savedPath != null)
            {
                Console.WriteLine(JsonSerializer.Serialize(new { ok = true, imagePath = savedPath }));
            }
            else
            {
                PrintError("Scan failed", "No image was produced by the scanner.");
            }
        }
        catch (Exception ex)
        {
            PrintError("Scan error", ex.Message);
        }
    }

    static void PrintError(string error, string details)
    {
        Console.WriteLine(JsonSerializer.Serialize(new { ok = false, error, details }));
    }
}
