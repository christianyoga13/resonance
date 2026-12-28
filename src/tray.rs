#[cfg(not(target_os = "windows"))]
use tao::event_loop::EventLoopProxy;

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
#[derive(Debug, Clone, Copy)]
pub enum TrayAction {
    ShowMenu { x: i32, y: i32 },
    HideMenu,
    PlayPause,
    Prev,
    Next,
    ToggleLike,
    ToggleMute,
    ToggleMiniPlayer,
    OpenWindow,
    Quit,
}

#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;

    use tao::event_loop::EventLoopProxy;
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        BI_RGB, BITMAPINFO, BITMAPINFOHEADER, CreateBitmap, CreateDIBSection, DIB_RGB_COLORS,
        DeleteObject,
    };
    use windows::Win32::UI::Shell::{
        DefSubclassProc, NIF_ICON, NIF_MESSAGE, NIF_TIP, NIM_ADD, NIM_DELETE, NIM_MODIFY,
        NOTIFYICONDATAW, SetWindowSubclass, Shell_NotifyIconW,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIconIndirect, DestroyIcon, GetCursorPos, HICON, ICONINFO, WM_APP, WM_LBUTTONUP,
        WM_RBUTTONUP,
    };

    use super::TrayAction;

    const SUBCLASS_ID: usize = 0x5245_5354;
    const TRAY_UID: u32 = 1;
    const WM_TRAYICON: u32 = WM_APP + 42;

    struct SubclassCtx<T: 'static> {
        proxy: EventLoopProxy<T>,
        map_event: fn(TrayAction) -> T,
    }

    pub struct TrayController {
        hwnd: HWND,
        icon: HICON,
    }

    impl TrayController {
        pub fn attach<T: 'static>(
            raw_hwnd: isize,
            proxy: EventLoopProxy<T>,
            map_event: fn(TrayAction) -> T,
        ) -> Option<Self> {
            let hwnd = HWND(raw_hwnd as *mut c_void);
            let icon = create_tray_hicon()?;

            let ctx = Box::new(SubclassCtx { proxy, map_event });
            let ctx_ptr = Box::into_raw(ctx) as usize;

            unsafe {
                let _ = SetWindowSubclass(hwnd, Some(tray_subclass_proc::<T>), SUBCLASS_ID, ctx_ptr);
                let mut nid = make_nid(hwnd, icon, "Resonance");
                if !Shell_NotifyIconW(NIM_ADD, &mut nid).as_bool() {
                    let _ = DestroyIcon(icon);
                    return None;
                }
            }

            Some(Self { hwnd, icon })
        }

        pub fn update_now_playing(&self, title: &str, artist: &str) {
            let label = if title.trim().is_empty() {
                "Resonance".to_string()
            } else if artist.trim().is_empty() {
                title.to_string()
            } else {
                format!("{title} — {artist}")
            };

            unsafe {
                let mut nid = make_nid(self.hwnd, self.icon, &label);
                let _ = Shell_NotifyIconW(NIM_MODIFY, &mut nid);
            }
        }
    }

    impl Drop for TrayController {
        fn drop(&mut self) {
            unsafe {
                let mut nid = NOTIFYICONDATAW {
                    cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,
                    hWnd: self.hwnd,
                    uID: TRAY_UID,
                    ..Default::default()
                };
                let _ = Shell_NotifyIconW(NIM_DELETE, &mut nid);
                let _ = DestroyIcon(self.icon);
            }
        }
    }

    fn make_nid(hwnd: HWND, icon: HICON, tip: &str) -> NOTIFYICONDATAW {
        let mut nid = NOTIFYICONDATAW {
            cbSize: std::mem::size_of::<NOTIFYICONDATAW>() as u32,
            hWnd: hwnd,
            uID: TRAY_UID,
            uFlags: NIF_MESSAGE | NIF_ICON | NIF_TIP,
            uCallbackMessage: WM_TRAYICON,
            hIcon: icon,
            ..Default::default()
        };
        let utf16: Vec<u16> = tip.encode_utf16().take(127).collect();
        for (i, ch) in utf16.into_iter().enumerate() {
            nid.szTip[i] = ch;
        }
        nid
    }

    unsafe extern "system" fn tray_subclass_proc<T: 'static>(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _uid: usize,
        ref_data: usize,
    ) -> LRESULT {
        if msg == WM_TRAYICON && ref_data != 0 {
            let ctx = unsafe { &*(ref_data as *const SubclassCtx<T>) };
            let event = (lparam.0 & 0xFFFF) as u32;

            if event == WM_LBUTTONUP {
                let _ = ctx.proxy.send_event((ctx.map_event)(TrayAction::OpenWindow));
                return LRESULT(0);
            }

            if event == WM_RBUTTONUP {
                let mut pt = POINT::default();
                unsafe {
                    let _ = GetCursorPos(&mut pt);
                }
                let _ = ctx
                    .proxy
                    .send_event((ctx.map_event)(TrayAction::ShowMenu { x: pt.x, y: pt.y }));
                return LRESULT(0);
            }
        }

        unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
    }

    fn create_tray_hicon() -> Option<HICON> {
        let img = image::load_from_memory(include_bytes!("../ui/resonance-appicon.png")).ok()?;
        let resized = img
            .resize_exact(32, 32, image::imageops::FilterType::Lanczos3)
            .into_rgba8();
        let (w, h) = resized.dimensions();

        let bmi = BITMAPINFO {
            bmiHeader: BITMAPINFOHEADER {
                biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
                biWidth: w as i32,
                biHeight: -(h as i32),
                biPlanes: 1,
                biBitCount: 32,
                biCompression: BI_RGB.0,
                ..Default::default()
            },
            ..Default::default()
        };

        unsafe {
            let mut bits: *mut c_void = std::ptr::null_mut();
            let color_bmp =
                CreateDIBSection(None, &bmi, DIB_RGB_COLORS, &mut bits, None, 0).ok()?;
            if bits.is_null() {
                let _ = DeleteObject(color_bmp.into());
                return None;
            }

            let dst = std::slice::from_raw_parts_mut(bits as *mut u8, (w * h * 4) as usize);
            for (i, px) in resized.pixels().enumerate() {
                let off = i * 4;
                dst[off] = px[2];
                dst[off + 1] = px[1];
                dst[off + 2] = px[0];
                dst[off + 3] = px[3];
            }

            let mask_bmp = CreateBitmap(w as i32, h as i32, 1, 1, None);
            let icon_info = ICONINFO {
                fIcon: true.into(),
                xHotspot: 0,
                yHotspot: 0,
                hbmMask: mask_bmp,
                hbmColor: color_bmp,
            };
            let hicon = CreateIconIndirect(&icon_info).ok();
            let _ = DeleteObject(color_bmp.into());
            let _ = DeleteObject(mask_bmp.into());
            hicon
        }
    }
}

#[cfg(target_os = "windows")]
pub use imp::TrayController;

#[cfg(not(target_os = "windows"))]
pub struct TrayController;

#[cfg(not(target_os = "windows"))]
#[allow(dead_code)]
impl TrayController {
    pub fn attach<T: 'static>(
        _raw_hwnd: isize,
        _proxy: EventLoopProxy<T>,
        _map_event: fn(TrayAction) -> T,
    ) -> Option<Self> {
        None
    }

    pub fn update_now_playing(&self, _title: &str, _artist: &str) {}
}
