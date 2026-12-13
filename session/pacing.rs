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

// Only reuse a trial relay when recent measurements show a clear advantage
// over the same session's direct link. Neither choice is saved to peer config.
#[derive(Default)]
pub(crate) struct RouteProbe {
    samples: [u32; 8],
    last: Option<Instant>,
    trial: bool,
    direct_reference: Option<(u32, Instant)>,
}

impl RouteProbe {
    pub(crate) fn sample(&mut self, direct: bool, ms: u32, now: Instant) {
        if direct == self.trial || !(1..=60_000).contains(&ms) {
            return;
        }
        if self.last.is_some_and(|last| now.saturating_duration_since(last) >= Duration::from_secs(6)) {
            self.samples.fill(0);
        }
        self.samples.rotate_left(1);
        self.samples[7] = ms;
        self.last = Some(now);
    }

    pub(crate) fn next_attempt(&mut self, reset: bool, now: Instant) -> bool {
        let recent = self.last.take().is_some_and(|t| now.saturating_duration_since(t) < Duration::from_secs(30));
        let samples = std::mem::take(&mut self.samples);
        let last_five = &samples[3..];
        let previous = self.direct_reference.take();
        self.trial = if self.trial {
            // One extra reconnect at most. Stale, sparse or deteriorating
            // relay feedback returns to ordinary connection negotiation.
            recent && !reset && previous.is_some_and(|(baseline, at)| {
                let better = |ms: u32| ms != 0 && ms + 60 <= baseline && ms * 5 <= baseline * 4;
                now.saturating_duration_since(at) < Duration::from_secs(120)
                    && last_five[0] != 0
                    && last_five.iter().filter(|&&ms| better(ms)).count() >= 4
                    && better(samples[6]) && better(samples[7])
            })
        } else {
            let sustained = samples[0] != 0
                && samples.iter().filter(|&&ms| ms >= 350).count() >= 6
                && samples[6] >= 350 && samples[7] >= 350;
            let slow = recent && (sustained || last_five.iter().all(|&ms| ms >= 450));
            if slow {
                let mut sorted = samples;
                sorted.sort_unstable();
                let valid = &sorted[sorted.iter().position(|&ms| ms != 0).unwrap_or(0)..];
                self.direct_reference = Some((valid[(valid.len() - 1) / 2], now));
            }
            reset || slow
        };
        self.trial
    }
}

// A stalled socket can leave many obsolete hover coordinates ahead of a click.
// Consume only already queued, unmodified moves. Never wait to form a batch,
// never reorder a boundary and never coalesce a drag, wheel or relative move.
#[derive(Default)]
pub(crate) struct PointerQueue {
    held: u32,
}

#[derive(Clone, Copy)]
pub(crate) enum PointerAction {
    Hover,
    Down(u32),
    Up(u32),
    Other,
}

impl PointerQueue {
    fn replaceable(&mut self, action: PointerAction) -> bool {
        match action {
            PointerAction::Hover => return self.held == 0,
            PointerAction::Down(buttons) => self.held |= buttons,
            PointerAction::Up(buttons) => self.held &= !buttons,
            PointerAction::Other => {}
        }
        false
    }

    pub(crate) fn ready<T>(
        &mut self,
        mut first: T,
        classify: impl Fn(&T) -> PointerAction,
        mut poll: impl FnMut() -> Option<T>,
    ) -> (T, Option<T>) {
        if self.replaceable(classify(&first)) {
            // Give inbound video and keepalive traffic a turn under continuous input.
            for _ in 1..32 {
                let Some(next) = poll() else { break };
                if !self.replaceable(classify(&next)) {
                    return (first, Some(next));
                }
                first = next;
            }
        }
        (first, None)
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
        for ms in [480, 80, 390, 420, 110, 630, 405, 380] { p.sample(true, ms, t); }
        assert!(p.next_attempt(false, t));
        assert!(!p.next_attempt(false, t));
        assert!(!p.next_attempt(false, t));
    }

    #[test]
    fn recovering_or_interrupted_reports_keep_the_direct_route() {
        let mut p = RouteProbe::default();
        let t = Instant::now();
        for ms in [380, 360, 370, 400, 360, 390, 110, 75] { p.sample(true, ms, t); }
        assert!(!p.next_attempt(false, t));
        for _ in 0..6 { p.sample(true, 380, t); }
        let later = t + Duration::from_secs(6);
        for ms in [370, 410, 0, 60_001] { p.sample(true, ms, later); }
        assert!(!p.next_attempt(false, later));
    }

    #[test]
    fn transient_and_stale_samples_do_not_change_routes() {
        let t = Instant::now();
        let mut p = RouteProbe::default();
        for ms in [600, 700, 30, 999, 900, 1100, 1300] { p.sample(true, ms, t); }
        assert!(!p.next_attempt(false, t));
        for _ in 0..5 { p.sample(true, 900, t); }
        assert!(!p.next_attempt(false, t + Duration::from_secs(31)));
    }

    #[test]
    fn relay_trial_is_bounded_and_reversible() {
        let t = Instant::now();
        let mut p = RouteProbe::default();
        for _ in 0..5 { p.sample(true, 500, t); }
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

    fn slow_direct(t: Instant) -> RouteProbe {
        let mut probe = RouteProbe::default();
        for ms in [480, 510, 900, 490, 500] {
            probe.sample(true, ms, t);
        }
        assert!(probe.next_attempt(false, t));
        probe
    }

    #[test]
    fn relay_must_earn_one_bounded_retry_with_recent_measurements() {
        let t = Instant::now();
        let mut p = slow_direct(t);
        for ms in [220, 650, 230, 180, 240] {
            p.sample(false, ms, t);
        }
        assert!(p.next_attempt(false, t));
        for _ in 0..8 { p.sample(false, 120, t); }
        assert!(!p.next_attempt(false, t));
    }

    #[test]
    fn weak_stale_and_mismatched_relay_evidence_return_to_normal_negotiation() {
        let t = Instant::now();
        for (values, elapsed, direct) in [
            (vec![240; 4], 1, false), (vec![410; 5], 1, false),
            (vec![150, 190, 180, 520, 110], 1, false),
            (vec![100; 6], 120, false), (vec![100; 6], 1, true),
        ] {
            let mut p = slow_direct(t);
            let at = t + Duration::from_secs(elapsed);
            for ms in values { p.sample(direct, ms, at); }
            assert!(!p.next_attempt(false, at));
        }
        let mut p = slow_direct(t);
        for _ in 0..5 { p.sample(false, 160, t); }
        assert!(!p.next_attempt(false, t + Duration::from_secs(30)));
    }

    #[test]
    fn hover_bursts_preserve_clicks_drag_paths_and_keyboard_order() {
        use PointerAction::*;
        let mut queue = PointerQueue::default();
        let events = [Hover, Hover, Hover, Down(1), Hover, Hover, Down(2), Up(1),
                      Hover, Hover, Up(2), Hover, Hover, Other, Hover, Other];
        let mut pending = events.iter().copied().enumerate();
        let mut delivered = Vec::new();
        while let Some(first) = pending.next() {
            let (event, boundary) = queue.ready(first, |e| e.1, || pending.next());
            delivered.push(event.0);
            if let Some(e) = boundary { delivered.push(e.0); }
        }
        assert_eq!(delivered, [2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15]);
    }

    #[test]
    fn isolated_moves_are_immediate_and_continuous_input_yields() {
        let mut queue = PointerQueue::default();
        let hover = |_: &usize| PointerAction::Hover;
        assert_eq!(queue.ready(42, hover, || None), (42, None));
        let mut continuous = 1..;
        assert_eq!(queue.ready(0, hover, || continuous.next()), (31, None));
        assert_eq!(continuous.next(), Some(32));
    }
}
