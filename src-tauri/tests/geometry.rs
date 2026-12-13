#[path="../src/geometry.rs"]
mod geometry;
use geometry::{layout,Area};

const MAIN:Area=Area{x:0,y:0,w:1920,h:1040,dpi:1.0};
const LEFT:Area=Area{x:-2560,y:-150,w:2560,h:1390,dpi:1.5};
#[test]
fn expected_default_and_limits(){
    let p=layout(&[MAIN], 100, None);
    assert_eq!((p.w,p.h,p.x,p.y),(232,248,844,396));
    assert!(layout(&[MAIN], 70, None).w < p.w);
    assert!(layout(&[MAIN], 160, None).h > p.h);
}
#[test]
fn remember_negative_and_mixed_dpi(){
    let p=layout(&[MAIN,LEFT], 100, Some((-2381,-40)));
    assert_eq!((p.x,p.y,p.w,p.h),(-2381,-40,348,372));
}
#[test]
fn unplugged_or_out_of_range_restores_inside_work_area(){
    let p=layout(&[MAIN], 160, Some((-2381,-40)));
    assert_eq!((p.x,p.y),((1920-p.w)/2,(1040-p.h)/2));
    let q=layout(&[MAIN], 160, Some((1900,1020)));
    assert_eq!((q.x+q.w,q.y+q.h),(1920,1040));
    let r=layout(&[MAIN], 100, Some((i32::MAX,i32::MIN)));
    assert_eq!((r.x,r.y),(844,396));
}

#[test]
fn opening_panel_preserves_compact_space() {
    for x in [0,490,830,1600] {
        let cat=layout(&[MAIN], 135, Some((x,220)));
        let panel=geometry::settings_area(MAIN,cat);
        assert!(panel.x+panel.w<=cat.x || panel.x>=cat.x+cat.w);
        assert!(panel.x>=0 && panel.x+panel.w<=1920);
    }
}

#[test]
fn top_drag_preserves_virtual_position_and_keeps_win32_inside_the_work_area() {
    let (window, virtual_y, lift) = geometry::compact_placement(&[MAIN], 160, Some((300,-64)));
    assert_eq!((window.x,window.y,virtual_y,lift),(300,0,-64,64.0));
    let (window, virtual_y, lift) = geometry::compact_placement(&[MAIN, LEFT], 70, Some((-2000,-246)));
    assert_eq!((window.y,virtual_y,lift),(-150,-246,64.0));
    let (window, virtual_y, lift) = geometry::compact_placement(&[MAIN, LEFT], 100, Some((-6000,-246)));
    assert_eq!((window.x,window.y,virtual_y,lift),(844,396,396,0.0));
}