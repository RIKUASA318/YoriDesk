use std::time::{Duration, Instant};

/// Decode every frame in dependency order. When several later frames are already
/// available, spend less time copying superseded pictures into the UI.
#[derive(Default)]
pub(crate) struct Presenter {
    last: Option<Instant>,
}

impl Presenter {
    pub(crate) fn should_present(&mut self, waiting: usize, now: Instant) -> bool {
        // A shallow burst should not force a high-refresh screen down to
        // 30 FPS. Coalesce expensive copies more aggressively as it grows.
        let interval = match waiting {
            1 => 8,
            2 => 16,
            _ => 33,
        };
        if waiting > 0
            && self.last.is_some_and(|last| now.duration_since(last) < Duration::from_millis(interval))
        {
            return false;
        }
        self.last = Some(now);
        true
    }
}

/// Queue depth in time at the last requested frame rate. Ignore single frames
/// and brief bursts. Only severe pressure changes the rate on the first sample.
pub(crate) fn backlog_limit(
    waiting: usize,
    requested: usize,
    sustainable: usize,
    previous_pressure: &mut bool,
) -> Option<usize> {
    let rate = requested.min(sustainable).max(1);
    let queued_ms = waiting.saturating_mul(1000) / rate;
    // At 120 FPS the old 100 ms threshold allowed twelve stale pictures.
    // Keep the time guard at low rates, but react to four persistent frames.
    let pressure = waiting >= 3 && (queued_ms >= 100 || waiting >= 4);
    let sustained = *previous_pressure && pressure;
    *previous_pressure = pressure;
    if !pressure || (!sustained && queued_ms < 300) {
        return None;
    }
    // A growing queue warrants a stronger brake after a second observation.
    let reduced = if queued_ms >= 300 || (sustained && queued_ms >= 250) {
        rate / 2
    } else if queued_ms < 100 {
        rate * 7 / 8
    } else {
        rate * 3 / 4
    };
    Some(reduced.max(5).min(rate))
}

/// A persistently delayed path needs a larger bitrate cut. Compare both latest
/// observations to the same viewer's baseline, so a long-distance route with
/// stable RTT or a single delayed packet cannot trigger this step.
pub(crate) fn severe_congestion(older: u32, newer: u32, baseline: u32) -> bool {
    older.min(newer).saturating_sub(baseline) >= 600
}

/// Use the fast startup ramp only when feedback can arrive promptly. The
/// ordinary controller still recovers on stable long-distance connections.
pub(crate) fn can_probe_capacity(delay: u32, excess: u32) -> bool {
    delay < 1000 && excess < 50
}

/// Respond at the one-second probe tick when the preceding reply already
/// showed queuing. A two-second excess on an outstanding probe is fresh
/// evidence that the first cut has not drained the queue.
pub(crate) fn overdue_bitrate_factor(
    elapsed: u128,
    baseline: u32,
    last_reply: Option<u32>,
    already_cut: bool,
) -> Option<f32> {
    let excess = elapsed.saturating_sub(u128::from(baseline));
    if excess >= 2000 {
        return Some(0.25);
    }
    let growing_queue = last_reply.is_some_and(|ms| ms.saturating_sub(baseline) >= 150);
    let budget = if growing_queue { 500 } else { 900 };
    (!already_cut && excess >= budget).then_some(0.45)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn long_rtt_or_queue_growth_ends_the_fast_startup_ramp() {
        assert!(can_probe_capacity(90, 10));
        assert!(!can_probe_capacity(1385, 0));
        assert!(!can_probe_capacity(160, 60));
    }

    #[test]
    fn one_second_tick_reacts_to_preceding_queue_growth() {
        assert_eq!(overdue_bitrate_factor(1000, 200, Some(420), false), Some(0.45));
        assert_eq!(overdue_bitrate_factor(1000, 200, Some(215), false), None);
        assert_eq!(overdue_bitrate_factor(1000, 800, Some(1000), false), None);
        assert_eq!(overdue_bitrate_factor(1000, 1385, Some(1385), false), None);
        assert_eq!(overdue_bitrate_factor(1900, 100, Some(500), true), None);
        assert_eq!(overdue_bitrate_factor(3000, 200, Some(500), true), Some(0.25));
    }

    #[test]
    fn severe_congestion_needs_two_excess_delay_observations() {
        assert!(!severe_congestion(800, 815, 800));
        assert!(!severe_congestion(40, 900, 40));
        assert!(!severe_congestion(900, 45, 40));
        assert!(severe_congestion(780, 800, 90));
    }

    #[test]
    fn quiet_desktop_and_first_and_last_frame_present_immediately() {
        let mut p = Presenter::default();
        let now = Instant::now();
        assert!(p.should_present(12, now));
        assert!(!p.should_present(4, now + Duration::from_millis(1)));
        assert!(p.should_present(0, now + Duration::from_millis(2)));
        assert!(p.should_present(0, now + Duration::from_millis(3)));
    }

    #[test]
    fn sustained_backlog_still_updates_the_screen() {
        let mut p = Presenter::default();
        let start = Instant::now();
        let painted: Vec<_> = (0..=150)
            .filter(|ms| p.should_present(8, start + Duration::from_millis(*ms)))
            .collect();
        assert_eq!(painted, [0, 33, 66, 99, 132]);
    }

    #[test]
    fn normal_cadence_and_short_bursts_keep_the_requested_rate() {
        let mut pressure = false;
        for waiting in [0, 1, 5, 1, 6, 0] {
            assert_eq!(backlog_limit(waiting, 30, 60, &mut pressure), None);
        }
    }

    #[test]
    fn early_brake_and_burst_coalescing() {
        let mut pressure = false;
        assert_eq!(backlog_limit(4, 30, 60, &mut pressure), None);
        assert_eq!(backlog_limit(4, 30, 60, &mut pressure), Some(22));
        assert_eq!(backlog_limit(0, 30, 60, &mut pressure), None);
        assert_eq!(backlog_limit(9, 30, 60, &mut pressure), Some(15));
        let mut p = Presenter::default();
        let t = Instant::now();
        assert!(p.should_present(1, t));
        assert!(!p.should_present(1, t + Duration::from_millis(3)));
        assert!(p.should_present(1, t + Duration::from_millis(16)));
        assert!(p.should_present(0, t + Duration::from_millis(17)));
    }

    #[test]
    fn high_refresh_reacts_to_sustained_shallow_queues_only() {
        for rate in [60, 90, 120] {
            let mut pressure = false;
            for waiting in [4, 0, 4, 1, 4] {
                assert_eq!(backlog_limit(waiting, rate, 144, &mut pressure), None);
            }
            assert_eq!(backlog_limit(4, rate, 144, &mut pressure), Some(rate * 7 / 8));
            assert_eq!(backlog_limit(0, rate, 144, &mut pressure), None);
        }
        let now = Instant::now();
        let mut p = Presenter::default();
        assert!(p.should_present(2, now));
        assert!(!p.should_present(2, now + Duration::from_millis(8)));
        assert!(p.should_present(2, now + Duration::from_millis(16)));
        assert!(p.should_present(0, now + Duration::from_millis(17)));
    }

    #[test]
    fn sustained_quarter_second_backlog_brakes_early() {
        let mut pressure = false;
        assert_eq!(backlog_limit(8, 30, 60, &mut pressure), None);
        assert_eq!(backlog_limit(8, 30, 60, &mut pressure), Some(15));
        assert_eq!(backlog_limit(0, 30, 60, &mut pressure), None);
        assert_eq!(backlog_limit(8, 30, 60, &mut pressure), None);
    }

    #[test]
    fn persistent_or_severe_backlog_reduces_rate_without_exceeding_peer_capacity() {
        let mut pressure = false;
        assert_eq!(backlog_limit(5, 30, 60, &mut pressure), None);
        assert_eq!(backlog_limit(5, 30, 60, &mut pressure), Some(22));
        assert_eq!(backlog_limit(0, 22, 60, &mut pressure), None);
        assert_eq!(backlog_limit(24, 60, 60, &mut pressure), Some(30));
        assert_eq!(backlog_limit(10, 5, 2, &mut pressure), Some(2));
    }
}

// Measure only a live desktop stream. Consecutive samples keep a short spike
// from sending a healthy direct link through the relay on the next reconnect.
#[derive(Default)]
pub(crate) struct RouteProbe {
    slow: u8,
    // A bit for each of the last eight valid direct RTT reports.
    elevated: u8,
    reports: u8,
    last: Option<Instant>,
    pub(crate) trial: bool,
}

impl RouteProbe {
    pub(crate) fn sample(&mut self, ms: u32, now: Instant) {
        if ms == 0 || ms > 60_000 { return; }
        if self.last.is_some_and(|last| now.saturating_duration_since(last) >= Duration::from_secs(6)) {
            self.clear_samples();
        }
        self.elevated = (self.elevated << 1) | u8::from(ms >= 350);
        self.reports = self.reports.saturating_add(1);
        self.last = Some(now);
        self.slow = if ms >= 450 { self.slow.saturating_add(1) } else { 0 };
    }

    pub(crate) fn next_attempt(&mut self, reset: bool, now: Instant) -> bool {
        let recent = self.last.is_some_and(|last| now.saturating_duration_since(last) < Duration::from_secs(30));
        // Permit a single trial on reconnect even if short dips kept breaking
        // the consecutive streak. Both latest reports must still be slow.
        let sustained = self.reports >= 8
            && self.elevated.count_ones() >= 6
            && self.elevated & 3 == 3;
        self.trial = !self.trial && (reset || (recent && (self.slow >= 5 || sustained)));
        self.clear_samples();
        self.trial
    }

    fn clear_samples(&mut self) {
        self.slow = 0;
        self.elevated = 0;
        self.reports = 0;
        self.last = None;
    }
}

// Restore gradually after a deep reduction. Don't jump from, for example,
// 5 FPS straight back to 60 on a pair of good replies.
pub(crate) fn recovery_step(current: u32, target: u32) -> u32 {
    // Avoid a long tail at single-digit rates after a route change. Keep
    // smaller probes when the final target would put more load on the link.
    let minimum = if target <= 30 { 5 } else { 3 };
    current.saturating_add((current / 3).max(minimum)).min(target)
}

#[cfg(test)]
mod route_tests {
    use super::*;
    #[test]
    fn intermittent_congestion_gets_only_one_relay_trial() {
        let mut p = RouteProbe::default();
        let t = Instant::now();
        for ms in [480, 80, 390, 420, 110, 630, 405, 380] { p.sample(ms, t); }
        assert!(p.next_attempt(false, t));
        assert!(!p.next_attempt(false, t));
        assert!(!p.next_attempt(false, t));
    }

    #[test]
    fn recovering_or_interrupted_reports_keep_the_direct_route() {
        let mut p = RouteProbe::default();
        let t = Instant::now();
        for ms in [380, 360, 370, 400, 360, 390, 110, 75] { p.sample(ms, t); }
        assert!(!p.next_attempt(false, t));
        for _ in 0..6 { p.sample(380, t); }
        let later = t + Duration::from_secs(6);
        for ms in [370, 410, 0, 60_001] { p.sample(ms, later); }
        assert!(!p.next_attempt(false, later));
    }

    #[test]
    fn transient_and_stale_samples_do_not_change_routes() {
        let t = Instant::now();
        let mut p = RouteProbe::default();
        for ms in [600, 700, 30, 999, 900, 1100, 1300] { p.sample(ms, t); }
        assert!(!p.next_attempt(false, t));
        for _ in 0..5 { p.sample(900, t); }
        assert!(!p.next_attempt(false, t + Duration::from_secs(31)));
    }

    #[test]
    fn relay_trial_is_bounded_and_reversible() {
        let t = Instant::now();
        let mut p = RouteProbe::default();
        for _ in 0..5 { p.sample(500, t); }
        assert!(p.next_attempt(false, t));
        assert!(!p.next_attempt(false, t));
        assert!(p.next_attempt(true, t));
        assert!(!p.next_attempt(true, t));
    }

    #[test]
    fn restoration_reaches_the_cap_in_steps() {
        let mut fps = 5;
        for _ in 0..12 {
            let next = recovery_step(fps, 60);
            assert!(next >= fps && next <= 60 && next - fps <= (fps / 3).max(3));
            fps = next;
        }
        assert_eq!(fps, 60);
    }
}
