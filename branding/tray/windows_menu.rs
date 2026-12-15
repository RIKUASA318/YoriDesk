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

#[path = "menu_icons.rs"]
mod menu_icons;
#[path = "menu_frame.rs"]
mod menu_frame;

const ROWS: [&str; 5] = [
    "Show main window",
    "Lock this computer",
    "Help and feedback",
    "Check for updates",
    "Quit",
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
const ROW_HEIGHT: i32 = 26;
const MIN_CONTENT_WIDTH: i32 = 102;
const EDGE_PAD: i32 = 3;
const CAPTION_SIZE: i32 = 12;
const ICON_SIZE: i32 = 16;
const SIDE_PAD: i32 = 9;
const ICON_GAP: i32 = 6;

// Measure and draw with the same individually rounded offsets. At fractional
// monitor scales the sum can differ from a single rounded total by a pixel.
fn text_start(dpi: i32) -> i32 {
    px(SIDE_PAD, dpi) + px(ICON_SIZE, dpi) + px(ICON_GAP, dpi)
}

fn px(n: i32, dpi: i32) -> i32 {
    (n * dpi + 48) / 96
}

fn surface_color(dark: bool) -> u32 {
    if dark { RGB(33, 32, 47) } else { RGB(255, 255, 255) }
}

fn bitmap_info(width: i32, height: i32) -> BITMAPINFO {
    let mut info: BITMAPINFO = unsafe { std::mem::zeroed() };
    info.bmiHeader.biSize = std::mem::size_of::<BITMAPINFOHEADER>() as _;
    info.bmiHeader.biWidth = width;
    info.bmiHeader.biHeight = -height; // Top down.
    info.bmiHeader.biPlanes = 1;
    info.bmiHeader.biBitCount = 32;
    info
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
        WM_INITMENUPOPUP if w == popup => {
            menu_frame::reset();
            prepare_popup(popup as HMENU);
        }
        WM_ENTERIDLE if w == MSGF_MENU as usize && l != 0 => {
            menu_frame::refresh(l as HWND, popup as HMENU);
        }
        WM_MEASUREITEM if l != 0 => {
            let item = &mut *(l as *mut MEASUREITEMSTRUCT);
            if item.CtlType == ODT_MENU {
                let dpi = ((item.itemData >> 8) as i32).clamp(96, 768);
                let index = item.itemData & INDEX;
                let height = match index {
                    SEPARATOR => px(7, dpi),
                    _ if index == 0 || item.itemData & LAST != 0 => px(ROW_HEIGHT, dpi) + px(EDGE_PAD, dpi),
                    _ => px(ROW_HEIGHT, dpi),
                };
                item.itemWidth = row_width(index, dpi) as u32;
                item.itemHeight = height as u32;
                return 1;
            }
        }
        WM_DRAWITEM if l != 0 => {
            let item = &*(l as *const DRAWITEMSTRUCT);
            if item.CtlType == ODT_MENU && item.hwndItem as usize == popup {
                // Keep a native paint path for the opening animation and for
                // systems that reject per-pixel transparency.
                paint_row(item);
                return 1;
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
    font.lfQuality = CLEARTYPE_QUALITY as u8;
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
    let Some(&label) = ROWS.get(index) else { return base };
    let dc = GetDC(null_mut());
    if dc.is_null() { return base; }
    let caption = translate(label.into());
    let width = draw_label(dc, std::mem::zeroed(), &caption, caption_face(&caption),
        px(CAPTION_SIZE, dpi), 0, DT_CALCRECT);
    ReleaseDC(null_mut(), dc);
    base.max(width + text_start(dpi) + px(SIDE_PAD, dpi))
}

// GDI rounds to whole pixels. Blend just the one-pixel arc of each corner
// with its known background. Never sample pixels from other windows.
unsafe fn smooth_corners(dc: HDC, rect: RECT, radius: i32, bg: u32, fg: u32) {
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
                SetPixelV(dc, x, rect.top + dy, color);
                SetPixelV(dc, x, rect.bottom - 1 - dy, color);
            }
        }
    }
}

unsafe fn paint_row(item: &DRAWITEMSTRUCT) {
    let index = item.itemData & INDEX;
    let dpi = (item.itemData >> 8) as i32;
    let px = |n: i32| px(n, dpi);
    let dc = item.hDC;
    let saved = SaveDC(dc);
    let mut r = item.rcItem;
    let dark = item.itemData & DARK != 0;
    let brush = GetStockObject(DC_BRUSH as _) as winapi::shared::windef::HBRUSH;
    let surface = surface_color(dark);
    SetDCBrushColor(dc, surface);
    FillRect(dc, &r, brush);
    if index == SEPARATOR {
        let y = (r.top + r.bottom) / 2;
        let line = RECT { left: r.left + px(SIDE_PAD), right: r.right - px(SIDE_PAD), top: y, bottom: y + 1 };
        SetDCBrushColor(dc, if dark { RGB(69, 68, 84) } else { RGB(226, 226, 234) });
        FillRect(dc, &line, brush);
    } else if let Some(&label) = ROWS.get(index) {
        if index == 0 { r.top += px(EDGE_PAD); }
        if item.itemData & LAST != 0 { r.bottom -= px(EDGE_PAD); }
        let selected = item.itemState & (ODS_SELECTED | ODS_HOTLIGHT) != 0;
        let quit = label == "Quit";
        let ink = match (dark, quit, selected) {
            (true, true, _) => RGB(255, 158, 166),
            (false, true, _) => RGB(184, 45, 63),
            (true, _, true) => RGB(212, 199, 255),
            (false, _, true) => RGB(78, 50, 188),
            (true, _, _) => RGB(244, 243, 250),
            (false, _, _) => RGB(30, 29, 47),
        };
        let fill = if selected {
            let color = match (dark, quit) {
                (true, true) => RGB(78, 41, 58),
                (true, false) => RGB(59, 50, 98),
                (false, true) => RGB(255, 239, 241),
                (false, false) => RGB(239, 236, 255),
            };
            SelectObject(dc, brush as _);
            SelectObject(dc, GetStockObject(NULL_PEN as _) as _);
            SetDCBrushColor(dc, color);
            let hover = RECT { left: r.left + px(4), top: r.top + px(1),
                right: r.right - px(4), bottom: r.bottom - px(1) };
            RoundRect(dc, hover.left, hover.top, hover.right + 1, hover.bottom + 1, px(10), px(10));
            smooth_corners(dc, hover, px(5), surface, color);
            color
        } else { surface };
        let size = px(ICON_SIZE);
        if let Some(icon) = menu_icons::icon(index, size as u32, ink, fill) {
            let x = r.left + px(SIDE_PAD);
            let y = (r.top + r.bottom - size) / 2;
            StretchDIBits(dc, x, y, size, size, 0, 0, size, size,
                icon.data().as_ptr() as _, &bitmap_info(size, size), DIB_RGB_COLORS, SRCCOPY);
        }
        SetBkMode(dc, TRANSPARENT as i32);
        r.left += text_start(dpi);
        r.right -= px(SIDE_PAD);
        let caption = translate(label.into());
        draw_label(dc, r, &caption, caption_face(&caption), px(CAPTION_SIZE), ink, DT_LEFT);
    }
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
    // Keep native item labels for screen readers and high contrast.
    let item = |index: usize| MenuItem::new(translate(ROWS[index].into()), true, None);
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
