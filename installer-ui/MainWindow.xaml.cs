using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

namespace NitroHubSetup;

public partial class MainWindow : Window
{
    private const int SmoothWaitMs = 4500;
    private bool _isInstalling;
    private string _installedExePath = string.Empty;
    private string _selectedTheme = "default";

    public MainWindow()
    {
        InitializeComponent();
        InstallPathBox.Text = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            "Nitro Hub");
        ApplyInstallerTheme("default");
        StartLogoBreathing();

        var args = Environment.GetCommandLineArgs();
        var snapIdx = Array.IndexOf(args, "--snapshot");
        if (snapIdx >= 0 && snapIdx + 1 < args.Length)
        {
            var outDir = args[snapIdx + 1];
            Loaded += async (_, _) =>
            {
                await Task.Delay(120);
                CaptureAllSteps(outDir);
                Application.Current.Shutdown();
            };
        }
    }

    private void CaptureAllSteps(string outDir)
    {
        Directory.CreateDirectory(outDir);

        // Step 1: Setup options (Default)
        ApplyInstallerTheme("default");
        ShowOnlyPage(SetupPage);
        SaveWindowPng(Path.Combine(outDir, "installer-step1-setup.png"));

        // Step 2a: Theme selector (Default selected)
        ShowOnlyPage(ThemePage);
        SaveWindowPng(Path.Combine(outDir, "installer-step2-theme-default.png"));

        // Step 2b: Theme selector (Cyberpunk selected -> whole UI switches to Cyberpunk)
        ApplyInstallerTheme("cyberpunk");
        ShowOnlyPage(ThemePage);
        SaveWindowPng(Path.Combine(outDir, "installer-step2-theme-cyberpunk.png"));

        // Step 3: Installing progress (Cyberpunk terminal)
        ShowOnlyPage(ProgressPage);
        SetProgress(62, "Installing NitroHubService...", "Registering background Windows service...");
        SaveWindowPng(Path.Combine(outDir, "installer-step3-progress-cyber.png"));

        // Step 4: Complete (Cyberpunk)
        ShowOnlyPage(FinishPage);
        SaveWindowPng(Path.Combine(outDir, "installer-step4-finish-cyber.png"));

        // Step 4: Complete (Default)
        ApplyInstallerTheme("default");
        ShowOnlyPage(FinishPage);
        SaveWindowPng(Path.Combine(outDir, "installer-step4-finish.png"));
    }

    private void StartLogoBreathing()
    {
        var ease = new SineEase { EasingMode = EasingMode.EaseInOut };
        var duration = TimeSpan.FromSeconds(1.15);
        var scaleAnim = new DoubleAnimation(1.0, 1.07, duration)
        {
            AutoReverse = true,
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = ease,
        };
        var glowOpacityAnim = new DoubleAnimation(0.20, 0.95, duration)
        {
            AutoReverse = true,
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = ease,
        };
        var edgeBlurAnim = new DoubleAnimation(10, 34, duration)
        {
            AutoReverse = true,
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = ease,
        };
        var edgeOpacityAnim = new DoubleAnimation(0.35, 1.0, duration)
        {
            AutoReverse = true,
            RepeatBehavior = RepeatBehavior.Forever,
            EasingFunction = ease,
        };
        HeroLogoScale.BeginAnimation(ScaleTransform.ScaleXProperty, scaleAnim);
        HeroLogoScale.BeginAnimation(ScaleTransform.ScaleYProperty, scaleAnim);
        HeroGlowEllipse.BeginAnimation(OpacityProperty, glowOpacityAnim);
        HeroLogoGlowEffect.BeginAnimation(System.Windows.Media.Effects.DropShadowEffect.BlurRadiusProperty, edgeBlurAnim);
        HeroLogoGlowEffect.BeginAnimation(System.Windows.Media.Effects.DropShadowEffect.OpacityProperty, edgeOpacityAnim);
    }

    private void ShowOnlyPage(UIElement target, bool reverse = false)
    {
        SetupPage.Visibility = target == SetupPage ? Visibility.Visible : Visibility.Collapsed;
        ThemePage.Visibility = target == ThemePage ? Visibility.Visible : Visibility.Collapsed;
        ProgressPage.Visibility = target == ProgressPage ? Visibility.Visible : Visibility.Collapsed;
        FinishPage.Visibility = target == FinishPage ? Visibility.Visible : Visibility.Collapsed;

        var ease = new CubicEase { EasingMode = EasingMode.EaseOut };
        target.Opacity = 0;
        target.BeginAnimation(OpacityProperty, new DoubleAnimation(0, 1, TimeSpan.FromMilliseconds(260))
        {
            EasingFunction = ease,
        });
        if (target.RenderTransform is TranslateTransform tt)
        {
            tt.BeginAnimation(TranslateTransform.XProperty, new DoubleAnimation(reverse ? -36 : 36, 0, TimeSpan.FromMilliseconds(260))
            {
                EasingFunction = ease,
            });
        }
    }

    private void SaveWindowPng(string filePath)
    {
        UpdateLayout();
        var w = (int)Math.Ceiling(ActualWidth);
        var h = (int)Math.Ceiling(ActualHeight);
        if (w <= 0 || h <= 0) return;

        var dv = new DrawingVisual();
        using (var dc = dv.RenderOpen())
        {
            dc.DrawRectangle(new SolidColorBrush(Color.FromRgb(10, 14, 22)), null, new Rect(0, 0, w, h));
            dc.DrawRectangle(new VisualBrush(this), null, new Rect(0, 0, w, h));
        }
        var rtb = new RenderTargetBitmap(w, h, 96, 96, PixelFormats.Pbgra32);
        rtb.Render(dv);
        var enc = new PngBitmapEncoder();
        enc.Frames.Add(BitmapFrame.Create(rtb));
        using var fs = File.Create(filePath);
        enc.Save(fs);
    }

    private void ApplyInstallerTheme(string theme)
    {
        _selectedTheme = theme == "cyberpunk" ? "cyberpunk" : "default";
        var isCyber = _selectedTheme == "cyberpunk";

        var accent = (Color)ColorConverter.ConvertFromString(isCyber ? "#FCEE09" : "#00E5FF");
        var secondary = (Color)ColorConverter.ConvertFromString(isCyber ? "#FF003C" : "#0284C7");
        var rootBg = (Color)ColorConverter.ConvertFromString(isCyber ? "#040406" : "#030508");
        var cardBg = (Color)ColorConverter.ConvertFromString(isCyber ? "#EA07070A" : "#CC070B12");
        var barBg = (Color)ColorConverter.ConvertFromString(isCyber ? "#F2050508" : "#CC05080F");
        var borderCol = (Color)ColorConverter.ConvertFromString(isCyber ? "#55FCEE09" : "#1AFFFFFF");

        var accentBrush = new SolidColorBrush(accent);
        var secondaryBrush = new SolidColorBrush(secondary);
        var borderBrush = new SolidColorBrush(borderCol);
        var font = new FontFamily(isCyber ? "Consolas" : "Segoe UI");

        var outerRadius = isCyber ? 3.0 : 18.0;
        RootBorder.Background = new SolidColorBrush(rootBg);
        RootBorder.CornerRadius = new CornerRadius(outerRadius);
        RootBorder.BorderBrush = new SolidColorBrush((Color)ColorConverter.ConvertFromString(isCyber ? "#66FCEE09" : "#26FFFFFF"));
        RootGrid.Clip = new RectangleGeometry(new Rect(0, 0, Width, Height), outerRadius, outerRadius);

        TitleBarBorder.Background = new SolidColorBrush(barBg);
        TitleBarBorder.BorderBrush = borderBrush;
        TitleBarBorder.CornerRadius = new CornerRadius(outerRadius, outerRadius, 0, 0);
        HeroCard.Background = new SolidColorBrush(cardBg);
        HeroCard.BorderBrush = borderBrush;
        HeroCard.CornerRadius = new CornerRadius(isCyber ? 3 : 16);
        RightPanel.Background = new SolidColorBrush(cardBg);
        RightPanel.BorderBrush = borderBrush;
        RightPanel.CornerRadius = new CornerRadius(isCyber ? 3 : 16);

        GlowStop1.Color = Color.FromArgb(0x28, accent.R, accent.G, accent.B);
        GlowStop2.Color = Color.FromArgb(0x0D, secondary.R, secondary.G, secondary.B);
        HeroGlowStop.Color = Color.FromArgb(0x88, accent.R, accent.G, accent.B);
        HeroGlowMidStop.Color = Color.FromArgb(0x33, accent.R, accent.G, accent.B);
        HeroLogoGlowEffect.Color = accent;
        GridPen.Brush = accentBrush;

        HeaderHubText.Foreground = accentBrush;
        HeroHubText.Foreground = accentBrush;
        HeaderBadge.Background = new SolidColorBrush(Color.FromArgb(0x1E, accent.R, accent.G, accent.B));
        HeaderBadge.BorderBrush = new SolidColorBrush(Color.FromArgb(0x77, accent.R, accent.G, accent.B));
        HeaderBadge.CornerRadius = new CornerRadius(isCyber ? 2 : 5);
        HeaderBadgeText.Foreground = accentBrush;
        HeaderBadgeText.FontFamily = font;

        HeroSubText.Text = isCyber ? "// PERFORMANCE_CONTROL" : "PERFORMANCE CONTROL";
        HeroSubText.Foreground = isCyber ? secondaryBrush : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#94A3B8"));
        HeroSubText.FontFamily = font;

        VersionPill.CornerRadius = new CornerRadius(isCyber ? 2 : 8);
        VersionPill.BorderBrush = borderBrush;
        VersionText.FontFamily = font;

        PercentText.Foreground = accentBrush;
        ProgStop1.Color = secondary;
        ProgStop2.Color = accent;
        ProgressTrack.CornerRadius = new CornerRadius(isCyber ? 1 : 6);
        ProgressFill.CornerRadius = new CornerRadius(isCyber ? 1 : 5);

        CardDefault.BorderBrush = isCyber ? new SolidColorBrush((Color)ColorConverter.ConvertFromString("#22FFFFFF")) : accentBrush;
        CardCyber.BorderBrush = isCyber ? accentBrush : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#33FCEE09"));

        FontFamily = font;
        Application.Current.Resources["BtnRadius"] = new CornerRadius(isCyber ? 2 : 10);
        Application.Current.Resources["WinBtnRadius"] = new CornerRadius(isCyber ? 2 : 7);

        // Terminal & finish styling
        CyberTerminalBox.Visibility = isCyber ? Visibility.Visible : Visibility.Collapsed;
        InstallingTitleText.Text = isCyber ? "// INSTALLING_NITRO_HUB" : "Installing Nitro Hub";
        InstallingTitleText.Foreground = isCyber ? accentBrush : Brushes.White;
        ProgressFooterText.Text = isCyber ? "// AWAITING_COMPLETION..." : "Please wait while setup finishes...";
        ProgressFooterText.Foreground = isCyber ? secondaryBrush : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#64748B"));

        FinishBadge.CornerRadius = new CornerRadius(isCyber ? 2 : 9);
        FinishBadge.Background = new SolidColorBrush(isCyber
            ? Color.FromArgb(0x1E, accent.R, accent.G, accent.B)
            : (Color)ColorConverter.ConvertFromString("#1A10B981"));
        FinishBadge.BorderBrush = new SolidColorBrush(isCyber
            ? accent
            : (Color)ColorConverter.ConvertFromString("#6610B981"));
        FinishIcon.Foreground = isCyber ? accentBrush : new SolidColorBrush((Color)ColorConverter.ConvertFromString("#34D399"));
        FinishTitle.Text = isCyber ? "// NITRO_HUB_INSTALLED" : "Nitro Hub is installed";
        FinishTitle.Foreground = isCyber ? accentBrush : Brushes.White;
        FinishSubtitle.Text = isCyber
            ? "NitroHubService online. Hardware & HUD hooks initialized."
            : "NitroHubService is running and ready for hardware control.";

        // Style primary buttons dynamically to match active theme
        foreach (var btn in new[] { NextThemeBtn, InstallBtn, LaunchBtn })
        {
            btn.BorderBrush = accentBrush;
            btn.Background = new SolidColorBrush(Color.FromArgb(0x1E, accent.R, accent.G, accent.B));
            btn.Foreground = isCyber ? accentBrush : Brushes.White;
        }
    }

    private void TitleBar_MouseLeftButtonDown(object sender, MouseButtonEventArgs e)
    {
        if (e.ButtonState == MouseButtonState.Pressed)
            DragMove();
    }

    private void Minimize_Click(object sender, RoutedEventArgs e) => WindowState = WindowState.Minimized;

    private void Close_Click(object sender, RoutedEventArgs e)
    {
        if (_isInstalling) return;
        Close();
    }

    private void Browse_Click(object sender, RoutedEventArgs e)
    {
        var dlg = new OpenFolderDialog
        {
            Title = "Select Nitro Hub Installation Folder",
            InitialDirectory = Directory.Exists(InstallPathBox.Text)
                ? InstallPathBox.Text
                : Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
        };
        if (dlg.ShowDialog(this) == true && !string.IsNullOrWhiteSpace(dlg.FolderName))
        {
            var chosen = dlg.FolderName.TrimEnd('\\');
            InstallPathBox.Text = chosen.EndsWith("Nitro Hub", StringComparison.OrdinalIgnoreCase)
                ? chosen
                : Path.Combine(chosen, "Nitro Hub");
        }
    }

    private void ToThemeStep_Click(object sender, RoutedEventArgs e) => ShowOnlyPage(ThemePage);
    private void BackToSetup_Click(object sender, RoutedEventArgs e) => ShowOnlyPage(SetupPage, reverse: true);
    private void SelectDefaultTheme_Click(object sender, MouseButtonEventArgs e) => ApplyInstallerTheme("default");
    private void SelectCyberTheme_Click(object sender, MouseButtonEventArgs e) => ApplyInstallerTheme("cyberpunk");

    private async void Install_Click(object sender, RoutedEventArgs e)
    {
        var targetDir = InstallPathBox.Text.Trim();
        if (string.IsNullOrWhiteSpace(targetDir))
            return;

        _isInstalling = true;
        CloseTitleBtn.IsEnabled = false;
        ShowOnlyPage(ProgressPage);

        var createDesktopShortcut = DesktopShortcutCheck.IsChecked == true;

        string? tempPayloadPath = null;
        var extractedTemp = false;

        try
        {
            SetProgress(8, "Locating installation package...", "Preparing silent installer...");

            var (payloadPath, isTemp) = ResolvePayloadInstaller();
            tempPayloadPath = payloadPath;
            extractedTemp = isTemp;

            if (string.IsNullOrWhiteSpace(payloadPath) || !File.Exists(payloadPath))
                throw new FileNotFoundException("Installer payload not found. Place the NSIS installer next to NitroHubSetup.exe or embed payload.exe.");

            var sw = Stopwatch.StartNew();

            var installTask = Task.Run(() =>
            {
                var psi = new ProcessStartInfo
                {
                    FileName = payloadPath,
                    Arguments = $"/S /D={targetDir}",
                    UseShellExecute = true,
                    WindowStyle = ProcessWindowStyle.Hidden,
                };
                using var proc = Process.Start(psi) ?? throw new InvalidOperationException("Failed to start installer process.");
                proc.WaitForExit();
                return proc.ExitCode;
            });

            while (!installTask.IsCompleted || sw.ElapsedMilliseconds < SmoothWaitMs)
            {
                var elapsed = sw.ElapsedMilliseconds;
                var timeRatio = Math.Min(1.0, (double)elapsed / SmoothWaitMs);
                var maxBeforeDone = installTask.IsCompleted ? 96.0 : 88.0;
                var pct = (int)Math.Min(maxBeforeDone, 12 + timeRatio * (maxBeforeDone - 12));

                if (pct < 35)
                    SetProgress(pct, "Extracting Nitro Hub files...", "Copying application & hardware modules...");
                else if (pct < 70)
                    SetProgress(pct, "Installing NitroHubService...", "Registering background Windows service...");
                else
                    SetProgress(pct, "Finalizing configuration...", "Creating Start Menu & desktop shortcuts...");

                await Task.Delay(80);
            }

            var exitCode = await installTask;
            if (exitCode != 0)
                throw new InvalidOperationException($"Installer exited with code {exitCode}.");

            if (!createDesktopShortcut)
            {
                var lnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory), "Nitro Hub.lnk");
                var userLnk = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory), "Nitro Hub.lnk");
                try { if (File.Exists(lnk)) File.Delete(lnk); } catch { }
                try { if (File.Exists(userLnk)) File.Delete(userLnk); } catch { }
            }

            SetProgress(100, "Installation complete!", "Ready to launch Nitro Hub.");
            await Task.Delay(250);

            _installedExePath = Path.Combine(targetDir, "Nitro Hub.exe");
            ShowOnlyPage(FinishPage);
            LaunchBtn.Visibility = File.Exists(_installedExePath) ? Visibility.Visible : Visibility.Collapsed;
        }
        catch (Exception ex)
        {
            ShowOnlyPage(FinishPage);
            FinishIcon.Text = "!";
            FinishIcon.Foreground = Brushes.OrangeRed;
            FinishTitle.Text = "Installation failed";
            FinishSubtitle.Text = ex.Message;
            LaunchBtn.Visibility = Visibility.Collapsed;
        }
        finally
        {
            _isInstalling = false;
            CloseTitleBtn.IsEnabled = true;
            if (extractedTemp && !string.IsNullOrWhiteSpace(tempPayloadPath))
            {
                try { if (File.Exists(tempPayloadPath)) File.Delete(tempPayloadPath); } catch { }
            }
        }
    }

    private void SetProgress(int percent, string status, string detail)
    {
        PercentText.Text = $"{percent}%";
        StatusText.Text = _selectedTheme == "cyberpunk" ? $"// {status.ToUpperInvariant()}" : status;
        StepDetailText.Text = detail;
        var targetWidth = Math.Max(0, 396.0 * percent / 100.0);
        if (percent == 0)
        {
            ProgressFill.BeginAnimation(WidthProperty, null);
            ProgressFill.Width = 0;
        }
        else
        {
            ProgressFill.BeginAnimation(WidthProperty, new DoubleAnimation(targetWidth, TimeSpan.FromMilliseconds(220))
            {
                EasingFunction = new CubicEase { EasingMode = EasingMode.EaseOut },
            });
        }

        if (_selectedTheme == "cyberpunk")
        {
            var lines = new List<string> { "> INIT: unpacking NitroHub_x64 payload [OK]" };
            if (percent >= 20) lines.Add("> DEPLOY: writing application binaries -> Program Files");
            if (percent >= 45) lines.Add("> SVC: registering NitroHubService (LocalSystem) [OK]");
            if (percent >= 60) lines.Add("> HOOK: binding SenseKey + APGeEvent listeners...");
            if (percent >= 85) lines.Add("> CFG: applying cyberpunk_hud profile & shortcuts [OK]");
            if (percent >= 100) lines.Add("> DONE: system_ready=true");
            CyberTerminalText.Text = string.Join(Environment.NewLine, lines);
        }
    }

    private static (string? Path, bool IsTemp) ResolvePayloadInstaller()
    {
        var asm = Assembly.GetExecutingAssembly();
        using var stream = asm.GetManifestResourceStream("NitroHubPayload.exe");
        if (stream is not null)
        {
            var tempFile = Path.Combine(Path.GetTempPath(), $"NitroHubPayload_{Guid.NewGuid():N}.exe");
            using var fs = File.Create(tempFile);
            stream.CopyTo(fs);
            return (tempFile, true);
        }

        var localDir = AppContext.BaseDirectory;
        var candidate = Directory.GetFiles(localDir, "Nitro Hub*x64.exe")
            .FirstOrDefault(f => !f.EndsWith("Setup.exe", StringComparison.OrdinalIgnoreCase));
        return (candidate, false);
    }

    private void LaunchInstalledApp()
    {
        if (string.IsNullOrWhiteSpace(_installedExePath) || !File.Exists(_installedExePath))
            return;
        try
        {
            Process.Start(new ProcessStartInfo(_installedExePath) { UseShellExecute = true });
        }
        catch { }
    }

    private void Launch_Click(object sender, RoutedEventArgs e)
    {
        LaunchInstalledApp();
        Close();
    }
}
