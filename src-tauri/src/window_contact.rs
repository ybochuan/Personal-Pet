//! Pure geometry and a single volatile foreground comparison. No platform calls,
//! retained identifiers outside this tracker, or screen coordinates in events.
type Rect = [i32; 4];

/// Signed desktop physical pixels (left, top, right, bottom). The adapter has
/// already verified a visible foreground window on the pet's monitor.
#[derive(Clone, Copy)]
pub struct ContactFrame {
    pub key: u64,
    pub bounds: Rect,
    pub work: Rect,
    pub body: Rect,
    pub canvas: Rect,
    pub scale: f64,
    pub precise: bool,
    pub maximized: bool,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ContactPoint {
    pub u: f64,
    pub v: f64,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct ContactEvent {
    pub kind: &'static str,
    pub side: Option<&'static str>,
    pub contact: Option<ContactPoint>,
    pub strength: &'static str,
}

const SETTLE_MS: u64 = 220;
const COOLDOWN_MS: u64 = 1200;

#[derive(Clone, Copy, PartialEq)]
enum Side { Left, Right }

impl Side {
    fn name(self) -> &'static str {
        match self { Self::Left => "left", Self::Right => "right" }
    }
}

impl ContactFrame {
    fn valid(self) -> bool {
        let valid = |[l,t,r,b]: Rect| l < r && t < b;
        let [l,t,r,b] = self.body;
        let holds_body = |[x,y,u,v]: Rect| x <= l && y <= t && r <= u && b <= v;
        let [x,y,u,v] = self.bounds;
        let [wx,wy,wu,wv] = self.work;
        valid(self.body) && valid(self.bounds) && holds_body(self.canvas) && holds_body(self.work)
            && x < wu && y < wv && u > wx && v > wy && self.scale.is_finite() && self.scale > 0.
    }

    fn same_space(self, old: Self) -> bool {
        self.key == old.key && self.work == old.work
            && self.body == old.body && self.canvas == old.canvas && self.scale == old.scale
            && self.precise == old.precise && self.maximized == old.maximized
    }

    fn jumped(self, old: Self) -> bool {
        self.bounds.into_iter().zip(old.bounds)
            .any(|(x,y)| f64::from(x.abs_diff(y)) > 96. * self.scale)
    }

    fn enter(self) -> f64 {
        (f64::from(self.body[3].abs_diff(self.body[1])) * 0.45)
            .clamp(24. * self.scale, 36. * self.scale)
    }

    // Project the actual visible segment, not a corner or a virtual clipping edge.
    fn projected(self) -> bool {
        let top = self.bounds[1].max(self.work[1]).max(self.body[1]);
        let bottom = self.bounds[3].min(self.work[3]).min(self.body[3]);
        f64::from(bottom) - f64::from(top) >= 8. * self.scale
    }

    pub(crate) fn attention_side(self) -> Option<&'static str> {
        if !self.valid() || self.maximized || !self.projected() { return None; }
        [Side::Left,Side::Right].into_iter()
            .filter(|&side| (self.work[0]+1..self.work[2]).contains(&self.x(side))
                && (0. ..=64.*self.scale).contains(&self.gap(side)))
            .min_by(|&a,&b| self.gap(a).total_cmp(&self.gap(b)))
            .map(Side::name)
    }

    pub(crate) fn top_support(self) -> Option<ContactPoint> {
        if !self.valid() || !self.precise || self.maximized { return None; }
        let [l,t,r,b]=self.canvas.map(f64::from);
        let [x,y,u,_]=self.bounds;
        let [wl,wt,wr,wb]=self.work;
        if y <= wt || y >= wb { return None; }
        // Both paw pads must land on the visible segment (not the corner or a monitor seam).
        let sx=|stage:f64| l+(r-l)*stage/360.;
        let v=(f64::from(y)-t)/(b-t);
        let pad=4.*self.scale;
        ((225./320. ..=272./320.).contains(&v)
            && sx(162.) >= f64::from(x.max(wl))+pad
            && sx(206.) <= f64::from(u.min(wr))-pad)
            .then_some(ContactPoint{u:184./360.,v})
    }

    pub(crate) fn obstructs_top(self) -> bool {
        let [l,t,r,b] = self.canvas.map(f64::from);
        let [x,y,u,v] = self.bounds.map(f64::from);
        let center=l+(r-l)*184./360.;
        let feet=t+(b-t)*272./320.;
        x<=center && center<u && y<=feet && feet<v
    }

    fn x(self, side: Side) -> i32 {
        match side { Side::Left => self.bounds[2], Side::Right => self.bounds[0] }
    }

    // Negative after the advancing edge crosses the near side of the body.
    fn gap(self, side: Side) -> f64 {
        let x = f64::from(self.x(side));
        match side {
            Side::Left => f64::from(self.body[0]) - x,
            Side::Right => x - f64::from(self.body[2]),
        }
    }

    fn edge(self, previous: Option<Side>) -> Option<Side> {
        if !self.projected() { return None; }
        let width = f64::from(self.body[2].abs_diff(self.body[0]));
        // Include the far margin: a fast edge can traverse the whole body
        // between two samples. Direction and reach are tested separately.
        let close = |side| {
            let exit = if Some(side) == previous { 12. * self.scale } else { 0. };
            (self.work[0]..=self.work[2]).contains(&self.x(side))
                && (-width-self.enter()..=self.enter()+exit).contains(&self.gap(side))
        };
        if let Some(side) = previous.filter(|&s| close(s)) { return Some(side); }
        [Side::Left, Side::Right].into_iter().filter(|&s| close(s))
            .min_by(|&a,&b| self.gap(a).abs().total_cmp(&self.gap(b).abs()))
    }

    // Kuro's 360x320 stage, not the transparent host window. Never clamp an
    // unreachable horizontal edge into the paw range or invent a point at a seam.
    fn point(self, side: Side) -> Option<ContactPoint> {
        let x = self.x(side);
        if !self.precise || self.maximized || x <= self.work[0] || x >= self.work[2] {
            return None;
        }
        let [l,t,r,b] = self.canvas.map(f64::from);
        let u = (f64::from(x) - l) / (r - l);
        let distance = (u * 360. - 184.) * if side == Side::Left { -1. } else { 1. };
        if !(38. ..=90.).contains(&distance) { return None; }
        let top = f64::from(self.bounds[1].max(self.work[1]).max(self.body[1]));
        let bottom = f64::from(self.bounds[3].min(self.work[3]).min(self.body[3]));
        let lo = ((top - t) / (b - t)).max(172. / 320.);
        let hi = ((bottom - t) / (b - t)).min(235. / 320.);
        let (lo, hi) = (lo + 2. / 320., hi - 2. / 320.);
        if hi < lo { return None; }
        let v = (218_f64 / 320.).clamp(lo, hi);
        Some(ContactPoint { u, v })
    }
}

#[derive(Default)]
pub struct TopRest {
    stable: Option<(u64,u64,ContactFrame)>,
    active: bool,
}
impl TopRest {
    pub(crate) fn is_candidate(&self) -> bool { self.stable.is_some() }
    pub(crate) fn update(&mut self,now:u64, sample:Option<ContactFrame>)->Option<ContactEvent>{
        let matched=sample.and_then(|f|f.top_support().map(|p|(f,p)));
        let Some((f,p))=matched else{
            self.stable=None;
            return self.clear();
        };
        let old=self.stable;
        let unchanged=old.is_some_and(|(_,last,previous)|now.saturating_sub(last)<=550
            && f.same_space(previous) && (f.bounds==previous.bounds
                || self.active && f.bounds[1]==previous.bounds[1] && !f.jumped(previous)));
        if !unchanged {
            self.stable=Some((now,now,f));
            return self.clear();
        }
        let since=old.unwrap().0;
        self.stable=Some((since,now,f));
        if now.saturating_sub(since)<SETTLE_MS { return None; }
        self.active=true;
        Some(ContactEvent{kind:"top",side:Some("right"),contact:Some(p),strength:"soft"})
    }
    fn clear(&mut self)->Option<ContactEvent>{
        std::mem::take(&mut self.active).then_some(ContactEvent{
            kind:"clear",side:None,contact:None,strength:"soft",
        })
    }
}

#[derive(Default)]
pub struct ContactTracker {
    last: Option<(u64, ContactFrame)>,
    side: Option<Side>,
    steady_since: Option<u64>,
    active: Option<&'static str>,
    last_yield: Option<u64>,
    last_perch: Option<u64>,
}

impl ContactTracker {
    /// A caller may sample faster for this short interval, never while parked.
    pub fn nearby(&self) -> bool { self.steady_since.is_some() }

    fn clear(&mut self) -> Option<ContactEvent> {
        self.active.take().map(|_| ContactEvent {
            kind: "clear", side: None, contact: None, strength: "soft",
        })
    }

    /// A missing sample revokes the current interaction and forgets geometry.
    pub fn update(&mut self, ms: u64, sample: Option<ContactFrame>) -> Option<ContactEvent> {
        let Some(f) = sample.filter(|s| s.valid()) else {
            let clear = self.clear();
            *self = Self::default();
            return clear;
        };
        let previous_frame = self.last.replace((ms, f))
            .filter(|&(then,old)| ms >= then && ms - then <= 650 && f.same_space(old));
        if previous_frame.is_none() {
            self.last_yield = None;
            self.last_perch = None;
        }
        if previous_frame.is_some_and(|(then,old)| ms == then && f.bounds == old.bounds) {
            return None;
        }
        // Snaps invalidate motion, not the same window's cooldown.
        let Some((then, old)) = previous_frame.filter(|&(then,old)| ms > then && !f.jumped(old)) else {
            let clear = self.clear();
            self.side = f.edge(None);
            self.steady_since = self.side.map(|_| ms);
            return clear;
        };

        let previous = self.side;
        self.side = f.edge(previous);
        // When the same ordinary window pulls away, release from the last
        // painted paw position. A snap, focus loss, or side crossing must
        // still clear synchronously rather than play on a stale window.
        if let Some(side) = previous.filter(|s| self.side.is_none_or(|next| next == *s)) {
            if self.active == Some("perch") && ms - then <= 320 && old.bounds != f.bounds
                && f.gap(side) > old.gap(side) {
                self.active = None;
                self.steady_since = None;
                return Some(ContactEvent { kind: "release", side: Some(side.name()),
                    contact: None, strength: "soft" });
            }
        }
        let Some(side) = self.side else {
            self.steady_since = None;
            return self.clear();
        };

        let gap = f.gap(side);
        let travel = old.gap(side) - gap;
        let contact = f.point(side);
        if old.bounds != f.bounds {
            // A retreat disarms the stop animation, including later identical samples.
            self.steady_since = (travel >= 0. && gap <= f.enter()).then_some(ms);
            if self.active == Some("perch") || previous.is_some_and(|s| s != side) {
                return self.clear();
            }
            // Both projections must be valid. A broad window already covering
            // the cat is not a new sweep. Never infer motion from sparse ticks.
            let half_width = f64::from(f.body[2].abs_diff(f.body[0])) * 0.5;
            if self.active.is_some() || !old.projected() || ms - then > 320
                || old.gap(side) < -half_width || travel < 2. * f.scale || gap > f.enter()
                || self.last_yield.is_some_and(|t| ms - t < COOLDOWN_MS) {
                return None;
            }
            self.active = Some("yield");
            self.last_yield = Some(ms);
            let strong = gap <= 0. || travel >= f.enter();
            return Some(ContactEvent { kind: "yield", side: Some(side.name()), contact,
                strength: if strong { "strong" } else { "soft" } });
        }

        if ms - self.steady_since? < SETTLE_MS { return None; }
        self.steady_since = None; // consume even when out of reach or on cooldown
        let point = contact?;
        if self.last_perch.is_some_and(|t| ms - t < COOLDOWN_MS) { return None; }
        self.active = Some("perch");
        self.last_perch = Some(ms);
        Some(ContactEvent { kind: "perch", side: Some(side.name()),
            contact: Some(point), strength: "soft" })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // A half-size 360 x 320 stage, with a 46 x 73 body and x=392 axis.
    fn left(r: i32) -> ContactFrame {
        ContactFrame {
            key: 1, bounds: [0, 100, r, 380], work: [0, 0, 1280, 720],
            body: [369, 252, 415, 325], canvas: [300, 200, 480, 360],
            scale: 1., precise: true, maximized: false,
        }
    }

    fn right(l: i32) -> ContactFrame {
        ContactFrame { bounds: [l, 100, 1000, 380], ..left(0) }
    }

    fn tick(t: &mut ContactTracker, ms: u64, f: ContactFrame) -> Option<&'static str> {
        t.update(ms, Some(f)).map(|e| e.kind)
    }

    #[test]
    fn approach_then_settle_once_then_release_on_motion() {
        let mut t = ContactTracker::default();
        assert_eq!(tick(&mut t, 0, left(320)), None);
        let e = t.update(75, Some(left(352))).unwrap();
        assert_eq!((e.kind, e.side), ("yield", Some("left")));
        assert!(t.nearby());
        assert_eq!(tick(&mut t, 150, left(360)), None);
        assert_eq!(tick(&mut t, 350, left(360)), None);
        let p = t.update(375, Some(left(360))).unwrap();
        assert_eq!((p.kind, p.side, p.strength), ("perch", Some("left"), "soft"));
        let point = p.contact.unwrap();
        assert_eq!(point.u, 1. / 3.);
        assert!((172. ..=235.).contains(&(point.v * 320.)));
        assert!(!t.nearby());
        for n in 1..=10 { assert_eq!(tick(&mut t, 375 + n * 240, left(360)), None); }
        assert_eq!(tick(&mut t, 2850, left(355)), Some("release"));
        assert_eq!(tick(&mut t, 3100, left(355)), None);
    }

    #[test]
    fn an_early_departure_releases_once_but_a_snap_clears() {
        for (ending, expected) in [(320, "release"), (100, "clear")] {
            let mut t=ContactTracker::default();
            assert_eq!(tick(&mut t,0,left(360)),None);
            assert_eq!(tick(&mut t,240,left(360)),Some("perch"));
            assert_eq!(tick(&mut t,315,left(ending)),Some(expected));
            assert_eq!(tick(&mut t,390,left(ending)),None);
        }
    }

    #[test]
    fn right_edge_is_relative_to_cat_and_only_real_projection_counts() {
        let mut t = ContactTracker::default();
        let f = ContactFrame { bounds: [420, 290, 900, 301], ..right(420) };
        assert_eq!(tick(&mut t, 0, f), None);
        let e = t.update(240, Some(f)).unwrap();
        assert_eq!((e.kind, e.side), ("perch", Some("right")));
        let p = e.contact.unwrap();
        assert_eq!(p.u, 2. / 3.);
        assert!((290. ..301.).contains(&(200. + p.v * 160.)));
    }

    #[test]
    fn moving_away_and_no_vertical_overlap_do_not_play() {
        let mut t = ContactTracker::default();
        for (n, r) in [370, 362, 352, 352, 352].into_iter().enumerate() {
            assert_eq!(tick(&mut t, n as u64 * 240, left(r)), None);
        }
        for b in [252, 253, 150] {
            let mut t = ContactTracker::default();
            for (n, r) in [330, 350, 365, 365].into_iter().enumerate() {
                let f = ContactFrame { bounds: [0, 100, r, b], ..left(r) };
                assert_eq!(tick(&mut t, n as u64 * 240, f), None);
            }
        }
    }

    #[test]
    fn sweep_across_body_is_strong_but_a_snap_or_a_long_gap_is_not_a_drag() {
        let mut t = ContactTracker::default();
        assert_eq!(tick(&mut t, 0, right(438)), None);
        let sweep = t.update(75, Some(right(375))).unwrap();
        assert_eq!((sweep.kind, sweep.side, sweep.strength), ("yield", Some("right"), "strong"));
        assert!(sweep.contact.is_none());
        for (r, ms) in [(100, 75), (330, 1500), (330, 0)] {
            let mut t = ContactTracker::default();
            tick(&mut t, 0, left(r));
            assert_eq!(tick(&mut t, ms, left(361)), None);
        }
    }

    #[test]
    fn hysteresis_and_cooldown_do_not_queue_a_late_replay() {
        let mut t = ContactTracker::default();
        tick(&mut t, 0, left(325));
        assert_eq!(tick(&mut t, 75, left(340)), Some("yield"));
        assert_eq!(tick(&mut t, 150, left(330)), None);
        assert_eq!(tick(&mut t, 225, left(340)), None);
        assert_eq!(tick(&mut t, 300, left(320)), Some("clear"));
        assert_eq!(tick(&mut t, 375, left(340)), None);
        for n in 1..=5 { assert_eq!(tick(&mut t, 375 + n * 240, left(340)), None); }
        assert_eq!(tick(&mut t, 1650, left(320)), None);
        assert_eq!(tick(&mut t, 1725, left(340)), Some("yield"));
    }

    #[test]
    fn identity_scale_work_and_anchor_changes_invalidate_old_contact() {
        for after in [
            None,
            Some(ContactFrame { key: 2, ..left(365) }),
            Some(ContactFrame { scale: 1.5, ..left(365) }),
            Some(ContactFrame { work: [0, 0, 1250, 720], ..left(365) }),
            Some(ContactFrame { body: [370, 251, 416, 324], ..left(365) }),
            Some(ContactFrame { canvas: [301, 200, 481, 360], ..left(365) }),
            Some(ContactFrame { maximized: true, ..left(365) }),
            Some(ContactFrame { precise: false, ..left(365) }),
        ] {
            let mut t = ContactTracker::default();
            tick(&mut t, 5, left(360));
            assert_eq!(tick(&mut t, 245, left(360)), Some("perch"));
            let clear = t.update(320, after).unwrap();
            assert_eq!((clear.kind, clear.side, clear.contact), ("clear", None, None));
            assert_eq!(t.update(395, None), None);
        }
    }

    #[test]
    fn negative_origin_and_150_percent_dpi_use_physical_coordinates_only_once() {
        let scaled = |r| {
            let f = left(r);
            let transform = |[l, t, r, b]: Rect| [l*3/2-1920, t*3/2-900, r*3/2-1920, b*3/2-900];
            ContactFrame {
                work: transform(f.work), body: transform(f.body), bounds: transform(f.bounds),
                canvas: transform(f.canvas), scale: 1.5, ..f
            }
        };
        let mut t = ContactTracker::default();
        tick(&mut t, 0, scaled(324));
        assert_eq!(tick(&mut t, 75, scaled(342)), Some("yield"));
        tick(&mut t, 150, scaled(360));
        let p = t.update(390, Some(scaled(360))).unwrap().contact.unwrap();
        assert_eq!(p.u, 1. / 3.);
    }

    #[test]
    fn imprecise_or_unreachable_edges_never_get_paws() {
        for f in [
            ContactFrame { precise: false, ..left(360) },
            ContactFrame { maximized: true, ..left(360) },
            ContactFrame { work: [360, 0, 1280, 720], ..left(360) },
            ContactFrame { bounds: [360, 0, 360, 700], ..left(360) },
            ContactFrame { bounds: [0, 0, 360, 274], ..left(360) },
            ContactFrame { work: [0, 0, 300, 700], ..left(360) },
            ContactFrame { bounds: [i32::MIN, i32::MIN, i32::MAX, i32::MAX], ..left(360) },
            ContactFrame { scale: f64::NAN, ..left(360) },
            left(341), left(382),
        ] {
            let mut t = ContactTracker::default();
            assert_eq!(tick(&mut t, 0, f), None);
            assert_eq!(tick(&mut t, 240, f), None);
        }
    }

    #[test]
    fn a_fast_edge_crossing_the_entire_body_still_yields_once() {
        let mut t = ContactTracker::default();
        tick(&mut t, 0, left(334));
        let e = t.update(75, Some(left(423))).unwrap();
        assert_eq!((e.kind, e.side, e.contact), ("yield", Some("left"), None));
        assert_eq!(tick(&mut t, 150, left(423)), None);
        assert_eq!(tick(&mut t, 315, left(423)), None);
        assert_eq!(tick(&mut t, 390, left(495)), Some("clear"));
    }

    #[test]
    fn duplicate_samples_and_same_window_snaps_cannot_rearm_a_perch() {
        let mut t = ContactTracker::default();
        tick(&mut t, 0, left(360));
        assert_eq!(tick(&mut t, 240, left(360)), Some("perch"));
        assert_eq!(tick(&mut t, 240, left(360)), None);
        assert_eq!(tick(&mut t, 315, left(100)), Some("clear"));
        assert_eq!(tick(&mut t, 390, left(360)), None);
        assert_eq!(tick(&mut t, 630, left(360)), None);
        for n in 1..=4 { assert_eq!(tick(&mut t, 630 + n * 240, left(360)), None); }
    }

    #[test]
    fn a_small_move_must_retain_projection_and_have_two_recent_samples() {
        let mut t = ContactTracker::default();
        tick(&mut t, 0, left(345));
        let e = t.update(75, Some(left(355))).unwrap();
        assert_eq!((e.kind, e.strength), ("yield", "soft"));
        let mut t = ContactTracker::default();
        tick(&mut t, 0, ContactFrame { bounds: [0, 100, 345, 245], ..left(345) });
        assert_eq!(tick(&mut t, 75, ContactFrame { bounds: [0, 100, 355, 300], ..left(355) }), None);
        assert_eq!(tick(&mut t, 475, left(365)), None);
    }

    #[test]
    fn no_ghost_touch_when_a_window_moves_inside_the_workspace_from_another_screen() {
        let mut t = ContactTracker::default();
        let other = ContactFrame { bounds: [-900, 100, 0, 380], ..left(0) };
        tick(&mut t, 0, other);
        assert_eq!(tick(&mut t, 75, left(360)), None);
        assert_eq!(tick(&mut t, 315, left(360)), Some("perch"));
        assert_eq!(tick(&mut t, 390, other), Some("clear"));
        assert!(!t.nearby());
    }
}#[cfg(test)]
mod top_rest_regression {
    use super::*;
    fn frame(top:i32)->ContactFrame {
        ContactFrame{key:42,bounds:[170,top,860,650],work:[0,0,1280,720],
        body:[369,252,415,325],canvas:[300,200,480,360],scale:1.,precise:true,maximized:false}
    }
    #[test]
    fn support_is_inside_both_real_paws_and_never_on_a_maximized_frame(){
        assert_eq!(frame(320).top_support().unwrap().v,0.75);
        assert!(ContactFrame{bounds:[391,320,860,650],..frame(320)}.top_support().is_none());
        assert!(ContactFrame{maximized:true,..frame(320)}.top_support().is_none());
        assert!(ContactFrame{precise:false,..frame(320)}.top_support().is_none());
    }
    #[test]
    fn a_supported_top_rest_does_not_pop_when_a_side_is_resized(){
        let mut t=TopRest::default();
        t.update(0,Some(frame(320)));
        assert_eq!(t.update(240,Some(frame(320))).unwrap().kind,"top");
        let resize=ContactFrame{bounds:[165,320,855,660],..frame(320)};
        assert_eq!(t.update(315,Some(resize)).unwrap().kind,"top");
        let loses_one_paw=ContactFrame{bounds:[391,320,855,660],..frame(320)};
        assert_eq!(t.update(390,Some(loses_one_paw)).unwrap().kind,"clear");
    }
    #[test]
    fn placement_has_to_settle_and_loses_support_on_motion_or_window_switch(){
        let mut t=TopRest::default();
        for n in [0,75,150]{assert_eq!(t.update(n,Some(frame(320))).map(|e|e.kind),None)}
        assert_eq!(t.update(225,Some(frame(320))).unwrap().kind,"top");
        assert_eq!(t.update(300,Some(frame(320))).unwrap().kind,"top");
        assert_eq!(t.update(375,Some(frame(325))).unwrap().kind,"clear");
        assert!(t.update(450,Some(ContactFrame{key:43,..frame(325)})).is_none());
        assert_eq!(t.update(680,Some(ContactFrame{key:43,..frame(325)})).unwrap().kind,"top");
        assert_eq!(t.update(750,None).unwrap().kind,"clear");
    }
    #[test]
    fn notice_has_a_wider_radius_than_contact_but_does_not_cross_the_screen_seam(){
        let f=ContactFrame{bounds:[0,200,321,640],..frame(320)};
        assert!(f.edge(None).is_none());
        assert_eq!(f.attention_side(),Some("left"));
        assert_eq!(ContactFrame{bounds:[0,4,321,60],..f}.attention_side(),None);
    }
}
