//! Local single-writer process for the Personal Pet relationship.
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::{path::PathBuf, sync::{atomic::{AtomicBool,Ordering},mpsc, Mutex}, time::{Duration, Instant}};
use tauri::{Manager, WebviewWindow};
use crate::trust_clock::{self,ClockPref};
use crate::{trust_model::{TrustState,Scare,Sensitivity,Care},trust_store::{TrustStore,MemoryCommand},trust_decision::{DecisionState,DecisionInput,may_suggest}};

#[derive(Clone,Default,Serialize,Deserialize,PartialEq,Eq)]
#[serde(default,rename_all="camelCase")]
struct Options {
    decision: bool, approach: bool, memory: bool, cross_day: bool,
}
#[derive(Clone,Default,Serialize,Deserialize)]
#[serde(default)]
struct Saved { model: TrustState, decision: DecisionState, options: Option<Options>, user_disabled:bool, clock:ClockPref, #[serde(default,skip_serializing_if="Option::is_none")] clock_hold:Option<u64> }
impl Saved {
    fn options(&self)->Options {
        self.options.clone().unwrap_or(Options { cross_day:true, ..Default::default() })
    }
}

#[derive(Deserialize)]
#[serde(tag="action",rename_all="camelCase")]
pub enum Command {
    Status,
    Enable { on:bool },
    Lock { on:bool },
    Reset { confirm:bool },
    SetOptions { decision:bool, approach:bool, memory:bool, cross_day:bool },
    Sensitivity { level:String },
    Zone { switch:bool },
    ZoneDismiss,
    Touch { epoch:u64, event_id:u64, count:u8, peak:u8, span_ms:u32, observed_retreat:Option<u64>, group_started_at:Option<u64> },
    Drag { epoch:u64, event_id:u64, reversals:u8 },
    Pulse { epoch:u64, eligible:bool, quiet:bool, busy:bool },
    Suspend,
    AttendanceInterrupted { #[serde(default)] keep_attendance:bool },
    ConfirmClock,
    RetreatShown { epoch:u64, id:u64 },
    IntentShown { epoch:u64, id:String },
    BottomShown { epoch:u64 },
    CareStart { epoch:u64, kind:String },
    CareShown { epoch:u64, id:u64 },
    Memory { command:MemoryCommand },
}
#[derive(Clone,Copy)]
struct Retreat {
    epoch:u64, episode:u64, source:u64, issued:u64, seen:Option<u64>,
}

#[derive(Default)]
struct Live {
    last_pulse: Option<(Instant,u64)>,
    last_gesture: u64,
    retreat: Option<Retreat>,
    forced_start: Option<u64>,
    forced_count:u8,
    neutral: DecisionState,
    seed: u64,
    care: Option<(u64,u64,Care)>,
    wall_ref: Option<(Instant,u64)>,
    recovering: u8,
    topic_offer:Option<(String,i64,&'static str)>,
}
impl Live {
    fn clear_sampling(&mut self){self.last_pulse=None;self.retreat=None;self.forced_start=None;self.forced_count=0;self.care=None;self.topic_offer=None;}
}
type Reply=Result<Value,&'static str>;
const NORMAL_LIMIT: usize = 256;
const CONTROL_RESERVE: usize = 8;
struct Job { command: Command, eligible:bool, tx:mpsc::SyncSender<Reply> }
pub(crate) struct Inbox {
    tx: mpsc::SyncSender<Job>,
    pending: std::sync::Arc<std::sync::atomic::AtomicUsize>,
    closed: mpsc::Receiver<()>,
}
pub type TrustService = Mutex<Option<Inbox>>;

impl Inbox {
    fn enqueue(&self, job: Job, control: bool) -> Result<(), &'static str> {
        if !control && self.pending.load(Ordering::Acquire)>=NORMAL_LIMIT {return Err("Busy")}
        self.pending.fetch_add(1,Ordering::AcqRel);
        self.tx.try_send(job).map_err(|e|{
            self.pending.fetch_sub(1,Ordering::AcqRel);
            match e {
                mpsc::TrySendError::Full(_) => "Busy",
                mpsc::TrySendError::Disconnected(_) => "StorageUnavailable",
            }
        })
    }
}

static CLOSING:AtomicBool=AtomicBool::new(false);

fn visible_main(window:&WebviewWindow)->bool {
    window.label()=="main" && window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true)
}
fn shell_allows_input()->bool{
    #[cfg(windows)] { crate::foreground::ordinary_desktop() }
    #[cfg(not(windows))] { false }
}

fn render(data:&Saved,live:&Live,now:u64)->Reply{
    let now=data.clock_hold.unwrap_or(now);
    let options=data.options();
    let mut snap=data.model.snapshot_at(now);
    snap.signals=data.model.frame_at(now,data.decision.response_jitter(snap.epoch));
    let intent=if data.model.enabled { data.decision.current(data.model.epoch,now) }
        else if options.decision&&options.approach&&data.user_disabled { live.neutral.current(data.model.epoch,now) } else {None};
    let retreat=live.retreat.filter(|r|r.epoch==data.model.epoch&&r.seen.is_none()&&now.saturating_sub(r.issued)<1200)
        .map(|r|json!({"id":r.issued,"episodeId":r.episode,"groupId":r.source}));
    let care=live.care.filter(|(epoch,at,_)|*epoch==data.model.epoch&&now.saturating_sub(*at)<9000)
        .map(|(_,id,kind)|json!({"id":id,"kind":if matches!(kind,Care::Feed){"feed"}else{"play"}}));
    Ok(json!({"available":true,"relationship":snap,"options":options,"intent":intent,"retreat":retreat,"care":care,"clock":data.clock.view(),"clockReview":data.clock_hold.is_some()}))
}

fn serve(path:PathBuf, rx:mpsc::Receiver<Job>,pending:std::sync::Arc<std::sync::atomic::AtomicUsize>){
    use std::hash::{BuildHasher,RandomState};
    let Ok(mut store)=TrustStore::open(&path) else {
        while let Ok(job)=rx.recv(){pending.fetch_sub(1,Ordering::AcqRel);let _=job.tx.send(Err("StorageUnavailable"));}
        return
    };
    let mut data=match store.load::<Saved>() {
        Ok(Some(r)) if r.model.validate()=>r,
        Ok(None)=>Saved::default(),
        _=> {
            while let Ok(job)=rx.recv(){pending.fetch_sub(1,Ordering::AcqRel);let _=job.tx.send(Err("StorageUnavailable"));}
            return
        }
    };
    data.model.clear_heartbeat();
    let mut live=Live{seed:RandomState::new().hash_one(trust_clock::utc_ms()),..Default::default()};
    while let Ok(job)=rx.recv(){
        pending.fetch_sub(1,Ordering::AcqRel);
        let command=job.command;
        let Some(now)=trust_clock::utc_ms() else {let _=job.tx.send(Err("ClockUnavailable"));continue};
        let result=apply(&mut store,&mut data,&mut live,command,job.eligible,now,Instant::now());
        let _=job.tx.send(result);
    }
}
fn apply(store:&mut TrustStore,data:&mut Saved,live:&mut Live,cmd:Command,eligible:bool,now:u64,instant:Instant)->Reply{
    let mut next=data.clone();
    let old_epoch=next.model.epoch;
    let opts=next.options();
    let has_day=next.model.enabled||opts.decision&&opts.approach&&next.user_disabled;
    let civil_action=matches!(&cmd,Command::Pulse{..}|Command::Touch{..}|Command::Drag{..}|Command::CareShown{..}|Command::Enable{on:true});
    // Rebase on consecutive samples so a correction cannot poison all later pulses.
    if let Some((at, wall)) = live.wall_ref {
        let elapsed = instant.saturating_duration_since(at).as_millis() as u64;
        let expected = wall.saturating_add(elapsed);
        if now < wall || now.abs_diff(expected) > 5_000 {
            live.recovering = 2;
            if next.model.enabled && now > expected && (now - expected >= 86_400_000 ||
                data.clock.clone().day(now) != data.clock.clone().day(expected)) {
                next.clock_hold.get_or_insert(wall);
            }
        } else if live.recovering > 0 && elapsed >= 1_000 {
            live.recovering -= 1;
        }
    }
    live.wall_ref = Some((instant,now));
    let stable_wall = live.recovering == 0 && next.clock_hold.is_none();
    if !stable_wall {
        live.clear_sampling();
        live.neutral.cancel();
        next.model.clear_heartbeat();
        next.decision.cancel();
    }
    // Never advance the persisted watermark through a control request during review.
    let now = next.clock_hold.unwrap_or(now);
    let day=if stable_wall&&(has_day||matches!(&cmd,Command::Enable{on:true}))&&civil_action{next.clock.day(now).unwrap_or(0)}else{0};
    let mut wrote=next.clock!=data.clock;
    let mut start_retreat=None;
    let mut memory_topic=None;
    match cmd {
        Command::Status=>{},
        Command::ConfirmClock=>{
            wrote = next.clock_hold.take().is_some();
            live.recovering = 0;
        },
        Command::Enable{on}=>{
            let changed=next.model.set_enabled(on,now);
            if changed{next.user_disabled=!on;}
            wrote|=changed;
        },
        Command::Lock{on}=>wrote=next.model.set_paused(on,now),
        Command::Reset{confirm:true}=>{
            if !next.model.reset(now){return render(data,live,now)}
            next.decision=DecisionState::default();wrote=true;
        },
        Command::Reset{confirm:false}=>return Err("ConfirmationRequired"),
        Command::SetOptions{decision,approach,memory,cross_day}=>{
            next.options=Some(Options{decision,approach,memory,cross_day});
            let _=next.model.set_options(memory,cross_day,now);
            next.decision.cancel();live.neutral.cancel();live.clear_sampling();next.model.clear_heartbeat();wrote=true;
        },
        Command::Sensitivity{level}=>{
            let value=match level.as_str() {"low"=>Sensitivity::Low,"medium"=>Sensitivity::Medium,"high"=>Sensitivity::High,_=>return Err("InvalidSensitivity")};
            wrote=next.model.set_sensitivity(value);
        },
        Command::Zone{switch}=>wrote|=next.clock.set_zone(now,switch),
        Command::ZoneDismiss=>wrote|=next.clock.dismiss(),
        Command::AttendanceInterrupted{keep_attendance}=>{
            live.topic_offer=None;
            if !keep_attendance {next.model.clear_heartbeat();live.last_pulse=None;}
            if next.decision.current(old_epoch,now).is_some(){next.decision.cancel();wrote=true;}
            live.neutral.cancel();
        },
        Command::Suspend=>{
            next.model.clear_heartbeat();
            live.clear_sampling();
            if next.decision.current(next.model.epoch,now).is_some(){next.decision.cancel();wrote=true}
            live.neutral.cancel();
        },
        Command::Memory{command}=>{
            if next.clock_hold != data.clock_hold {
                store.save(&next).map_err(|_|"StorageUnavailable")?;
                *data=next;
            }
            let r=store.memory(opts.memory,command).map_err(|_|"StorageUnavailable")?;
            return serde_json::to_value(r).map_err(|_|"StorageUnavailable");
        },
        Command::Touch{epoch,event_id,count,peak,span_ms,observed_retreat,group_started_at} if event_id.abs_diff(now)<=30_000&&day>0&&eligible&&epoch==old_epoch&&count>0&&count<=64&&peak>0&&peak<=8&&peak<=count&&span_ms<=10000=>{
            if !next.model.fresh_event(event_id)||now.saturating_sub(live.last_gesture)<350{return render(data,live,now)}
            live.last_gesture=now;
            // One receipt belongs to the next independent group only.
            let retreat=live.retreat.take();
            let start=group_started_at.filter(|&t| t<=event_id && event_id<=now+100 &&
                (u64::from(span_ms)..=12_500).contains(&event_id.saturating_sub(t)));
            let forced_start=start.filter(|&t| count>=3 && retreat.is_some_and(|r| {
                r.epoch==epoch && r.episode==next.model.episode_id() && r.source<event_id &&
                Some(r.issued)==observed_retreat && r.seen.is_some_and(|seen|
                    t>seen && t-seen<=10_000 && now.saturating_sub(t)<=15_000)
            }));
            if forced_start.is_none() { live.forced_start=None;live.forced_count=0; }
            if let Some(began)=forced_start {
                if live.forced_start.is_none_or(|t|began.saturating_sub(t)>30000){
                    live.forced_start=Some(began);live.forced_count=0;
                }
                live.forced_count+=1;
                let kind=if live.forced_count>=3{live.forced_count=0;live.forced_start=None;Scare::SevereScare}else{Scare::ForcedContact};
                wrote|=next.model.scare(epoch,event_id,now,day,kind);
                start_retreat=wrote.then_some(event_id);
            }else if peak>=5{
                wrote|=next.model.scare(epoch,event_id,now,day,Scare::RapidPoke);
                start_retreat=wrote.then_some(event_id);
            }else if count<=2{
                if next.model.touch(epoch,event_id,now,day) {
                    // Prepare the following response before the next press. No IPC in the tap path.
                    next.decision.jitter(epoch,i64::from(day),live.seed,event_id);
                    wrote=true;
                }
            }
        },
        Command::Drag{epoch,event_id,reversals:3} if event_id.abs_diff(now)<=30_000&&day>0&&eligible&&epoch==old_epoch=>{
            if next.model.fresh_event(event_id)&&now.saturating_sub(live.last_gesture)>=350{
                live.last_gesture=now;
                live.forced_count=0;live.forced_start=None;
                wrote|=next.model.scare(epoch,event_id,now,day,Scare::SuddenMotion);
                start_retreat=wrote.then_some(event_id);
            }
        },
        Command::RetreatShown{epoch,id} if eligible&&epoch==old_epoch=>{
            if let Some(r)=&mut live.retreat {
                if r.epoch==epoch&&r.issued==id&&r.seen.is_none()&&(150..=1400).contains(&now.saturating_sub(id)){r.seen=Some(now)}
            }
        },
        Command::CareStart{epoch,kind} if eligible&&epoch==old_epoch&&next.model.enabled&&!next.model.paused=>{
            let kind=match kind.as_str() {"feed"=>Care::Feed,"play"=>Care::Play,_=>return Err("InvalidCare")};
            live.care=Some((epoch,now,kind));
        },
        Command::CareShown{epoch,id} if day>0&&eligible&&epoch==old_epoch=>{
            if let Some((e,t,kind))=live.care.take(){
                let age=now.saturating_sub(t);
                let min=if matches!(kind,Care::Feed){2950}else{1050};
                if e==epoch&&t==id&&(min..=8500).contains(&age){
                    wrote|=next.model.care(epoch,id,now,day,kind);
                }
            }
        },
        Command::BottomShown{epoch} if eligible&&epoch==old_epoch=>wrote=next.model.bottom_ack(epoch,now),
        Command::IntentShown{epoch,id} if eligible&&epoch==old_epoch=>{
            if next.model.enabled{
                wrote|=next.decision.ack(epoch,&id,now);
                if let Some((pending,fact,topic))=live.topic_offer.take(){
                    let view=store.memory_view(data.model.revision);
                    if pending==id&&wrote&&opts.memory&&opts.approach&&view.available
                        &&store.fact_allowed(true,fact,topic){memory_topic=Some(topic);}
                }
            }else{let _=live.neutral.ack(epoch,&id,now);}
        },
        Command::Pulse{epoch,eligible:active,quiet,busy} if day>0&&epoch==old_epoch=>{

            let interval=live.last_pulse.replace((instant,now)).and_then(|(prev,wall)| {
                let elapsed=instant.duration_since(prev).as_millis() as u64;
                let wall=now.checked_sub(wall)?;
                (elapsed>0&&elapsed<=45000&&wall>0&&elapsed.abs_diff(wall)<=5000).then_some(elapsed.min(30000) as u32)
            }).unwrap_or(0);
            if eligible&&active&&!busy {
                if interval==0{next.model.clear_heartbeat();}
                wrote|=next.model.heartbeat(epoch,true,now,day);
            }else {next.model.clear_heartbeat();}
            if eligible {wrote|=next.model.tick(epoch,now,day);}
            let snapshot=next.model.snapshot_at(now);
            use crate::trust_model::{Tier,Phase};
            let tier=match snapshot.tier {
                Tier::Wary=>0,Tier::Observing=>1,Tier::Accepted=>2,Tier::Close=>3,Tier::Attached=>4,
            };
            let stable=snapshot.phase==Phase::Calm;
            let input=DecisionInput{epoch,day:i64::from(day),now_ms:now,elapsed_ms:interval,seed:live.seed,
                tier,enabled:opts.decision,allow_approach:opts.approach,neutral:!next.model.enabled&&next.user_disabled,
                locked:next.model.paused,ready:true,stable,visible:eligible,present:active,quiet,busy,
                ambient_mask:0b010011,last_approach_ms:if next.model.enabled {live.neutral.last_approach_ms()}else{next.decision.last_approach_ms()},..Default::default()};
            if next.model.enabled {
                let prev=next.decision.clone();
                if let Some(intent)=next.decision.tick(&input) {
                    let topic=match intent.kind.as_str(){"yawn"=>Some("rest"),"paw"=>Some("play"),_=>None};
                    live.topic_offer=topic.and_then(|topic|{
                        let view=store.memory_view(next.model.revision);
                        let id=store.first_fact_for_topic(opts.memory,topic)?;
                        may_suggest(&input,next.model.revision,view.available.then_some(view.as_of),
                            store.fact_allowed(opts.memory,id,topic)).then_some((intent.id,id,topic))
                    });
                }
                if next.decision.current(epoch,now).is_none(){live.topic_offer=None}
                wrote|=prev!=next.decision;
            }else if opts.decision&&opts.approach&&next.user_disabled&&!next.model.paused{let _=live.neutral.tick(&input);}
        },
        Command::Pulse{..}=>{live.topic_offer=None;next.model.clear_heartbeat();live.last_pulse=None;live.neutral.cancel();if next.decision.current(old_epoch,now).is_some(){next.decision.cancel();wrote=true;}},
        _=>{},
    }
    if next.model.epoch!=old_epoch {
        next.decision.cancel();live.neutral.cancel();live.clear_sampling();
    }
    if wrote || next.clock_hold != data.clock_hold {
        if store.save(&next).is_err() {
            // Keep the safety hold in memory even when the database is temporarily read-only.
            if data.clock_hold.is_none() { data.clock_hold = next.clock_hold; }
            data.model.clear_heartbeat();
            live.clear_sampling();
            return Err("StorageUnavailable");
        }
    }
    *data=next;
    if let Some(source)=start_retreat {
        live.retreat=Some(Retreat{epoch:data.model.epoch,episode:data.model.episode_id(),source,issued:now,seen:None});
    }
    let mut snapshot=render(data,live,now)?;
    if let Some(topic)=memory_topic{snapshot["memoryTopic"]=json!(topic)}
    Ok(snapshot)
}

#[tauri::command]
pub async fn trust_exchange(window:WebviewWindow, request:Command)->Result<Value,String>{
    if CLOSING.load(Ordering::Acquire)||!cfg!(windows)||!matches!(window.label(),"main"|"settings"){return Err("Unavailable".into());}
    let control=matches!(&request,Command::Enable{..}|Command::Lock{..}|Command::Reset{..}|
        Command::SetOptions{..}|Command::Sensitivity{..}|Command::Zone{..}|Command::ZoneDismiss|Command::ConfirmClock|Command::Memory{..});
    if control && (window.label()!="settings"||!window.is_visible().unwrap_or(false)||!window.is_focused().unwrap_or(false)){
        return Err("SettingsRequired".into());
    }
    if !control&&!matches!(request,Command::Status)&&window.label()!="main"{
        return Err("MainWindowRequired".into());
    }
    let eligible=visible_main(&window)&&shell_allows_input();
    let (reply,rx)=mpsc::sync_channel(1);
    {
        let service=window.state::<TrustService>();
        let mut guard=service.lock().map_err(|_|"StorageUnavailable")?;
        if CLOSING.load(Ordering::Acquire){return Err("Unavailable".into())}
        if guard.is_none(){
            let path=window.path().app_data_dir().map_err(|_|"StorageUnavailable")?;
            let (tx,jobs)=mpsc::sync_channel(NORMAL_LIMIT+CONTROL_RESERVE);
            let (done,closed)=mpsc::sync_channel(1);
            let pending=std::sync::Arc::new(std::sync::atomic::AtomicUsize::new(0));
            let count=pending.clone();
            std::thread::Builder::new().name("personal-pet-trust".into()).spawn(move||{
                serve(path,jobs,count);
                let _=done.send(());
            }).map_err(|_|"StorageUnavailable")?;
            *guard=Some(Inbox{tx,pending,closed});
        }
        guard.as_ref().ok_or("Unavailable")?.enqueue(Job{command:request,eligible,tx:reply},control)?;
    }
    tauri::async_runtime::spawn_blocking(move||rx.recv_timeout(Duration::from_millis(1800))
        .map_err(|e| match e {
            mpsc::RecvTimeoutError::Timeout => "Timeout",
            mpsc::RecvTimeoutError::Disconnected => "StorageUnavailable",
        })).await.map_err(|_|"StorageUnavailable")??.map_err(str::to_owned)
}

pub(crate) async fn shutdown(app:&tauri::AppHandle)->bool{
    if CLOSING.swap(true,Ordering::AcqRel) { return false; }
    let inbox=app.state::<TrustService>().lock().ok().and_then(|mut s|s.take());
    let Some(Inbox{tx,closed,..})=inbox else{return true};
    // Dropping the sole sender drains the FIFO without needing a free queue slot.
    drop(tx);
    tauri::async_runtime::spawn_blocking(move||{
        if let Err(err)=closed.recv_timeout(Duration::from_secs(2)){
            eprintln!("Relationship shutdown pending: {err}");
            if err==mpsc::RecvTimeoutError::Timeout {let _=closed.recv();}
        }
    }).await.is_ok()
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    const DAY: u64 = 86_400_000;
    const BASE: u64 = 1_800_000_000_000;

    struct Harness {
        db: TrustStore,
        data: Saved,
        live: Live,
        start: Instant,
    }

    impl Harness {
        fn new() -> Self {
            let mut db = TrustStore::open_db(":memory:", true).unwrap();
            assert!(db.load::<Saved>().unwrap().is_none());
            let mut h = Self { db, data: Saved::default(), live: Live::default(), start: Instant::now() };
            h.send(0, 0, Command::Enable { on: true });
            h.send(0, 0, Command::SetOptions { decision:true, approach:true, memory:false, cross_day:true });
            h
        }

        fn send(&mut self, elapsed: u64, wall: u64, cmd: Command) -> Value {
            apply(&mut self.db, &mut self.data, &mut self.live, cmd, true,
                BASE + wall, self.start + Duration::from_millis(elapsed)).unwrap()
        }

        fn pulse(&mut self, elapsed: u64, wall: u64, quiet: bool) -> Value {
            self.send(elapsed, wall, Command::Pulse {
                epoch: self.data.model.epoch, eligible:true, quiet, busy:false
            })
        }

        fn state(&self) -> Value { serde_json::to_value(&self.data.model).unwrap() }

        fn restart(&mut self) {
            self.data = self.db.load::<Saved>().unwrap().unwrap();
            assert!(self.data.model.validate());
            self.live = Live::default();
        }
    }

    #[test]
    fn quiet_three_days_counts_without_initiating() {
        let mut h = Harness::new();
        for day in 0..3 {
            for step in 0..=60 {
                let t = day * DAY + step * 30_000;
                assert!(h.pulse(t,t,true)["intent"].is_null());
            }
            h.restart();
            assert_eq!(h.state()["scoreCenti"], 4100 + day * 100);
        }
    }

    #[test]
    fn quiet_toggle_preserves_credit_but_hidden_gap_does_not() {
        let mut h = Harness::new();
        h.pulse(0,0,false);
        h.send(15_000,15_000,Command::AttendanceInterrupted{keep_attendance:true});
        h.pulse(30_000,30_000,true);
        assert_eq!(h.state()["quietMs"],30_000);
        h.send(35_000,35_000,Command::AttendanceInterrupted{keep_attendance:false});
        h.pulse(60_000,60_000,true);
        assert_eq!(h.state()["quietMs"],30_000);
        h.send(70_000,70_000,Command::Enable{on:false});
        h.restart();
        h.send(70_000+5*DAY,70_000+5*DAY,Command::Enable{on:true});
        h.pulse(90_000+5*DAY,90_000+5*DAY,false);
        assert_eq!(h.state()["scoreCenti"],4000);
        assert_eq!(h.state()["quietMs"],30_000);
    }

    #[test]
    fn legacy_snapshot_and_confirmation_contract() {
        let mut h = Harness::new();
        h.pulse(0,0,false);
        h.pulse(30_000,30_000,true);
        let historical = serde_json::to_value(&h.data).unwrap();
        assert!(historical.get("clock_hold").is_none());
        h.db.save(&historical).unwrap();
        h.restart();
        assert_eq!(h.state()["quietMs"],30_000);
        let confirm: Command = serde_json::from_value(json!({"action":"confirmClock"})).unwrap();
        h.send(30_000,30_000,Command::Status); // First trusted sample after restart.
        h.send(60_000,4*DAY,Command::Status);
        h.restart();
        let review=h.send(90_000,4*DAY+30_000,Command::Status);
        assert_eq!(review["clockReview"],true);
        let cleared=h.send(120_000,120_000,confirm);
        assert_eq!(cleared["clockReview"],false);
        h.pulse(150_000,150_000,true);
        assert_eq!(h.state()["scoreCenti"],4000);
        assert_eq!(h.state()["quietMs"],30_000);
    }

    #[test]
    fn ten_second_correction_drops_gap_then_recovers() {
        let mut h = Harness::new();
        h.pulse(0,0,false);
        for i in 1..=63 {
            h.pulse(i*30_000,i*30_000+10_000,false);
            if i == 62 { assert_eq!(h.state()["scoreCenti"],4000); }
        }
        assert_eq!(h.state()["scoreCenti"],4100);
    }

    #[test]
    fn forward_jump_stays_blocked_across_restart() {
        let mut h = Harness::new();
        h.pulse(0,0,false);
        let status = h.pulse(30_000,4*DAY,false);
        assert_eq!(status["clockReview"],true);
        h.restart();
        for i in 1..=4 { h.pulse(i*30_000,4*DAY+i*30_000,false); }
        assert_eq!(h.state()["scoreCenti"],4000);
        h.send(150_000,4*DAY+150_000,Command::ConfirmClock);
        h.pulse(180_000,4*DAY+180_000,false);
        assert_eq!(h.state()["scoreCenti"],3800);
    }

    #[test]
    fn rollback_and_lock_do_not_earn_or_charge_absence() {
        let mut h = Harness::new();
        h.pulse(60_000,60_000,false);
        h.pulse(90_000,10_000,false);
        h.pulse(120_000,40_000,false);
        h.pulse(150_000,70_000,false);
        assert_eq!(h.state()["quietMs"],0);
        h.send(160_000,80_000,Command::Lock{on:true});
        h.send(160_000+5*DAY,80_000+5*DAY,Command::Lock{on:false});
        h.pulse(170_000+5*DAY,90_000+5*DAY,false);
        assert_eq!(h.state()["scoreCenti"],4000);
        assert_eq!(h.state()["quietMs"],0);
    }

    #[test]
    fn sleep_is_not_attendance_and_neglect_survives_restart_once() {
        let mut h = Harness::new();
        h.pulse(0,0,false);
        for t in [DAY/3,3*DAY-1] {
            assert!(h.pulse(t,t,false)["intent"].is_null());
            assert_eq!(h.state()["quietMs"],0);
            assert_eq!(h.state()["scoreCenti"],4000);
        }
        h.pulse(3*DAY,3*DAY,false);
        h.restart();
        h.pulse(3*DAY,3*DAY,false);
        assert_eq!(h.state()["scoreCenti"],3900);
    }

    #[test]
    fn forced_contact_uses_group_start_not_delivery_time() {
        for (start, score) in [(9900,3200),(10100,3700)] {
            let mut h=Harness::new();
            let e=h.data.model.epoch;
            let touch=|time, count, observed, began| serde_json::from_value(json!({
                "action":"touch","epoch":e,"event_id":BASE+time,"count":count,"peak":count,
                "span_ms":400,"observed_retreat":observed,"group_started_at":BASE+began
            })).unwrap();
            h.send(3000,3000,touch(3000u64,5,None,500u64));
            h.send(3300,3300,Command::RetreatShown{epoch:e,id:BASE+3000});
            let began=3300+start;
            let time=began+2450;
            h.send(time,time,touch(time,3,Some(BASE+3000),began));
            assert_eq!(h.state()["scoreCenti"],score);
            h.send(time+500,time+500,touch(time,3,Some(BASE+3000),began));
            assert_eq!(h.state()["scoreCenti"],score);
        }
    }

    #[test]
    fn full_inbox_reserves_controls_and_drains_without_sentinel() {
        let (tx,rx)=mpsc::sync_channel(NORMAL_LIMIT+CONTROL_RESERVE);
        let (_done,closed)=mpsc::sync_channel(1);
        let inbox=Inbox{tx,pending:Default::default(),closed};
        let job=||Job{command:Command::Status,eligible:false,tx:mpsc::sync_channel(1).0};
        for _ in 0..NORMAL_LIMIT {inbox.enqueue(job(),false).unwrap();}
        assert_eq!(inbox.enqueue(job(),false),Err("Busy"));
        for _ in 0..CONTROL_RESERVE {inbox.enqueue(job(),true).unwrap();}
        assert_eq!(inbox.enqueue(job(),true),Err("Busy"));
        drop(inbox);
        assert_eq!(rx.into_iter().count(),NORMAL_LIMIT+CONTROL_RESERVE);
    }

    #[test]
    fn accepted_gesture_persists_response_jitter_without_changing_it_on_status() {
        let mut h=Harness::new();
        let t=2_500;
        let e=h.data.model.epoch;
        let result=h.send(t,t,Command::Touch{epoch:e,event_id:BASE+t,count:1,peak:1,
            span_ms:0,observed_retreat:None,group_started_at:None});
        let streams=serde_json::to_value(&h.data.decision).unwrap();
        assert_eq!(streams["jitter"]["slot_id"],BASE+t);
        h.restart();
        let next=h.send(t+1,t+1,Command::Status);
        assert_eq!(result["relationship"]["signals"],next["relationship"]["signals"]);
        assert_eq!(streams,serde_json::to_value(&h.data.decision).unwrap());
    }

    #[test]
    fn absence_at_thirty_and_ninety_days_does_not_create_debt() {
        let mut h=Harness::new();
        for (days,expected) in [(30,1200),(90,0)] {
            h.restart();
            h.pulse(days*DAY,days*DAY,false);
            assert_eq!(h.state()["scoreCenti"],expected);
        }
        h.restart();
        for n in 0..=60 {
            let now=90*DAY+n*30_000;
            h.pulse(now,now,true);
        }
        assert_eq!(h.state()["scoreCenti"],100);
    }
}
