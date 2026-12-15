using System.Windows;
using Windows.Devices.Bluetooth;
using Windows.Devices.Bluetooth.GenericAttributeProfile;
using Windows.Security.Cryptography;

namespace YoriPhone;

// ANCS Notification Source only, for this paired foreground session.
// No Data Source or Control Point access, no message content or storage.
public partial class PhoneWindow
{
    static readonly Guid Ancs = new("7905f431-b5ce-4e99-a40f-4b1e122d00d0");
    static readonly Guid NotificationSource = new("9fbf120d-6301-42d9-8c58-25e699a21dbd");
    GattDeviceService? ancs;
    GattCharacteristic? notices;
    CancellationTokenSource? subscribe;

    void ForgetNotices()
    {
        subscribe?.Cancel();
        subscribe = null;
        Notices.IsChecked = false;
        NoticeState.Text = "仅限本次连接，只显示通知类别和数量。需先确认蓝牙手机，并在 iPhone 上允许共享通知。";
        var channel = notices;
        var service = ancs;
        notices = null;
        ancs = null;
        if (channel != null) channel.ValueChanged -= ReceiveNotice;
        _ = DisconnectAsync(service,channel);
    }

    static async Task DisconnectAsync(GattDeviceService? service,GattCharacteristic? channel)
    {
        try
        {
            if (channel != null)
                await channel.WriteClientCharacteristicConfigurationDescriptorAsync(
                    GattClientCharacteristicConfigurationDescriptorValue.None).AsTask().WaitAsync(TimeSpan.FromSeconds(2));
        }
        catch (Exception) { }
        finally { service?.Dispose(); }
    }

    async void NoticeClick(object sender,RoutedEventArgs e)
    {
        if (Notices.IsChecked != true) { ForgetNotices(); return; }
        var device = peer;
        if (second || !Live || confirmed == null || device == null)
        {
            Notices.IsChecked = false;
            NoticeState.Text = "请先确认蓝牙手机，点「控制鼠标」，再按 Esc 回到设置。";
            return;
        }
        using var wait = new CancellationTokenSource(TimeSpan.FromSeconds(15));
        subscribe = wait;
        NoticeState.Text = "正在请求 iPhone 通知权限…";
        try
        {
            var found = await device.GetGattServicesForUuidAsync(Ancs,BluetoothCacheMode.Uncached).AsTask(wait.Token);
            if (subscribe != wait || found.Status != GattCommunicationStatus.Success || found.Services.Count != 1)
            {
                foreach (var service in found.Services) service.Dispose();
                throw new InvalidOperationException();
            }
            ancs = found.Services[0];
            var result = await ancs.GetCharacteristicsForUuidAsync(NotificationSource).AsTask(wait.Token);
            if (subscribe != wait || result.Status != GattCommunicationStatus.Success || result.Characteristics.Count != 1)
                throw new InvalidOperationException();
            notices = result.Characteristics[0];
            notices.ValueChanged += ReceiveNotice;
            var status = await notices.WriteClientCharacteristicConfigurationDescriptorAsync(
                GattClientCharacteristicConfigurationDescriptorValue.Notify).AsTask(wait.Token);
            if (subscribe != wait) return;
            if (status != GattCommunicationStatus.Success) throw new InvalidOperationException();
            NoticeState.Text = "已连接，等待新通知。关闭后不再接收。";
        }
        catch (Exception)
        {
            if (subscribe != wait) return;
            ForgetNotices();
            NoticeState.Text = "手机未提供通知服务，或共享未获允许。请检查 iPhone 蓝牙设备设置。";
        }
        finally { if (subscribe == wait) subscribe = null; }
    }

    void ReceiveNotice(GattCharacteristic sender,GattValueChangedEventArgs args)
    {
        CryptographicBuffer.CopyToByteArray(args.CharacteristicValue,out var bytes);
        var message = NotificationSummary.Decode(bytes);
        if (message == null) return;
        Dispatcher.InvokeAsync(() =>
        {
            if (sender != notices || confirmed == null || !HasRecentVideo || !IsActive) return;
            NoticeState.Text = message;
            Hint(message);
        });
    }
}
