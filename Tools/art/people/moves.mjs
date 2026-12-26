// Which recording becomes which movement of the game. whole: it repeats as it was recorded; loop: how many seconds the repeated stretch may last; pace: it covers ground, so its speed is measured.
const go = from => ({ from, whole: true, pace: true, fps: 30 }), still = (from, most = 9) => ({ from, fps: 12, loop: [Math.min(4, most / 2), most] }), calm = from => ({ from, fps: 12, whole: true });
export const MOVES = {
  walk: go('m_walk_neutral'), walkF: go('f_walk_neutral'), stroll: go('m_walk_stroll_01'), strollF: go('f_walk_stroll_01'), jog: go('m_run_neutral'), jogF: go('f_run_neutral'), sprint: go('m_run_fast_01'), sprintF: go('f_run_fast_01'),
  idle: calm('m_idle_breathe_01'), idleF: calm('f_idle_breathe_01'), idle2: calm('m_idle_look_around_01'), idle2F: calm('f_idle_look_around_01'), talk: still('m_gestic_talk_neutral_01', 12), talkF: still('f_gestic_talk_neutral_01', 12), listen: still('m_gestic_listen_neutral_01'), listenF: still('f_gestic_listen_neutral_01'),
  phone: still('m_cell_phone_talk_01', 14), wave: { from: 'm_wave_01', fps: 20 }, waveF: { from: 'f_wave_01', fps: 20 }, dance: { from: 'm_dancing_neutral', fps: 20, loop: [4, 12], wide: true }, danceF: { from: 'f_dancing_neutral', fps: 20, loop: [4, 20], wide: true },
  sit: still('m_sit_chair_idle_neutral_01'), sitF: still('f_sit_chair_idle_neutral_01'), clap: { from: 'm_claphands_01', fps: 24, loop: [1, 4] }
};
