// Physical coordinates are signed. A monitor left of the primary starts at x < 0.
#[derive(Clone, Copy, Debug)]
pub struct Area { pub x:i32, pub y:i32, pub w:i32, pub h:i32, pub dpi:f64 }
impl Area {
    fn contains(&self,(x,y):(i32,i32)) -> bool {
        x>=self.x && y>=self.y && x<self.x+self.w && y<self.y+self.h
    }
}

// First entry is the primary work area. Never restore a lost monitor's coordinates.
pub fn layout(areas:&[Area], percent:u32, pos:Option<(i32,i32)>) -> Area {
    let a=areas.iter().find(|a|pos.is_some_and(|p|a.contains(p))).unwrap_or(&areas[0]);
    let ratio=percent.clamp(70,160) as f64/100.0;
    let w=(((32.+200.*ratio).max(188.)*a.dpi).round() as i32).min(a.w);
    let h=(((86.+162.*ratio)*a.dpi).round() as i32).min(a.h);
    let (x,y)=pos.filter(|p|a.contains(*p)).unwrap_or((a.x+(a.w-w)/2,a.y+(a.h-h)/2));
    Area{x:x.clamp(a.x,a.x+a.w-w),y:y.clamp(a.y,a.y+a.h-h),w,h,dpi:a.dpi}
}

// Coordinates stored by the UI follow the pet; at the top, keep the actual WebView on-screen.
pub fn compact_placement(areas:&[Area], percent:u32, pos:Option<(i32,i32)>) -> (Area,i32,f64) {
    let chosen=pos.and_then(|(x,y)| areas.iter().find(|a| {
        let inset=(64.*a.dpi).round() as i32;
        a.contains((x,y.saturating_add(inset)))
    }));
    if let (Some(a),Some((x,y)))=(chosen,pos) {
        let r=layout(std::slice::from_ref(a),percent,Some((x,y.max(a.y))));
        let virtual_y=y.clamp(a.y-(64.*a.dpi).round() as i32,r.y);
        return (r,virtual_y,(r.y-virtual_y) as f64/a.dpi);
    }
    let r=layout(areas,percent,pos);
    (r,r.y,0.)
}

// Prefer the wider side so the settings window does not cover the companion.
pub fn settings_area(a:Area, pet:Area)->Area{
    let unit=|n:f64|(n*a.dpi).round() as i32;
    let gap=unit(12.);
    let left=pet.x-a.x-gap;
    let right=a.x+a.w-pet.x-pet.w-gap;
    let w=unit(850.).min(left.max(right).max(unit(330.))).min(a.w);
    let h=unit(740.).min(a.h);
    let x=if left>right {pet.x-w-gap} else {pet.x+pet.w+gap};
    Area{x:x.clamp(a.x,a.x+a.w-w),y:a.y+(a.h-h)/2,w,h,dpi:a.dpi}
}
