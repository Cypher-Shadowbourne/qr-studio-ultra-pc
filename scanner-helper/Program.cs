using System.Text.Json;
using System.Text.Json.Serialization;
using NAPS2.Scan;
using NAPS2.Images;
using NAPS2.Images.Gdi;

namespace ScannerHelper;

class Program
{
    const string WiaPngFormat = "{B96B3CAF-0728-11D3-9D7B-0000F81EF32E}";

    [STAThread]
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
        var wiaDevices = ListWiaDevices();
        var naps2Devices = await ListNaps2Devices();
        if (wiaDevices.Count > 0)
        {
            naps2Devices = naps2Devices
                .Where(device => !device.Driver.Equals("wia", StringComparison.OrdinalIgnoreCase))
                .ToList();
        }
        var devices = MergeDevices(wiaDevices, naps2Devices);

        var result = new
        {
            ok = true,
            devices
        };

        Console.WriteLine(JsonSerializer.Serialize(result));
    }

    static async Task<List<ScannerDeviceInfo>> ListNaps2Devices()
    {
        try
        {
            using var scanningContext = new ScanningContext(new GdiImageContext());
            // For TWAIN support on Windows
            scanningContext.SetUpWin32Worker();

            var controller = new ScanController(scanningContext);
            var devices = await controller.GetDeviceList();

            return devices.Select(d => new ScannerDeviceInfo(
                Id: d.ID,
                Name: d.Name,
                Driver: d.Driver.ToString().ToLower()
            )).ToList();
        }
        catch
        {
            return [];
        }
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

        var normalizedDriver = driverStr?.Trim().ToLowerInvariant();
        if (normalizedDriver == "wia" || deviceId.StartsWith("wia:", StringComparison.OrdinalIgnoreCase))
        {
            ScanWithWia(deviceId, outputPath, sourceStr, resolution, colorModeStr);
            return;
        }

        using var scanningContext = new ScanningContext(new GdiImageContext());
        scanningContext.SetUpWin32Worker();
        var controller = new ScanController(scanningContext);
        var devices = await controller.GetDeviceList();

        var device = devices.FirstOrDefault(d => d.ID == deviceId);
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
                "grayscale" => BitDepth.Grayscale,
                "blackandwhite" => BitDepth.BlackAndWhite,
                _ => BitDepth.Color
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

    static List<ScannerDeviceInfo> ListWiaDevices()
    {
        var devices = new List<ScannerDeviceInfo>();

        try
        {
            var managerType = Type.GetTypeFromProgID("WIA.DeviceManager");
            if (managerType == null) return devices;

            dynamic manager = Activator.CreateInstance(managerType)!;
            foreach (dynamic deviceInfo in manager.DeviceInfos)
            {
                if ((int)deviceInfo.Type != 1) continue; // ScannerDeviceType

                var deviceId = (string)deviceInfo.DeviceID;
                var name = GetWiaProperty(deviceInfo.Properties, "Name")
                    ?? GetWiaProperty(deviceInfo.Properties, "Description")
                    ?? deviceId;
                var manufacturer = GetWiaProperty(deviceInfo.Properties, "Manufacturer");
                var label = string.IsNullOrWhiteSpace(manufacturer)
                    ? name
                    : $"{name} - {manufacturer}";

                devices.Add(new ScannerDeviceInfo(
                    Id: $"wia:{deviceId}",
                    Name: label,
                    Driver: "wia"
                ));
            }
        }
        catch
        {
            // WIA is optional; TWAIN/NAPS2 remains available if COM probing fails.
        }

        return devices;
    }

    static string? GetWiaProperty(dynamic properties, string name)
    {
        foreach (dynamic property in properties)
        {
            if (string.Equals((string)property.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                return Convert.ToString(property.Value);
            }
        }

        return null;
    }

    static List<ScannerDeviceInfo> MergeDevices(
        List<ScannerDeviceInfo> primary,
        List<ScannerDeviceInfo> fallback
    )
    {
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var merged = new List<ScannerDeviceInfo>();

        foreach (var device in primary.Concat(fallback))
        {
            var key = $"{device.Driver}:{device.Name}";
            if (seen.Add(key))
            {
                merged.Add(device);
            }
        }

        return merged;
    }

    static void ScanWithWia(
        string deviceId,
        string outputPath,
        string source,
        int resolution,
        string colorMode
    )
    {
        try
        {
            var rawDeviceId = deviceId.StartsWith("wia:", StringComparison.OrdinalIgnoreCase)
                ? deviceId[4..]
                : deviceId;
            var managerType = Type.GetTypeFromProgID("WIA.DeviceManager")
                ?? throw new InvalidOperationException("Windows WIA is not available.");

            dynamic manager = Activator.CreateInstance(managerType)!;
            dynamic? matchedDeviceInfo = null;
            foreach (dynamic deviceInfo in manager.DeviceInfos)
            {
                if ((int)deviceInfo.Type == 1 && (string)deviceInfo.DeviceID == rawDeviceId)
                {
                    matchedDeviceInfo = deviceInfo;
                    break;
                }
            }

            if (matchedDeviceInfo == null)
            {
                PrintError("Device not found", $"Could not find WIA scanner with ID: {rawDeviceId}");
                return;
            }

            dynamic device = matchedDeviceInfo.Connect();
            dynamic item = device.Items[1];
            ConfigureWiaItem(item, source, resolution, colorMode);

            if (File.Exists(outputPath))
            {
                File.Delete(outputPath);
            }

            dynamic image = item.Transfer(WiaPngFormat);
            image.SaveFile(outputPath);
            Console.WriteLine(JsonSerializer.Serialize(new { ok = true, imagePath = outputPath }));
        }
        catch (Exception ex)
        {
            PrintError("WIA scan error", ex.Message);
        }
    }

    static void ConfigureWiaItem(dynamic item, string source, int resolution, string colorMode)
    {
        SetWiaProperty(item.Properties, "6147", resolution); // Horizontal Resolution
        SetWiaProperty(item.Properties, "6148", resolution); // Vertical Resolution
        SetWiaProperty(item.Properties, "6146", colorMode.ToLowerInvariant() switch
        {
            "grayscale" => 2,
            "blackandwhite" => 4,
            _ => 1
        });

        if (source.Equals("Feeder", StringComparison.OrdinalIgnoreCase))
        {
            SetWiaProperty(item.Properties, "3088", 1); // Document Handling Select: feeder
        }
    }

    static void SetWiaProperty(dynamic properties, string propertyId, object value)
    {
        try
        {
            dynamic property = properties[propertyId];
            property.Value = value;
        }
        catch
        {
            // Some scanner drivers expose only a subset of WIA properties.
        }
    }

    static void PrintError(string error, string details)
    {
        Console.WriteLine(JsonSerializer.Serialize(new { ok = false, error, details }));
    }
}

record ScannerDeviceInfo(
    [property: JsonPropertyName("id")] string Id,
    [property: JsonPropertyName("name")] string Name,
    [property: JsonPropertyName("driver")] string Driver
);
