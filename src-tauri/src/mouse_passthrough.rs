#[derive(Default)]
pub(crate) struct PassThrough {
    pub(crate) enabled: bool,
    pub(crate) tray_ready: bool,
    covered: bool,
    override_cover: bool,
}

impl PassThrough {
    pub(crate) fn set(
        &mut self,
        enabled: bool,
        apply: impl FnOnce(bool) -> Result<(), String>,
    ) -> Result<bool, String> {
        if enabled && !self.tray_ready {
            return Err("System tray recovery is unavailable".into());
        }
        if self.enabled == enabled {
            return Ok(false);
        }
        apply(enabled || self.covered)?;
        self.enabled = enabled;
        Ok(true)
    }

    pub(crate) fn cover(&mut self, on: bool, apply: impl FnOnce(bool) -> Result<(), String>) -> Result<bool, String> {
        if !on { self.override_cover = false; }
        if on && (!self.tray_ready || self.override_cover) { return Ok(false); }
        if self.covered != on {
            apply(self.enabled || on)?;
            self.covered = on;
        }
        Ok(self.covered)
    }

    pub(crate) fn rescue(&mut self, apply: impl FnOnce(bool) -> Result<(), String>) -> Result<(), String> {
        if self.covered {
            apply(self.enabled)?;
            self.covered = false;
        }
        self.override_cover = true;
        Ok(())
    }
}
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn requires_a_tray_recovery_path_before_enabling() {
        let mut state = PassThrough::default();
        assert!(!state.enabled);
        assert!(state.set(true, |_| panic!("no native call without tray")).is_err());
        assert!(!state.enabled);
    }

    #[test]
    fn commits_only_successful_changes_and_can_restore_without_tray() {
        let mut state = PassThrough { tray_ready: true, ..Default::default() };
        assert_eq!(state.set(true, |v| { assert!(v); Ok(()) }), Ok(true));
        assert!(state.enabled);
        assert!(state.set(false, |_| Err("native error".into())).is_err());
        assert!(state.enabled);
        state.tray_ready = false;
        assert_eq!(state.set(false, |v| { assert!(!v); Ok(()) }), Ok(true));
        assert!(!state.enabled);
        assert_eq!(state.set(false, |_| panic!("unchanged")), Ok(false));
    }

    #[test]
    fn fullscreen_cover_does_not_change_manual_passthrough_or_reactivate_after_tray_rescue() {
        let mut state = PassThrough { tray_ready:true, ..Default::default() };
        assert_eq!(state.cover(true, |v| {assert!(v); Ok(())}), Ok(true));
        assert!(!state.enabled);
        assert_eq!(state.set(true, |v| {assert!(v); Ok(())}), Ok(true));
        assert_eq!(state.rescue(|v| {assert!(v); Ok(())}), Ok(()));
        assert_eq!(state.cover(true, |_| panic!("tray rescue lasts for this fullscreen visit")), Ok(false));
        assert_eq!(state.cover(false, |_| panic!("already visible")), Ok(false));
        assert_eq!(state.cover(true, |v| {assert!(v); Ok(())}), Ok(true));
        assert!(state.enabled);
    }
}
