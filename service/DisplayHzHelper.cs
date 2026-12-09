using System.Runtime.InteropServices;
using System.Text.Json;

namespace NitroHub.Service;

/// <summary>
/// User-session display refresh rate helper (--display-hz get | --display-hz set <hz>).
/// Targets the internal laptop panel via QueryDisplayConfig when available (falling back to primary display),
/// avoiding PowerShell/Add-Type overhead and race conditions.
/// </summary>
internal static class DisplayHzHelper
{
    private const int EnumCurrentSettings = -1;
    private const int CdsUpdateRegistry = 0x01;
    private const int DmBitsPerPel = 0x00040000;
    private const int DmPelsWidth = 0x00080000;
    private const int DmPelsHeight = 0x00100000;
    private const int DmDisplayFrequency = 0x00400000;

    private const uint QdcOnlyActivePaths = 0x00000002;
    private const int DisplayConfigDeviceInfoGetSourceName = 1;
    private const uint TechInternal = 0x80000000;
    private const uint TechDisplayPortEmbedded = 11;
    private const uint TechLvds = 6;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DEVMODEW
    {
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
        public string dmDeviceName;
        public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
        public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
        public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
        public string dmFormName;
        public short dmLogPixels;
        public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
        public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct LUID
    {
        public uint LowPart;
        public int HighPart;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_RATIONAL
    {
        public uint Numerator;
        public uint Denominator;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_PATH_SOURCE_INFO
    {
        public LUID adapterId;
        public uint id;
        public uint modeInfoIdx;
        public uint statusFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_PATH_TARGET_INFO
    {
        public LUID adapterId;
        public uint id;
        public uint modeInfoIdx;
        public uint outputTechnology;
        public uint rotation;
        public uint scaling;
        public DISPLAYCONFIG_RATIONAL refreshRate;
        public uint scanLineOrdering;
        [MarshalAs(UnmanagedType.Bool)]
        public bool targetAvailable;
        public uint statusFlags;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_PATH_INFO
    {
        public DISPLAYCONFIG_PATH_SOURCE_INFO sourceInfo;
        public DISPLAYCONFIG_PATH_TARGET_INFO targetInfo;
        public uint flags;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_MODE_INFO_PAD
    {
        public uint infoType;
        public uint id;
        public LUID adapterId;
        [MarshalAs(UnmanagedType.ByValArray, SizeConst = 12)]
        public uint[] payload;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct DISPLAYCONFIG_DEVICE_INFO_HEADER
    {
        public int type;
        public int size;
        public LUID adapterId;
        public uint id;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DISPLAYCONFIG_SOURCE_DEVICE_NAME
    {
        public DISPLAYCONFIG_DEVICE_INFO_HEADER header;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)]
        public string viewGdiDeviceName;
    }

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern bool EnumDisplaySettingsW(string? lpszDeviceName, int iModeNum, ref DEVMODEW lpDevMode);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int ChangeDisplaySettingsExW(string? lpszDeviceName, ref DEVMODEW lpDevMode, nint hwnd, int dwFlags, nint lParam);

    [DllImport("user32.dll")]
    private static extern int GetDisplayConfigBufferSizes(uint flags, out uint numPathArrayElements, out uint numModeInfoArrayElements);

    [DllImport("user32.dll")]
    private static extern int QueryDisplayConfig(uint flags, ref uint numPathArrayElements, [Out] DISPLAYCONFIG_PATH_INFO[] pathArray,
        ref uint numModeInfoArrayElements, [Out] DISPLAYCONFIG_MODE_INFO_PAD[] modeInfoArray, nint currentTopologyId);

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern int DisplayConfigGetDeviceInfo(ref DISPLAYCONFIG_SOURCE_DEVICE_NAME requestPacket);

    private static string? FindInternalDisplayDeviceName()
    {
        try
        {
            if (GetDisplayConfigBufferSizes(QdcOnlyActivePaths, out var pathCount, out var modeCount) != 0 || pathCount == 0)
                return null;

            var paths = new DISPLAYCONFIG_PATH_INFO[pathCount];
            var modes = new DISPLAYCONFIG_MODE_INFO_PAD[modeCount];
            if (QueryDisplayConfig(QdcOnlyActivePaths, ref pathCount, paths, ref modeCount, modes, 0) != 0)
                return null;

            for (int i = 0; i < pathCount; i++)
            {
                uint tech = paths[i].targetInfo.outputTechnology;
                bool isInternal = tech == TechInternal || tech == TechDisplayPortEmbedded || tech == TechLvds;
                if (!isInternal) continue;

                var srcName = new DISPLAYCONFIG_SOURCE_DEVICE_NAME
                {
                    header = new DISPLAYCONFIG_DEVICE_INFO_HEADER
                    {
                        type = DisplayConfigDeviceInfoGetSourceName,
                        size = Marshal.SizeOf<DISPLAYCONFIG_SOURCE_DEVICE_NAME>(),
                        adapterId = paths[i].sourceInfo.adapterId,
                        id = paths[i].sourceInfo.id,
                    },
                    viewGdiDeviceName = string.Empty,
                };
                if (DisplayConfigGetDeviceInfo(ref srcName) == 0 && !string.IsNullOrWhiteSpace(srcName.viewGdiDeviceName))
                    return srcName.viewGdiDeviceName;
            }
        }
        catch
        {
        }
        return null;
    }

    private static DEVMODEW GetCurrentMode(string? deviceName)
    {
        var dm = new DEVMODEW { dmSize = (short)Marshal.SizeOf<DEVMODEW>() };
        EnumDisplaySettingsW(deviceName, EnumCurrentSettings, ref dm);
        return dm;
    }

    private static int[] GetSupportedHz(string? deviceName, DEVMODEW cur)
    {
        var set = new SortedSet<int>();
        var dm = new DEVMODEW { dmSize = (short)Marshal.SizeOf<DEVMODEW>() };
        for (int i = 0; EnumDisplaySettingsW(deviceName, i, ref dm); i++)
        {
            if (dm.dmPelsWidth == cur.dmPelsWidth &&
                dm.dmPelsHeight == cur.dmPelsHeight &&
                dm.dmBitsPerPel == cur.dmBitsPerPel &&
                dm.dmDisplayFrequency >= 30)
            {
                set.Add(dm.dmDisplayFrequency);
            }
        }
        return [.. set];
    }

    public static int Run(string[] args)
    {
        var idx = Array.FindIndex(args, a => a.Equals("--display-hz", StringComparison.OrdinalIgnoreCase));
        var cmd = idx >= 0 && idx + 1 < args.Length ? args[idx + 1].ToLowerInvariant() : "get";
        var deviceName = FindInternalDisplayDeviceName();

        if (cmd == "set" && idx + 2 < args.Length && int.TryParse(args[idx + 2], out var targetHz))
        {
            var cur = GetCurrentMode(deviceName);
            if (cur.dmDisplayFrequency == targetHz)
            {
                Console.Out.WriteLine(JsonSerializer.Serialize(new { ok = true, rc = 0, skipped = true, currentHz = cur.dmDisplayFrequency, device = deviceName }));
                return 0;
            }

            cur.dmFields = DmDisplayFrequency | DmPelsWidth | DmPelsHeight | DmBitsPerPel;
            cur.dmDisplayFrequency = targetHz;
            int rc = ChangeDisplaySettingsExW(deviceName, ref cur, 0, CdsUpdateRegistry, 0);
            Console.Out.WriteLine(JsonSerializer.Serialize(new { ok = rc == 0, rc, currentHz = targetHz, device = deviceName }));
            return 0;
        }

        var current = GetCurrentMode(deviceName);
        var supported = GetSupportedHz(deviceName, current);
        Console.Out.WriteLine(JsonSerializer.Serialize(new
        {
            currentHz = current.dmDisplayFrequency > 0 ? (int?)current.dmDisplayFrequency : null,
            supportedHz = supported,
            device = deviceName,
        }));
        return 0;
    }
}
