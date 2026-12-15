using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Devices.Radios;
using Windows.Security.Cryptography;
using static Windows.Devices.Bluetooth.GenericAttributeProfile.GattCharacteristicProperties;
using static Windows.Devices.Bluetooth.GenericAttributeProfile.GattProtectionLevel;

namespace YoriPhone;

// Keyboard is opt-in. No system-wide input hooks.
internal sealed class PhoneMouse(bool withKeyboard = false) : IDisposable
{
    static Guid Id(int value) => new($"0000{value:x4}-0000-1000-8000-00805f9b34fb");
    GattServiceProvider? provider;
    GattLocalCharacteristic? input, control, protocol, keys;
    volatile bool suspended, disposed;
    volatile byte mode = 1;
    int epoch;
    static bool Ready(GattServiceProviderAdvertisementStatus? status) => status is
        GattServiceProviderAdvertisementStatus.Started or
        GattServiceProviderAdvertisementStatus.StartedWithoutAllAdvertisementData;
    // HID report 1: three buttons, 16-bit relative X/Y, signed scroll wheel.
    static readonly byte[] Map = [
        0x05,1, 0x09,2, 0xa1,1, 0x85,1, 0x09,1, 0xa1,0,
        0x05,9, 0x19,1, 0x29,3, 0x15,0, 0x25,1, 0x75,1, 0x95,3, 0x81,2,
        0x75,5, 0x95,1, 0x81,3,
        0x05,1, 0x09,0x30, 0x09,0x31, 0x16,1,0x80, 0x26,0xff,0x7f,
        0x75,16, 0x95,2, 0x81,6,
        0x09,0x38, 0x15,0x81, 0x25,0x7f, 0x75,8, 0x95,1, 0x81,6, 0xc0,0xc0
    ];

    public static async Task CheckAsync()
    {
        var radio = await BluetoothAdapter.GetDefaultAsync();
        if (radio == null)
            throw new NotSupportedException("未找到蓝牙适配器。请检查 Windows 蓝牙开关和设备驱动。");
        if (!radio.IsLowEnergySupported || !radio.IsPeripheralRoleSupported)
            throw new NotSupportedException("电脑蓝牙不支持低功耗外设模式，当前仅可投屏。");
        if ((await radio.GetRadioAsync())?.State is RadioState.Off or RadioState.Disabled)
            throw new InvalidOperationException("请开启 Windows 蓝牙，再试一次。");
    }

    public async Task StartAsync()
    {
        await CheckAsync();
        if (disposed) return;
        var result = await GattServiceProvider.CreateAsync(Id(0x1812));
        if (disposed) return;
        if (result.Error != BluetoothError.Success)
            throw new InvalidOperationException("无法创建蓝牙鼠标，请检查驱动或退出其他共享鼠标程序。");
        provider = result.ServiceProvider;
        async Task<GattLocalCharacteristic> Add(int key, GattCharacteristicProperties flags, byte[]? bytes = null)
        {
            var config = new GattLocalCharacteristicParameters {
                CharacteristicProperties = flags,
                ReadProtectionLevel = flags.HasFlag(Read) ? EncryptionRequired : Plain,
                WriteProtectionLevel = flags.HasFlag(WriteWithoutResponse) ? EncryptionRequired : Plain
            };
            if (bytes != null) config.StaticValue = CryptographicBuffer.CreateFromByteArray(bytes);
            ObjectDisposedException.ThrowIf(disposed, this);
            var item = await provider.Service.CreateCharacteristicAsync(Id(key), config);
            ObjectDisposedException.ThrowIf(disposed, this);
            if (item.Error != BluetoothError.Success) throw new InvalidOperationException("蓝牙服务初始化失败。");
            return item.Characteristic;
        }
        await Add(0x2a4a, Read, [0x11,1,0,2]);
        await Add(0x2a4b, Read, withKeyboard ? [..Map, ..KeyboardReport.Map] : Map);
        control = await Add(0x2a4c, WriteWithoutResponse);
        control.WriteRequested += OnWrite;
        protocol = await Add(0x2a4e, Read | WriteWithoutResponse);
        protocol.WriteRequested += OnWrite;
        protocol.ReadRequested += OnRead;
        async Task<GattLocalCharacteristic> Report(byte id)
        {
            var c = await Add(0x2a4d, Read | Notify);
            var reference = await c.CreateDescriptorAsync(Id(0x2908), new GattLocalDescriptorParameters {
                ReadProtectionLevel = EncryptionRequired,
                StaticValue = CryptographicBuffer.CreateFromByteArray([id,1])
            });
            if (reference.Error != BluetoothError.Success)
                throw new InvalidOperationException("蓝牙报告初始化失败。");
            if (id == 2) c.ReadRequested += OnKeysRead; else c.ReadRequested += OnRead;
            c.SubscribedClientsChanged += Changed;
            return c;
        }
        input = await Report(1);
        if (withKeyboard) keys = await Report(2);
        if (disposed) return;
        provider.StartAdvertising(new() { IsConnectable = true, IsDiscoverable = true });
        for (int i = 0; i < 40 && !disposed; i++)
        {
            if (Ready(provider.AdvertisementStatus)) return;
            if (provider.AdvertisementStatus == GattServiceProviderAdvertisementStatus.Aborted) break;
            await Task.Delay(250);
        }
        if (!disposed) throw new InvalidOperationException("无法广播鼠标，请检查 Windows 蓝牙后重试。");
    }

    void OnKeysRead(GattLocalCharacteristic sender, GattReadRequestedEventArgs args) => ReadState(sender, args, 8);
    void OnRead(GattLocalCharacteristic sender, GattReadRequestedEventArgs args) => ReadState(sender, args, 6);
    async void ReadState(GattLocalCharacteristic sender, GattReadRequestedEventArgs args, int bytes)
    {
        var deferral = args.GetDeferral();
        try
        {
            var read = await args.GetRequestAsync();
            if (read == null) return;
            byte[] value = sender.Uuid == Id(0x2a4e) ? [mode] : new byte[bytes];
            if (read.Offset > value.Length) read.RespondWithProtocolError(7);
            else read.RespondWithValue(CryptographicBuffer.CreateFromByteArray(value[(int)read.Offset..]));
        }
        catch (Exception) { /* peer disconnected during a read */ }
        finally { deferral.Complete(); }
    }
    async void OnWrite(GattLocalCharacteristic sender, GattWriteRequestedEventArgs args)
    {
        var deferral = args.GetDeferral();
        try
        {
            var write = await args.GetRequestAsync();
            if (write == null) return;
            CryptographicBuffer.CopyToByteArray(write.Value, out byte[] bytes);
            if (bytes.Length == 1 && bytes[0] <= 1)
            {
                if (sender.Uuid == Id(0x2a4c)) suspended = bytes[0] == 0;
                else mode = bytes[0];
                if (suspended || mode != 1) Interlocked.Increment(ref epoch);
            }
            if (write.Option == GattWriteOption.WriteWithResponse) write.Respond();
        }
        catch (Exception) { /* peer disconnected during a write */ }
        finally { deferral.Complete(); }
    }

    void Changed(GattLocalCharacteristic sender, object args)
    {
        Interlocked.Increment(ref epoch);
        try { if (input?.SubscribedClients.Count == 0) { suspended = false; mode = 1; } }
        catch (Exception) { /* provider was closed */ }
    }

    public LinkSnapshot Snapshot()
    {
        if (disposed || input == null) return new(LinkState.Offline);
        int generation = Volatile.Read(ref epoch);
        var clients = input.SubscribedClients;
        var id = clients.Count == 1 && clients[0].Session.SessionStatus == GattSessionStatus.Active
            ? clients[0].Session.DeviceId.Id : null;
        return LinkSnapshot.Inspect(clients.Count, Ready(provider?.AdvertisementStatus),
            suspended || mode != 1, id, generation);
    }

    public bool KeyboardReady(LinkSnapshot target)
    {
        if (disposed || keys == null || target != Snapshot()) return false;
        var clients = keys.SubscribedClients;
        return clients.Count == 1 && clients[0].Session.DeviceId.Id == target.Id &&
               clients[0].Session.SessionStatus == GattSessionStatus.Active;
    }
    public async Task<bool> SendAsync(LinkSnapshot target, byte[] report)
    {
        // After a subscription change allow only a neutral report to the old target.
        var channel = report.Length switch { 6 => input, 8 => keys, _ => null };
        if (disposed || channel == null || target.State != LinkState.Connected) return false;
        var clients = channel.SubscribedClients;
        bool neutral = report.All(b => b == 0);
        if (!neutral && (clients.Count != 1 || target != Snapshot())) return false;
        var client = clients.FirstOrDefault(c => c.Session.DeviceId.Id == target.Id &&
            c.Session.SessionStatus == GattSessionStatus.Active);
        if (client == null || (!neutral && target.Epoch != Volatile.Read(ref epoch))) return false;
        using var timeout = new CancellationTokenSource(TimeSpan.FromMilliseconds(neutral ? 240 : 800));
        var response = await channel.NotifyValueAsync(CryptographicBuffer.CreateFromByteArray(report), client)
            .AsTask(timeout.Token);
        return response.Status == GattCommunicationStatus.Success;
    }
    public void Dispose()
    {
        if (disposed) return;
        disposed = true;
        try
        {
            if (input != null) { input.SubscribedClientsChanged -= Changed; input.ReadRequested -= OnRead; }
            if (keys != null) { keys.SubscribedClientsChanged -= Changed; keys.ReadRequested -= OnKeysRead; }
            if (protocol != null) { protocol.WriteRequested -= OnWrite; protocol.ReadRequested -= OnRead; }
            if (control != null) control.WriteRequested -= OnWrite;
        }
        catch (Exception) { /* Windows may have already closed the GATT service. */ }
        try { provider?.StopAdvertising(); } catch (Exception) { }
        input = control = protocol = keys = null;
        provider = null;
    }
}
