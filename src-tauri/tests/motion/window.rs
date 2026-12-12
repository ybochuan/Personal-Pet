use super::context::{AppKind, Gate, Observation, WindowFrame, WindowEvent, near_side, display_mode, DisplayMode};

type Tick = Option<(Option<&'static str>, Option<WindowEvent>)>;
const MONITOR: [i32;4] = [-1920, 0, 0, 1080];
const PET: [i32;4] = [-500, 380, -300, 600];
const LEFT: [i32;4] = [-1400, 40, -530, 750];
const RIGHT: [i32;4] = [-280, 20, -30, 750];

fn app(key: u64, bounds: [i32;4], maximized: bool) -> Observation {
    Observation::App(AppKind::Word, Some(WindowFrame {
        key, bounds, maximized, side: near_side(bounds, PET),
    }))
}
fn tick(g: &mut Gate, t: u64, observation: Observation) -> Tick {
    g.poll_observation(t, true, || Some(observation))
}
fn ready() -> Gate {
    let mut g = Gate::default();
    g.set(true);
    assert_eq!(tick(&mut g, 0, app(1, LEFT, false)), Some((Some("context-clear"), None)));
    assert_eq!(tick(&mut g, 1800, app(1, LEFT, false)),
        Some((Some("office-word"), Some(WindowEvent { kind:"activate", side:Some("left") }))));
    g
}
fn event(kind:&'static str, side:Option<&'static str>) -> Tick {
    Some((None, Some(WindowEvent{kind, side})))
}

#[test]
fn same_gate_is_lazy_and_revocation_forgets_the_window() {
    let mut g = Gate::default();
    let never = || panic!("must not sample");
    assert_eq!(g.poll_observation(0, true, never), None);
    g = ready();
    assert_eq!(g.poll_observation(2100, true, never), None);
    assert_eq!(g.poll_observation(3600, false, never), None);
    assert!(!g.enabled());
    g.set(true);
    assert_eq!(tick(&mut g, 5400, app(1, RIGHT, false)), Some((Some("context-clear"), None)));
    assert_eq!(tick(&mut g, 7200, app(1, RIGHT, false)),
        Some((Some("office-word"), Some(WindowEvent { kind:"activate", side:Some("right") }))));
}

#[test]
fn debounce_drag_ignore_jitter_and_differentiate_resize_from_move() {
    let mut g = ready();
    assert_eq!(tick(&mut g, 3600, app(1, [-1399, 40, -529, 750], false)), None);
    assert_eq!(tick(&mut g, 5400, app(1, [-1360, 40, -490, 750], false)), None);
    let moved = app(1, [-1310, 40, -440, 750], false);
    assert_eq!(tick(&mut g, 7200, moved), None, "still dragging");
    assert_eq!(tick(&mut g, 9000, moved), event("move", Some("left")));
    assert_eq!(tick(&mut g, 10800, moved), None, "one-shot");
    let resized = app(1, [-1310, 40, -450, 970], false);
    assert_eq!(tick(&mut g, 12600, resized), None);
    assert_eq!(tick(&mut g, 14400, resized), event("resize", Some("left")));
    assert_eq!(tick(&mut g, 16200, app(1, RIGHT, false)), None);
    assert_eq!(tick(&mut g, 18000, app(1, RIGHT, false)), event("resize", Some("right")));
}

#[test]
fn transient_switch_and_same_app_new_window_never_fake_drag() {
    let mut g = ready();
    assert_eq!(tick(&mut g, 3600, app(2, LEFT, false)), None);
    assert_eq!(tick(&mut g, 5400, app(3, RIGHT, false)), None);
    assert_eq!(tick(&mut g, 7200, app(3, RIGHT, false)), Some((Some("office-word"), Some(WindowEvent { kind:"activate", side:Some("right") }))));
    assert_eq!(tick(&mut g, 9000, app(3, RIGHT, false)), None);
    assert_eq!(tick(&mut g, 22_000, app(3, LEFT, false)), None);
    assert_eq!(tick(&mut g, 23_800, app(3, LEFT, false)), None, "no delayed replay after a long gap");
}

#[test]
fn proximity_uses_signed_rectangles_and_rejects_distant_or_invalid_bounds() {
    assert_eq!(near_side(LEFT, PET), Some("left"));
    assert_eq!(near_side(RIGHT, PET), Some("right"));
    assert_eq!(near_side([-1000, -800, -495, 40], PET), None);
    assert_eq!(near_side([-1900, 0, -1400, 1080], PET), None);
    assert_eq!(near_side([0, 0, 0, 0], PET), None);
    assert_eq!(near_side(LEFT, [0, 0, 0, 0]), None);
    assert_eq!(near_side([i32::MIN, 0, i32::MIN + 1, 1080], PET), None);
    let mut g = ready();
    let far = app(1, [-1900, 0, -1400, 1080], false);
    assert_eq!(tick(&mut g, 3600, far), None);
    assert_eq!(tick(&mut g, 5400, far), None);
    assert_eq!(tick(&mut g, 7200, Observation::App(AppKind::Word, None)), None);
    assert_eq!(tick(&mut g, 9000, Observation::App(AppKind::Word, None)), None);
}

#[test]
fn fullscreen_is_immediate_repeatable_and_clears_on_loss_without_replaying_app() {
    let mut g = ready();
    for t in [3600, 5400] {
        assert_eq!(tick(&mut g, t, Observation::Fullscreen),
            Some((Some("context-clear"), Some(WindowEvent { kind:"fullscreen", side:None }))));
        assert_eq!(g.current_cue(|| Some(AppKind::Word)), None);
    }
    assert_eq!(g.poll_observation(7200, true, ||None),
        Some((Some("context-clear"), Some(WindowEvent { kind:"clear", side:None }))));
    assert_eq!(tick(&mut g, 9000, app(1, LEFT, false)), None);
    assert_eq!(tick(&mut g, 10800, app(1, LEFT, false)), None);
    assert_eq!(tick(&mut g, 12600, Observation::Fullscreen).unwrap().1.unwrap().kind,"fullscreen");
    assert_eq!(tick(&mut g, 14400, app(1, LEFT, false)), event("clear",None));
    assert_eq!(tick(&mut g, 16200, app(1, LEFT, false)), None);
}

#[test]
fn maximise_restore_and_fullscreen_are_distinct_even_with_auto_hidden_taskbar() {
    assert_eq!(display_mode(MONITOR, MONITOR, false, false), Some(DisplayMode::Fullscreen));
    assert_eq!(display_mode([-1928,-8,8,1088], MONITOR, true, false), Some(DisplayMode::Maximized));
    assert_eq!(display_mode(MONITOR, MONITOR, true, true), Some(DisplayMode::Fullscreen));
    assert_eq!(display_mode([0,10,500,20], MONITOR, true, false), None);
    assert_eq!(display_mode([4,0,4,80], MONITOR, true, false), None);
    let mut g = ready();
    let max = app(1, [-1928,-8,8,1048], true);
    assert_eq!(tick(&mut g, 3600, max), None);
    assert_eq!(tick(&mut g, 5400, max), event("maximize", Some("left")));
    assert_eq!(tick(&mut g, 7200, app(1, LEFT, false)), None);
    assert_eq!(tick(&mut g, 9000, app(1, LEFT, false)), event("restore", Some("left")));
}

#[test]
fn unsupported_or_failed_samples_do_not_leak_geometry_or_rearm_activation() {
    let mut g = ready();
    let unknown = Observation::App(AppKind::Other, None);
    assert_eq!(tick(&mut g, 3600, unknown), Some((Some("context-clear"), None)));
    assert_eq!(g.poll_observation(5400, true, ||None), Some((Some("context-clear"), None)));
    assert_eq!(tick(&mut g, 7200, app(1, RIGHT, false)), None);
    assert_eq!(tick(&mut g, 9000, app(1, RIGHT, false)), None);
}
