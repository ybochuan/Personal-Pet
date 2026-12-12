//! Opt-in: provide the PID and HWND of a new, blank Edge test window.
#![cfg(windows)]
#![allow(dead_code)]
#[path="../src/context.rs"]
mod context;
#[path="../src/foreground.rs"]
mod foreground;
use windows_sys::Win32::{Foundation::HWND,UI::WindowsAndMessaging::GetWindowThreadProcessId};

#[test]
#[ignore = "requires a new blank Edge test window and its own PID"]
fn classify_owned_edge_window() {
    let pid:u32=std::env::var("PET_FIXTURE_PID").unwrap().parse().unwrap();
    let owned:HWND=std::env::var("PET_FIXTURE_HWND").unwrap().parse::<isize>().unwrap() as HWND;
    let current=|| {
        let mut owner=0;
        assert_ne!(unsafe{GetWindowThreadProcessId(owned,&mut owner)},0);
        assert!(owner==pid);
        owned
    };
    let mut gate=context::Gate::default();
    gate.set(true);
    assert_eq!(gate.poll(0,true,||foreground::recognize_snapshot(current)),None);
    assert_eq!(gate.poll(2100,true,||foreground::recognize_snapshot(current)),Some("site-changed"));
    assert_eq!(gate.poll(4300,true,||foreground::recognize_snapshot(current)),None);
    gate.set(false);
    assert_eq!(gate.poll(7000,true,||panic!("no read after revocation")),None);
}
