using System.Diagnostics;
using System.Runtime.InteropServices;

namespace NitroHub.Service;

/// <summary>
/// Lightweight user-session keyboard + Raw Input listener (--sense-hook) that detects Acer NitroSense / PredatorSense
/// hardware key presses (e.g. 0xE0 0x75 / 0x73 / 0x74, VK_LAUNCH_APP1) even when Acer's software is uninstalled,
/// and writes "SENSE_KEY" to stdout.
/// </summary>
internal static unsafe partial class SenseKeyHook
{
    private const int WhKeyboardLl = 13;
    private const int WmKeyDown = 0x0100;
    private const int WmKeyUp = 0x0101;
    private const int WmSysKeyDown = 0x0104;
    private const int WmSysKeyUp = 0x0105;
    private const int WmInput = 0x00FF;
    private const uint LlkhfExtended = 0x01;
    private const uint VkLaunchApp1 = 0xB6;
    private const uint VkCapital = 0x14;
    private const uint VkNumLock = 0x90;
    private const uint VkScroll = 0x91;
    private const uint WmTimer = 0x0113;
    private const uint WmQuit = 0x0012;
    private const nuint TimerFullscreenId = 1;
    private const uint MonitorDefaultToNearest = 0x00000002;
    private const int GwlStyle = -16;
    private const uint WsCaption = 0x00C00000;
    private const uint QunsBusy = 2;
    private const uint QunsRunningD3dFullScreen = 3;
    private const uint QunsPresentationMode = 4;
    private const uint RidevInputSink = 0x00000100;
    private const uint RidInput = 0x10000003;
    private const uint RimTypeKeyboard = 1;
    private const ushort RiKeyBreak = 0x01;
    private const ushort RiKeyE0 = 0x02;

    [StructLayout(LayoutKind.Sequential)]
    private struct KbdLlHookStruct
    {
        public uint VkCode;
        public uint ScanCode;
        public uint Flags;
        public uint Time;
        public nuint DwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RawInputDevice
    {
        public ushort UsUsagePage;
        public ushort UsUsage;
        public uint DwFlags;
        public nint HwndTarget;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RawInputHeader
    {
        public uint DwType;
        public uint DwSize;
        public nint HDevice;
        public nuint WParam;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct RawKeyboard
    {
        public ushort MakeCode;
        public ushort Flags;
        public ushort Reserved;
        public ushort VKey;
        public uint Message;
        public uint ExtraInformation;
    }

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct WndClassW
    {
        public uint Style;
        public nint LpfnWndProc;
        public int CbClsExtra;
        public int CbWndExtra;
        public nint HInstance;
        public nint HIcon;
        public nint HCursor;
        public nint HbrBackground;
        public nint LpszMenuName;
        public nint LpszClassName;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Msg
    {
        public nint Hwnd;
        public uint Message;
        public nuint WParam;
        public nint LParam;
        public uint Time;
        public int PtX;
        public int PtY;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Rect
    {
        public int Left;
        public int Top;
        public int Right;
        public int Bottom;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct MonitorInfo
    {
        public uint CbSize;
        public Rect RcMonitor;
        public Rect RcWork;
        public uint DwFlags;
    }

    private delegate nint LowLevelKeyboardProc(int nCode, nuint wParam, nint lParam);
    private delegate nint WndProcDelegate(nint hwnd, uint msg, nuint wParam, nint lParam);

    [LibraryImport("user32.dll", SetLastError = true)]
    private static partial nint SetWindowsHookExW(int idHook, nint lpfn, nint hMod, uint dwThreadId);

    [LibraryImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool UnhookWindowsHookEx(nint hhk);

    [LibraryImport("user32.dll")]
    private static partial nint CallNextHookEx(nint hhk, int nCode, nuint wParam, nint lParam);

    [LibraryImport("user32.dll")]
    private static partial int GetMessageW(out Msg lpMsg, nint hWnd, uint wMsgFilterMin, uint wMsgFilterMax);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool TranslateMessage(ref Msg lpMsg);

    [LibraryImport("user32.dll")]
    private static partial nint DispatchMessageW(ref Msg lpMsg);

    [LibraryImport("user32.dll")]
    private static partial nint DefWindowProcW(nint hwnd, uint msg, nuint wParam, nint lParam);

    [LibraryImport("user32.dll")]
    private static partial ushort RegisterClassW(ref WndClassW lpWndClass);

    [LibraryImport("user32.dll")]
    private static partial nint CreateWindowExW(uint dwExStyle, nint lpClassName, nint lpWindowName, uint dwStyle,
        int x, int y, int nWidth, int nHeight, nint hWndParent, nint hMenu, nint hInstance, nint lpParam);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool DestroyWindow(nint hwnd);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool RegisterRawInputDevices(RawInputDevice* pRawInputDevices, uint uiNumDevices, uint cbSize);

    [LibraryImport("user32.dll")]
    private static partial uint GetRawInputData(nint hRawInput, uint uiCommand, void* pData, ref uint pcbSize, uint cbSizeHeader);

    [LibraryImport("kernel32.dll")]
    private static partial nint GetModuleHandleW(nint lpModuleName);

    [LibraryImport("user32.dll")]
    private static partial short GetAsyncKeyState(int vKey);

    [LibraryImport("user32.dll")]
    private static partial short GetKeyState(int nVirtKey);

    [LibraryImport("user32.dll")]
    private static partial nint GetForegroundWindow();

    [LibraryImport("user32.dll")]
    private static partial nint GetDesktopWindow();

    [LibraryImport("user32.dll")]
    private static partial nint GetShellWindow();

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool GetWindowRect(nint hwnd, out Rect lpRect);

    [LibraryImport("user32.dll")]
    private static partial int GetWindowLongW(nint hwnd, int nIndex);

    [LibraryImport("user32.dll")]
    private static partial int GetClassNameW(nint hwnd, char* lpClassName, int nMaxCount);

    [LibraryImport("user32.dll")]
    private static partial nint MonitorFromWindow(nint hwnd, uint dwFlags);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool GetMonitorInfoW(nint hMonitor, ref MonitorInfo lpmi);

    [LibraryImport("user32.dll")]
    private static partial nuint SetTimer(nint hWnd, nuint nIDEvent, uint uElapse, nint lpTimerFunc);

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool KillTimer(nint hWnd, nuint uIDEvent);

    [LibraryImport("shell32.dll")]
    private static partial int SHQueryUserNotificationState(out uint pquns);

    private const int VkShift = 0x10;

    private static nint _hook;
    private static nint _hwnd;
    private static long _lastTriggerTick;
    private static long _lastLockTick;
    private static uint _lastLockVk;
    private static bool? _lastFullScreen;
    private static string? _launchAppPath;
    private static LowLevelKeyboardProc? _hookProc;
    private static WndProcDelegate? _wndProc;

    private static bool IsSenseScanCode(uint scanCode) => scanCode is 0x73 or 0x74 or 0x75;

    private static bool IsShiftHeld() => (GetAsyncKeyState(VkShift) & 0x8000) != 0;

    private static bool IsForegroundFullScreen()
    {
        var hwnd = GetForegroundWindow();
        if (hwnd == 0 || hwnd == GetDesktopWindow() || hwnd == GetShellWindow())
            return false;

        var clsBuf = stackalloc char[64];
        var clsLen = GetClassNameW(hwnd, clsBuf, 64);
        if (clsLen > 0)
        {
            var cls = new ReadOnlySpan<char>(clsBuf, clsLen);
            if (cls.Equals("Progman", StringComparison.OrdinalIgnoreCase)
                || cls.Equals("WorkerW", StringComparison.OrdinalIgnoreCase)
                || cls.Equals("Shell_TrayWnd", StringComparison.OrdinalIgnoreCase)
                || cls.Equals("Shell_SecondaryTrayWnd", StringComparison.OrdinalIgnoreCase))
                return false;
        }

        if (SHQueryUserNotificationState(out var state) == 0
            && state is QunsBusy or QunsRunningD3dFullScreen or QunsPresentationMode)
            return true;

        if (!GetWindowRect(hwnd, out var wr))
            return false;

        var monitor = MonitorFromWindow(hwnd, MonitorDefaultToNearest);
        if (monitor == 0)
            return false;

        var mi = new MonitorInfo { CbSize = (uint)sizeof(MonitorInfo) };
        if (!GetMonitorInfoW(monitor, ref mi))
            return false;

        var coversMonitor = wr.Left <= mi.RcMonitor.Left + 2
            && wr.Top <= mi.RcMonitor.Top + 2
            && wr.Right >= mi.RcMonitor.Right - 2
            && wr.Bottom >= mi.RcMonitor.Bottom - 2;
        if (!coversMonitor)
            return false;

        var hasTaskbar = mi.RcWork.Left != mi.RcMonitor.Left
            || mi.RcWork.Top != mi.RcMonitor.Top
            || mi.RcWork.Right != mi.RcMonitor.Right
            || mi.RcWork.Bottom != mi.RcMonitor.Bottom;

        var style = (uint)GetWindowLongW(hwnd, GwlStyle);
        return hasTaskbar || (style & WsCaption) != WsCaption;
    }

    private static bool SyncFullScreenState()
    {
        var fs = IsForegroundFullScreen();
        if (_lastFullScreen != fs)
        {
            _lastFullScreen = fs;
            try
            {
                Console.Out.WriteLine(fs ? "FULLSCREEN 1" : "FULLSCREEN 0");
                Console.Out.Flush();
            }
            catch
            {
            }
        }
        return fs;
    }

    [LibraryImport("user32.dll")]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool PostThreadMessageW(uint idThread, uint msg, nuint wParam, nint lParam);

    [LibraryImport("kernel32.dll")]
    private static partial uint GetCurrentThreadId();

    private static void EmitLockKey(uint vkCode)
    {
        var label = vkCode switch
        {
            VkCapital => "CAPS",
            VkNumLock => "NUM",
            VkScroll => "SCROLL",
            _ => null,
        };
        if (label is null)
            return;

        var now = Environment.TickCount64;
        if (vkCode == _lastLockVk && now - _lastLockTick < 120)
            return;
        _lastLockVk = vkCode;
        _lastLockTick = now;

        var on = (GetKeyState((int)vkCode) & 0x0001) != 0;
        ThreadPool.QueueUserWorkItem(_ =>
        {
            if (SyncFullScreenState())
                return;
            try
            {
                Console.Out.WriteLine($"LOCK_KEY {label} {(on ? 1 : 0)}");
                Console.Out.Flush();
            }
            catch
            {
            }
        });
    }

    private static void EmitSenseKey(bool shiftHeld)
    {
        var now = Environment.TickCount64;
        if (now - _lastTriggerTick < 600)
            return;
        _lastTriggerTick = now;

        ThreadPool.QueueUserWorkItem(_ =>
        {
            if (!shiftHeld && !string.IsNullOrWhiteSpace(_launchAppPath) && File.Exists(_launchAppPath))
            {
                try
                {
                    Process.Start(new ProcessStartInfo(_launchAppPath) { UseShellExecute = true });
                }
                catch
                {
                }
            }

            SyncFullScreenState();

            try
            {
                Console.Out.WriteLine(shiftHeld ? "SENSE_SHIFT_KEY" : "SENSE_KEY");
                Console.Out.Flush();
            }
            catch
            {
            }
        });
    }

    public static void Run(string? launchAppPath = null)
    {
        const string exitEventName = @"Local\NitroHubSenseHookExit";
        if (EventWaitHandle.TryOpenExisting(exitEventName, out var oldExitEvent))
        {
            using (oldExitEvent)
            {
                oldExitEvent.Set();
            }
            Thread.Sleep(80);
        }

        using var exitEvent = new EventWaitHandle(false, EventResetMode.ManualReset, exitEventName);
        var mainThreadId = GetCurrentThreadId();
        var exitWatcher = new Thread(() =>
        {
            exitEvent.WaitOne();
            PostThreadMessageW(mainThreadId, WmQuit, 0, 0);
        })
        { IsBackground = true };
        exitWatcher.Start();

        _launchAppPath = string.IsNullOrWhiteSpace(launchAppPath) ? null : launchAppPath;
        var hMod = GetModuleHandleW(0);

        // 1. Register Raw Input keyboard sink (catches VK=0xFF / MAKE=0x75 FLAGS=0x02 when WH_KEYBOARD_LL ignores it)
        _wndProc = WndProc;
        var wndPtr = Marshal.GetFunctionPointerForDelegate(_wndProc);
        fixed (char* clsName = "NitroSenseRawSink")
        {
            var wc = new WndClassW
            {
                LpfnWndProc = wndPtr,
                HInstance = hMod,
                LpszClassName = (nint)clsName,
            };
            RegisterClassW(ref wc);
            _hwnd = CreateWindowExW(0, (nint)clsName, 0, 0, 0, 0, 0, 0, 0, 0, hMod, 0);
        }
        if (_hwnd != 0)
        {
            var dev = new RawInputDevice
            {
                UsUsagePage = 0x01,
                UsUsage = 0x06,
                DwFlags = RidevInputSink,
                HwndTarget = _hwnd,
            };
            RegisterRawInputDevices(&dev, 1, (uint)sizeof(RawInputDevice));
            SetTimer(_hwnd, TimerFullscreenId, 350, 0);
            SyncFullScreenState();
        }

        // 2. Also keep WH_KEYBOARD_LL for standard VK_LAUNCH_APP1 / mapped OEM keys
        _hookProc = HookCallback;
        var fnPtr = Marshal.GetFunctionPointerForDelegate(_hookProc);
        _hook = SetWindowsHookExW(WhKeyboardLl, fnPtr, hMod, 0);

        if (_hook == 0 && _hwnd == 0)
            return;

        try
        {
            while (GetMessageW(out var msg, 0, 0, 0) > 0)
            {
                TranslateMessage(ref msg);
                DispatchMessageW(ref msg);
            }
        }
        finally
        {
            if (_hook != 0) { UnhookWindowsHookEx(_hook); _hook = 0; }
            if (_hwnd != 0) { KillTimer(_hwnd, TimerFullscreenId); DestroyWindow(_hwnd); _hwnd = 0; }
        }
    }

    private static nint WndProc(nint hwnd, uint msg, nuint wParam, nint lParam)
    {
        if (msg == WmTimer && wParam == TimerFullscreenId)
        {
            SyncFullScreenState();
            return 0;
        }
        if (msg == WmInput)
        {
            uint size = 0;
            uint hdrSize = (uint)sizeof(RawInputHeader);
            GetRawInputData((nint)lParam, RidInput, null, ref size, hdrSize);
            if (size >= hdrSize + (uint)sizeof(RawKeyboard) && size <= 1024)
            {
                var buf = stackalloc byte[(int)size];
                if (GetRawInputData((nint)lParam, RidInput, buf, ref size, hdrSize) == size)
                {
                    var hdr = (RawInputHeader*)buf;
                    if (hdr->DwType == RimTypeKeyboard)
                    {
                        var kbd = (RawKeyboard*)(buf + hdrSize);
                        var isDown = (kbd->Flags & RiKeyBreak) == 0;
                        var isE0 = (kbd->Flags & RiKeyE0) != 0;
                        if (isDown && ((isE0 && IsSenseScanCode(kbd->MakeCode)) || kbd->VKey == VkLaunchApp1))
                            EmitSenseKey(IsShiftHeld());
                    }
                }
            }
        }
        return DefWindowProcW(hwnd, msg, wParam, lParam);
    }

    private static nint HookCallback(int nCode, nuint wParam, nint lParam)
    {
        if (nCode >= 0)
        {
            var info = *(KbdLlHookStruct*)lParam;
            if (wParam == WmKeyDown || wParam == WmSysKeyDown)
            {
                var extended = (info.Flags & LlkhfExtended) != 0;
                if ((extended && IsSenseScanCode(info.ScanCode)) || info.VkCode == VkLaunchApp1)
                {
                    EmitSenseKey(IsShiftHeld());
                    return 1;
                }
            }
            else if (wParam == WmKeyUp || wParam == WmSysKeyUp)
            {
                if (info.VkCode is VkCapital or VkNumLock or VkScroll)
                    EmitLockKey(info.VkCode);
            }
        }
        return CallNextHookEx(_hook, nCode, wParam, lParam);
    }
}
