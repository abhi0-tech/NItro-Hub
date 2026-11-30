using System.Diagnostics;
using System.Runtime.InteropServices;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Win32;

namespace NitroHub.Service;

/// <summary>
/// Keeps a lightweight user-session <c>--sense-hook --launch</c> process running in the active
/// console desktop session whenever NitroSense / PredatorSense key override is enabled, so the
/// key launches Nitro Hub even when Nitro Hub is completely closed.
/// </summary>
internal sealed partial class SenseKeyHost(ILogger<SenseKeyHost> log) : BackgroundService
{
    internal const string RegistryPath = @"SOFTWARE\NitroHub";
    internal const string EnabledValueName = "SenseKeyOverrideEnabled";
    internal const string AppPathValueName = "SenseKeyAppPath";

    private static readonly SemaphoreSlim SyncSignal = new(0, 1);
    private Process? _hookProcess;
    private uint _hookSessionId = uint.MaxValue;

    public static void TriggerSync()
    {
        if (SyncSignal.CurrentCount == 0)
        {
            try { SyncSignal.Release(); } catch { }
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                ReconcileHookProcess();
            }
            catch (Exception ex)
            {
                log.LogDebug(ex, "SenseKeyHost reconcile error");
            }

            try
            {
                await SyncSignal.WaitAsync(TimeSpan.FromSeconds(5), stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
        }
    }

    public override async Task StopAsync(CancellationToken cancellationToken)
    {
        KillHookProcess();
        await base.StopAsync(cancellationToken).ConfigureAwait(false);
    }

    private void ReconcileHookProcess()
    {
        var (enabled, appPath) = ReadConfig();
        if (!enabled || string.IsNullOrWhiteSpace(appPath) || !File.Exists(appPath))
        {
            KillHookProcess();
            return;
        }

        var activeSession = WtsGetActiveConsoleSessionId();
        if (activeSession == uint.MaxValue)
        {
            KillHookProcess();
            return;
        }

        if (_hookProcess is not null)
        {
            try
            {
                if (!_hookProcess.HasExited && _hookSessionId == activeSession)
                    return;
            }
            catch
            {
            }
            KillHookProcess();
        }

        var serviceExe = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(serviceExe) || !File.Exists(serviceExe))
            return;

        var cmdLine = $"\"{serviceExe}\" --sense-hook --launch \"{appPath}\"";
        var pid = LaunchInUserSession(activeSession, cmdLine, Path.GetDirectoryName(serviceExe)!);
        if (pid > 0)
        {
            try
            {
                _hookProcess = Process.GetProcessById(pid);
                _hookSessionId = activeSession;
                log.LogInformation("Started user-session SenseKeyHook (pid={Pid}, session={Session})", pid, activeSession);
            }
            catch
            {
                _hookProcess = null;
                _hookSessionId = uint.MaxValue;
            }
        }
    }

    private void KillHookProcess()
    {
        if (_hookProcess is null) return;
        try
        {
            if (!_hookProcess.HasExited)
                _hookProcess.Kill(entireProcessTree: true);
        }
        catch
        {
        }
        finally
        {
            _hookProcess.Dispose();
            _hookProcess = null;
            _hookSessionId = uint.MaxValue;
        }
    }

    internal static (bool enabled, string? appPath) ReadConfig()
    {
        try
        {
            using var key = Registry.LocalMachine.OpenSubKey(RegistryPath);
            var enabledVal = key?.GetValue(EnabledValueName);
            var appPath = key?.GetValue(AppPathValueName) as string;

            bool enabled = enabledVal is int iv && iv != 0;
            if (!enabled)
            {
                // Fallback to IFEO check if registry flag wasn't written yet
                const string ifeoRoot = @"SOFTWARE\Microsoft\Windows NT\CurrentVersion\Image File Execution Options";
                foreach (var exe in new[] { "NitroSense.exe", "PredatorSense.exe", "AcerSense.exe", "PSLauncher.exe" })
                {
                    using var ifeoKey = Registry.LocalMachine.OpenSubKey($@"{ifeoRoot}\{exe}");
                    var dbg = ifeoKey?.GetValue("Debugger") as string;
                    if (!string.IsNullOrWhiteSpace(dbg) && dbg.Contains("Nitro Hub", StringComparison.OrdinalIgnoreCase))
                    {
                        enabled = true;
                        if (string.IsNullOrWhiteSpace(appPath))
                            appPath = dbg.Trim().Trim('"');
                        break;
                    }
                }
            }

            if (string.IsNullOrWhiteSpace(appPath))
            {
                var candidate = Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "Nitro Hub.exe"));
                if (File.Exists(candidate)) appPath = candidate;
            }

            return (enabled, appPath);
        }
        catch
        {
            return (false, null);
        }
    }

    private static int LaunchInUserSession(uint sessionId, string commandLine, string workingDir)
    {
        nint userToken = 0;
        nint primaryToken = 0;
        nint envBlock = 0;

        try
        {
            if (!WTSQueryUserToken(sessionId, out userToken) || userToken == 0)
                return 0;

            if (!DuplicateTokenEx(userToken, MaximumAllowed, 0, SecurityImpersonation, TokenPrimary, out primaryToken) || primaryToken == 0)
                return 0;

            CreateEnvironmentBlock(out envBlock, primaryToken, false);

            var si = new StartupInfoW
            {
                Cb = Marshal.SizeOf<StartupInfoW>(),
                LpDesktop = "winsta0\\default",
            };

            uint flags = CreateUnicodeEnvironment | CreateNoWindow;
            if (!CreateProcessAsUserW(primaryToken, null, commandLine, 0, 0, false, flags, envBlock, workingDir, ref si, out var pi))
                return 0;

            CloseHandle(pi.HThread);
            CloseHandle(pi.HProcess);
            return pi.DwProcessId;
        }
        catch
        {
            return 0;
        }
        finally
        {
            if (envBlock != 0) DestroyEnvironmentBlock(envBlock);
            if (primaryToken != 0) CloseHandle(primaryToken);
            if (userToken != 0) CloseHandle(userToken);
        }
    }

    private const uint MaximumAllowed = 0x02000000;
    private const int SecurityImpersonation = 2;
    private const int TokenPrimary = 1;
    private const uint CreateUnicodeEnvironment = 0x00000400;
    private const uint CreateNoWindow = 0x08000000;

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    private struct StartupInfoW
    {
        public int Cb;
        public string? LpReserved;
        public string? LpDesktop;
        public string? LpTitle;
        public int DwX, DwY, DwXSize, DwYSize, DwXCountChars, DwYCountChars, DwFillAttribute, DwFlags;
        public short WShowWindow, CbReserved2;
        public nint LpReserved2, HStdInput, HStdOutput, HStdError;
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct ProcessInformation
    {
        public nint HProcess;
        public nint HThread;
        public int DwProcessId;
        public int DwThreadId;
    }

    [LibraryImport("kernel32.dll", EntryPoint = "WTSGetActiveConsoleSessionId")]
    private static partial uint WtsGetActiveConsoleSessionId();

    [LibraryImport("wtsapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool WTSQueryUserToken(uint sessionId, out nint phToken);

    [LibraryImport("advapi32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool DuplicateTokenEx(nint hExistingToken, uint dwDesiredAccess, nint lpTokenAttributes, int impersonationLevel, int tokenType, out nint phNewToken);

    [LibraryImport("userenv.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool CreateEnvironmentBlock(out nint lpEnvironment, nint hToken, [MarshalAs(UnmanagedType.Bool)] bool bInherit);

    [LibraryImport("userenv.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool DestroyEnvironmentBlock(nint lpEnvironment);

    [DllImport("advapi32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern bool CreateProcessAsUserW(
        nint hToken,
        string? lpApplicationName,
        string lpCommandLine,
        nint lpProcessAttributes,
        nint lpThreadAttributes,
        bool bInheritHandles,
        uint dwCreationFlags,
        nint lpEnvironment,
        string lpCurrentDirectory,
        ref StartupInfoW lpStartupInfo,
        out ProcessInformation lpProcessInformation);

    [LibraryImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static partial bool CloseHandle(nint hObject);
}
