using System.Text;
using YoriPhone;

int checks = 0;
void Check(bool condition, string name)
{
    if (!condition) throw new Exception(name);
    ++checks;
}

void Reject<T>(byte[] data, string name) where T : Exception
{
    try { new PhoneVideo(new MemoryStream(data)).ReadFrame(); }
    catch (T) { Check(true, name); return; }
    throw new Exception(name);
}

using var input = new MemoryStream();
void Line(string s) => input.Write(Encoding.ASCII.GetBytes(s + "\n"));
void Frame(byte value)
{
    Line("FRAME");
    input.Write(Enumerable.Repeat(value, 8).ToArray());
    input.Write([128,128,128,128]);
}
Line("YUV4MPEG2 W2 H4 F30:1 Ip A1:1 C420jpeg");
Frame(16);
Frame(235);
Line("YUV4MPEG2 W4 H2 C420mpeg2");
Frame(100);
input.Position = 0;
var video = new PhoneVideo(input);
video.ReadFrame();
var first = video.Pixels;
Check(video.Width == 2 && video.Height == 4 && first.Length == 32, "portrait");
Check(first.Take(4).SequenceEqual(new byte[]{0,0,0,255}), "black");
video.ReadFrame();
Check(first == video.Pixels && first.All(i => i == 255), "white and frame buffer reuse");
video.ReadFrame();
Check(video.Width == 4 && video.Height == 2 && video.Pixels != first, "rotate while streaming");
Check(video.Pixels[0] == 98 && video.Pixels[30] == 98, "gray edges");
Reject<InvalidDataException>("FRAME\n"u8.ToArray(), "missing header");
Reject<InvalidDataException>("YUV4MPEG2 W2 H3\n"u8.ToArray(), "odd height");
Reject<InvalidDataException>("YUV4MPEG2 W4096 H4096\n"u8.ToArray(), "oversized");
Reject<InvalidDataException>("YUV4MPEG2 W2 H2 C444\n"u8.ToArray(), "wrong format");
Reject<InvalidDataException>(new byte[513], "unbounded header");
Reject<EndOfStreamException>("YUV4MPEG2 W2 H2\nFRAME\nabc"u8.ToArray(), "disconnect in frame");

// Cover both the four-pixel SIMD path and scalar fallback, including saturated colors.
foreach (int w in new[] { 8, 10 })
{
    const int h = 6;
    using var color = new MemoryStream();
    color.Write(Encoding.ASCII.GetBytes($"YUV4MPEG2 W{w} H{h} C420jpeg\nFRAME\n"));
    int size = w*h;
    var data = new byte[size*3/2];
    new Random(5472).NextBytes(data);
    color.Write(data);
    color.Position = 0;
    var frame = new PhoneVideo(color);
    frame.ReadFrame();
    var expected = new List<byte>();
    static byte Channel(int n) => (byte)Math.Clamp(n >> 8, 0, 255);
    for (int i = 0; i < size; i++)
    {
        int j = size + (i/w/2)*(w/2) + i%w/2;
        int y = 298*(data[i]-16)+128, u = data[j]-128, v = data[j+size/4]-128;
        expected.AddRange([Channel(y+541*u), Channel(y-55*u-136*v), Channel(y+459*v), 255]);
    }
    Check(frame.Pixels.SequenceEqual(expected), "BT.709 color and 2x2 chroma sharing");
}

// Stress the normal decoder with fine horizontal detail in both orientations.
foreach (var (w,h) in new[] { (1920,1080), (1080,1920) })
{
    using var hd = new MemoryStream();
    hd.Write(Encoding.ASCII.GetBytes($"YUV4MPEG2 W{w} H{h} F30:1 C420jpeg\nFRAME\n"));
    var row = new byte[w];
    for (int i=0; i<w; i++) row[i] = (byte)(i % 2 == 0 ? 16 : 235);
    for (int i=0; i<h; i++) hd.Write(row);
    hd.Write(Enumerable.Repeat((byte)128,w*h/2).ToArray());
    hd.Position=0;
    var stream = new PhoneVideo(hd);
    stream.ReadFrame();
    Check(stream.Width == w && stream.Height == h && stream.Pixels.Length == w*h*4 &&
        stream.Pixels[0] == 0 && stream.Pixels[4] == 255 && stream.Pixels[^8] == 0 && stream.Pixels[^4] == 255,
        "full HD single-pixel detail");
}
var q = new PointerQueue();
void Report(params byte[] bytes) => Check(q.Next()?.SequenceEqual(bytes) == true, "HID sequence");
q.Add(false, 300, -2, 0);
q.Add(false, -1, 1, 0);
q.Add(true, 0, 0, 0);
q.Add(true, 2, 3, 0);
q.Add(false, 0, 0, 0);
q.Add(false, 0, 0, -1);
Report(0, 43, 1, 255, 255, 0);
Report(1, 0, 0, 0, 0, 0);
Report(1, 2, 0, 3, 0, 0);
Report(0, 0, 0, 0, 0, 0);
Report(0, 0, 0, 0, 0, 255);
Check(q.Next() == null, "empty");
q.Add(true, 0, 0, 0);
Report(1, 0, 0, 0, 0, 0);
q.Add(true, 1, 4, 0);
q.Release();
Report(0, 0, 0, 0, 0, 0);
Check(q.Next() == null, "release discards pending drag");
for (int i=0;i<24;i++) q.Add(false, 0, 0, 1);
Check(!q.Add(true,0,0,0), "bounded queue");
q.Release();
Report(0, 0, 0, 0, 0, 0);

var work = Directory.CreateTempSubdirectory("yori-test-");
try
{
    var receiver = new Receiver();
    var info = receiver.StartInfo(work.FullName);
    var options = info.ArgumentList;
    Check(options[options.IndexOf("-s")+1] == "1920x1080@30", "request full HD from iPhone");
    Check(new Receiver(reduceResolution:true).StartInfo(work.FullName).ArgumentList.Contains("1280x720@30"),
        "low bandwidth fallback");
    Check(!info.UseShellExecute && Path.IsPathFullyQualified(info.FileName), "fixed receiver");
    Check(options[options.IndexOf("-pin")+1] == receiver.Code && receiver.Code.Length == 4, "session PIN");
    Check(options[options.IndexOf("-n")+1] == receiver.Name, "mirroring name");
    Check(receiver.Name.Length == 12 && receiver.Name[9..].All(char.IsAsciiLetterUpper), "name distinct from numeric code");
    var pipe = options[options.IndexOf("-vs")+1];
    Check(pipe.Contains("buffer-mode=unbuffered") && pipe.Contains("sync=false"), "no extra file buffering");
    Check(pipe.Contains("name=iphone_mirror_y4m") && pipe.Contains(@"\\\\.\\pipe\\YoriVideo-"), "private pipe");
    Check(new Receiver().StartInfo(work.FullName).ArgumentList.All(arg => arg != pipe), "unique per receiver");
}
finally { work.Delete(true); }

// The decoder must not block on window layout, nor overwrite the frame
// being displayed while a newer one arrives, even across rotation.
var inbox = new LatestFrame();
input.Position = 0;
video = new PhoneVideo(input);
video.ReadFrame();
Check(inbox.Publish(video), "schedule first paint");
video.ReadFrame();
Check(!inbox.Publish(video), "do not queue an obsolete frame");
inbox.Present(f =>
{
    Check(f.Pixels.All(x => x == 255), "newest pixels");
    video.ReadFrame();
    Check(inbox.Publish(video), "another frame during paint");
    Check(f.Pixels.All(x => x == 255) && f.Width == 2, "no buffer tearing");
});
inbox.Present(f => Check(f.Width == 4 && f.Pixels[0] == 98, "rotation while pending"));
inbox.Present(f => throw new Exception("repeated paint"));

var motion = new PointerMotion(50);
Check(motion.Move(1,-1) == (0,0) && motion.Move(1,-1) == (1,-1), "fractional movement");
Check(motion.Move(-1,1) == (0,0) && motion.Move(1,-1) == (0,0), "fine reversal");
Check(motion.Wheel(30) == 0 && motion.Wheel(30) == 0 && motion.Wheel(60) == 1, "precision wheel");
Check(motion.Wheel(-360) == -3 && motion.Wheel(240) == 2, "fast wheel");
Check(new PointerMotion(180).Move(10,-5) == (18,-9), "fast pointer");
var binding = LinkSnapshot.Inspect(1, true, false, "first", 2);
Check(binding.State == LinkState.Connected, "single subscriber");
var savedId = PhoneIdentity.Fingerprint(binding);
Check(savedId is { Length:64 } && !savedId.Contains("first") &&
    PhoneIdentity.Matches(savedId, LinkSnapshot.Inspect(1,true,false,"first",6)), "recognize only the last paired phone");
Check(!PhoneIdentity.Matches(null,binding) && !PhoneIdentity.Matches(savedId,new(LinkState.Waiting)) &&
    !PhoneIdentity.Matches(savedId,LinkSnapshot.Inspect(1,true,false,"second",2)) &&
    !PhoneIdentity.Matches(savedId,LinkSnapshot.Inspect(2,true,false,"first",2)), "no shortcut for an unverified target");
Check(PointerGlide.Contains(151,301,400,600,300,600,40,90) &&
    !PointerGlide.Contains(49,300,400,600,300,600,40,90) &&
    !PointerGlide.Contains(350,300,400,600,300,600,40,90) &&
    !PointerGlide.Contains(151,35,400,600,300,600,40,90) &&
    !PointerGlide.Contains(151,510,400,600,300,600,40,90),"reject letterboxing, controls and edges");
Check(PointerGlide.Contains(0,50,600,400,600,300,0,0) &&
    !PointerGlide.Contains(590,350,600,400,600,300,0,0) &&
    !PointerGlide.Contains(10,10,0,0,600,300,0,0),"rotated video and teardown");
Check(!PointerGlide.AllowsEntry(binding, null, null, true, false) &&
    !PointerGlide.AllowsEntry(binding, null, savedId, false, false) &&
    PointerGlide.AllowsEntry(binding, null, savedId, true, false), "explicit confirmation on a new session");
Check(PointerGlide.AllowsEntry(binding, binding, savedId, false, false) &&
    !PointerGlide.AllowsEntry(binding, binding, savedId, false, true) &&
    PointerGlide.AllowsEntry(binding, binding, savedId, true, true), "hover, Escape and explicit resume");
Check(!PointerGlide.AllowsEntry(null, null, savedId, false, false) &&
    !PointerGlide.AllowsEntry(binding with { Epoch = 4 }, binding, savedId, false, false) &&
    !PointerGlide.AllowsEntry(binding with { Id = "other" }, null, savedId, true, false) &&
    !PointerGlide.AllowsEntry(new(LinkState.Multiple), null, savedId, true, false), "no capture on link changes");
var travel = new PointerGlide(100,250);
Check(travel.Move(100,250,true,false)==(0,0) && travel.Move(100.5,249.5,true,false)==(0,0) &&
    travel.Move(101,249,true,false)==(1,-1) && travel.Move(101,90,true,false)==(0,-159),"smooth entry and upward movement at fractional DPI");
Check(travel.Move(101,-10,false,true)==(0,-100) && travel.Move(101,-12,false,false)==null,
    "swipe past edge until button release");
Check(new PointerGlide(100,10).Move(100,-10,false,false)==null,"leave without sending more input");
Check(binding != LinkSnapshot.Inspect(1,true,false,"first",3), "same phone resubscribed");
Check(binding != LinkSnapshot.Inspect(1,true,false,"second",2), "changed phone");
Check(LinkSnapshot.Inspect(2,true,false,"first",2).State == LinkState.Multiple, "second subscriber");
Check(LinkSnapshot.Inspect(1,false,false,"first",2).State == LinkState.Offline, "radio down");
Check(LinkSnapshot.Inspect(1,true,true,"first",2).State == LinkState.Paused, "suspend");
Check(LinkSnapshot.Inspect(0,true,false,null,2).State == LinkState.Waiting, "no subscriber");
Check(LinkSnapshot.Inspect(1,true,false,null,2).State == LinkState.Waiting, "inactive subscriber");
var retries = new Recovery();
Check(!retries.Due(1) && !retries.Due(1500) && retries.Due(1501), "first recovery");
Check(!retries.Due(2000) && retries.Due(6000) && !retries.Due(6001) && retries.Due(16001), "backoff");
Check(retries.Exhausted && !retries.Due(36000), "stop retry loop");
retries.Reset();
Check(!retries.Exhausted && !retries.Due(1) && retries.Due(1501), "reset after reconnection");

// Block the very first write until after release. Deferred drag and wheel
// must be discarded and the release must still reach only the first sink.
var sent = new List<byte[]>();
var started = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
var acknowledged = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
int failures = 0;
var old = new MousePump(report =>
{
    sent.Add(report);
    started.TrySetResult();
    return acknowledged.Task;
}, () => failures++);
Check(old.Add(true), "button pressed");
await started.Task.WaitAsync(TimeSpan.FromSeconds(2));
old.Add(true,12,32);
old.Add(true,wheel:1);
var stopped = old.Stop();
Check(!old.Add(true,1,1), "old session closed");
acknowledged.SetResult(true);
await stopped.WaitAsync(TimeSpan.FromSeconds(2));
Check(sent.Count == 2 && sent[0][0] == 1 && sent[1].All(x=>x==0), "disconnect while dragging");
await old.Stop();
Check(sent.Count == 2 && failures == 0, "idempotent release");
var failed = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
int sends = 0;
var broken = new MousePump(report => { sends++; return Task.FromResult(false); }, () => failed.TrySetResult());
broken.Add(true);
await failed.Task.WaitAsync(TimeSpan.FromSeconds(2));
await broken.Stop();
Check(sends == 2 && !broken.Add(false), "failed write tries exactly one release");
var hung = new TaskCompletionSource<bool>();
var timedOut = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
var silent = new MousePump(report => hung.Task, () => timedOut.TrySetResult());
silent.Add(true);
await timedOut.Task.WaitAsync(TimeSpan.FromSeconds(3));
await silent.Stop().WaitAsync(TimeSpan.FromSeconds(1));
Check(!silent.Add(true), "timeout retires pump");
hung.TrySetResult(true);

var prime = new TaskCompletionSource<byte[]>(TaskCreationOptions.RunContinuationsAsynchronously);
var fresh = new MousePump(report => { prime.TrySetResult(report); return Task.FromResult(true); }, () => failures++);
fresh.Prime();
var neutral = await prime.Task.WaitAsync(TimeSpan.FromSeconds(2));
await fresh.Stop();
Check(neutral.Length == 6 && neutral.All(b=>b==0), "fresh session clears stale buttons");

var rapid = new PointerQueue();
for (int n = 0; n < 10000; n++) rapid.Add(false, 1, -1, 0);
var summed = rapid.Next()!;
Check(BitConverter.ToInt16(summed,1)==10000 && BitConverter.ToInt16(summed,3)==-10000 &&
    rapid.Next()==null, "10000 updates coalesce into one relative displacement");
for (int n = 0; n < 23; n++) rapid.Add(false,0,0,1);
rapid.Add(false,1,1,0);
Check(!rapid.Add(true,0,0,0), "bound applies to simultaneous motion and button");

var scratch = Directory.CreateTempSubdirectory("yori-runtime-");
try
{
    var prefs = Path.Combine(scratch.FullName, "preferences.json");
    Check(Preferences.Load(prefs) == new Preferences(true,100), "default prepare Bluetooth without taking control");
    File.WriteAllText(prefs,"{\"Speed\":100,\"PrepareMouse\":false}");
    Check(Preferences.Load(prefs) == new Preferences(false,100), "respect a previous view-only preference");
    new Preferences(true,70).Save(prefs);
    Check(Preferences.Load(prefs) == new Preferences(true,70), "persist choice");
    File.WriteAllText(prefs,"{");
    Check(Preferences.Load(prefs) == new Preferences(), "ignore torn preferences");
    new Preferences(true,9999).Save(prefs);
    Check(Preferences.Load(prefs).Speed == 180, "clamp invalid speed");
    Check(NotificationSummary.Decode([0,0,4,3,0,0,0,0])?.Contains("社交通知  3 条")==true,"notification category");
    Check(NotificationSummary.Decode([0,4,4,3,0,0,0,0])==null && NotificationSummary.Decode([0,0,2])==null &&
        NotificationSummary.Decode([2,0,4,1,0,0,0,0])==null,"do not replay old, malformed or removed notifications");
    Check(KeyboardReport.Key(65)==4 && KeyboardReport.Key(90)==29 && KeyboardReport.Key(48)==39, "keyboard layout");
    Check(Enumerable.Range(32,95).Select(n=>KeyboardReport.Printable((char)n))
        .All(x=>x is {Length:8} && x[2] is >= 4 and <= 56 and not 50), "US printable");
    Check(KeyboardReport.Printable('\n') == null && KeyboardReport.Printable('你') == null, "no implicit submit or mangled Unicode");
    Check(KeyboardReport.Printable('A')!.SequenceEqual(new byte[]{2,0,4,0,0,0,0,0}) &&
        KeyboardReport.Printable(':')![2]==51 && KeyboardReport.Printable('?')![2]==56, "shift punctuation");
    Check(KeyboardReport.Shortcut(1)[2]==11 && KeyboardReport.Shortcut(2)[2]==43 &&
        KeyboardReport.Shortcut(3)[0]==8 && KeyboardReport.Shortcut(4)[0]==1,"iOS shortcuts");
    var pressedKeys = new List<byte[]>();
    var down = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
    var processed = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
    var keyPump = new KeyPump(bytes => {
        pressedKeys.Add(bytes); down.TrySetResult(); return processed.Task;
    },()=> failures++);
    keyPump.Add(KeyboardReport.Shortcut(2));
    await down.Task.WaitAsync(TimeSpan.FromSeconds(2));
    keyPump.Tap(KeyboardReport.Shortcut(3));
    var drain = keyPump.Stop();
    processed.TrySetResult(true);
    await drain.WaitAsync(TimeSpan.FromSeconds(2));
    Check(pressedKeys.Count == 2 && pressedKeys.Last().All(n=>n==0) &&
        !keyPump.Add(new byte[8]) && failures==0, "keyboard release drops unsent keys");

    WindowBox area = new(-1920,0,1920,1080);
    WindowBox compact = WindowBox.Fit(area,new(-500,200,400,600),0.5,300,16,38);
    Check(compact.Width == 316 && compact.Height == 638 && compact.Intersects(area),"portrait short edge and negative origin");
    var wide = WindowBox.Fit(area, compact, 2.1,430,16,38);
    Check(wide.Width == 919 && wide.Height == 468 && wide.X + wide.Width <= 0,"landscape fits work area");
    var bounded = WindowBox.Fit(new(0,0,1280,720),compact,0.45,430,16,38);
    Check(bounded.Height <= 720 && bounded.X >= 0 && bounded.Y >= 0,"clamp after monitor change");
    var custom = new Preferences(UseKeys:true,Toggle:9,Portrait:compact,Landscape:wide,Size:430,ScaleY:135,Pin:true,Glide:false,ReduceResolution:true,LastPhone:savedId);
    custom.Save(prefs);
    Check(Preferences.Load(prefs)==custom,"remember both layouts");
    File.WriteAllText(prefs,"{\"Speed\":70,\"PrepareMouse\":true}");
    Check(Preferences.Load(prefs)==new Preferences(true,70),"1.9.0 settings migration");
    Check(new PointerMotion(100,true).Move(8,10)==(4,5) && new PointerMotion(100,accel:true).Move(20,0).X > 20,"motion profiles");
    Check(new PointerMotion(100,scaleX:125,scaleY:50).Move(8,8)==(10,4) &&
        new PointerMotion(100,reverse:true).Wheel(120)==-1,"calibration and wheel");
    var scroll = new ScrollFilter();
    scroll.Add(-12);
    Check(Enumerable.Range(0,12).Sum(_=>scroll.Take())==-12,"smooth wheel preserves total");
    scroll.Add(7); scroll.Reset();
    Check(scroll.Take()==0,"clear wheel backlog");

    var args2 = new Receiver(sound:true,second:true).StartInfo(scratch.FullName).ArgumentList;
    Check(args2.Contains("1280x720@30") && args2.Contains("7102,7002,7003") && args2.Contains("6002,6003,7012") &&
        args2[args2.IndexOf("-as")+1].Contains("YoriAudio-"), "separate ports and PCM pipe");
    var args1 = new Receiver().StartInfo(scratch.FullName).ArgumentList;
    Check(args1[args1.IndexOf("-as")+1]=="0","audio off by default");

    var output = Path.Combine(scratch.FullName,"video.avi");
    var jpg = args.Contains("--jpeg") ? File.ReadAllBytes(args[Array.IndexOf(args,"--jpeg")+1]) : new byte[]{1,2,3};
    using (var rec = new Recording(output,64,32,50))
    {
        rec.Write(jpg,50);
        Check(!rec.Due(60) && rec.Due(150),"bounded encoder");
        rec.Write(jpg,1020);
    }
    var riff = File.ReadAllBytes(output);
    Check(BitConverter.ToInt32(riff,4)==riff.Length-8 && BitConverter.ToInt32(riff,48)==15 &&
        Encoding.ASCII.GetString(riff, riff.Length-248,4)=="idx1","AVI index and frame count");
    if (args.Contains("--avi")) File.Copy(output,args[Array.IndexOf(args,"--avi")+1],true);
    try { await UsbFiles.Extract(output,scratch.FullName,CancellationToken.None); throw new Exception("USB trusted invalid ZIP"); }
    catch (InvalidDataException) { Check(true,"reject wrong USB component"); }
    if (args.Contains("--check-usb"))
    {
        var dst = Path.Combine(scratch.FullName,"usb");
        await UsbFiles.Extract(args[Array.IndexOf(args,"--check-usb")+1],dst,CancellationToken.None);
        Check(Directory.GetFiles(dst).Length==3 && File.Exists(Path.Combine(dst,"iPhoneMirror.Core.dll")), "extract verified USB DLLs only");
    }

    var local = Directory.CreateDirectory(Path.Combine(scratch.FullName, "offline")).FullName;
    var storage = Directory.CreateDirectory(Path.Combine(scratch.FullName, "data")).FullName;
    const string androidList = "List of devices attached\r\nADB12345\tdevice product:test model:Pixel_8 transport_id:2\r\n";
    var android = AndroidDevice.Read(androidList, out _)!;
    Check(android == new AndroidDevice("ADB12345","Pixel 8  ·  2345"),"Android device name and serial suffix");
    Check(AndroidDevice.Read("ABC\tunauthorized transport_id:3",out var auth) == null &&
        auth.Contains("允许"),"Android authorization required");
    Check(AndroidDevice.Read("ABC\toffline",out _) == null,"offline phone not selected");
    Check(AndroidDevice.Read("192.168.1.1:5555 device\nemulator-5554 device\nadb-123._adb-tls-connect._tcp device\n--tcpip device",out _) == null,
        "ignore wireless devices, emulators and invalid serials");
    try { AndroidDevice.Read(androidList+"DEF unauthorized",out _); throw new Exception("ambiguous Android"); }
    catch (InvalidDataException) { Check(true,"ask for one phone if two are connected"); }
    var view = AndroidUsb.Mirror(storage,31452,android,true,false,true,360);
    Check(view.ArgumentList.Contains("--no-control") && view.ArgumentList.Contains("--no-audio") &&
        view.ArgumentList.Contains("--always-on-top") && view.ArgumentList.Contains("--no-clipboard-autosync") &&
        view.ArgumentList.Contains("--serial=ADB12345") && !view.UseShellExecute,"Android isolated viewing");
    var control = AndroidUsb.Mirror(storage,31452,android,false,true,false,360);
    Check(!control.ArgumentList.Contains("--no-control") && !control.ArgumentList.Contains("--no-audio") &&
        control.Environment["ADB_SERVER_SOCKET"]=="tcp:31452" && control.ArgumentList.Contains("--window-width=360") &&
        control.Environment["ADB"]==Path.Combine(storage,"adb.exe"),"Android local mouse and keyboard session");
    var androidZip = Path.Combine(storage,Runtime.AndroidArchive);
    File.WriteAllText(androidZip,"invalid");
    using (var invalid = new Runtime(storage,local,android:true))
    {
        try { await invalid.PrepareAsync(false,CancellationToken.None); throw new Exception("bad Android package"); }
        catch (InvalidDataException) { Check(!File.Exists(androidZip),"reject damaged Android archive"); }
    }
    if (args.Contains("--check-android"))
    {
        File.Copy(args[Array.IndexOf(args,"--check-android")+1],androidZip);
        using var verified = new Runtime(storage,local,android:true);
        var root = await verified.PrepareAsync(false,CancellationToken.None);
        var bin = Path.Combine(root,Runtime.AndroidFolder);
        Check(new[]{"adb.exe","scrcpy.exe","scrcpy-server","LICENSE.txt"}.All(f=>File.Exists(Path.Combine(bin,f))),
            "pinned Android package includes both programs, server and license");
        if (OperatingSystem.IsWindows() && args.Contains("--isolated-runner"))
        {
            // No phone on the disposable Windows runner. Exercise the real private daemon, client and CLI.
            using var usbProbe = new AndroidUsb(root);
            var indicator = new TaskCompletionSource<string>(TaskCreationOptions.RunContinuationsAsynchronously);
            using var cancelProbe = new CancellationTokenSource(TimeSpan.FromSeconds(24));
            var detect = usbProbe.DetectAsync(s=>indicator.TrySetResult(s),cancelProbe.Token);
            if (await Task.WhenAny(detect,indicator.Task) == detect) throw new Exception("Unexpected device: " + (await detect).Name);
            Check((await indicator.Task).Contains("数据线"),"Android USB discovery with the verified adb executable");
            Check(System.Net.NetworkInformation.IPGlobalProperties.GetIPGlobalProperties().GetActiveTcpListeners()
                .Any(e=>e.Port==usbProbe.Port && System.Net.IPAddress.IsLoopback(e.Address)), "private adb loopback port");
            cancelProbe.Cancel();
            try { await detect; throw new Exception("Detection should cancel"); }
            catch (OperationCanceledException) { Check(true,"cancel Android USB discovery"); }
            var info = AndroidUsb.Mirror(bin,usbProbe.Port,android,true,false,true,360);
            info.RedirectStandardError = info.RedirectStandardOutput = true;
            using var process = System.Diagnostics.Process.Start(info)!;
            var stderr = process.StandardError.ReadToEndAsync();
            var stdout = process.StandardOutput.ReadToEndAsync();
            await process.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(20));
            string diagnostic = await stderr + await stdout;
            Check(process.ExitCode!=0 && diagnostic.Contains("Could not find any ADB device"),"scrcpy accepted the flags and found no authorized phone: "+diagnostic);
        }
    }
    var cache = Path.Combine(storage, Runtime.Archive);
    var offline = Path.Combine(local, Runtime.Archive);
    async Task RejectRuntime(string name)
    {
        using var bad = new Runtime(storage, local);
        try { await bad.PrepareAsync(false, CancellationToken.None); }
        catch (InvalidDataException) { Check(true,name); return; }
        throw new Exception(name);
    }
    await RejectRuntime("no implicit download");
    File.WriteAllText(cache, "incomplete");
    await RejectRuntime("bad cached file");
    Check(!File.Exists(cache), "allow re-download of damaged cache");
    File.WriteAllText(offline, "incomplete");
    await RejectRuntime("refuse invalid offline file");
    Check(File.Exists(offline), "preserve user-supplied file");
    File.Delete(offline);

    if (args.Contains("--check-receiver"))
    {
        var zip = args[Array.IndexOf(args,"--check-receiver")+1];
        File.Copy(zip,offline);
        string root;
        using (var current = new Runtime(storage, local))
        {
            root = await current.PrepareAsync(false,CancellationToken.None);
            foreach (string file in new[] {"uxplay.exe", "lib/gstreamer-1.0/libgsty4m.dll",
                "lib/gstreamer-1.0/libgstlibav.dll", "lib/gstreamer-1.0/libgstcoreelements.dll"})
                Check(File.Exists(Path.Combine(root,file)), file);
            await RejectRuntime("reject simultaneous receivers");
            Check(Directory.Exists(root), "exclusive lock protects live files");
        }
        Check(!Directory.Exists(root), "cleanup after stop");
        using (var second = new Runtime(storage, local))
        {
            using var cancel = new CancellationTokenSource();
            var progress = new Immediate<Preparation>(p => { if (p.Percent >= 10) cancel.Cancel(); });
            try { await second.PrepareAsync(false, cancel.Token, progress); throw new Exception("cancel ignored"); }
            catch (OperationCanceledException) { Check(!Directory.Exists(root), "cancel and clean extraction"); }
        }
        File.Move(offline, cache);
        using (var cached = new Runtime(storage, local))
            Check(root == await cached.PrepareAsync(false, CancellationToken.None), "same listener path after restart");
        Directory.CreateDirectory(root);
        File.WriteAllText(Path.Combine(root,"user.txt"),"keep");
        await RejectRuntime("reject unrelated directory");
        Check(File.Exists(Path.Combine(root,"user.txt")), "leave unrelated directory intact");
    }
}
finally { scratch.Delete(true); }
Console.WriteLine($"{checks} checks passed");

sealed class Immediate<T>(Action<T> send) : IProgress<T>
{
    public void Report(T value) => send(value);
}
