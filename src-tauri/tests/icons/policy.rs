use super::*;

fn path(s: &str) -> Vec<u16> {
    s.encode_utf16().collect()
}

#[test]
fn no_inherited_or_blanket_consent_and_only_exact_file_names() {
    let mut g = Gate::default();
    let wechat = path(r"C:\Synthetic\WeChat.EXE");
    let codex = path(r"D:\Synthetic\Codex.exe");
    assert_eq!(g.grants.identify(&wechat), None);
    g.set(true, false);
    assert_eq!(g.grants.identify(&wechat), Some(App::Wechat));
    assert_eq!(g.grants.identify(&path(r"C:\x\WEIXIN.EXE")), Some(App::Wechat));
    assert_eq!(g.grants.identify(&codex), None);
    g.set(false, true);
    assert_eq!(g.grants.identify(&wechat), None);
    assert_eq!(g.grants.identify(&codex), Some(App::Codex));
    g.set(true, true);
    for s in [
        r"C:\dir\fake-codex.exe", r"C:\dir\wechat.exe.txt", r"C:\dir\WeChatAppEx.exe",
        r"C:\dir\Code.exe", r"C:\dir\Weixin.exe:meta", r"C:\dir\Сodex.exe",
        r"\\remote\share\wechat.exe", r"\\?\C:\dir\Codex.exe", "Codex.exe",
        "C:\\dir\\Codex.exe\0", "C:\\dir\\Codex.exe ", "",
    ] {
        assert_eq!(g.grants.identify(&path(s)), None);
    }
}

#[test]
fn deactivated_hidden_and_throttled_ticks_collect_nothing() {
    let mut g = Gate::default();
    let never = |_, _| panic!("unexpected OS access");
    assert!(g.tick(0, true, never).is_none());
    g.set(true, true);
    assert!(g.tick(0, true, |_, wanted| {
        assert_eq!(wanted, None);
        Some((App::Codex, None))
    }).is_none());
    assert!(g.tick(1799, true, never).is_none());
    assert!(g.tick(2000, false, never).is_none());
    assert!(g.tick(4000, true, never).is_none());
    g.set(true, false);
    g.set(false, false);
    assert!(g.tick(6000, true, never).is_none());
}

#[test]
fn transitions_require_two_samples_before_one_bounded_read_and_no_cooldown_replay() {
    let mut g = Gate::default();
    g.set(true, true);
    let mut reads = 0;
    let mut sample = |at, app: Option<App>| g.tick(at, true, |_, wanted| {
        app.map(|id| {
            let pixels = (wanted == Some(id)).then(|| {
                reads += 1;
                vec![7; 4096]
            });
            (id, pixels)
        })
    });
    assert!(sample(0, Some(App::Codex)).is_none());
    assert!(sample(8000, Some(App::Codex)).is_none()); // stale first sample
    let icon = sample(10000, Some(App::Codex)).unwrap();
    assert_eq!((icon.app, icon.width, icon.height), ("codex", 32, 32));
    assert_eq!(icon.rgba.unwrap(), vec![7; 4096]);
    assert!(sample(12000, Some(App::Codex)).is_none());
    assert!(sample(14000, Some(App::Wechat)).is_none());
    assert!(sample(16000, Some(App::Wechat)).is_none()); // consumed
    assert!(sample(44000, Some(App::Wechat)).is_none());
    assert!(sample(46000, Some(App::Wechat)).is_none());
    assert!(sample(48000, Some(App::Other)).is_none());
    assert!(sample(50000, Some(App::Other)).is_none());
    assert!(sample(52000, Some(App::Wechat)).is_none());
    assert_eq!(sample(54000, Some(App::Wechat)).unwrap().app, "wechat");
    assert_eq!(reads, 2);
}

#[test]
fn changed_consent_drops_pending_candidate_and_missing_or_bad_pixels_are_generic() {
    for pixels in [None, Some(vec![0; 4095]), Some(vec![1; 4097])] {
        let mut g = Gate::default();
        g.set(true, true);
        assert!(g.tick(0, true, |_, _| Some((App::Codex, None))).is_none());
        g.set(false, true);
        assert!(g.tick(2200, true, |_, _| Some((App::Codex, None))).is_none());
        let icon = g.tick(4300, true, |_, _| Some((App::Codex, pixels))).unwrap();
        assert_eq!(icon.app, "codex");
        assert!(icon.rgba.is_none());
    }
}

#[test]
fn deny_missing_different_or_elevated_security_contexts() {
    let a = Access { session: 2, logon: (1, 9), integrity: 8192, elevated: false };
    assert!(same_access(Some(a), Some(a)));
    assert!(!same_access(None, None));
    for b in [Access { session: 1, ..a }, Access { logon: (0, 9), ..a },
              Access { integrity: 4096, ..a }, Access { elevated: true, ..a }] {
        assert!(!same_access(Some(a), Some(b)));
        assert!(!same_access(Some(b), Some(a)));
    }
    let elevated = Access { elevated: true, ..a };
    assert!(!same_access(Some(elevated), Some(elevated)));
}

#[test]
fn black_and_white_mattes_recover_straight_rgba_and_ignore_untrusted_alpha_bytes() {
    let mut black = [0; 4096];
    let mut white = [255; 4096];
    assert!(unmatte(&black, &white).is_none());
    black[0..8].copy_from_slice(&[2, 5, 8, 0, 0, 32, 128, 77]);
    white[0..8].copy_from_slice(&[2, 5, 8, 34, 127, 159, 255, 1]);
    let rgba = unmatte(&black, &white).unwrap();
    assert_eq!(&rgba[..12], &[8,5,2,255, 255,64,0,128, 0,0,0,0]);
    assert_eq!(rgba.len(), 4096);
}

#[test]
fn unavailable_samples_do_not_rearm_an_icon_after_fullscreen_or_lock() {
    let mut g = Gate::default();
    g.set(true, true);
    let codex = |_: Grants, _: Option<App>| Some((App::Codex, None));
    assert!(g.tick(0, true, codex).is_none());
    assert!(g.tick(2_000, true, codex).is_some());
    for at in [4_000, 6_000, 8_000] {
        assert!(g.tick(at, true, |_, _| None).is_none());
    }
    assert!(g.tick(34_000, true, codex).is_none());
    assert!(g.tick(36_000, true, codex).is_none());
}