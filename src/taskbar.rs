//! Windows Taskbar Thumbnail Toolbar (`ITaskbarList3::ThumbBarAddButtons`)
//! Menampilkan tombol Previous, Play/Pause, dan Next saat icon Resonance di-hover di Windows Taskbar.

#[cfg(not(target_os = "windows"))]
use tao::event_loop::EventLoopProxy;

#[cfg_attr(not(target_os = "windows"), allow(dead_code))]
#[derive(Debug, Clone, Copy)]
pub enum TaskbarAction {
    Prev,
    PlayPause,
    Next,
}

#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::sync::OnceLock;

    use tao::event_loop::EventLoopProxy;
    use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::{
        BI_RGB, BITMAPINFO, BITMAPINFOHEADER, CreateBitmap, CreateDIBSection, DIB_RGB_COLORS,
        DeleteObject, HGDIOBJ,
    };
    use windows::Win32::System::Com::{CLSCTX_INPROC_SERVER, CoCreateInstance};
    use windows::Win32::UI::Shell::{
        DefSubclassProc, ITaskbarList3, SetWindowSubclass, THB_FLAGS, THB_ICON, THB_TOOLTIP,
        THBF_ENABLED, THBN_CLICKED, THUMBBUTTON, TaskbarList,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        CreateIconIndirect, DestroyIcon, HICON, ICONINFO, RegisterWindowMessageW, WM_COMMAND,
    };
    use windows::core::w;

    use super::TaskbarAction;

    const ID_PREV: u32 = 1001;
    const ID_PLAY_PAUSE: u32 = 1002;
    const ID_NEXT: u32 = 1003;
    const SUBCLASS_ID: usize = 0x5245_534F;

    static TASKBAR_CREATED_MSG: OnceLock<u32> = OnceLock::new();

    fn taskbar_created_msg() -> u32 {
        *TASKBAR_CREATED_MSG.get_or_init(|| unsafe {
            RegisterWindowMessageW(w!("TaskbarButtonCreated"))
        })
    }

    pub struct TaskbarController {
        hwnd: HWND,
        taskbar: ITaskbarList3,
        icon_prev: HICON,
        icon_play: HICON,
        icon_pause: HICON,
        icon_next: HICON,
    }

    impl TaskbarController {
        pub fn attach<T: 'static>(
            raw_hwnd: isize,
            proxy: EventLoopProxy<T>,
            map_event: fn(TaskbarAction) -> T,
        ) -> Option<Self> {
            let hwnd = HWND(raw_hwnd as *mut c_void);

            let taskbar: ITaskbarList3 =
                unsafe { CoCreateInstance(&TaskbarList, None, CLSCTX_INPROC_SERVER).ok()? };
            unsafe {
                taskbar.HrInit().ok()?;
            }

            let icon_prev = create_glyph_icon(Glyph::Prev)?;
            let icon_play = create_glyph_icon(Glyph::Play)?;
            let icon_pause = create_glyph_icon(Glyph::Pause)?;
            let icon_next = create_glyph_icon(Glyph::Next)?;

            let ctrl = Self {
                hwnd,
                taskbar,
                icon_prev,
                icon_play,
                icon_pause,
                icon_next,
            };

            let _ = ctrl.add_buttons(false);

            // Pasang subclass untuk menangkap klik tombol thumbnail (`WM_COMMAND` + `THBN_CLICKED`)
            let _ = taskbar_created_msg();
            let ctx = Box::new(SubclassData { proxy, map_event });
            let ctx_ptr = Box::into_raw(ctx) as usize;
            unsafe {
                let _ = SetWindowSubclass(hwnd, Some(subclass_proc::<T>), SUBCLASS_ID, ctx_ptr);
            }

            Some(ctrl)
        }

        fn add_buttons(&self, is_playing: bool) -> Result<(), ()> {
            let buttons = self.build_buttons(is_playing);
            unsafe {
                self.taskbar
                    .ThumbBarAddButtons(self.hwnd, &buttons)
                    .map_err(|_| ())
            }
        }

        pub fn set_playing(&self, is_playing: bool) {
            let mut btn = make_button(
                ID_PLAY_PAUSE,
                if is_playing { self.icon_pause } else { self.icon_play },
                if is_playing { "Pause" } else { "Play" },
            );
            let buttons = [btn];
            let _ = &mut btn;
            unsafe {
                let _ = self.taskbar.ThumbBarUpdateButtons(self.hwnd, &buttons);
            }
        }

        fn build_buttons(&self, is_playing: bool) -> [THUMBBUTTON; 3] {
            [
                make_button(ID_PREV, self.icon_prev, "Previous"),
                make_button(
                    ID_PLAY_PAUSE,
                    if is_playing { self.icon_pause } else { self.icon_play },
                    if is_playing { "Pause" } else { "Play" },
                ),
                make_button(ID_NEXT, self.icon_next, "Next"),
            ]
        }
    }

    impl Drop for TaskbarController {
        fn drop(&mut self) {
            unsafe {
                let _ = DestroyIcon(self.icon_prev);
                let _ = DestroyIcon(self.icon_play);
                let _ = DestroyIcon(self.icon_pause);
                let _ = DestroyIcon(self.icon_next);
            }
        }
    }

    struct SubclassData<T: 'static> {
        proxy: EventLoopProxy<T>,
        map_event: fn(TaskbarAction) -> T,
    }

    unsafe extern "system" fn subclass_proc<T: 'static>(
        hwnd: HWND,
        msg: u32,
        wparam: WPARAM,
        lparam: LPARAM,
        _uidsubclass: usize,
        dwrefdata: usize,
    ) -> LRESULT {
        if msg == WM_COMMAND && dwrefdata != 0 {
            let hi = ((wparam.0 >> 16) & 0xFFFF) as u32;
            let lo = (wparam.0 & 0xFFFF) as u32;
            if hi == THBN_CLICKED {
                let action = match lo {
                    ID_PREV => Some(TaskbarAction::Prev),
                    ID_PLAY_PAUSE => Some(TaskbarAction::PlayPause),
                    ID_NEXT => Some(TaskbarAction::Next),
                    _ => None,
                };
                if let Some(act) = action {
                    let data = unsafe { &*(dwrefdata as *const SubclassData<T>) };
                    let _ = data.proxy.send_event((data.map_event)(act));
                    return LRESULT(0);
                }
            }
        }
        unsafe { DefSubclassProc(hwnd, msg, wparam, lparam) }
    }

    fn make_button(id: u32, icon: HICON, tip: &str) -> THUMBBUTTON {
        let mut sz_tip = [0u16; 260];
        for (i, ch) in tip.encode_utf16().take(259).enumerate() {
            sz_tip[i] = ch;
        }
        THUMBBUTTON {
            dwMask: THB_ICON | THB_TOOLTIP | THB_FLAGS,
            iId: id,
            iBitmap: 0,
            hIcon: icon,
            szTip: sz_tip,
            dwFlags: THBF_ENABLED,
        }
    }

    #[derive(Clone, Copy)]
    enum Glyph {
        Prev,
        Play,
        Pause,
        Next,
    }

    /// Membuat 16x16 32-bit BGRA HICON vektor sederhana untuk tombol Taskbar Thumbnail.
    fn create_glyph_icon(glyph: Glyph) -> Option<HICON> {
        const SIZE: i32 = 16;
        let mut bmi = BITMAPINFO::default();
        bmi.bmiHeader = BITMAPINFOHEADER {
            biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: SIZE,
            biHeight: -SIZE, // top-down
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        };

        let mut bits: *mut c_void = std::ptr::null_mut();
        let hbm_color =
            unsafe { CreateDIBSection(None, &bmi, DIB_RGB_COLORS, &mut bits, None, 0).ok()? };
        if bits.is_null() {
            unsafe {
                let _ = DeleteObject(HGDIOBJ(hbm_color.0));
            }
            return None;
        }

        let pixels =
            unsafe { std::slice::from_raw_parts_mut(bits as *mut u32, (SIZE * SIZE) as usize) };
        pixels.fill(0);

        // Warna ikon putih lembut (#E6E9EF) dalam format BGRA premultiplied (0xAA_RR_GG_BB)
        const FG: u32 = 0xFF_E6_E9_EF;

        for y in 0..SIZE {
            for x in 0..SIZE {
                let on = match glyph {
                    Glyph::Play => {
                        let dy = (y - 7).abs();
                        x >= 4 && x <= 12 && dy <= ((12 - x) * 5) / 8
                    }
                    Glyph::Pause => {
                        (y >= 3 && y <= 12) && ((x >= 4 && x <= 6) || (x >= 9 && x <= 11))
                    }
                    Glyph::Prev => {
                        let bar = (x >= 3 && x <= 4) && (y >= 3 && y <= 12);
                        let dy = (y - 7).abs();
                        let tri = x >= 6 && x <= 12 && dy <= ((x - 6) * 5) / 6;
                        bar || tri
                    }
                    Glyph::Next => {
                        let bar = (x >= 11 && x <= 12) && (y >= 3 && y <= 12);
                        let dy = (y - 7).abs();
                        let tri = x >= 3 && x <= 9 && dy <= ((9 - x) * 5) / 6;
                        bar || tri
                    }
                };
                if on {
                    pixels[(y * SIZE + x) as usize] = FG;
                }
            }
        }

        let mask_bytes = [0u8; 32];
        let hbm_mask = unsafe { CreateBitmap(SIZE, SIZE, 1, 1, Some(mask_bytes.as_ptr() as _)) };

        let icon_info = ICONINFO {
            fIcon: true.into(),
            xHotspot: 0,
            yHotspot: 0,
            hbmMask: hbm_mask,
            hbmColor: hbm_color,
        };

        let icon = unsafe { CreateIconIndirect(&icon_info).ok() };
        unsafe {
            let _ = DeleteObject(HGDIOBJ(hbm_color.0));
            let _ = DeleteObject(HGDIOBJ(hbm_mask.0));
        }
        icon
    }
}

#[cfg(target_os = "windows")]
pub use imp::TaskbarController;

#[cfg(not(target_os = "windows"))]
pub struct TaskbarController;

#[cfg(not(target_os = "windows"))]
#[allow(dead_code)]
impl TaskbarController {
    pub fn attach<T: 'static>(
        _raw_hwnd: isize,
        _proxy: EventLoopProxy<T>,
        _map_event: fn(TaskbarAction) -> T,
    ) -> Option<Self> {
        None
    }

    pub fn set_playing(&self, _is_playing: bool) {}
}
