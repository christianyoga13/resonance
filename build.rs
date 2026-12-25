fn main() {
    #[cfg(target_os = "windows")]
    {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("ui/resonance.ico");
        res.set("ProductName", "Resonance");
        res.set("FileDescription", "Resonance Music Player");
        res.compile().expect("gagal menanamkan resource icon Windows");
    }
}
