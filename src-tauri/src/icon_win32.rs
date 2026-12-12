//! Use the window's own icon, not a file, title, screenshot or shell association.
use super::{same_access, unmatte, Access, App, Grants, BYTES, EDGE};
use crate::foreground;
use std::{mem::size_of, os::windows::io::{AsRawHandle, FromRawHandle, OwnedHandle}, ptr::null_mut};
use windows_sys::Win32::{
    Foundation::{HANDLE, HWND},
    Graphics::Gdi::{CreateCompatibleDC, CreateDIBSection, DeleteDC, DeleteObject, GdiFlush,
        SelectObject, BITMAPINFO, BITMAPINFOHEADER, BI_RGB, DIB_RGB_COLORS},
    Security::{GetSidSubAuthority, GetSidSubAuthorityCount, GetTokenInformation, IsValidSid,
        TokenElevation, TokenIntegrityLevel, TokenSessionId, TokenStatistics, TOKEN_ELEVATION,
        TOKEN_MANDATORY_LABEL, TOKEN_QUERY, TOKEN_STATISTICS},
    System::Threading::{GetCurrentProcess, OpenProcessToken},
    UI::WindowsAndMessaging::{CopyImage, DestroyIcon, DrawIconEx, SendMessageTimeoutW,
        DI_NORMAL, GCLP_HICON, GCLP_HICONSM, HICON, ICON_BIG, ICON_SMALL, IMAGE_ICON,
        SMTO_ABORTIFHUNG, SMTO_BLOCK, SMTO_ERRORONEXIT, WM_GETICON},
};
#[cfg(target_pointer_width="64")]
use windows_sys::Win32::UI::WindowsAndMessaging::GetClassLongPtrW;
#[cfg(target_pointer_width="32")]
use windows_sys::Win32::UI::WindowsAndMessaging::GetClassLongW as GetClassLongPtrW;

pub(super) fn collect(grants: Grants, wanted: Option<App>) -> Option<(App, Option<Vec<u8>>)> {
    foreground::inspect_foreground(|hwnd, process, image, current| {
        let Some(app) = grants.identify(image) else {
            // No additional process, security token or icon access for an ungranted app.
            return crate::context::checked_app(image).map(|_| (App::Other, None));
        };
        if !same_access(facts(unsafe { GetCurrentProcess() }), facts(process)) || !current() {
            return None;
        }
        let pixels = if Some(app) == wanted { window_pixels(hwnd, current) } else { None };
        Some((app, pixels))
    })
}

fn facts(process: HANDLE) -> Option<Access> {
    // SAFETY: process is borrowed for this synchronous probe. The token is read-only and
    // owned here. Each information class is paired with its SDK type; the integrity SID
    // points inside the live, pointer-aligned local buffer and never leaves this function.
    unsafe {
        let mut raw = null_mut();
        if OpenProcessToken(process, TOKEN_QUERY, &mut raw) == 0 { return None; }
        let token = OwnedHandle::from_raw_handle(raw);
        let mut used = 0;
        macro_rules! query {
            ($class:expr, $dest:ident) => {
                if GetTokenInformation(token.as_raw_handle(), $class, std::ptr::addr_of_mut!($dest).cast(),
                    std::mem::size_of_val(&$dest) as u32, &mut used) == 0 { return None; }
            };
        }
        let mut elevated = TOKEN_ELEVATION::default();
        let mut stats = TOKEN_STATISTICS::default();
        let mut session = 0u32;
        let mut label = [0usize; 32];
        query!(TokenElevation, elevated);
        query!(TokenStatistics, stats);
        query!(TokenSessionId, session);
        query!(TokenIntegrityLevel, label);
        let sid = (*label.as_ptr().cast::<TOKEN_MANDATORY_LABEL>()).Label.Sid;
        if sid.is_null() || IsValidSid(sid) == 0 { return None; }
        let count = *GetSidSubAuthorityCount(sid);
        if count == 0 { return None; }
        Some(Access {
            session,
            logon: (stats.AuthenticationId.HighPart, stats.AuthenticationId.LowPart),
            integrity: *GetSidSubAuthority(sid, u32::from(count - 1)),
            elevated: elevated.TokenIsElevated != 0,
        })
    }
}

fn window_pixels(hwnd: HWND, current: &dyn Fn() -> bool) -> Option<Vec<u8>> {
    // SAFETY: query just this verified foreground window, never broadcast. Try its large
    // icon, then small. A timeout/failure stops immediately. The source icon is borrowed:
    // CopyImage without LR_COPYFROMRESOURCE or LR_COPYRETURNORG gives an owned 32px copy.
    unsafe {
        for (size, class) in [(ICON_BIG, GCLP_HICON), (ICON_SMALL, GCLP_HICONSM)] {
            if !current() { return None; }
            let mut icon = 0usize;
            let flags = SMTO_BLOCK | SMTO_ERRORONEXIT | SMTO_ABORTIFHUNG;
            if SendMessageTimeoutW(hwnd, WM_GETICON, size as usize, 0, flags, 35, &mut icon) == 0 || !current() {
                return None;
            }
            if icon == 0 { icon = GetClassLongPtrW(hwnd, class) as usize; }
            if icon == 0 { continue; }
            let copy = CopyImage(icon as HICON, IMAGE_ICON, EDGE as i32, EDGE as i32, 0);
            if copy.is_null() { continue; }
            let result = render(copy);
            DestroyIcon(copy);
            return result;
        }
        None
    }
}

fn render(icon: HICON) -> Option<Vec<u8>> {
    let side = EDGE as i32;
    let info = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: side, biHeight: -side, biPlanes: 1, biBitCount: 32, biCompression: BI_RGB,
            ..Default::default()
        },
        ..Default::default()
    };
    // SAFETY: private memory DC only, exactly EDGE x EDGE x 4 bytes with no row padding.
    // Flush GDI before accessing its bytes. No early returns after allocation until cleanup.
    unsafe {
        let dc = CreateCompatibleDC(null_mut());
        if dc.is_null() { return None; }
        let mut bits = null_mut();
        let bitmap = CreateDIBSection(dc, &info, DIB_RGB_COLORS, &mut bits, null_mut(), 0);
        let old = if bitmap.is_null() { null_mut() } else { SelectObject(dc, bitmap) };
        let draw = |fill: u8| {
            std::ptr::write_bytes(bits.cast::<u8>(), fill, BYTES);
            let ok = DrawIconEx(dc, 0, 0, icon, side, side, 0, null_mut(), DI_NORMAL);
            if GdiFlush() == 0 || ok == 0 { return None; }
            let mut data = [0u8; BYTES];
            std::ptr::copy_nonoverlapping(bits.cast::<u8>(), data.as_mut_ptr(), BYTES);
            Some(data)
        };
        let result = if !old.is_null() && !bits.is_null() {
            draw(0).and_then(|black| unmatte(&black, &draw(255)?))
        } else { None };
        if !old.is_null() { SelectObject(dc, old); }
        DeleteDC(dc);
        if !bitmap.is_null() { DeleteObject(bitmap); }
        result
    }
}

#[cfg(test)]
#[path = "../tests/icons/windows.rs"]
mod tests;
