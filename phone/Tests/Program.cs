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
    Check(Preferences.Load(prefs) == new Preferences(false,100), "opt in only");
    new Preferences(true,70).Save(prefs);
    Check(Preferences.Load(prefs) == new Preferences(true,70), "persist choice");
    File.WriteAllText(prefs,"{");
    Check(Preferences.Load(prefs) == new Preferences(), "ignore torn preferences");
    new Preferences(true,9999).Save(prefs);
    Check(Preferences.Load(prefs).Speed == 180, "clamp invalid speed");

    var local = Directory.CreateDirectory(Path.Combine(scratch.FullName, "offline")).FullName;
    var storage = Directory.CreateDirectory(Path.Combine(scratch.FullName, "data")).FullName;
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
