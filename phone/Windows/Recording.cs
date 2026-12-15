using System.IO;
using System.Text;

namespace YoriPhone;

// Seekable MJPEG AVI, 15 fps. Only mirrored pixels are written. Index at
// close, with a small gap budget to preserve timing during UI stalls.
internal sealed class Recording : IDisposable
{
    public const int Fps = 15;
    readonly BinaryWriter output;
    readonly List<(uint Offset,int Size)> index = new();
    readonly long total, length, movie;
    readonly long started;
    bool closed;
    public int Width { get; }
    public int Height { get; }
    public string FileName { get; }
    public bool Empty => index.Count == 0;
    public bool Full => output.BaseStream.Position > 1900000000;
    long Pos => output.BaseStream.Position;
    void Tag(string tag) => output.Write(Encoding.ASCII.GetBytes(tag));
    void Number(int n) => output.Write(n);
    void Patch(long offset,int value)
    {
        var saved=Pos;
        output.BaseStream.Position=offset;
        Number(value);
        output.BaseStream.Position=saved;
    }

    public Recording(string path,int width,int height,long now)
    {
        FileName=path;
        Width=width; Height=height; started=now;
        int bytes=checked(width*height*3);
        output=new BinaryWriter(new FileStream(path,FileMode.CreateNew,FileAccess.Write,FileShare.Read));
        try
        {
            Tag("RIFF"); Number(0); Tag("AVI ");
            Tag("LIST"); Number(192); Tag("hdrl");
            Tag("avih"); Number(56);
            Number(1000000/Fps); Number(bytes*Fps); Number(0); Number(0x10);
            total=Pos;
            Number(0); Number(0); Number(1); Number(bytes); Number(width); Number(height);
            for(int i=0;i<4;i++) Number(0);
            Tag("LIST"); Number(116); Tag("strl");
            Tag("strh"); Number(56); Tag("vids"); Tag("MJPG");
            Number(0); Number(0); Number(0); Number(1); Number(Fps); Number(0);
            length=Pos;
            Number(0); Number(bytes); Number(-1); Number(0); Number(0);
            output.Write((short)width); output.Write((short)height);
            Tag("strf"); Number(40); Number(40); Number(width); Number(height);
            output.Write((ushort)1); output.Write((ushort)24); Tag("MJPG");
            Number(bytes); for (int i=0;i<4;i++) Number(0);
            Tag("LIST"); movie=Pos; Number(0); Tag("movi");
        }
        catch { output.Dispose(); throw; }
    }
    public bool Due(long now) => !closed && (now-started)*Fps/1000 >= index.Count;
    public void Write(byte[] jpeg,long now)
    {
        var end=(now-started)*Fps/1000;
        if (closed || end-index.Count>Fps*8) throw new IOException("录制中断。");
        while (index.Count<=end && !Full)
        {
            index.Add(((uint)(Pos-movie-4),jpeg.Length));
            Tag("00dc"); Number(jpeg.Length); output.Write(jpeg);
            if ((jpeg.Length&1)!=0) output.Write((byte)0);
        }
    }
    public void Dispose()
    {
        if (closed) return;
        closed=true;
        try
        {
            Patch(movie,checked((int)(Pos-movie-4)));
            Tag("idx1"); Number(index.Count*16);
            foreach (var item in index)
            {
                Tag("00dc"); Number(16); output.Write(item.Offset); Number(item.Size);
            }
            Patch(total,index.Count);
            Patch(length,index.Count);
            Patch(4,checked((int)(Pos-8)));
        }
        finally { output.Dispose(); }
    }
}
