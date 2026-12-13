// Windows host authorization. Old pairing grants and upstream password
// preferences are deliberately not inputs to this policy.
use std::time::Duration;
#[cfg(windows)]
use std::{sync::Mutex, time::Instant};

#[derive(Debug, PartialEq)]
pub enum Codes { Temporary, Custom, Either }
impl Codes {
    pub fn temporary(&self) -> bool { matches!(self, Self::Temporary | Self::Either) }
    pub fn custom(&self) -> bool { matches!(self, Self::Custom | Self::Either) }

    pub fn parse(value: &str) -> Self {
        match value {
            "use-permanent-password" => Self::Custom,
            "use-both-passwords" => Self::Either,
            _ => Self::Temporary,
        }
    }
}

// Preserve the upstream audit identifiers. A remembered device is not a proof.
#[derive(Clone, Copy, Debug, Eq, PartialEq)]
#[repr(i64)]
pub enum PrimaryAuth {
    None = 0,
    Click = 1,
    TemporaryPassword = 2,
    PermanentPassword = 3,
    SwitchSides = 4,
}

pub struct HostPolicy {
    incoming: bool,
    manual: bool,
    codes: Codes,
    needs_totp: bool,
}

impl HostPolicy {
    #[cfg(windows)]
    pub fn current() -> Self {
        use hbb_common::config::Config;
        Self {
            incoming: Config::get_option("enable-reach-incoming") != "N",
            manual: Config::get_option("enable-yori-manual") != "N",
            codes: codes(),
            needs_totp: crate::auth_2fa::get_2fa(None).is_some(),
        }
    }

    // Recheck the already-verified primary method against the current options.
    // Switching sides belongs to an existing, explicitly approved live session.
    pub fn permits(&self, primary: PrimaryAuth, totp_verified: bool) -> bool {
        if !self.incoming {
            return false;
        }
        let permitted = match primary {
            PrimaryAuth::None => false,
            PrimaryAuth::Click => self.manual,
            PrimaryAuth::TemporaryPassword => self.codes.temporary(),
            PrimaryAuth::PermanentPassword => self.codes.custom(),
            PrimaryAuth::SwitchSides => return true,
        };
        permitted && (!self.needs_totp || totp_verified)
    }
}

// Each connection owns a single pending request. Only the empty-code prompt
// opens it. A subsequent login replaces it, even when the new login fails.
#[derive(Default)]
pub struct ManualRequest {
    pending: bool,
}

impl ManualRequest {
    pub fn open(&mut self) {
        self.pending = true;
    }

    pub fn accept(&mut self, enabled: bool) -> bool {
        std::mem::take(&mut self.pending) && enabled
    }
}

#[cfg(windows)]
pub fn manual_enabled() -> bool {
    use hbb_common::config::Config;
    Config::get_option("enable-reach-incoming") != "N"
        && Config::get_option("enable-yori-manual") != "N"
}

fn period(value: &str) -> Option<Duration> {
    match value {
        "1" => Some(Duration::from_secs(3600)),
        "12" => Some(Duration::from_secs(43200)),
        "24" => Some(Duration::from_secs(86400)),
        _ => None,
    }
}
fn due(period: Option<Duration>, elapsed: Duration, finished: bool) -> bool {
    period.map_or(finished, |limit| elapsed >= limit)
}
#[cfg(windows)]
static START: Mutex<Option<(Instant,Codes)>> = Mutex::new(None);

#[cfg(windows)]
pub fn codes() -> Codes {
    Codes::parse(&hbb_common::config::Config::get_option("yori-code-method"))
}
#[cfg(windows)]
pub fn refresh(finished: bool, explicit: bool) {
    use hbb_common::{config::Config,password_security};
    let mut state = START.lock().unwrap();
    let mode = codes();
    let interval = period(&Config::get_option("yori-code-hours"));
    if explicit || state.as_ref().map_or(true, |(at, old)| {
        old != &mode || due(interval, at.elapsed(), finished)
    }) {
        password_security::update_temporary_password();
        *state = Some((Instant::now(),mode));
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test] fn upgrade_requires_explicit_custom_opt_in() {
        for v in ["", "Y", "click", "paired", "unknown"] {
            assert_eq!(Codes::parse(v), Codes::Temporary);
        }
        assert_eq!(Codes::parse("use-permanent-password"), Codes::Custom);
        assert_eq!(Codes::parse("use-both-passwords"), Codes::Either);
    }
    #[test]
    fn manual_approval_is_local_to_one_pending_request() {
        let mut first = ManualRequest::default();
        let mut other = ManualRequest::default();
        assert!(!first.accept(true));
        first.open();
        assert!(!other.accept(true));
        assert!(first.accept(true));
        assert!(!first.accept(true));
    }

    #[test]
    fn disabled_manual_approval_consumes_the_old_request() {
        let mut request = ManualRequest::default();
        request.open();
        assert!(!request.accept(false));
        assert!(!request.accept(true));
    }

    #[test]
    fn only_selected_code_types_are_accepted() {
        for (mode, temporary, custom) in [
            ("", true, false),
            ("use-temporary-password", true, false),
            ("use-permanent-password", false, true),
            ("use-both-passwords", true, true),
            ("paired", true, false),
        ] {
            let codes = Codes::parse(mode);
            assert_eq!(codes.temporary(), temporary);
            assert_eq!(codes.custom(), custom);
        }
    }

    #[test]
    fn recheck_host_policy_before_granting_access() {
        use PrimaryAuth::*;
        let mut policy = HostPolicy {
            incoming: true, manual: true, codes: Codes::Either, needs_totp: false,
        };
        assert!(!policy.permits(None, true));
        for method in [Click, TemporaryPassword, PermanentPassword] {
            assert!(policy.permits(method, false));
        }
        policy.needs_totp = true;
        for method in [Click, TemporaryPassword, PermanentPassword] {
            assert!(!policy.permits(method, false));
            assert!(policy.permits(method, true));
        }
        policy.manual = false;
        assert!(!policy.permits(Click, true));
        policy.codes = Codes::Custom;
        assert!(!policy.permits(TemporaryPassword, true));
        assert!(policy.permits(PermanentPassword, true));
        policy.codes = Codes::Temporary;
        assert!(!policy.permits(PermanentPassword, true));
        policy.incoming = false;
        for method in [Click, TemporaryPassword, PermanentPassword, SwitchSides] {
            assert!(!policy.permits(method, true));
        }
    }

    #[test] fn rotate_after_session_by_default() {
        for key in ["","0","never","48"] {
            assert!(due(period(key),Duration::ZERO,true));
            assert!(!due(period(key),Duration::MAX,false));
        }
    }
    #[test] fn timed_codes_have_a_fixed_expiry() {
        for hours in [1,12,24] {
            let interval = period(&hours.to_string());
            assert!(!due(interval,Duration::from_secs(hours*3600-1),true));
            assert!(due(interval,Duration::from_secs(hours*3600),false));
        }
    }
}
