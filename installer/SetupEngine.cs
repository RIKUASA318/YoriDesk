// Single-layer Windows installation and uninstallation engine for YoriDesk (Yori 远程).
// Replaces WiX Burn + MSI with direct extraction, service management, firewall rules,
// shortcuts, Uninstall registration, and seamless legacy MSI/Burn migration.
using Microsoft.Win32;
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Threading;

internal static class SetupEngine {
    internal const string StateKey = @"SOFTWARE\YoriDesk\InstallState\YoriDesk";
    internal const string UninstallKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\YoriDesk";
    internal const string UserKey = @"Software\YoriDesk";
    internal const string ServiceName = "YoriDesk";
    const string FirewallRuleName = "YoriDesk Service";
    const string StartupLinkName = "YoriDesk Tray.lnk";

    const string LegacyStateKey = @"SOFTWARE\ReachRemote\InstallState\ReachRemote";
    const string LegacyUninstallKey = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\ReachRemote";
    const string LegacyServiceName = "ReachRemote";
    const string LegacyFirewallRuleName = "ReachRemote Service";
    const string LegacyStartupLinkName = "ReachRemote Tray.lnk";

    [DllImport("kernel32.dll")]
    static extern ushort GetUserDefaultUILanguage();

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool MoveFileEx(string lpExistingFileName, string lpNewFileName, int dwFlags);
    const int MOVEFILE_DELAY_UNTIL_REBOOT = 0x4;

    internal static bool HasEmbeddedApp() {
        return Assembly.GetExecutingAssembly().GetManifestResourceInfo("app.zip") != null;
    }

    internal static bool IsAdministrator() {
        try {
            using (var identity = WindowsIdentity.GetCurrent()) {
                return new WindowsPrincipal(identity).IsInRole(WindowsBuiltInRole.Administrator);
            }
        } catch {
            return false;
        }
    }

    internal static string DetectInitialLanguage() {
        string stored = ReadInstalledValue("SetupLanguage") ?? ReadLegacyValue("SetupLanguage");
        if (stored == "zh-cn" || stored == "ja" || stored == "en") return stored;
        int primary = GetUserDefaultUILanguage() & 0x3ff;
        if (primary == 4) return "zh-cn";
        if (primary == 17) return "ja";
        return "en";
    }

    static string ReadKeyValue(string subKey, string name) {
        try {
            using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
            using (var key = machine.OpenSubKey(subKey)) {
                return key == null ? null : key.GetValue(name) as string;
            }
        } catch {
            return null;
        }
    }

    internal static string ReadInstalledValue(string name) {
        return ReadKeyValue(StateKey, name);
    }

    static string ReadLegacyValue(string name) {
        return ReadKeyValue(LegacyStateKey, name);
    }

    internal static bool ReadInstalledFlag(string name, bool fallback) {
        string val = ReadInstalledValue(name) ?? ReadLegacyValue(name);
        if (val == "0") return false;
        if (val == "1") return true;
        return fallback;
    }

    internal static string DefaultInstallDir() {
        string fallback = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "YoriDesk");
        string existing = ReadInstalledValue("InstallLocation");
        if (string.IsNullOrEmpty(existing)) return fallback;
        existing = existing.Trim().TrimEnd('\\');
        if (!File.Exists(Path.Combine(existing, "YoriDesk.exe"))) return fallback;
        return existing;
    }

    internal static void WritePendingLanguage(string lang) {
        try {
            using (var key = Registry.CurrentUser.CreateSubKey(UserKey)) {
                if (key != null) key.SetValue("PendingLanguage", lang, RegistryValueKind.String);
            }
        } catch {
            // Non-fatal: app falls back to system locale if user key is unavailable.
        }
    }

    internal static int RunElevatedSelf(string arguments) {
        try {
            string self = Assembly.GetExecutingAssembly().Location;
            var info = new ProcessStartInfo(self, arguments) {
                UseShellExecute = true,
                Verb = "runas"
            };
            using (var proc = Process.Start(info)) {
                proc.WaitForExit();
                return proc.ExitCode;
            }
        } catch (System.ComponentModel.Win32Exception ex) {
            if (ex.NativeErrorCode == 1223) return 1223;
            throw;
        }
    }

    internal static bool IsRunningInsideDir(string dir) {
        if (string.IsNullOrEmpty(dir)) return false;
        try {
            string self = Path.GetFullPath(Assembly.GetExecutingAssembly().Location);
            string normDir = Path.GetFullPath(dir.Trim().TrimEnd('\\')) + "\\";
            return self.StartsWith(normDir, StringComparison.OrdinalIgnoreCase);
        } catch {
            return false;
        }
    }

    internal static int RelaunchUninstallerFromTemp(string installDir, bool quiet, string logPath) {
        string tempDir = Path.Combine(Path.GetTempPath(), "YoriUninstall-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(tempDir);
        string tempExe = Path.Combine(tempDir, "YoriUninstall.exe");
        File.Copy(Assembly.GetExecutingAssembly().Location, tempExe, true);

        string args = quiet ? "--apply-uninstall" : "--uninstall-ui";
        if (!string.IsNullOrEmpty(installDir)) {
            args += " --dir " + Quote(installDir);
        }
        if (!string.IsNullOrEmpty(logPath)) {
            args += " --log " + Quote(logPath);
        }
        args += " --cleanup-temp " + Quote(tempDir);

        var info = new ProcessStartInfo(tempExe, args) {
            WorkingDirectory = tempDir,
            UseShellExecute = quiet && !IsAdministrator(),
            CreateNoWindow = quiet
        };
        if (quiet && !IsAdministrator()) {
            info.Verb = "runas";
        }
        try {
            var proc = Process.Start(info);
            if (quiet) {
                using (proc) {
                    proc.WaitForExit();
                    return proc.ExitCode;
                }
            }
            return 0;
        } catch (System.ComponentModel.Win32Exception ex) {
            if (ex.NativeErrorCode == 1223) return 1223;
            throw;
        }
    }

    internal static void ScheduleSelfTempCleanup(string tempDir) {
        if (string.IsNullOrEmpty(tempDir)) return;
        try {
            var info = new ProcessStartInfo("cmd.exe",
                "/c ping 127.0.0.1 -n 3 >nul & rmdir /s /q " + Quote(tempDir)) {
                UseShellExecute = false,
                CreateNoWindow = true,
                WindowStyle = ProcessWindowStyle.Hidden
            };
            Process.Start(info);
        } catch {
            // Best-effort cleanup of temp uninstaller copy.
        }
    }

    internal static string Quote(string value) {
        if (value == null) return "\"\"";
        return "\"" + value.TrimEnd('\\') + "\"";
    }

    static void Log(string logPath, string message) {
        if (string.IsNullOrEmpty(logPath)) return;
        try {
            File.AppendAllText(logPath,
                DateTime.UtcNow.ToString("yyyy-MM-ddTHH:mm:ssZ ") + message + Environment.NewLine);
        } catch {
            // Ignore logging I/O issues.
        }
    }

    static int RunTool(string fileName, string arguments, int timeoutMs) {
        try {
            var info = new ProcessStartInfo(fileName, arguments) {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            using (var proc = Process.Start(info)) {
                if (!proc.WaitForExit(timeoutMs)) {
                    try { proc.Kill(); } catch { }
                    return -1;
                }
                return proc.ExitCode;
            }
        } catch {
            return -1;
        }
    }

    static string RunToolCapture(string fileName, string arguments, int timeoutMs) {
        try {
            var info = new ProcessStartInfo(fileName, arguments) {
                UseShellExecute = false,
                CreateNoWindow = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true
            };
            using (var proc = Process.Start(info)) {
                string output = proc.StandardOutput.ReadToEnd();
                if (!proc.WaitForExit(timeoutMs)) {
                    try { proc.Kill(); } catch { }
                }
                return output ?? "";
            }
        } catch {
            return "";
        }
    }

    static void StopService(string serviceName, bool deleteAfterStop, string logPath) {
        string sc = Path.Combine(Environment.SystemDirectory, "sc.exe");
        string state = RunToolCapture(sc, "query " + serviceName, 5000);
        if (state.IndexOf("1060", StringComparison.Ordinal) >= 0 || string.IsNullOrEmpty(state)) {
            return;
        }
        Log(logPath, "Stopping service " + serviceName);
        RunTool(sc, "stop " + serviceName, 10000);
        for (int i = 0; i < 24; i++) {
            string cur = RunToolCapture(sc, "query " + serviceName, 3000);
            if (cur.IndexOf("STOPPED", StringComparison.OrdinalIgnoreCase) >= 0 ||
                cur.IndexOf("1060", StringComparison.Ordinal) >= 0) {
                break;
            }
            Thread.Sleep(500);
        }
        if (deleteAfterStop) {
            Log(logPath, "Deleting service " + serviceName);
            RunTool(sc, "delete " + serviceName, 10000);
            for (int i = 0; i < 12; i++) {
                string cur = RunToolCapture(sc, "query " + serviceName, 3000);
                if (cur.IndexOf("1060", StringComparison.Ordinal) >= 0) break;
                Thread.Sleep(350);
            }
        }
    }

    static void TerminateAppProcesses(string installDir, bool includeUpdater, string logPath) {
        int myPid = Process.GetCurrentProcess().Id;
        string[] names = includeUpdater
            ? new[] { "YoriDesk", "ReachRemote", "RuntimeBroker_rustdesk", "YoriPairing", "ReachPairing", "YoriUpdate", "ReachUpdate" }
            : new[] { "YoriDesk", "ReachRemote", "RuntimeBroker_rustdesk", "YoriPairing", "ReachPairing" };
        for (int n = 0; n < names.Length; n++) {
            Process[] procs;
            try { procs = Process.GetProcessesByName(names[n]); } catch { continue; }
            for (int i = 0; i < procs.Length; i++) {
                var p = procs[i];
                try {
                    if (p.Id == myPid) continue;
                    // For helper executables only kill those inside installDir
                    if (n >= 3 && !string.IsNullOrEmpty(installDir)) {
                        try {
                            string exe = p.MainModule == null ? "" : (p.MainModule.FileName ?? "");
                            if (!exe.StartsWith(installDir.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase)) continue;
                        } catch { continue; }
                    }
                    Log(logPath, "Stopping process " + p.ProcessName + " (" + p.Id + ")");
                    p.Kill();
                    p.WaitForExit(5000);
                } catch {
                    // Process may have exited already.
                } finally {
                    p.Dispose();
                }
            }
        }
    }

    static string FindBurnCachePath(Guid bundleGuid) {
        string keyPath = @"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\" + bundleGuid.ToString("B");
        RegistryView[] views = new[] { RegistryView.Registry64, RegistryView.Registry32 };
        for (int i = 0; i < views.Length; i++) {
            try {
                using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, views[i]))
                using (var key = machine.OpenSubKey(keyPath)) {
                    string cachePath = key == null ? null : key.GetValue("BundleCachePath") as string;
                    if (!string.IsNullOrEmpty(cachePath) && File.Exists(cachePath)) return cachePath;
                }
            } catch { }
        }
        return null;
    }

    static void CopyRegistrySubKeyValues(RegistryKey machine, string srcPath, string dstPath) {
        try {
            using (var src = machine.OpenSubKey(srcPath)) {
                if (src == null) return;
                string[] names = src.GetValueNames();
                if (names.Length == 0) return;
                using (var dst = machine.CreateSubKey(dstPath)) {
                    for (int i = 0; i < names.Length; i++) {
                        if (dst.GetValue(names[i]) == null) {
                            object val = src.GetValue(names[i]);
                            if (val != null) dst.SetValue(names[i], val, src.GetValueKind(names[i]));
                        }
                    }
                }
            }
        } catch { }
    }

    static void UninstallLegacyMsiIfPresent(string logPath) {
        try {
            string bundleId = ReadLegacyValue("BundleId") ?? ReadInstalledValue("BundleId");
            string msiCode = ReadLegacyValue("MsiProductCode") ?? ReadInstalledValue("MsiProductCode");
            if (string.IsNullOrEmpty(bundleId) && string.IsNullOrEmpty(msiCode)) return;

            Guid id;
            if (!string.IsNullOrEmpty(bundleId) && Guid.TryParse(bundleId, out id)) {
                string cachePath = FindBurnCachePath(id);
                if (!string.IsNullOrEmpty(cachePath)) {
                    Log(logPath, "Migrating legacy Burn bundle: " + cachePath);
                    RunTool(cachePath, "/uninstall /quiet /norestart", 180000);
                    return;
                }
            }
            if (!string.IsNullOrEmpty(msiCode) && Guid.TryParse(msiCode, out id)) {
                Log(logPath, "Migrating legacy MSI product: " + id.ToString("B"));
                string msiexec = Path.Combine(Environment.SystemDirectory, "msiexec.exe");
                RunTool(msiexec, "/x " + id.ToString("B") + " /qn /norestart", 180000);
            }
        } catch (Exception ex) {
            Log(logPath, "Legacy migration warning: " + ex.Message);
        }
    }

    static void CleanupLegacyReachRemoteIfPresent(string targetDir, string logPath) {
        try {
            string legacyDir = ReadLegacyValue("InstallLocation");
            if (!string.IsNullOrEmpty(legacyDir)) legacyDir = legacyDir.Trim().TrimEnd('\\');
            string defaultLegacyDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "ReachRemote");
            if (string.IsNullOrEmpty(legacyDir) && File.Exists(Path.Combine(defaultLegacyDir, "ReachRemote.exe"))) {
                legacyDir = defaultLegacyDir;
            }

            // Existing device grants must not be migrated into a new installation.
            using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64)) {
                machine.DeleteSubKeyTree(@"SOFTWARE\YoriDesk\PairedControllers", false);
                machine.DeleteSubKeyTree(@"SOFTWARE\ReachRemote\PairedControllers", false);
                CopyRegistrySubKeyValues(machine, @"SOFTWARE\ReachRemote\QuickApps", @"SOFTWARE\YoriDesk\QuickApps");
            }

            UninstallLegacyMsiIfPresent(logPath);
            StopService(LegacyServiceName, true, logPath);
            TerminateAppProcesses(legacyDir ?? targetDir, false, logPath);

            using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64)) {
                string[] legacyKeys = new[] {
                    LegacyUninstallKey,
                    @"SOFTWARE\ReachRemote\InstallState",
                    @"SOFTWARE\Classes\ReachRemote",
                    @"SOFTWARE\Classes\reachremote"
                };
                for (int i = 0; i < legacyKeys.Length; i++) {
                    try { machine.DeleteSubKeyTree(legacyKeys[i], false); } catch { }
                }
            }

            if (!string.IsNullOrEmpty(legacyDir) && !string.Equals(legacyDir, targetDir, StringComparison.OrdinalIgnoreCase)) {
                TryDeleteDirectoryWithRetries(legacyDir, logPath);
            }
        } catch (Exception ex) {
            Log(logPath, "Legacy ReachRemote cleanup warning: " + ex.Message);
        }
    }

    static void CleanupStaleReplacedFiles(string dir) {
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return;
        try {
            string[] stale = Directory.GetFiles(dir, "*.old.*", SearchOption.AllDirectories);
            for (int i = 0; i < stale.Length; i++) {
                TryDeleteFile(stale[i]);
            }
        } catch { }
    }

    static void TryDeleteDirectoryWithRetries(string dir, string logPath) {
        if (string.IsNullOrEmpty(dir) || !Directory.Exists(dir)) return;
        for (int attempt = 0; attempt < 10; attempt++) {
            try {
                Directory.Delete(dir, true);
                Log(logPath, "Removed directory: " + dir);
                return;
            } catch {
                Thread.Sleep(400);
            }
        }
        Log(logPath, "Warning: could not fully delete directory: " + dir);
    }

    static long ExtractAppPayload(string targetDir, string logPath) {
        long totalBytes = 0;
        string fullRoot = Path.GetFullPath(targetDir).TrimEnd('\\') + "\\";
        using (Stream stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("app.zip")) {
            if (stream == null) throw new InvalidOperationException("Embedded application payload (app.zip) is missing.");
            using (var archive = new ZipArchive(stream, ZipArchiveMode.Read)) {
                foreach (ZipArchiveEntry entry in archive.Entries) {
                    string rel = entry.FullName.Replace('/', '\\').TrimStart('\\');
                    if (string.IsNullOrEmpty(rel)) continue;
                    string dest = Path.GetFullPath(Path.Combine(fullRoot, rel));
                    if (!dest.StartsWith(fullRoot, StringComparison.OrdinalIgnoreCase)) {
                        throw new IOException("Invalid archive entry path: " + entry.FullName);
                    }
                    if (rel.EndsWith("\\", StringComparison.Ordinal) || string.IsNullOrEmpty(entry.Name)) {
                        Directory.CreateDirectory(dest);
                        continue;
                    }
                    string parent = Path.GetDirectoryName(dest);
                    if (!string.IsNullOrEmpty(parent)) Directory.CreateDirectory(parent);
                    bool extracted = false;
                    for (int retry = 0; retry < 5; retry++) {
                        try {
                            entry.ExtractToFile(dest, true);
                            extracted = true;
                            break;
                        } catch (Exception ex) {
                            if (!(ex is IOException) && !(ex is UnauthorizedAccessException)) throw;
                            // Windows allows renaming an in-use executable (e.g. ReachUpdate.exe during online upgrade)
                            // so the new binary lands immediately without killing the caller or requiring a reboot.
                            if (retry >= 1 && File.Exists(dest)) {
                                string stale = dest + ".old." + Guid.NewGuid().ToString("N").Substring(0, 8);
                                try {
                                    File.Move(dest, stale);
                                    MoveFileEx(stale, null, MOVEFILE_DELAY_UNTIL_REBOOT);
                                    entry.ExtractToFile(dest, true);
                                    Log(logPath, "Replaced in-use file via rename: " + rel);
                                    extracted = true;
                                    break;
                                } catch {
                                    // Fall through to retry wait.
                                }
                            }
                            if (retry == 4) throw;
                            Thread.Sleep(350);
                        }
                    }
                    if (!extracted) throw new IOException("Failed to extract " + rel);
                    totalBytes += entry.Length;
                }
            }
        }
        Log(logPath, "Extracted app payload (" + totalBytes + " bytes) to " + targetDir);
        return totalBytes;
    }

    static void ConfigureAndStartService(string exePath, string logPath) {
        string sc = Path.Combine(Environment.SystemDirectory, "sc.exe");
        string binArg = "\\\"" + exePath + "\\\" --service";
        string query = RunToolCapture(sc, "query " + ServiceName, 5000);
        if (query.IndexOf("1060", StringComparison.Ordinal) >= 0 || string.IsNullOrEmpty(query)) {
            int rc = RunTool(sc, "create " + ServiceName + " binPath= \"" + binArg + "\" start= auto DisplayName= \"YoriDesk Service\"", 15000);
            Log(logPath, "sc create exit=" + rc);
        } else {
            int rc = RunTool(sc, "config " + ServiceName + " binPath= \"" + binArg + "\" start= auto DisplayName= \"YoriDesk Service\"", 15000);
            Log(logPath, "sc config exit=" + rc);
        }
        RunTool(sc, "description " + ServiceName + " \"YoriDesk Remote Desktop Service\"", 10000);
        RunTool(sc, "failure " + ServiceName + " reset= 86400 actions= restart/5000/restart/5000/restart/5000", 10000);
        int startRc = RunTool(sc, "start " + ServiceName, 15000);
        Log(logPath, "sc start exit=" + startRc);

        // Allow SendSAS (Ctrl+Alt+Del) from the background service.
        try {
            using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64))
            using (var key = machine.CreateSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System")) {
                if (key != null) key.SetValue("SoftwareSASGeneration", 3, RegistryValueKind.DWord);
            }
        } catch {
            // Non-fatal if group policy locks this key.
        }
    }

    static void UpdateFirewallRules(string exePath, bool add, string logPath) {
        string netsh = Path.Combine(Environment.SystemDirectory, "netsh.exe");
        RunTool(netsh, "advfirewall firewall delete rule name=\"" + FirewallRuleName + "\"", 10000);
        RunTool(netsh, "advfirewall firewall delete rule name=\"" + LegacyFirewallRuleName + "\"", 10000);
        if (!add) return;
        // No public inbound or explicit outbound exception. Respect local egress policy.
        foreach (string protocol in new [] { "TCP", "UDP" }) {
            int result = RunTool(netsh, "advfirewall firewall add rule name=\"" + FirewallRuleName +
                "\" dir=in action=allow program=" + Quote(exePath) +
                " enable=yes profile=domain,private remoteip=localsubnet edge=no protocol=" + protocol, 10000);
            if (result != 0) Log(logPath, "Unable to configure LAN " + protocol + " rule, exit code " + result);
        }
    }

    [ComImport]
    [Guid("00021401-0000-0000-C000-000000000046")]
    class ShellLinkCom { }

    [ComImport]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    [Guid("000214F9-0000-0000-C000-000000000046")]
    interface IShellLinkW {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder pszFile, int cchMaxPath, IntPtr pfd, uint fFlags);
        void GetIDList(out IntPtr ppidl);
        void SetIDList(IntPtr pidl);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder pszName, int cchMaxName);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string pszName);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder pszDir, int cchMaxPath);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string pszDir);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder pszArgs, int cchMaxPath);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string pszArgs);
        void GetHotkey(out short pwHotkey);
        void SetHotkey(short wHotkey);
        void GetShowCmd(out int piShowCmd);
        void SetShowCmd(int iShowCmd);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] System.Text.StringBuilder pszIconPath, int cchIconPath, out int piIcon);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string pszIconPath, int iIcon);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string pszPathRel, uint dwReserved);
        void Resolve(IntPtr hwnd, uint fFlags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string pszFile);
    }

    [ComImport]
    [InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    [Guid("0000010b-0000-0000-C000-000000000046")]
    interface IPersistFile {
        void GetClassID(out Guid pClassID);
        [PreserveSig]
        int IsDirty();
        void Load([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, uint dwMode);
        void Save([MarshalAs(UnmanagedType.LPWStr)] string pszFileName, [MarshalAs(UnmanagedType.Bool)] bool fRemember);
        void SaveCompleted([MarshalAs(UnmanagedType.LPWStr)] string pszFileName);
        void GetCurFile([MarshalAs(UnmanagedType.LPWStr)] out string ppszFileName);
    }

    static void CreateShortcut(string shortcutPath, string targetPath, string arguments,
        string workingDirectory, string iconPath, int iconIndex, string description) {
        string dir = Path.GetDirectoryName(shortcutPath);
        if (!string.IsNullOrEmpty(dir)) Directory.CreateDirectory(dir);
        var link = (IShellLinkW)new ShellLinkCom();
        try {
            link.SetPath(targetPath);
            if (!string.IsNullOrEmpty(arguments)) link.SetArguments(arguments);
            if (!string.IsNullOrEmpty(workingDirectory)) link.SetWorkingDirectory(workingDirectory);
            if (!string.IsNullOrEmpty(iconPath)) link.SetIconLocation(iconPath, iconIndex);
            if (!string.IsNullOrEmpty(description)) link.SetDescription(description);
            ((IPersistFile)link).Save(shortcutPath, true);
        } finally {
            Marshal.FinalReleaseComObject(link);
        }
    }

    static void TryDeleteFile(string path) {
        try {
            if (File.Exists(path)) File.Delete(path);
        } catch { }
    }

    static void RemoveShortcuts(string logPath) {
        string commonPrograms = Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms);
        TryDeleteDirectoryWithRetries(Path.Combine(commonPrograms, "YoriDesk"), logPath);
        TryDeleteDirectoryWithRetries(Path.Combine(commonPrograms, "ReachDesk"), logPath);

        string publicDesktop = Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);
        string[] desktopLinks = new[] { "YoriDesk.lnk", "Yori 远程.lnk", "ReachDesk.lnk", "Reach 远程.lnk" };
        for (int i = 0; i < desktopLinks.Length; i++) {
            TryDeleteFile(Path.Combine(publicDesktop, desktopLinks[i]));
        }

        string commonStartup = Environment.GetFolderPath(Environment.SpecialFolder.CommonStartup);
        TryDeleteFile(Path.Combine(commonStartup, StartupLinkName));
        TryDeleteFile(Path.Combine(commonStartup, LegacyStartupLinkName));
        TryDeleteFile(Path.Combine(commonStartup, "RustDesk Tray.lnk"));
    }

    static void CreateShortcuts(string targetDir, string lang, bool desktopShortcut, bool startupShortcut, string logPath) {
        RemoveShortcuts(logPath);
        string appExe = Path.Combine(targetDir, "YoriDesk.exe");
        string updateExe = Path.Combine(targetDir, "YoriUpdate.exe");
        string uninstallExe = Path.Combine(targetDir, "YoriUninstall.exe");

        string startDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonPrograms), "YoriDesk");
        CreateShortcut(Path.Combine(startDir, "YoriDesk.lnk"), appExe, "", targetDir, appExe, 0, "YoriDesk");
        CreateShortcut(Path.Combine(startDir, "Uninstall YoriDesk.lnk"), uninstallExe, "--uninstall", targetDir, uninstallExe, 0, "Uninstall YoriDesk");

        if (desktopShortcut) {
            string publicDesktop = Environment.GetFolderPath(Environment.SpecialFolder.CommonDesktopDirectory);
            string linkName = lang == "zh-cn" ? "Yori 远程.lnk" : "YoriDesk.lnk";
            CreateShortcut(Path.Combine(publicDesktop, linkName), appExe, "", targetDir, appExe, 0, "YoriDesk");
        }

        if (startupShortcut) {
            string commonStartup = Environment.GetFolderPath(Environment.SpecialFolder.CommonStartup);
            CreateShortcut(Path.Combine(commonStartup, StartupLinkName), updateExe, "--tray-startup login", targetDir, appExe, 0, "YoriDesk");
        }
        Log(logPath, "Created shortcuts (lang=" + lang + ", desktop=" + desktopShortcut + ", startup=" + startupShortcut + ")");
    }

    static void WriteRegistry(string targetDir, string lang, bool desktopShortcut, bool startupShortcut, long installedBytes, string logPath) {
        string dirWithSlash = targetDir.TrimEnd('\\') + "\\";
        string appExe = Path.Combine(targetDir, "YoriDesk.exe");
        string uninstallExe = Path.Combine(targetDir, "YoriUninstall.exe");

        string buildDate = string.IsNullOrWhiteSpace(SetupBuild.BuildDate)
            ? DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm")
            : SetupBuild.BuildDate.Trim();

        using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64)) {
            using (var state = machine.CreateSubKey(StateKey)) {
                state.SetValue("InstallLocation", dirWithSlash, RegistryValueKind.String);
                state.SetValue("SetupLanguage", lang, RegistryValueKind.String);
                state.SetValue("Version", SetupBuild.Version, RegistryValueKind.String);
                state.SetValue("BuildDate", buildDate, RegistryValueKind.String);
                state.SetValue("DesktopShortcut", desktopShortcut ? "1" : "0", RegistryValueKind.String);
                state.SetValue("StartupShortcut", startupShortcut ? "1" : "0", RegistryValueKind.String);
                state.SetValue("WindowsInstaller", 0, RegistryValueKind.DWord);
                try { state.DeleteValue("BundleId", false); } catch { }
                try { state.DeleteValue("MsiProductCode", false); } catch { }
            }

            using (var uninst = machine.CreateSubKey(UninstallKey)) {
                uninst.SetValue("DisplayName", "YoriDesk", RegistryValueKind.String);
                uninst.SetValue("DisplayVersion", SetupBuild.Version, RegistryValueKind.String);
                uninst.SetValue("BuildDate", buildDate, RegistryValueKind.String);
                uninst.SetValue("Publisher", "YoriDesk", RegistryValueKind.String);
                uninst.SetValue("DisplayIcon", "\"" + appExe + "\",0", RegistryValueKind.String);
                uninst.SetValue("InstallLocation", dirWithSlash, RegistryValueKind.String);
                uninst.SetValue("UninstallString", "\"" + uninstallExe + "\" --uninstall", RegistryValueKind.String);
                uninst.SetValue("QuietUninstallString", "\"" + uninstallExe + "\" /uninstall /quiet /norestart", RegistryValueKind.String);
                uninst.SetValue("NoModify", 1, RegistryValueKind.DWord);
                uninst.SetValue("NoRepair", 1, RegistryValueKind.DWord);
                uninst.SetValue("EstimatedSize", Math.Max(1, (int)(installedBytes / 1024L)), RegistryValueKind.DWord);
            }

            using (var cls = machine.CreateSubKey(@"SOFTWARE\Classes\YoriDesk")) {
                cls.SetValue("INSTALLFOLDER", dirWithSlash, RegistryValueKind.String);
                cls.SetValue("FIREWALLRULES", "1", RegistryValueKind.String);
            }
            using (var iconKey = machine.CreateSubKey(@"SOFTWARE\Classes\YoriDesk\DefaultIcon")) {
                iconKey.SetValue("", "\"" + appExe + "\",0", RegistryValueKind.String);
            }
            using (var playKey = machine.CreateSubKey(@"SOFTWARE\Classes\YoriDesk\shell\open\command")) {
                playKey.SetValue("", "\"" + appExe + "\" --play \"%1\"", RegistryValueKind.String);
            }
            using (var proto = machine.CreateSubKey(@"SOFTWARE\Classes\yoridesk")) {
                proto.SetValue("URL Protocol", "", RegistryValueKind.String);
            }
            using (var protoCmd = machine.CreateSubKey(@"SOFTWARE\Classes\yoridesk\shell\open\command")) {
                protoCmd.SetValue("", "\"" + appExe + "\" \"%1\"", RegistryValueKind.String);
            }
        }
        Log(logPath, "Updated registry state and Uninstall registration.");
    }

    static void DeleteRegistry(string logPath) {
        using (var machine = RegistryKey.OpenBaseKey(RegistryHive.LocalMachine, RegistryView.Registry64)) {
            string[] keys = new[] {
                UninstallKey,
                LegacyUninstallKey,
                @"SOFTWARE\YoriDesk\InstallState",
                @"SOFTWARE\ReachRemote\InstallState",
                @"SOFTWARE\Classes\YoriDesk",
                @"SOFTWARE\Classes\yoridesk",
                @"SOFTWARE\Classes\ReachRemote",
                @"SOFTWARE\Classes\reachremote"
            };
            for (int i = 0; i < keys.Length; i++) {
                try { machine.DeleteSubKeyTree(keys[i], false); } catch { }
            }
        }
        Log(logPath, "Removed registry entries.");
    }

    internal static int Install(string targetDir, string lang, bool desktopShortcut, bool startupShortcut, string logPath) {
        targetDir = targetDir.Trim().TrimEnd('\\');
        Log(logPath, "Starting single-layer install v" + SetupBuild.Version + " -> " + targetDir + " (lang=" + lang + ")");

        string prevDir = ReadInstalledValue("InstallLocation");
        if (!string.IsNullOrEmpty(prevDir)) prevDir = prevDir.Trim().TrimEnd('\\');
        string legacyDir = ReadLegacyValue("InstallLocation");
        if (!string.IsNullOrEmpty(legacyDir)) legacyDir = legacyDir.Trim().TrimEnd('\\');
        string allowedExisting = prevDir;
        if (string.IsNullOrEmpty(allowedExisting) &&
            !string.IsNullOrEmpty(legacyDir) &&
            string.Equals(legacyDir, targetDir, StringComparison.OrdinalIgnoreCase)) {
            allowedExisting = legacyDir;
        }

        // 0. Validate target folder before stopping services or migrating anything.
        InstallFolder.Check(targetDir, allowedExisting, false);

        // 1. Migrate & cleanly remove any legacy ReachRemote (Burn/MSI or single-layer) installation.
        CleanupLegacyReachRemoteIfPresent(targetDir, logPath);

        // 2. Stop running YoriDesk service and client processes (keep YoriUpdate.exe alive for online upgrade).
        StopService(ServiceName, false, logPath);
        TerminateAppProcesses(prevDir ?? targetDir, false, logPath);

        // 3. Remove previous YoriDesk folder if relocating to a new directory.
        if (!string.IsNullOrEmpty(prevDir) && !string.Equals(prevDir, targetDir, StringComparison.OrdinalIgnoreCase)) {
            TryDeleteDirectoryWithRetries(prevDir, logPath);
        }

        // 4. Create target directory with hardened admin ACLs and remove stale .old files.
        InstallFolder.Check(targetDir, allowedExisting, true);
        CleanupStaleReplacedFiles(targetDir);
        File.Delete(Path.Combine(targetDir, "YoriPairing.exe"));

        // 5. Extract application binaries & assets directly into targetDir.
        long bytes = ExtractAppPayload(targetDir, logPath);

        // 6. Configure and start YoriDesk service + firewall + shortcuts + registry.
        string appExe = Path.Combine(targetDir, "YoriDesk.exe");
        ConfigureAndStartService(appExe, logPath);
        UpdateFirewallRules(appExe, true, logPath);
        CreateShortcuts(targetDir, lang, desktopShortcut, startupShortcut, logPath);
        WriteRegistry(targetDir, lang, desktopShortcut, startupShortcut, bytes, logPath);

        Log(logPath, "Installation succeeded.");
        return 0;
    }

    internal static int Uninstall(string installDir, string logPath) {
        if (string.IsNullOrEmpty(installDir)) {
            installDir = ReadInstalledValue("InstallLocation");
        }
        if (!string.IsNullOrEmpty(installDir)) {
            installDir = installDir.Trim().TrimEnd('\\');
        }
        Log(logPath, "Starting single-layer uninstall from " + (installDir ?? "<unknown>"));

        UninstallLegacyMsiIfPresent(logPath);
        StopService(ServiceName, true, logPath);
        StopService(LegacyServiceName, true, logPath);
        TerminateAppProcesses(installDir, true, logPath);
        UpdateFirewallRules("", false, logPath);
        RemoveShortcuts(logPath);
        DeleteRegistry(logPath);
        if (!string.IsNullOrEmpty(installDir)) {
            TryDeleteDirectoryWithRetries(installDir, logPath);
        }

        Log(logPath, "Uninstall succeeded.");
        return 0;
    }
}
