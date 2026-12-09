using System.Runtime.InteropServices;

namespace NitroHub.Service;

internal static unsafe partial class BluelightHelper
{
    private const uint DisplayDeviceAttachedToDesktop = 0x00000001;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct DisplayDeviceW
    {
        public uint Cb;
        public fixed char DeviceName[32];
        public fixed char DeviceString[128];
        public uint StateFlags;
        public fixed char DeviceID[128];
        public fixed char DeviceKey[128];
    }

    [LibraryImport("user32.dll", StringMarshalling = StringMarshalling.Utf16)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool EnumDisplayDevicesW(string? lpDevice, uint iDevNum, ref DisplayDeviceW lpDisplayDevice, uint dwFlags);

    [LibraryImport("gdi32.dll", StringMarshalling = StringMarshalling.Utf16)]
    private static partial nint CreateDCW(string? lpszDriver, string? lpszDevice, string? lpszOutput, nint lpInitData);

    [LibraryImport("gdi32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool DeleteDC(nint hdc);

    [LibraryImport("user32.dll")]
    private static partial nint GetDC(nint hwnd);

    [LibraryImport("user32.dll")]
    private static partial int ReleaseDC(nint hwnd, nint hdc);

    [LibraryImport("gdi32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool SetDeviceGammaRamp(nint hdc, ushort* lpRamp);

    public static void Run(string[] args)
    {
        int percent = 0;
        var idx = Array.FindIndex(args, a => a.Equals("--bluelight", StringComparison.OrdinalIgnoreCase));
        if (idx >= 0 && idx + 1 < args.Length && int.TryParse(args[idx + 1], out var parsed))
            percent = Math.Clamp(parsed, 0, 80);

        var strength = percent / 100.0;
        var rScale = 1.0;
        var gScale = 1.0 - (strength * 0.28);
        var bScale = 1.0 - (strength * 0.72);

        var ramp = stackalloc ushort[256 * 3];
        for (int i = 0; i < 256; i++)
        {
            var baseVal = i * 256.0;
            ramp[i] = (ushort)Math.Clamp((int)Math.Round(baseVal * rScale), 0, 65535);
            ramp[256 + i] = (ushort)Math.Clamp((int)Math.Round(baseVal * gScale), 0, 65535);
            ramp[512 + i] = (ushort)Math.Clamp((int)Math.Round(baseVal * bScale), 0, 65535);
        }

        bool anyApplied = false;
        var dd = new DisplayDeviceW { Cb = (uint)sizeof(DisplayDeviceW) };
        for (uint devNum = 0; EnumDisplayDevicesW(null, devNum, ref dd, 0); devNum++)
        {
            if ((dd.StateFlags & DisplayDeviceAttachedToDesktop) != 0)
            {
                var devName = new string(dd.DeviceName).TrimEnd('\0');
                if (!string.IsNullOrWhiteSpace(devName))
                {
                    var hdc = CreateDCW("DISPLAY", devName, null, 0);
                    if (hdc != 0)
                    {
                        if (SetDeviceGammaRamp(hdc, ramp))
                            anyApplied = true;
                        DeleteDC(hdc);
                    }
                }
            }
            dd.Cb = (uint)sizeof(DisplayDeviceW);
        }

        if (!anyApplied)
        {
            var hdc = GetDC(0);
            if (hdc != 0)
            {
                anyApplied = SetDeviceGammaRamp(hdc, ramp);
                ReleaseDC(0, hdc);
            }
        }

        Console.Out.WriteLine(anyApplied ? $"OK {percent}" : $"FAIL {percent}");
    }
}
