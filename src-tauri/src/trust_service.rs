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
struct Saved { model: TrustState, decision: DecisionState, options: Option<Options>, user_disabled:bool, clock:ClockPref }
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
    Touch { epoch:u64, event_id:u64, count:u8, peak:u8, span_ms:u32, observed_retreat:Option<u64> },
    Drag { epoch:u64, event_id:u64, reversals:u8 },
    Pulse { epoch:u64, eligible:bool, quiet:bool, busy:bool },
    Suspend,
    AttendanceInterrupted,
    RetreatShown { epoch:u64, id:u64 },
    IntentShown { epoch:u64, id:String },
    BottomShown { epoch:u64 },
    CareStart { epoch:u64, kind:String },
    CareShown { epoch:u64, id:u64 },
    Memory { command:MemoryCommand },
}
#[derive(Default)]
struct Live {
    last_pulse: Option<(Instant,u64)>,
    last_gesture: u64,
    retreat: Option<(u64,u64,Option<u64>)>, // epoch, issued UTC, first visible receipt
    forced_start: Option<u64>,
    forced_count:u8,
    neutral: DecisionState,
    seed: u64,
    care: Option<(u64,u64,Care)>,
    wall_ref: Option<(Instant,u64)>,
    topic_offer:Option<(String,i64,&'static str)>,
}
impl Live {
    fn clear_sampling(&mut self){self.last_pulse=None;self.retreat=None;self.forced_start=None;self.forced_count=0;self.care=None;self.topic_offer=None;}
}
type Reply=Result<Value,&'static str>;
pub(crate) struct Job { command:Option<Command>, eligible:bool, tx:mpsc::SyncSender<Reply> }
pub type TrustService = Mutex<Option<mpsc::SyncSender<Job>>>;
static CLOSING:AtomicBool=AtomicBool::new(false);

fn visible_main(window:&WebviewWindow)->bool {
    window.label()=="main" && window.is_visible().unwrap_or(false) && !window.is_minimized().unwrap_or(true)
}
fn shell_allows_input()->bool{
    #[cfg(windows)] { crate::foreground::ordinary_desktop() }
    #[cfg(not(windows))] { false }
}

fn render(data:&Saved,live:&Live,now:u64)->Reply{
    let options=data.options();
    let snap=data.model.snapshot_at(now);
    let intent=if data.model.enabled { data.decision.current(data.model.epoch,now) }
        else if options.decision&&options.approach&&data.user_disabled { live.neutral.current(data.model.epoch,now) } else {None};
    let retreat=live.retreat.filter(|(e,id,seen)|*e==data.model.epoch&&seen.is_none()&&now.saturating_sub(*id)<1200)
        .map(|(_,id,_)|id);
    let care=live.care.filter(|(epoch,at,_)|*epoch==data.model.epoch&&now.saturating_sub(*at)<9000)
        .map(|(_,id,kind)|json!({"id":id,"kind":if matches!(kind,Care::Feed){"feed"}else{"play"}}));
    Ok(json!({"available":true,"relationship":snap,"options":options,"intent":intent,"retreat":retreat,"care":care,"clock":data.clock.view()}))
}

fn serve(path:PathBuf, rx:mpsc::Receiver<Job>){
    use std::hash::{BuildHasher,RandomState};
    let Ok(mut store)=TrustStore::open(&path) else {
        while let Ok(job)=rx.recv(){let _=job.tx.send(Err("StorageUnavailable"));}
        return
    };
    let mut data=match store.load::<Saved>() {
        Ok(Some(r)) if r.model.validate()=>r,
        Ok(None)=>Saved::default(),
        _=> {
            while let Ok(job)=rx.recv(){let _=job.tx.send(Err("StorageUnavailable"));}
            return
        }
    };
    data.model.clear_heartbeat();
    let mut live=Live{seed:RandomState::new().hash_one(trust_clock::utc_ms()),..Default::default()};
    while let Ok(job)=rx.recv(){
        let Some(command)=job.command else {drop(store);let _=job.tx.send(Ok(Value::Null));break};
        let Some(now)=trust_clock::utc_ms() else {let _=job.tx.send(Err("ClockUnavailable"));continue};
        let result=apply(&mut store,&mut data,&mut live,command,job.eligible,now);
        let _=job.tx.send(result);
    }
}
fn apply(store:&mut TrustStore,data:&mut Saved,live:&mut Live,cmd:Command,eligible:bool,now:u64)->Reply{
    let mut next=data.clone();
    let old_epoch=next.model.epoch;
    let opts=next.options();
    let has_day=next.model.enabled||opts.decision&&opts.approach&&next.user_disabled;
    let civil_action=matches!(&cmd,Command::Pulse{..}|Command::Touch{..}|Command::Drag{..}|Command::CareShown{..}|Command::Enable{on:true});
    let stable_wall=live.wall_ref.is_none_or(|(at,wall)| wall.abs_diff(now).abs_diff(at.elapsed().as_millis() as u64)<=5_000 && now>=wall);
    if live.wall_ref.is_none(){live.wall_ref=Some((Instant::now(),now));}
    let day=if stable_wall&&(has_day||matches!(&cmd,Command::Enable{on:true}))&&civil_action{next.clock.day(now).unwrap_or(0)}else{0};
    let mut wrote=next.clock!=data.clock;
    let mut start_retreat=false;
    let mut memory_topic=None;
    match cmd {
        Command::Status=>{},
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
        Command::AttendanceInterrupted=>{
            live.topic_offer=None;
            next.model.clear_heartbeat();live.last_pulse=None;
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
            let r=store.memory(opts.memory,command).map_err(|_|"StorageUnavailable")?;
            return serde_json::to_value(r).map_err(|_|"StorageUnavailable");
        },
        Command::Touch{epoch,event_id,count,peak,span_ms,observed_retreat} if event_id.abs_diff(now)<=30_000&&day>0&&eligible&&epoch==old_epoch&&count>0&&count<=64&&peak>0&&peak<=8&&peak<=count&&span_ms<=10000=>{
            if !next.model.fresh_event(event_id)||now.saturating_sub(live.last_gesture)<350{return render(data,live,now)}
            live.last_gesture=now;
            let forced=count>=3&&live.retreat.is_some_and(|(e,id,seen)|e==epoch&&Some(id)==observed_retreat&&seen.is_some_and(|at| now>at&&now.saturating_sub(at)<=12_050));
            if forced {
                live.retreat=None;
                if live.forced_start.is_none_or(|t|now.saturating_sub(t)>30000){live.forced_start=Some(now);live.forced_count=0}
                live.forced_count+=1;
                let kind=if live.forced_count>=3{live.forced_count=0;live.forced_start=None;Scare::SevereScare}else{Scare::ForcedContact};
                wrote|=next.model.scare(epoch,event_id,now,day,kind);
                start_retreat=wrote;
            }else if peak>=5{
                wrote|=next.model.scare(epoch,event_id,now,day,Scare::RapidPoke);
                start_retreat=wrote;
            }else if count<=2{
                wrote|=next.model.touch(epoch,event_id,now,day);
            }
        },
        Command::Drag{epoch,event_id,reversals:3} if event_id.abs_diff(now)<=30_000&&day>0&&eligible&&epoch==old_epoch=>{
            if next.model.fresh_event(event_id)&&now.saturating_sub(live.last_gesture)>=350{
                live.last_gesture=now;
                wrote|=next.model.scare(epoch,event_id,now,day,Scare::SuddenMotion);
                start_retreat=wrote;
            }
        },
        Command::RetreatShown{epoch,id} if eligible&&epoch==old_epoch=>{
            if let Some((e,t,s))=&mut live.retreat {
                if *e==epoch&&*t==id&&s.is_none()&&(150..=1400).contains(&now.saturating_sub(id)){*s=Some(now)}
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
            let instant=Instant::now();
            let interval=live.last_pulse.replace((instant,now)).and_then(|(prev,wall)| {
                let elapsed=instant.duration_since(prev).as_millis() as u64;
                let wall=now.checked_sub(wall)?;
                (elapsed>0&&elapsed<=45000&&wall>0&&elapsed.abs_diff(wall)<=5000).then_some(elapsed.min(30000) as u32)
            }).unwrap_or(0);
            if eligible&&active&&!busy&&!quiet {
                if interval==0{next.model.clear_heartbeat();}
                wrote|=next.model.heartbeat(epoch,true,now,day);
            }else {next.model.clear_heartbeat();}
            if eligible {wrote|=next.model.tick(epoch,now,day);}
            let snapshot=serde_json::to_value(next.model.snapshot_at(now)).map_err(|_|"StorageUnavailable")?;
            let tier=match snapshot.get("tier").and_then(Value::as_str) {
                Some("wary")=>0,Some("observing")=>1,Some("close")=>3,Some("attached")=>4,_=>2,
            };
            let stable=snapshot.get("phase").and_then(Value::as_str).is_none_or(|v|v=="calm");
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
    if wrote {store.save(&next).map_err(|_|"StorageUnavailable")?;}
    *data=next;
    if start_retreat {live.retreat=Some((data.model.epoch,now,None));}
    let mut snapshot=render(data,live,now)?;
    if let Some(topic)=memory_topic{snapshot["memoryTopic"]=json!(topic)}
    Ok(snapshot)
}

#[tauri::command]
pub async fn trust_exchange(window:WebviewWindow, request:Command)->Result<Value,String>{
    if CLOSING.load(Ordering::Acquire)||!cfg!(windows)||!matches!(window.label(),"main"|"settings"){return Err("Unavailable".into());}
    let control=matches!(&request,Command::Enable{..}|Command::Lock{..}|Command::Reset{..}|
        Command::SetOptions{..}|Command::Sensitivity{..}|Command::Zone{..}|Command::ZoneDismiss|Command::Memory{..});
    if control && (window.label()!="settings"||!window.is_visible().unwrap_or(false)||!window.is_focused().unwrap_or(false)){
        return Err("SettingsRequired".into());
    }
    if !control&&!matches!(request,Command::Status)&&window.label()!="main"{
        return Err("MainWindowRequired".into());
    }
    let eligible=visible_main(&window)&&shell_allows_input();
    let tx={
        let service=window.state::<TrustService>();
        let mut guard=service.lock().map_err(|_|"StorageUnavailable")?;
        if let Some(sender)=guard.as_ref(){sender.clone()}else{
            let path=window.path().app_data_dir().map_err(|_|"StorageUnavailable")?;
            let (sender,rx)=mpsc::sync_channel(256);
            std::thread::Builder::new().name("personal-pet-trust".into()).spawn(move||serve(path,rx))
                .map_err(|_|"StorageUnavailable")?;
            *guard=Some(sender.clone());sender
        }
    };
    let (reply,rx)=mpsc::sync_channel(1);
    tx.try_send(Job{command:Some(request),eligible,tx:reply}).map_err(|_|"Busy")?;
    tauri::async_runtime::spawn_blocking(move||rx.recv_timeout(Duration::from_millis(1800)).map_err(|_|"StorageUnavailable"))
        .await.map_err(|_|"StorageUnavailable")??.map_err(str::to_owned)
}

pub(crate) async fn shutdown(app:&tauri::AppHandle){
    if CLOSING.swap(true,Ordering::AcqRel) { return; }
    let sender=app.state::<TrustService>().lock().ok().and_then(|mut s|s.take());
    let Some(sender)=sender else{return};
    let _=tauri::async_runtime::spawn_blocking(move||{
        let (tx,rx)=mpsc::sync_channel(1);
        if sender.try_send(Job{command:None,eligible:false,tx}).is_ok(){
            let _=rx.recv_timeout(Duration::from_secs(2));
        }
    }).await;
}
