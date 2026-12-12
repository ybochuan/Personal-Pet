#[path="../src/context.rs"]
mod context;
#[path="motion/window.rs"]
mod window;
use context::{AppKind::*,Gate,classify,checked_app,windowed};

#[test]
fn off_hidden_or_revoked_means_zero_collector_calls(){
    let mut g=Gate::default();
    let no=||panic!("collector must not execute");
    assert_eq!(g.poll(0,true,no),None);
    g.set(true);
    assert_eq!(g.poll(100,false,no),None);
    assert!(!g.enabled());
    assert_eq!(g.poll(3_000,true,no),None);
    g.set(true);
    assert_eq!(g.poll(5_000,true,||Some(Code)),None);
    g.set(false);
    assert_eq!(g.poll(9_000,true,no),None);
    g.set(true);
    assert_eq!(g.poll(12_000,true,||Some(Code)),None);
}
#[test]
fn exact_basename_only_no_denied_app_fallback(){
    let classify_str=|s:&str|classify(&s.encode_utf16().collect::<Vec<_>>());
    assert_eq!(classify_str(r"C:\Synthetic\CHrOmE.exe"),Some(Chrome));
    assert_eq!(classify_str(r"C:\Synthetic\MsEdge.exe"),Some(Edge));
    assert_eq!(classify_str(r"X:\Synthetic\Codex.EXE"),Some(Assistant));
    assert_eq!(classify_str(r"X:\Synthetic\Code.exe"),Some(Code));
    assert_eq!(classify_str(r"X:\Synthetic\LanRAG-Lite.exe"),Some(Knowledge));
    for (name,category) in [("WINWORD.EXE",Word),("EXCEL.exe",Excel),("POWERPNT.exe",Slides),
        ("QQ.exe",Qq),("WeChat.exe",Wechat),("Weixin.exe",Wechat),("explorer.exe",Explorer)] {
        assert_eq!(classify_str(name),Some(category));
    }
    for s in ["other.exe","password.exe","msedgewebview2.exe","code.exe.txt","fake-codex.exe","chrome.exe/other","chrome.exe\0",""]{
        assert_eq!(classify_str(s),None);
    }
}
#[test]
fn suppress_fullscreen_invalid_and_offscreen_bounds(){
    let display=[-1920,0,0,1080];
    for rect in [display,[-1930,-2,2,1100],[4,0,4,80],[10,10,20,20]]{
        assert!(!windowed(rect,display));
    }
    assert!(windowed([-1200,20,-180,970],display));
}
#[test]
fn rate_limited_debounced_manual_gap_and_unknown_reset(){
    let mut g=Gate::default();
    g.set(true);
    assert_eq!(g.poll(0,true,||Some(Code)),None);
    assert_eq!(g.poll(1300,true,||panic!("too soon")),None);
    assert_eq!(g.poll(2000,true,||Some(Chrome)),None);
    assert_eq!(g.poll(4000,true,||None),None);
    assert_eq!(g.poll(6000,true,||Some(Chrome)),None);
    assert_eq!(g.poll(20_000,true,||Some(Chrome)),None);
    assert_eq!(g.poll(22_000,true,||Some(Chrome)),Some("site-changed"));
    assert_eq!(g.poll(24_000,true,||Some(Chrome)),None);
    assert_eq!(g.poll(26_000,true,||Some(Assistant)),None);
    assert_eq!(g.poll(28_000,true,||Some(Assistant)),Some("thinking"),"a genuinely new stable category is not silenced for 30 seconds");
    assert_eq!(g.poll(60_000,true,||Some(Assistant)),None);
    assert_eq!(g.poll(62_000,true,||Some(Assistant)),None,"no delayed replay");
    assert_eq!(g.poll(64_000,true,||Some(Knowledge)),None);
    assert_eq!(g.poll(66_000,true,||Some(Knowledge)),Some("search"));
}
#[test]
fn only_predefined_scene_ids_after_two_matching_samples(){
    for (category,action) in [(Edge,"site-changed"),(Chrome,"site-changed"),(Firefox,"site-changed"),(Code,"typing"),(Notepad,"typing"),(NotepadPlus,"typing"),(Assistant,"thinking"),(Knowledge,"search"),(Word,"office-word"),(Excel,"office-excel"),(Slides,"office-slides"),(Wechat,"messenger"),(Qq,"messenger"),(Explorer,"explorer")] {
        let mut g=Gate::default();
        g.set(true);
        assert_eq!(g.poll(0,true,||Some(category)),None);
        assert_eq!(g.poll(5000,true,||Some(category)),Some(action));
        assert_eq!(g.poll(35_000,true,||Some(category)),None);
        assert_eq!(g.poll(40_000,true,||Some(category)),None);
    }
}

fn app(name: &str) -> Option<context::AppKind> {
    checked_app(&format!(r"C:\synthetic\{name}").encode_utf16().collect::<Vec<_>>())
}

#[test]
fn shared_scene_still_requires_two_matching_app_samples_and_fires_on_a_true_switch() {
    for (first, second, cue) in [
        ("msedge.exe", "chrome.exe", "site-changed"),
        ("chrome.exe", "firefox.exe", "site-changed"),
        ("Weixin.exe", "QQ.exe", "messenger"),
        ("code.exe", "notepad.exe", "typing"),
    ] {
        let mut g = Gate::default();
        g.set(true);
        assert_eq!(g.poll(0, true, || app(first)), None);
        assert_eq!(g.poll(1800, true, || app(second)), None);
        assert_eq!(g.poll(3600, true, || app(second)), Some(cue));
        assert_eq!(g.poll(5400, true, || app(first)), None);
        assert_eq!(g.poll(7200, true, || app(first)), Some(cue));
        assert_eq!(g.poll(9000, true, || app(first)), None);
    }
}

#[test]
fn only_two_checked_unlisted_samples_rearm_the_same_app() {
    for (middle, expected) in [
        ([None, None], None),
        ([app("unknown.exe"), None], None),
        ([app("unknown.exe"), app("unknown.exe")], Some("office-word")),
    ] {
        let mut g = Gate::default();
        g.set(true);
        assert_eq!(g.poll(0, true, || app("winword.exe")), None);
        assert_eq!(g.poll(1800, true, || app("winword.exe")), Some("office-word"));
        assert_eq!(g.poll(3600, true, || middle[0]), None);
        assert_eq!(g.poll(5400, true, || middle[1]), None);
        assert_eq!(g.poll(7200, true, || app("winword.exe")), None);
        assert_eq!(g.poll(9000, true, || app("winword.exe")), expected);
    }
    assert_eq!(app(""), None);
    assert_eq!(app("unknown.exe\0"), None);
    assert_eq!(app("unknown.txt"), None);
    assert_eq!(app("WeChat.exe"), app("Weixin.exe"));
}

#[test]
fn ui_ignores_throttle_and_stable_ticks_but_discards_obsolete_pending_scenes() {
    let mut g = Gate::default();
    g.set(true);
    assert_eq!(g.poll_for_ui(0, true, || app("msedge.exe")), Some("context-clear"));
    assert_eq!(g.poll_for_ui(1800, true, || app("msedge.exe")), Some("site-changed"));
    assert_eq!(g.poll_for_ui(2100, true, || panic!("too early")), None);
    assert_eq!(g.poll_for_ui(3600, true, || app("msedge.exe")), None);
    assert_eq!(g.poll_for_ui(5400, true, || app("chrome.exe")), Some("context-clear"));
    assert_eq!(g.poll_for_ui(7200, true, || app("chrome.exe")), Some("site-changed"));
    assert_eq!(g.poll_for_ui(9000, true, || None), Some("context-clear"));
    assert_eq!(g.poll_for_ui(10800, true, || None), Some("context-clear"));
    assert_eq!(g.poll_for_ui(12600, true, || app("chrome.exe")), None);
    assert_eq!(g.poll_for_ui(14400, true, || app("chrome.exe")), None);
    assert_eq!(g.poll_for_ui(16200, true, || app("unknown.exe")), Some("context-clear"));
    assert_eq!(g.poll_for_ui(18000, true, || app("unknown.exe")), Some("context-clear"));
    assert_eq!(g.poll_for_ui(19800, true, || app("chrome.exe")), Some("context-clear"));
    assert_eq!(g.poll_for_ui(21600, true, || app("chrome.exe")), Some("site-changed"));
    g.set(false);
    assert_eq!(g.poll_for_ui(23400, true, || panic!("disabled")), None);
}

#[test]
fn same_app_ambient_status_requires_live_match_and_session_consent() {
    let mut gate=Gate::default();
    assert_eq!(gate.current_cue(||panic!("disabled")),None);
    gate.set(true);
    assert_eq!(gate.poll(0,true,||Some(Word)),None);
    assert_eq!(gate.current_cue(||panic!("unstable")),None);
    assert_eq!(gate.poll(1800,true,||Some(Word)),Some("office-word"));
    assert_eq!(gate.current_cue(||Some(Word)),Some("office-word"));
    assert_eq!(gate.current_cue(||Some(Excel)),None);
    assert_eq!(gate.current_cue(||None),None);
    gate.set(false);
    assert_eq!(gate.current_cue(||panic!("revoked")),None);
}
