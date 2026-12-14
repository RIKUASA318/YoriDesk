use super::{bitmap_info, paint_row, px, surface_color, DARK};
use std::{cell::Cell, ptr::null_mut};
use winapi::{
    shared::windef::{HMENU, HWND, POINT, RECT, SIZE},
    um::{wingdi::*, winuser::*},
};

// Windows sends WM_ENTERIDLE on every mouse move. Render only when the
// selection or layout changes. A new popup may reuse the previous HWND.
thread_local! {
    static LAST_FRAME: Cell<Option<(usize, i32, i32, i32)>> = const { Cell::new(None) };
}

pub(super) fn reset() {
    LAST_FRAME.with(|frame| frame.set(None));
}

// GDI can clear the alpha byte on text pixels. Make the interior opaque,
// then blend the one-pixel rim and the outer arc in premultiplied BGRA.
fn mask(pixels: &mut [u32], w: i32, h: i32, radius: i32, dark: bool) {
    let edge = if dark { 0x514f65 } else { 0xdcdce4 };
    for y in 0..h {
        let dy = radius + INSET - y.min(h - 1 - y);
        for x in 0..w {
            let dx = radius + INSET - x.min(w - 1 - x);
            let color = &mut pixels[(y * w + x) as usize];
            if dx < 0 || dy < 0 {
                let nearest = dx.max(dy);
                *color = if nearest > radius { 0 } else if nearest == radius {
                    edge | 0xff000000
                } else { *color | 0xff000000 };
                continue;
            }
            let distance = (dx as f32 - 0.5).hypot(dy as f32 - 0.5);
            let coverage = (radius as f32 + 0.5 - distance).clamp(0., 1.);
            let inner = (radius as f32 - 0.5 - distance).clamp(0., 1.);
            let channel = |shift: u32| {
                let rim = ((edge >> shift) & 255) as f32;
                let fill = ((*color >> shift) & 255) as f32;
                ((rim * (coverage - inner) + fill * inner).round() as u32) << shift
            };
            *color = ((coverage * 255.).round() as u32) << 24 | channel(16) | channel(8) | channel(0);
        }
    }
}

// Cover the actual popup, including the non-client border, with a single
// premultiplied BGRA surface. No sampling or copying of the desktop.
unsafe fn present(window: HWND, menu: HMENU, bounds: RECT, dpi: i32, dark: bool, count: i32, selected: i32) -> bool {
    let (w, h) = (bounds.right - bounds.left, bounds.bottom - bounds.top);
    let mut bits = null_mut();
    let dc = CreateCompatibleDC(null_mut());
    if dc.is_null() { return false; }
    let bmp = CreateDIBSection(dc, &bitmap_info(w, h), DIB_RGB_COLORS, &mut bits, null_mut(), 0);
    if bmp.is_null() {
        DeleteDC(dc);
        return false;
    }
    let prev = SelectObject(dc, bmp as _);
    let ok = (|| {
        let mut row: DRAWITEMSTRUCT = std::mem::zeroed();
        row.hDC = dc;
        let mut info: MENUITEMINFOW = std::mem::zeroed();
        info.cbSize = std::mem::size_of::<MENUITEMINFOW>() as _;
        info.fMask = MIIM_DATA;
        let rect = RECT { left: 0, top: 0, right: w, bottom: h };
        SetDCBrushColor(dc, surface_color(dark));
        FillRect(dc, &rect, GetStockObject(DC_BRUSH as _) as _);
        for i in 0..count as u32 {
            if GetMenuItemInfoW(menu, i, 1, &mut info) == 0
                || GetMenuItemRect(window, menu, i, &mut row.rcItem) == 0 {
                return false;
            }
            OffsetRect(&mut row.rcItem, -bounds.left, -bounds.top);
            row.itemData = info.dwItemData;
            row.itemState = if i as i32 == selected { ODS_SELECTED } else { 0 };
            paint_row(&row);
        }
        GdiFlush();
        let pixels = std::slice::from_raw_parts_mut(bits as *mut u32, (w * h) as usize);
        mask(pixels, w, h, px(8, dpi), dark);
        let style = GetWindowLongW(window, GWL_EXSTYLE);
        if style & WS_EX_LAYERED as i32 == 0 {
            SetWindowLongW(window, GWL_EXSTYLE, style | WS_EX_LAYERED as i32);
        }
        let mut src = POINT { x: 0, y: 0 };
        let mut size = SIZE { cx: w, cy: h };
        let mut blend = BLENDFUNCTION { BlendOp: AC_SRC_OVER, BlendFlags: 0,
            SourceConstantAlpha: 255, AlphaFormat: AC_SRC_ALPHA };
        if UpdateLayeredWindow(window, null_mut(), null_mut(), &mut size, dc, &mut src, 0, &mut blend, ULW_ALPHA) == 0 {
            SetWindowLongW(window, GWL_EXSTYLE, style & !(WS_EX_LAYERED as i32));
            return false;
        }
        true
    })();
    SelectObject(dc, prev);
    DeleteObject(bmp as _);
    DeleteDC(dc);
    ok
}

// Each menu HWND is managed by Windows. The menu and the command routing
// stay native even when per-pixel transparency is not available.
const INSET: i32 = 3;

pub(super) unsafe fn refresh(window: HWND, menu: HMENU) {
    if window.is_null() || SendMessageW(window, MN_GETHMENU, 0, 0) as HMENU != menu {
        return;
    }
    let mut first: MENUITEMINFOW = std::mem::zeroed();
    first.cbSize = std::mem::size_of::<MENUITEMINFOW>() as u32;
    first.fMask = MIIM_DATA | MIIM_FTYPE;
    if GetMenuItemInfoW(menu, 0, 1, &mut first) == 0 || first.fType & MFT_OWNERDRAW == 0 {
        return;
    }
    let mut r: RECT = std::mem::zeroed();
    if GetWindowRect(window, &mut r) == 0 { return; }
    let (w, h) = (r.right - r.left, r.bottom - r.top);
    let dpi = (first.dwItemData >> 8) as i32;
    let diameter = px(16, dpi);
    if w <= diameter + 2 * INSET || h <= diameter + 2 * INSET || w > 4096 || h > 4096 { return; }
    let count = GetMenuItemCount(menu);
    if !(4..=6).contains(&count) { return; }
    let selected = (0..count).find(|&i| {
        GetMenuState(menu, i as u32, MF_BYPOSITION) & MF_HILITE != 0
    }).unwrap_or(-1);
    let key = Some((window as usize, w, h, selected));
    if LAST_FRAME.with(|frame| frame.replace(key) == key) { return; }
    if present(window, menu, r, dpi, first.dwItemData & DARK != 0, count, selected) { return; }
    // If layering is unavailable, clip the non-client frame itself.
    // A DWM rounding preference can succeed without clipping native menus.
    let mut bounds: RECT = std::mem::zeroed();
    if GetWindowRgnBox(window, &mut bounds) == COMPLEXREGION
        && bounds.left == INSET && bounds.right == w - INSET
        && bounds.top == INSET && bounds.bottom == h - INSET {
        return;
    }
    let region = CreateRoundRectRgn(INSET, INSET, w - INSET + 1, h - INSET + 1, diameter, diameter);
    if !region.is_null() && SetWindowRgn(window, region, 1) == 0 {
        DeleteObject(region as _);
    }
}
