import { useEffect, useRef, useState } from 'react';
import { ActionGallery } from './components/ActionGallery';
import { CursorBuddy, useDesktopSync } from './components/CursorBuddy';
import { CursorSwitch } from './components/CursorSwitch';
import { Icon } from './components/Icon';
import { MiniWidget } from './components/MiniWidget';
import { PixelCat } from './components/PixelCat';
import { ReminderCard } from './components/ReminderCard';
import { SettingsPanel } from './components/SettingsPanel';
import { TimerDisplay } from './components/TimerDisplay';
import { miniCursorSize } from './domain/presets';
import { addCompletedFocus, ensureTodayStats, formatFocusTotal } from './domain/stats';
import { createInitialTimer, pauseTimer, resetTimer, resumeTimer, startBreak, startFocus, tickTimer } from './domain/timer';
import type { DailyStats, TimerMode, TimerState, UserSettings } from './domain/types';
import { restoreTimer } from './domain/restore';
import { desktopCursor, setCursorBuddy } from './services/cursor';
import { loadAppStorage, saveAppStorage } from './services/storage';
import { playGentleChime } from './services/sound';
import { applyWindowMode } from './services/windowControl';
import { ActiveCompanion } from './companions/active';
import { CompanionButton, Companions } from './companions/Companions';
import { useCompanions } from './companions/useCompanions';
import { Meadow } from './companions/Art';
import { SUKI } from './companions/types';

const petMessages = ['喵，我在陪你。', '再坚持一下下。', '别忘了喝水。', '我会安静一点。'];

function day(now: number): string {
  const date = new Date(now);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${String(date.getDate()).padStart(2, '0')}`;
}

interface Session { timer: TimerState; stats: DailyStats }

// Timer and reward change atomically. Replaying a React updater has no side effects.
function advance(session: Session, now: number, restore = false): Session {
  const { timer, stats } = session;
  const next = (restore ? restoreTimer : tickTimer)(timer, now);
  const today = day(now);
  let daily = ensureTodayStats(stats, today);
  if (timer.mode === 'focus' && next.mode === 'focusComplete' && timer.startedAt !== null
      && day(timer.startedAt + timer.remainingSeconds * 1000) === today) {
    daily = addCompletedFocus(daily, timer.durationSeconds);
  }
  return next === timer && daily === stats ? session : { timer: next, stats: daily };
}

function initialState() {
  const now = Date.now();
  const data = loadAppStorage(day(now));
  const { settings } = data;
  const session = settings.restoreSession
    ? advance(data, now, true)
    : { timer: createInitialTimer(settings.focusMinutes, settings.breakMinutes), stats: data.stats };
  return { ...data, ...session };
}

export default function App() {
  const [initial] = useState(initialState);
  const [settings, setSettings] = useState(initial.settings);
  const [{ timer, stats }, setSession] = useState<Session>({ timer: initial.timer, stats: initial.stats });
  const [ui, setUi] = useState(() => initial.settings.defaultMiniMode ? { ...initial.ui, windowMode: 'mini' as const } : initial.ui);
  const [page, setPage] = useState<'timer' | 'settings' | 'gallery' | 'companions'>('timer');
  const library=useCompanions();
  const pet=library.active?.pet ?? SUKI;
  const [switched,setSwitched]=useState(false);
  const [catMessage, setCatMessage] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<TimerMode | null>(null);
  const [cursorError, setCursorError] = useState(false);
  const petTimeout = useRef<number | undefined>(undefined);
  const previous = useRef(timer.mode);
  const focusing = timer.mode === 'focus';
  const tucked = settings.cursorEnabled && settings.hideCursorOnFocus && focusing;
  const following = settings.cursorEnabled && !tucked;
  // Focus changes only the visible follower, never the saved size or timer window.
  const cursorSize = following && focusing ? miniCursorSize : settings.cursorSize;
  const mini = ui.windowMode === 'mini';
  const follower=useDesktopSync(desktopCursor && following && library.ready, timer.mode, library.active?.pet.id);

  useEffect(()=>{
    if (!switched) return;
    const ticket=window.setTimeout(()=>setSwitched(false),1700);
    return ()=>window.clearTimeout(ticket);
  },[switched,pet.id]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      setSession(current => advance(current, now));
    }, timer.status === 'running' ? 250 : 1000);
    return () => window.clearInterval(id);
  }, [timer.status]);

  useEffect(() => {
    if (previous.current === timer.mode) return;
    previous.current = timer.mode;
    setDismissed(null);
    if (timer.status === 'completed') {
      playGentleChime(settings.soundEnabled);
      setPage(current=>current==='companions' ? current : 'timer');
      setCatMessage(null);
    }
  }, [timer.mode, timer.status, settings.soundEnabled]);

  useEffect(() => {
    saveAppStorage({ settings, timer, stats, ui });
  }, [settings, timer, stats, ui]);

  useEffect(() => {
    void applyWindowMode(ui.windowMode, settings.alwaysOnTop);
  }, [ui.windowMode, settings.alwaysOnTop]);

  useEffect(() => {
    if (!desktopCursor) return;
    let current = true;
    void setCursorBuddy(following, cursorSize).catch(() => {
      if (!current) return;
      setCursorError(true);
      setSettings(old => ({ ...old, cursorEnabled: false }));
    });
    return () => { current = false; };
  }, [following, cursorSize]);

  useEffect(() => {
    document.documentElement.classList.add(mini ? 'is-mini-mode' : 'is-full-mode');
    return () => document.documentElement.classList.remove('is-mini-mode', 'is-full-mode');
  }, [mini]);

  useEffect(() => () => window.clearTimeout(petTimeout.current), []);
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing && page!=='companions' && !document.querySelector('dialog[open]') && !library.busy) {
        if (mini) setUi(old => ({ ...old, windowMode: 'full' }));
        else setPage('timer');
      }
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [mini, library.busy, page]);

  function petCat() {
    window.clearTimeout(petTimeout.current);
    const message=petMessages[Math.floor(Math.random() * petMessages.length)];
    setCatMessage(pet.species==='dog' ? message.replace('喵','汪') : message);
    petTimeout.current = window.setTimeout(() => setCatMessage(null), 1800);
  }

  function setTimer(next: TimerState) {
    setSession(current => ({ ...current, timer: next }));
  }

  function updateSettings(next: UserSettings) {
    setSettings(next);
    if (timer.status === 'idle') setTimer(createInitialTimer(next.focusMinutes, next.breakMinutes));
  }

  function primaryActionLabel() {
    if (timer.status === 'running') return timer.mode === 'break' ? '暂停休息' : '暂停';
    if (timer.status === 'paused') return '继续';
    if (timer.mode === 'focusComplete') return '开始休息';
    if (timer.mode === 'breakComplete') return '开始下一轮';
    return '开始专注';
  }

  function runPrimaryAction() {
    const now = Date.now();
    if (timer.status === 'running') {
      setSession(current => {
        const next = advance(current, now);
        return { ...next, timer: pauseTimer(next.timer, now) };
      });
    } else if (timer.status === 'paused') {
      setTimer(resumeTimer(timer, now));
    } else if (timer.mode === 'focusComplete') {
      setTimer(startBreak(timer, now));
    } else {
      setTimer(startFocus(timer, settings.focusMinutes, settings.breakMinutes, now));
    }
  }

  const cursor = {
    enabled: settings.cursorEnabled,
    tucked,
    onToggle: () => {
      setCursorError(false);
      setSettings(old => ({ ...old, cursorEnabled: !old.cursorEnabled }));
    },
  };

  return (
    <ActiveCompanion.Provider value={library.active}>
      {following && !desktopCursor && <CursorBuddy mode={timer.mode} size={cursorSize} />}
      {mini ? (
        <MiniWidget mode={timer.mode} remainingSeconds={timer.remainingSeconds}
          message={catMessage} onPet={petCat} cursor={cursor} onExpand={() => setUi({ ...ui, windowMode: 'full' })} />
      ) : (
        <main className="app-shell">
          <section className="buddy-card" data-mode={timer.mode}>
            {page==='companions' ?
              <Companions library={library} exit={()=>setPage('timer')}
                reminder={timer.status==='completed' && dismissed!==timer.mode ?
                  (timer.mode==='focusComplete'?'专注完成':'休息完成') : undefined}
                activated={()=>{
                setPage('timer');setCatMessage(null);setSwitched(true);
              }}/> : <>
            <header className="app-header">
              {page === 'timer' ? (
                <>
                  <h1><Icon name="tomato" size={27} />TomatoBuddy</h1>
                  <button type="button" className="gallery-link" onClick={() => setPage('gallery')}><Icon name="paw" size={16} />动作</button>
                  <button type="button" className="icon-button" aria-label="设置" title="设置" onClick={() => setPage('settings')}><Icon name="gear" size={21} /></button>
                </>
              ) : (
                <>
                  <button type="button" className="icon-button" aria-label="返回" onClick={() => setPage('timer')}><Icon name="back" size={22} /></button>
                  <h1>{page === 'gallery' ? pet.name+'的动作' : '设置'}</h1>
                  <span className="header-clock">{timer.status === 'running' ? '计时中' : 'TomatoBuddy'}</span>
                </>
              )}
            </header>
            {page === 'gallery' ? <ActionGallery /> : page === 'settings' ? (
              <SettingsPanel settings={settings} onChange={updateSettings} />
            ) : (
              <>
                <div className="cat-stage">
                  <Meadow/>
                  <CompanionButton open={()=>{setPage('companions');setSwitched(false);}}/>
                  {switched && <span className="pet-switched" role="status">已切换</span>}
                  <PixelCat mode={timer.mode} message={catMessage} onPet={petCat} />
                </div>
                <TimerDisplay mode={timer.mode} remainingSeconds={timer.remainingSeconds} durationSeconds={timer.durationSeconds} />
                <section className="stats-row" aria-label="今日统计">
                  <span><Icon name="fish" size={21} />今日小鱼干：{stats.fishCount} 条</span>
                  <span><Icon name="clock" />今日专注：{formatFocusTotal(stats.focusSeconds)}</span>
                </section>
                {timer.status === 'completed' && dismissed !== timer.mode ? (
                  <ReminderCard mode={timer.mode} onDismiss={() => setDismissed(timer.mode)} onPrimary={runPrimaryAction} />
                ) : (
                  <div className="control-row">
                    <button type="button" className="primary" onClick={runPrimaryAction}>
                      <Icon name={timer.status === 'running' ? 'pause' : 'play'} />{primaryActionLabel()}
                    </button>
                    <button type="button" className="secondary" aria-label="重置" title="重置"
                      onClick={() => setTimer(resetTimer(timer, settings.focusMinutes, settings.breakMinutes))}>
                      <Icon name="reset" size={21} />
                    </button>
                  </div>
                )}
                <footer className="footer">
                  <CursorSwitch {...cursor} />
                  <button type="button" className="mini-toggle" aria-label="切换迷你挂件"
                    onClick={() => setUi({ ...ui, windowMode: 'mini' })}><Icon name="mini" />迷你挂件</button>
                </footer>
                {cursorError && <p className="error" role="alert">跟随窗口未能切换，请重试。</p>}
                {follower?.failed && <p className="error" role="alert">跟随伙伴读取失败，已暂时收起。<button className="pet-link" onClick={follower.retry}>重新读取</button></p>}
              </>
            )}
            </>}
          </section>
        </main>
      )}
    </ActiveCompanion.Provider>
  );
}
