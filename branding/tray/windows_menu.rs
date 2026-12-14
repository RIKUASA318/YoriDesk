use crate::client::translate;
use crate::platform::{wide_string, REACH_WINDOW_TITLE};
use hbb_common::{anyhow::Context, ResultType};
use std::{fs, process::Command, ptr::null_mut};
use tray_icon::menu::{ContextMenu, Menu, MenuId, MenuItem, PredefinedMenuItem};
use winapi::um::winuser::*;

// Draw on the native popup, keeping Windows keyboard navigation, dismissal,
// accessibility labels and the original command IDs. The stock text menu is
// still usable in high contrast or if the window subclass cannot be installed.
use winapi::{
    shared::{minwindef::{LPARAM, LRESULT, UINT, WPARAM}, windef::{HDC, HMENU, HWND, RECT}},
    um::{
        commctrl::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass},
        shellscalingapi::{GetDpiForMonitor, MDT_EFFECTIVE_DPI},
        wingdi::*,
    },
};

const ROWS: [(&str, &str); 5] = [
    ("Show main window", "\u{E80F}"),
    ("Lock this computer", "\u{E72E}"),
    ("Help and feedback", "\u{E90A}"),
    ("Check for updates", "\u{E895}"),
    ("Quit", "\u{E7E8}"),
];

pub(super) fn style(hwnd: HWND, menu: &Menu) {
    // No borrowed Rust data crosses the callback boundary. The tray owns
    // the menu and its HWND for the lifetime of this subclass.
    unsafe {
        let popup = menu.hpopupmenu() as HMENU;
        if SetWindowSubclass(hwnd, Some(menu_proc), 1, popup as usize) != 0 {
            prepare_popup(popup);
        }
    }
}

unsafe fn menu_dpi() -> i32 {
    let mut cursor = std::mem::zeroed();
    GetCursorPos(&mut cursor);
    let monitor = MonitorFromPoint(cursor, MONITOR_DEFAULTTONEAREST);
    let (mut x, mut y) = (96, 96);
    if GetDpiForMonitor(monitor, MDT_EFFECTIVE_DPI, &mut x, &mut y) == 0 {
        x.clamp(96, 768) as i32
    } else {
        96
    }
}

// The tray has its own process. Query the shell preference on each open,
// including after a live switch between light and dark Windows themes.
fn dark_menu() -> bool {
    use winreg::{enums::HKEY_CURRENT_USER, RegKey};
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey(r"Software\Microsoft\Windows\CurrentVersion\Themes\Personalize")
        .and_then(|key| key.get_value::<u32, _>("AppsUseLightTheme"))
        .unwrap_or(1) == 0
}

const DARK: usize = 1 << 7;
const LAST: usize = 1 << 6;
const INDEX: usize = 0x3f;
const SEPARATOR: usize = 5;
const ROW_HEIGHT: i32 = 30;
const MIN_CONTENT_WIDTH: i32 = 120;
const EDGE_PAD: i32 = 4;
const CORNER_DIAMETER: i32 = 18;
const CAPTION_SIZE: i32 = 13;

fn px(n: i32, dpi: i32) -> i32 {
    (n * dpi + 48) / 96
}

// Let the Windows 11 compositor antialias the edge against the real desktop.
// A custom region disables compositor rounding, so only apply one on fallback.
#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(hwnd: HWND, attribute: u32, value: *const u32, size: u32) -> i32;
}

unsafe fn native_corners(window: HWND) -> bool {
    const DWMWA_WINDOW_CORNER_PREFERENCE: u32 = 33;
    const DWMWCP_ROUND: u32 = 2;
    DwmSetWindowAttribute(window, DWMWA_WINDOW_CORNER_PREFERENCE, &DWMWCP_ROUND, 4) == 0
}

// The native popup is a separate window. Clip its stock square frame, not
// the tray owner or just the hover highlight. A failed call leaves it usable.
unsafe fn round_popup(window: HWND, menu: HMENU) {
    if window.is_null() || SendMessageW(window, MN_GETHMENU, 0, 0) as HMENU != menu {
        return;
    }
    let mut first: MENUITEMINFOW = std::mem::zeroed();
    first.cbSize = std::mem::size_of::<MENUITEMINFOW>() as u32;
    first.fMask = MIIM_DATA | MIIM_FTYPE;
    if GetMenuItemInfoW(menu, 0, 1, &mut first) == 0 || first.fType & MFT_OWNERDRAW == 0 {
        return;
    }
    if native_corners(window) {
        return;
    }
    let mut r: RECT = std::mem::zeroed();
    if GetWindowRect(window, &mut r) == 0 {
        return;
    }
    let (width, height) = (r.right - r.left, r.bottom - r.top);
    let diameter = px(CORNER_DIAMETER, (first.dwItemData >> 8) as i32);
    let inset = 3; // Standard non-client frame of the Win32 popup.
    if width <= diameter + 2 * inset || height <= diameter + 2 * inset {
        return;
    }
    // WM_ENTERIDLE can repeat many times while the pointer moves.
    let mut bounds: RECT = std::mem::zeroed();
    if GetWindowRgnBox(window, &mut bounds) == COMPLEXREGION
        && bounds.left == inset && bounds.right == width - inset
        && bounds.top == inset && bounds.bottom == height - inset
    {
        return;
    }
    let region = CreateRoundRectRgn(inset, inset, width - inset + 1, height - inset + 1,
        diameter, diameter);
    // Windows takes ownership only on success.
    if !region.is_null() && SetWindowRgn(window, region, 1) == 0 {
        DeleteObject(region as _);
    }
}

unsafe fn prepare_popup(menu: HMENU) {
    let mut hc: HIGHCONTRASTW = std::mem::zeroed();
    hc.cbSize = std::mem::size_of::<HIGHCONTRASTW>() as u32;
    SystemParametersInfoW(SPI_GETHIGHCONTRAST, hc.cbSize, &mut hc as *mut _ as _, 0);
    let custom = hc.dwFlags & HCF_HIGHCONTRASTON == 0;
    let dpi = menu_dpi() as usize;
    let theme = if custom && dark_menu() { DARK } else { 0 };
    // Only the destructive command needs a divider. Keep native menu
    // semantics and recompute metrics when moving between monitors.
    let count = GetMenuItemCount(menu);
    for (pos, index) in [0, 1, 2, 3, SEPARATOR, 4].iter().copied().take(count.max(0) as usize).enumerate() {
        let mut info: MENUITEMINFOW = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MENUITEMINFOW>() as u32;
        info.fMask = MIIM_FTYPE | MIIM_DATA;
        info.fType = if index == SEPARATOR { MFT_SEPARATOR } else { MFT_STRING };
        if custom {
            info.fType |= MFT_OWNERDRAW;
        }
        let last = if pos + 1 == count as usize { LAST } else { 0 };
        info.dwItemData = (dpi << 8) | theme | last | index;
        SetMenuItemInfoW(menu, pos as u32, 1, &info);
    }
}

unsafe extern "system" fn menu_proc(
    hwnd: HWND, msg: UINT, w: WPARAM, l: LPARAM, id: usize, popup: usize,
) -> LRESULT {
    match msg {
        WM_INITMENUPOPUP if w == popup => prepare_popup(popup as HMENU),
        WM_ENTERIDLE if w == MSGF_MENU as usize && l != 0 => {
            round_popup(l as HWND, popup as HMENU);
        }
        WM_MEASUREITEM if l != 0 => {
            let item = &mut *(l as *mut MEASUREITEMSTRUCT);
            if item.CtlType == ODT_MENU {
                let dpi = ((item.itemData >> 8) as i32).clamp(96, 768);
                let index = item.itemData & INDEX;
                let height = match index {
                    SEPARATOR => 7,
                    _ if index == 0 || item.itemData & LAST != 0 => ROW_HEIGHT + EDGE_PAD,
                    _ => ROW_HEIGHT,
                };
                item.itemWidth = row_width(index, dpi) as u32;
                item.itemHeight = px(height, dpi) as u32;
                return 1;
            }
        }
        WM_DRAWITEM if l != 0 => {
            let item = &*(l as *const DRAWITEMSTRUCT);
            if item.CtlType == ODT_MENU && item.hwndItem as usize == popup {
                let index = item.itemData & INDEX;
                if index == 0 && item.itemAction & ODA_DRAWENTIRE != 0 {
                    // Some themes use an offscreen DC. WM_ENTERIDLE covers those.
                    round_popup(WindowFromDC(item.hDC), popup as HMENU);
                }
                if index == SEPARATOR {
                    paint_row(item, "", "");
                    return 1;
                }
                if let Some(&(label, glyph)) = ROWS.get(index) {
                    paint_row(item, label, glyph);
                    return 1;
                }
            }
        }
        WM_NCDESTROY => {
            RemoveWindowSubclass(hwnd, Some(menu_proc), id);
        }
        _ => {}
    }
    DefSubclassProc(hwnd, msg, w, l)
}

unsafe fn draw_label(dc: HDC, mut rect: RECT, text: &str, face: &str, size: i32, color: u32, align: UINT) -> i32 {
    let mut font: LOGFONTW = std::mem::zeroed();
    font.lfHeight = -size;
    font.lfQuality = ANTIALIASED_QUALITY as u8;
    font.lfCharSet = DEFAULT_CHARSET as u8;
    for (dest, ch) in font.lfFaceName.iter_mut().zip(face.encode_utf16()) {
        *dest = ch;
    }
    let handle = CreateFontIndirectW(&font);
    let previous = SelectObject(dc, handle as _);
    if align != DT_CALCRECT {
        SetTextColor(dc, color);
    }
    let text = wide_string(text);
    let flags = if align == DT_CALCRECT { align } else { align | DT_VCENTER | DT_END_ELLIPSIS };
    DrawTextW(dc, text.as_ptr(), -1, &mut rect, flags | DT_SINGLELINE | DT_NOPREFIX);
    SelectObject(dc, previous);
    DeleteObject(handle as _);
    rect.right - rect.left
}

fn caption_face(caption: &str) -> &'static str {
    if caption.is_ascii() {
        "Segoe UI"
    } else if caption.chars().any(|c| ('ぁ'..='ヿ').contains(&c)) {
        "Yu Gothic UI"
    } else {
        "Microsoft YaHei UI"
    }
}

// Windows adds its own gutter. Keep short translations compact and let
// the longest localized caption expand the whole menu when necessary.
unsafe fn row_width(index: usize, dpi: i32) -> i32 {
    let base = px(MIN_CONTENT_WIDTH, dpi);
    let Some(&(label, _)) = ROWS.get(index) else { return base };
    let dc = GetDC(null_mut());
    if dc.is_null() { return base; }
    let caption = translate(label.into());
    let width = draw_label(dc, std::mem::zeroed(), &caption, caption_face(&caption),
        px(CAPTION_SIZE, dpi), 0, DT_CALCRECT);
    ReleaseDC(null_mut(), dc);
    base.max(width + px(43, dpi))
}

// GDI rounds to whole pixels. Blend just the one-pixel arc of each corner
// with its known background. Never sample pixels from other windows.
unsafe fn smooth_corners(dc: HDC, rect: RECT, radius: i32, bg: u32, fg: u32, top: bool, bottom: bool) {
    for dy in 0..radius {
        let y = (radius - dy) as f32 - 0.5;
        let edge = radius as f32 - ((radius * radius) as f32 - y * y).sqrt();
        for dx in (edge as i32 - 2).max(0)..=(edge as i32 + 2).min(radius - 1) {
            let x = (radius - dx) as f32 - 0.5;
            let coverage = (radius as f32 + 0.5 - x.hypot(y)).clamp(0.0, 1.0);
            let blend = |shift: u32| {
                let a = ((bg >> shift) & 255) as f32;
                let b = ((fg >> shift) & 255) as f32;
                (a + coverage * (b - a)).round() as u8
            };
            let color = RGB(blend(0), blend(8), blend(16));
            for x in [rect.left + dx, rect.right - 1 - dx] {
                if top { SetPixelV(dc, x, rect.top + dy, color); }
                if bottom { SetPixelV(dc, x, rect.bottom - 1 - dy, color); }
            }
        }
    }
}

unsafe fn paint_row(item: &DRAWITEMSTRUCT, label: &str, glyph: &str) {
    let dpi = (item.itemData >> 8) as i32;
    let px = |n: i32| px(n, dpi);
    let dc = item.hDC;
    let saved = SaveDC(dc);
    let selected = item.itemState & (ODS_SELECTED | ODS_HOTLIGHT) != 0;
    let mut r = item.rcItem;
    let dark = item.itemData & DARK != 0;
    let brush = GetStockObject(DC_BRUSH as _) as winapi::shared::windef::HBRUSH;
    let surface = if dark { RGB(33, 32, 49) } else { RGB(255, 255, 255) };
    // Paint just this row's portion of the one-pixel rounded outline.
    // The outer edges need contrast even against a white desktop.
    let first = item.itemData & INDEX == 0;
    let last = item.itemData & LAST != 0;
    let outline = if dark { RGB(67, 65, 88) } else { RGB(222, 222, 236) };
    SetDCBrushColor(dc, outline);
    FillRect(dc, &r, brush);
    IntersectClipRect(dc, r.left, r.top, r.right, r.bottom);
    SelectObject(dc, brush as _);
    SelectObject(dc, GetStockObject(NULL_PEN as _) as _);
    SetDCBrushColor(dc, surface);
    let curve = px(CORNER_DIAMETER) - 2;
    let top = if first { r.top + 1 } else { r.top - curve };
    // GDI's NULL_PEN leaves out one more pixel on the right and bottom.
    let bottom = if last { r.bottom } else { r.bottom + curve };
    RoundRect(dc, r.left + 1, top, r.right, bottom, curve, curve);
    if first || last {
        let inner = RECT { left: r.left + 1, top, right: r.right - 1, bottom: bottom - 1 };
        smooth_corners(dc, inner, curve / 2, outline, surface, first, last);
    }
    if label.is_empty() {
        let y = (r.top + r.bottom) / 2;
        let line = RECT { left: r.left + px(14), right: r.right - px(14), top: y, bottom: y + px(1) };
        SetDCBrushColor(dc, if dark { RGB(63, 62, 83) } else { RGB(229, 229, 242) });
        FillRect(dc, &line, brush);
        RestoreDC(dc, saved);
        return;
    }
    if first { r.top += px(EDGE_PAD); }
    if last { r.bottom -= px(EDGE_PAD); }
    let quit = label == "Quit";
    let primary = if dark { RGB(184, 166, 255) } else { RGB(89, 60, 207) };
    let danger = if dark { RGB(255, 150, 161) } else { RGB(191, 48, 68) };
    let ink = if dark { RGB(244, 243, 255) } else { RGB(28, 27, 46) };
    if selected {
        let fill = match (dark, quit) {
            (true, true) => RGB(78, 41, 58),
            (true, false) => RGB(59, 50, 98),
            (false, true) => RGB(255, 239, 241),
            (false, false) => RGB(239, 236, 255),
        };
        SetDCBrushColor(dc, fill);
        let hover = RECT { left: r.left + px(4), top: r.top + px(2),
            right: r.right - px(4), bottom: r.bottom - px(2) };
        RoundRect(dc, hover.left, hover.top, hover.right + 1, hover.bottom + 1, px(12), px(12));
        smooth_corners(dc, hover, px(6), surface, fill, true, true);
    }
    SetBkMode(dc, TRANSPARENT as i32);
    let mut icon = r;
    icon.right = r.left + px(36);
    draw_label(dc, icon, glyph, "Segoe MDL2 Assets", px(15),
        if quit { danger } else { primary }, DT_CENTER);
    let mut text = r;
    text.left += px(34);
    text.right -= px(9);
    let caption = translate(label.into());
    draw_label(dc, text, &caption, caption_face(&caption), px(CAPTION_SIZE),
        if quit { danger } else if selected { primary } else { ink }, DT_LEFT);
    RestoreDC(dc, saved);
}

pub(super) struct Actions {
    lock: MenuItem,
    help: MenuItem,
    update: MenuItem,
}

pub(super) fn populate(
    menu: &Menu,
    hide_exit: bool,
) -> ResultType<(MenuItem, Option<MenuItem>, Actions)> {
    // A native bitmap makes Windows use the bitmap dimensions instead
    // of measuring the owner-drawn content. Draw both glyph and text here.
    let item = |index: usize| MenuItem::new(translate(ROWS[index].0.into()), true, None);
    let open = item(0);
    let actions = Actions {
        lock: item(1),
        help: item(2),
        update: item(3),
    };
    menu.append_items(&[
        &open,
        &actions.lock,
        &actions.help,
        &actions.update,
    ])?;
    let exit = if hide_exit {
        None
    } else {
        let exit = item(4);
        menu.append_items(&[&PredefinedMenuItem::separator(), &exit])?;
        Some(exit)
    };
    Ok((open, exit, actions))
}

fn message(text: &str, flags: u32) -> i32 {
    let text = wide_string(&translate(text.into()));
    let title = wide_string(REACH_WINDOW_TITLE);
    unsafe { MessageBoxW(null_mut(), text.as_ptr(), title.as_ptr(), flags | MB_SETFOREGROUND) }
}

pub(super) fn quit() -> bool {
    if message(
        "Quit YoriDesk and disconnect this computer?",
        MB_YESNO | MB_DEFBUTTON2 | MB_ICONQUESTION,
    ) != IDYES {
        return false;
    }
    if let Err(err) = stop_service() {
        hbb_common::log::warn!("Tray exit: {err}");
        message("Could not stop YoriDesk. The tray is still open.", MB_OK | MB_ICONWARNING);
        return false;
    }
    let class = wide_string(crate::platform::FLUTTER_RUNNER_WIN32_WINDOW_CLASS);
    let title = wide_string(REACH_WINDOW_TITLE);
    unsafe {
        let window = FindWindowW(class.as_ptr(), title.as_ptr());
        if !window.is_null() {
            PostMessageW(window, WM_CLOSE, 0, 0);
        }
    }
    true
}

// Stop only this run. Leave service registration, pairing and login startup intact.
fn stop_service() -> ResultType<()> {
    use std::time::{Duration, Instant};
    use windows_service::{
        service::{ServiceAccess, ServiceState},
        service_manager::{ServiceManager, ServiceManagerAccess},
        Error,
    };
    let manager = ServiceManager::local_computer(None::<&str>, ServiceManagerAccess::CONNECT)?;
    let name = crate::get_app_name();
    let query = match manager.open_service(&name, ServiceAccess::QUERY_STATUS) {
        Ok(service) => service,
        Err(Error::Winapi(e)) if e.raw_os_error() == Some(1060) => return Ok(()),
        Err(e) => return Err(e.into()),
    };
    match query.query_status()?.current_state {
        ServiceState::Stopped => return Ok(()),
        ServiceState::StopPending => (),
        _ => {
            match manager.open_service(&name, ServiceAccess::STOP).and_then(|svc| svc.stop()) {
                Ok(_) => (),
                Err(Error::Winapi(e)) if e.raw_os_error() == Some(1062) => return Ok(()),
                Err(Error::Winapi(e)) if e.raw_os_error() == Some(5) => {
                    let mut buf = [0u16; 260];
                    let n = unsafe {
                        winapi::um::sysinfoapi::GetSystemDirectoryW(buf.as_mut_ptr(), buf.len() as u32)
                    } as usize;
                    hbb_common::anyhow::ensure!(n > 0 && n < buf.len(), "Missing system directory");
                    let sc = std::path::PathBuf::from(String::from_utf16(&buf[..n])?).join("sc.exe");
                    hbb_common::anyhow::ensure!(
                        crate::platform::run_uac(&sc.to_string_lossy(), &format!("stop \"{}\"", name))?,
                        "Service stop was cancelled"
                    );
                }
                Err(e) => return Err(e.into()),
            }
        }
    }
    let deadline = Instant::now() + Duration::from_secs(10);
    while query.query_status()?.current_state != ServiceState::Stopped {
        hbb_common::anyhow::ensure!(Instant::now() < deadline, "Service did not stop");
        std::thread::sleep(Duration::from_millis(100));
    }
    Ok(())
}

impl Actions {
    pub(super) fn handle(&self, id: &MenuId) {
        if id == self.lock.id() {
            crate::platform::lock_screen();
        } else if id == self.help.id() {
            let url = wide_string("https://rikuasa318.github.io/YoriDesk/faq.html");
            let result = unsafe {
                winapi::um::shellapi::ShellExecuteW(null_mut(), std::ptr::null(), url.as_ptr(),
                    std::ptr::null(), std::ptr::null(), SW_SHOWNORMAL)
            };
            if result as isize <= 32 {
                message("Could not open help and feedback.", MB_OK | MB_ICONWARNING);
            }
        } else if id == self.update.id() {
            std::thread::spawn(|| {
                if let Err(err) = check_update() {
                    hbb_common::log::warn!("Tray update: {err}");
                    message("Could not start the update checker.", MB_OK | MB_ICONWARNING);
                }
            });
        }
    }
}

// Like the About page, run the updater from a temporary copy so the installer
// can replace the installed helper while the update dialog is open.
fn check_update() -> ResultType<()> {
    let executable = std::env::current_exe()?;
    let root = executable.parent().context("Missing application directory")?;
    let dir = std::env::temp_dir().join(format!("YoriCheck-{}", uuid::Uuid::new_v4()));
    fs::create_dir(&dir)?;
    let copy = dir.join("YoriUpdate.exe");
    let mut command = Command::new(&copy);
    command.arg("--root").arg(root);
    let lang = crate::common::get_local_option("lang");
    if !lang.is_empty() && lang != "default" {
        command.env("REACH_UI_LANGUAGE", lang);
    }
    let result = fs::copy(root.join("YoriUpdate.exe"), &copy)
        .and_then(|_| command.status());
    let _ = fs::remove_file(copy);
    let _ = fs::remove_dir(dir);
    result?;
    Ok(())
}
