#[derive(Default)]
pub(crate) struct PassThrough {
    pub(crate) enabled: bool,
    pub(crate) tray_ready: bool,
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
        apply(enabled)?;
        self.enabled = enabled;
        Ok(true)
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
}
