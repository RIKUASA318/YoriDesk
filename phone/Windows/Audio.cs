using System.IO;
using System.IO.Pipes;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;

namespace YoriPhone;

// 44.1 kHz stereo, signed 16-bit LE from the separate UxPlay PCM pipe.
// Four 20 ms slots bound latency when the output device is busy.
internal sealed class AudioOutput : IDisposable
{
    [StructLayout(LayoutKind.Sequential, Pack=2)]
    struct Format
    {
        public ushort Tag, Channels;
        public uint Rate, BytesPerSecond;
        public ushort Alignment, Bits, Extra;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct Header
    {
        public nint Data;
        public uint Size, Recorded;
        public nint User;
        public uint Flags, Loops;
        public nint Next, Reserved;
    }
    const int Chunk = 3528;
    static readonly int HeaderSize=Marshal.SizeOf<Header>();
    readonly nint[] buffers = new nint[4];
    nint device;
    int index;
    [DllImport("winmm")] static extern uint waveOutOpen(out nint output,uint id,ref Format format,nint callback,nint instance,uint flags);
    [DllImport("winmm")] static extern uint waveOutPrepareHeader(nint output,nint header,int size);
    [DllImport("winmm")] static extern uint waveOutUnprepareHeader(nint output,nint header,int size);
    [DllImport("winmm")] static extern uint waveOutWrite(nint output,nint header,int size);
    [DllImport("winmm")] static extern uint waveOutReset(nint output);
    [DllImport("winmm")] static extern uint waveOutClose(nint output);
    [DllImport("kernel32.dll")] static extern bool GetNamedPipeClientProcessId(SafePipeHandle pipe,out uint id);

    bool Push(byte[] pcm)
    {
        if (device == 0)
        {
            Format f = new() { Tag=1,Channels=2,Rate=44100,BytesPerSecond=176400,Alignment=4,Bits=16 };
            if (waveOutOpen(out device,uint.MaxValue,ref f,0,0,0)!=0) return false;
        }
        var slot=buffers[index];
        if (slot==0)
        {
            slot=Marshal.AllocHGlobal(HeaderSize+Chunk);
            Marshal.StructureToPtr(new Header { Data=slot+HeaderSize,Size=Chunk },slot,false);
            if (waveOutPrepareHeader(device,slot,HeaderSize)!=0) { Marshal.FreeHGlobal(slot); return false; }
            buffers[index]=slot;
        }
        else if ((Marshal.PtrToStructure<Header>(slot).Flags & 1)==0) return true;
        Marshal.Copy(pcm,0,slot+HeaderSize,Chunk);
        index=(index+1)%buffers.Length;
        return waveOutWrite(device,slot,HeaderSize)==0;
    }

    public static async Task PlayAsync(NamedPipeServerStream pipe,int pid,Action? unavailable,CancellationToken token)
    {
        try
        {
            await pipe.WaitForConnectionAsync(token);
            if (!GetNamedPipeClientProcessId(pipe.SafePipeHandle,out var id) || id!=pid) return;
            using var player=new AudioOutput();
            var bytes=new byte[Chunk];
            bool enabled=true;
            while (!token.IsCancellationRequested)
            {
                await pipe.ReadExactlyAsync(bytes,token);
                if (enabled && !player.Push(bytes))
                {
                    enabled=false;
                    unavailable?.Invoke();
                }
            }
        }
        catch (Exception) { if (!token.IsCancellationRequested) unavailable?.Invoke(); }
    }
    public void Dispose()
    {
        if (device==0) return;
        waveOutReset(device);
        foreach (var h in buffers)
            if (h!=0 && waveOutUnprepareHeader(device,h,HeaderSize)==0) Marshal.FreeHGlobal(h);
        waveOutClose(device);
        device=0;
    }
}
