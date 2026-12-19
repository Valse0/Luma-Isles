import * as THREE from 'three';
import { batteryParams, type Board, type PieceType, type PlaceableType } from '../core';
import { LEVELS } from '../data/levels';
import { Sfx } from '../audio/sfx';
import { computeFlow } from '../game/flow';
import { Progress } from '../game/progress';
import { Session, type NightRun, type TapOutcome } from '../game/session';
import { LANGS, getLang, levelHint, levelName, setLang, t, type Lang, type StrKey } from '../i18n';
import { Ambient } from '../render/ambient';
import { BoardView } from '../render/board-view';
import { Y_TOP } from '../render/const';
import { IslandView } from '../render/island';
import { PALETTES } from '../render/palette';
import { Stage, type Insets, type QualityMode } from '../render/stage';
import { easeOutBack } from '../render/util';
import { el, profileText } from './dom';
import { ICON, PIECE_ICON } from './icons';

type Phase = 'menu' | 'day' | 'night' | 'result';

const TICK_SECONDS = 1.25;
const NIGHT_LEAD = 0.9;
const END_HOLD = 1.2;

interface Label {
  chip: HTMLElement;
  type: PieceType;
  cell: number;
  anchor: THREE.Vector3;
}

export class App {
  private readonly stage: Stage;
  private readonly sfx = new Sfx();
  private island: IslandView | null = null;
  private view: BoardView | null = null;
  private ambient: Ambient | null = null;
  private session: Session | null = null;
  private levelIdx = 0;
  private phase: Phase = 'menu';
  private insets: Insets = { top: 80, bottom: 220 };

  // night run
  private run: NightRun | null = null;
  private nightClock = 0;
  private nightSpeed = 1;
  private shownTick = -1;
  private endTick = 0;
  private resultShown = false;
  private timers: number[] = [];

  private intro = 1;
  private last = performance.now();
  private hoverCell: { x: number; y: number } | null = null;
  private labels = new Map<number, Label>();
  private down: { x: number; y: number; t: number; id: number } | null = null;
  private readonly ray = new THREE.Raycaster();
  private readonly plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -Y_TOP);

  // dom
  private readonly dom = {
    labels: el('div'),
    top: el('header', 'top'),
    back: el('button', 'round'),
    titleSmall: el('small'),
    titleName: el('b'),
    sound: el('button', 'round'),
    hint: el('div', 'hint'),
    dock: el('section', 'dock'),
    forecast: el('div', 'card forecast'),
    forecastHead: el('div', 'head'),
    forecastLabel: el('span'),
    legend: el('span', 'legend'),
    bars: el('div', 'bars'),
    hotbar: el('div', 'card hotbar'),
    actions: el('div', 'actions'),
    rotate: el('button', 'tool'),
    erase: el('button', 'tool'),
    reset: el('button', 'tool'),
    start: el('button', 'primary'),
    nightbar: el('section', 'nightbar'),
    pips: el('div', 'card pips'),
    skip: el('button', 'secondary'),
    menu: el('section', 'menu'),
    logo: el('div', 'logo'),
    panel: el('div', 'card panel'),
    play: el('button', 'primary'),
    gridTitle: el('h2'),
    grid: el('div', 'grid'),
    lang: el('button', 'round lang'),
    menuSound: el('button', 'round'),
    result: el('div', 'scrim hidden'),
  };

  private hintTimer = 0;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly ui: HTMLElement,
    private readonly progress: Progress,
    params: URLSearchParams,
  ) {
    this.stage = new Stage(canvas, (params.get('quality') as QualityMode | null) ?? 'auto');
    this.sfx.enabled = progress.sound;
    setLang(progress.lang);
    this.buildDom();
    this.applyTexts();
    this.bindEvents();

    const start = Number(params.get('level'));
    const idx = LEVELS.findIndex((l) => l.id === start);
    if (idx >= 0) {
      this.loadLevel(idx);
      this.setPhase('day');
    } else {
      this.loadLevel(Math.max(0, progress.nextLevel(LEVELS.length) - 1), true);
      this.setPhase('menu');
    }
    requestAnimationFrame(this.frame);
    (window as unknown as { __luma: unknown }).__luma = {
      state: () => ({
        phase: this.phase,
        level: LEVELS[this.levelIdx].id,
        pieces: this.session?.board.playerPieceCount() ?? 0,
        stars: this.run?.stars ?? null,
        success: this.run?.result.success ?? null,
        selected: this.session?.selected ?? null,
        lang: getLang(),
      }),
      cellToScreen: (x: number, y: number) => this.cellToScreen(x, y),
      session: () => this.session,
    };
    window.setTimeout(() => ((window as unknown as { __lumaReady: boolean }).__lumaReady = true), 300);
  }

  // ------------------------------------------------------------------ dom

  private buildDom(): void {
    const d = this.dom;
    d.labels.id = 'labels';
    d.back.innerHTML = ICON.back;
    const title = el('div', 'title');
    title.append(d.titleSmall, d.titleName);
    d.top.append(d.back, title, d.sound);

    d.forecastHead.append(d.forecastLabel, d.legend);
    d.forecast.append(d.forecastHead, d.bars);
    d.rotate.innerHTML = ICON.rotate;
    d.erase.innerHTML = ICON.erase;
    d.reset.innerHTML = ICON.reset;
    d.actions.append(d.rotate, d.erase, d.reset, d.start);
    d.dock.append(d.forecast, d.hotbar, d.actions);

    d.nightbar.append(d.pips, d.skip);

    d.logo.innerHTML = '<h1>Luma Isles</h1><p></p>';
    const tools = el('div', 'tools');
    tools.append(d.lang, d.menuSound);
    d.panel.append(d.play, d.gridTitle, d.grid);
    d.menu.append(tools, d.logo, d.panel);
    d.menuSound.classList.add('round');

    this.ui.append(d.labels, d.top, d.hint, d.menu, d.dock, d.nightbar, d.result);
  }

  private applyTexts(): void {
    const d = this.dom;
    const lv = LEVELS[this.levelIdx];
    d.titleSmall.textContent = t('level.label', { n: lv.id });
    d.titleName.textContent = levelName(lv.id);
    d.forecastLabel.textContent = t('day.forecast');
    d.legend.innerHTML = `<span><i style="background:var(--teal)"></i>${t('day.make')}</span><span><i style="background:var(--coral)"></i>${t('day.need')}</span>`;
    d.start.innerHTML = `${ICON.moon}<span>${t('day.start')}</span>`;
    d.rotate.title = t('day.rotate');
    d.erase.title = t('day.erase');
    d.reset.title = t('day.reset');
    d.skip.textContent = t('night.skip');
    (d.logo.querySelector('p') as HTMLElement).textContent = t('app.tagline');
    d.gridTitle.textContent = t('menu.levels');
    d.lang.textContent = getLang().toUpperCase();
    this.renderSound();
    this.renderMenu();
    this.renderForecast(-1);
    this.renderHotbar();
    this.setHint(levelHint(lv.id));
    this.refreshLabels();
  }

  private renderSound(): void {
    const icon = this.progress.sound ? ICON.sound : ICON.mute;
    this.dom.sound.innerHTML = icon;
    this.dom.menuSound.innerHTML = icon;
  }

  private setHint(text: string, flash = false): void {
    this.dom.hint.textContent = text;
    this.dom.hint.classList.toggle('hidden', !text || this.phase !== 'day');
    window.clearTimeout(this.hintTimer);
    if (flash) this.hintTimer = window.setTimeout(() => this.setHint(levelHint(LEVELS[this.levelIdx].id)), 3200);
  }

  private renderMenu(): void {
    const d = this.dom;
    const next = this.progress.nextLevel(LEVELS.length);
    d.play.innerHTML = `<span>${this.progress.totalStars() > 0 ? t('menu.continue') : t('menu.play')}</span>`;
    d.grid.replaceChildren(
      ...LEVELS.map((lv) => {
        const b = el('button', 'lv' + (lv.id === next ? ' cur' : ''));
        const open = this.progress.isUnlocked(lv.id);
        b.disabled = !open;
        const stars = this.progress.stars(lv.id);
        b.innerHTML = open
          ? `<span>${lv.id}</span><span class="st">${[1, 2, 3].map((i) => `<span class="s ${i <= stars ? 'on' : ''}">${ICON.star}</span>`).join('')}</span>`
          : `<span class="lk">${ICON.lock}</span>`;
        b.querySelectorAll('.s').forEach((s) => {
          const svg = s.firstElementChild;
          if (svg && s.classList.contains('on')) svg.classList.add('on');
          (s as HTMLElement).style.cssText = 'width:12px;height:12px;display:block';
        });
        b.addEventListener('click', () => {
          this.sfx.unlock();
          this.sfx.select();
          this.startLevel(LEVELS.indexOf(lv));
        });
        return b;
      }),
    );
  }

  /** Hotbar: one button per piece type the level provides. */
  private renderHotbar(): void {
    const s = this.session;
    if (!s) return;
    this.dom.hotbar.replaceChildren(
      ...s.slots().map((slot) => {
        const b = el('button', 'slot' + (s.selected === slot.type && s.tool === 'place' ? ' sel' : ''));
        b.disabled = slot.remaining <= 0;
        b.dataset.type = slot.type;
        const ico = el('div', 'ico', PIECE_ICON[slot.type]);
        if (s.selected === slot.type) ico.style.transform = `rotate(${s.rot * 90}deg)`;
        const cnt = el('span', 'cnt', String(slot.remaining));
        b.append(ico, cnt);
        b.title = t(`piece.${slot.type}` as StrKey);
        b.addEventListener('click', () => this.onSlot(slot.type));
        return b;
      }),
    );
    this.dom.erase.classList.toggle('on', s.tool === 'erase');
  }

  private renderForecast(tick: number): void {
    const s = this.session;
    if (!s) return;
    const f = s.forecast();
    const max = Math.max(1, ...f.generation, ...f.demand);
    this.dom.bars.replaceChildren(
      ...f.generation.map((g, i) => {
        const col = el('div', 'col' + (i === tick ? ' now' : ''));
        const pair = el('div', 'pair');
        const gb = el('div', 'bar g');
        gb.style.height = `${Math.round((g / max) * 100)}%`;
        const db = el('div', 'bar d');
        db.style.height = `${Math.round((f.demand[i] / max) * 100)}%`;
        pair.append(gb, db);
        col.append(pair, el('em', '', String(i + 1)));
        return col;
      }),
    );
  }

  // ------------------------------------------------------------------ events

  private bindEvents(): void {
    const d = this.dom;
    const unlock = (): void => this.sfx.unlock();
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);

    d.back.addEventListener('click', () => {
      if (this.phase === 'night') this.cancelNight();
      else this.goMenu();
    });
    const toggleSound = (): void => {
      this.progress.sound = !this.progress.sound;
      this.sfx.enabled = this.progress.sound;
      this.sfx.unlock();
      this.sfx.select();
      this.renderSound();
    };
    d.sound.addEventListener('click', toggleSound);
    d.menuSound.addEventListener('click', toggleSound);
    d.lang.addEventListener('click', () => {
      const i = LANGS.indexOf(getLang());
      const next: Lang = LANGS[(i + 1) % LANGS.length];
      setLang(next);
      this.progress.lang = next;
      this.applyTexts();
    });
    d.play.addEventListener('click', () => {
      this.sfx.select();
      this.startLevel(Math.max(0, this.progress.nextLevel(LEVELS.length) - 1));
    });
    d.rotate.addEventListener('click', () => this.rotateTool());
    d.erase.addEventListener('click', () => {
      if (!this.session) return;
      this.session.toggleErase();
      this.sfx.select();
      this.renderHotbar();
      this.updateGhost();
    });
    d.reset.addEventListener('click', () => {
      if (!this.session || this.phase !== 'day') return;
      this.session.reset();
      this.sfx.remove();
      this.syncAll(false);
    });
    d.start.addEventListener('click', () => this.startNight());
    d.skip.addEventListener('click', () => {
      this.nightSpeed = 6;
    });

    const c = this.canvas;
    c.addEventListener('pointerdown', (e) => {
      this.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    });
    c.addEventListener('pointerup', (e) => {
      const dn = this.down;
      this.down = null;
      if (!dn || dn.id !== e.pointerId) return;
      if (Math.hypot(e.clientX - dn.x, e.clientY - dn.y) > 12 || performance.now() - dn.t > 600) return;
      this.onTap(e.clientX, e.clientY);
    });
    c.addEventListener('pointercancel', () => (this.down = null));
    c.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.hoverCell = this.pick(e.clientX, e.clientY);
      this.updateGhost();
    });
    c.addEventListener('pointerleave', () => {
      this.hoverCell = null;
      this.updateGhost();
    });
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('resize', () => this.onResize());
    window.visualViewport?.addEventListener('resize', () => this.onResize());
    window.addEventListener('keydown', (e) => {
      if (this.phase !== 'day') return;
      if (e.key === 'r' || e.key === 'R') this.rotateTool();
      else if (e.key === 'e' || e.key === 'E') d.erase.click();
      else if (e.key === 'Enter') this.startNight();
      else if (e.key === 'Escape') this.goMenu();
    });
  }

  private onResize(): void {
    this.stage.resize();
    this.measureInsets();
    this.stage.fit(this.island?.bounds, this.insets);
  }

  /** Landscape phones: the interface moves into a column on the right and the island takes the rest. */
  private sideLayout(): boolean {
    return window.matchMedia('(orientation: landscape) and (max-height: 560px)').matches;
  }

  private measureInsets(): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const side = this.sideLayout();
    if (this.phase === 'menu') {
      const logo = this.dom.logo.getBoundingClientRect();
      const panel = this.dom.panel.getBoundingClientRect();
      this.insets = side
        ? { top: logo.bottom + 2, bottom: 14, left: 8, right: Math.max(0, w - panel.left) + 6 }
        : { top: Math.max(20, logo.bottom + 4), bottom: Math.max(20, h - panel.top + 6) };
    } else if (this.phase === 'day') {
      const hint = this.dom.hint.classList.contains('hidden') ? this.dom.top.getBoundingClientRect() : this.dom.hint.getBoundingClientRect();
      const dock = this.dom.dock.getBoundingClientRect();
      this.insets = side
        ? { top: hint.bottom + 8, bottom: 14, left: 8, right: Math.max(0, w - dock.left) + 4 }
        : { top: hint.bottom + 18, bottom: Math.max(20, h - dock.top + 10) };
    }
  }

  private cellToScreen(x: number, y: number): { x: number; y: number } {
    const isl = this.island!;
    const { x: wx, z: wz } = isl.cellCentre(x, y);
    const p = this.stage.project(wx, Y_TOP, wz);
    const r = this.canvas.getBoundingClientRect();
    return { x: r.left + p.x, y: r.top + p.y };
  }

  private pick(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!this.island) return null;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.stage.camera);
    const hit = new THREE.Vector3();
    if (!this.ray.ray.intersectPlane(this.plane, hit)) return null;
    return this.island.cellAt(hit.x, hit.z);
  }

  // ------------------------------------------------------------------ interaction

  private onSlot(type: PlaceableType): void {
    const s = this.session;
    if (!s || this.phase !== 'day') return;
    const r = s.select(type);
    if (r === 'rotated') this.sfx.rotate();
    else this.sfx.select();
    this.renderHotbar();
    this.updateGhost();
    this.setHint(`${t(`piece.${type}` as StrKey)}: ${t(`piece.desc.${type}` as StrKey)}`, true);
  }

  private rotateTool(): void {
    const s = this.session;
    if (!s || this.phase !== 'day') return;
    if (s.tool === 'erase') s.setTool('place');
    s.rotatePending();
    this.sfx.rotate();
    this.renderHotbar();
    this.updateGhost();
  }

  private onTap(cx: number, cy: number): void {
    const s = this.session;
    if (!s || !this.view || this.phase !== 'day') return;
    const cell = this.pick(cx, cy);
    if (!cell) return;
    this.handleOutcome(s.tapCell(cell.x, cell.y));
  }

  private handleOutcome(o: TapOutcome): void {
    switch (o.kind) {
      case 'placed':
        this.sfx.place();
        navigator.vibrate?.(8);
        break;
      case 'rotated':
        this.sfx.rotate();
        break;
      case 'removed':
        this.sfx.remove();
        break;
      case 'rejected':
        this.sfx.deny();
        if (o.reason === 'none_left' || o.reason === 'no_selection') {
          this.dom.hotbar.classList.remove('shake');
          void this.dom.hotbar.offsetWidth;
          this.dom.hotbar.classList.add('shake');
        }
        break;
      case 'noop':
        return;
    }
    this.syncAll(true);
  }

  private updateGhost(): void {
    const s = this.session;
    const v = this.view;
    if (!s || !v) return;
    const c = this.hoverCell;
    if (this.phase !== 'day' || !c || !s.selected || s.tool !== 'place' || s.board.get(c.x, c.y)) {
      v.showGhost(null, null, 0, true);
      return;
    }
    v.showGhost(c, s.selected, s.rot, s.board.canPlace(s.selected, c.x, c.y) === null);
  }

  /** Brings the 3D pieces, hotbar and labels in line with the session after any change. */
  private syncAll(animate: boolean): void {
    const s = this.session;
    if (!s || !this.view) return;
    this.view.sync(s.board, animate);
    this.renderHotbar();
    this.syncLabels();
    this.refreshLabels();
    this.updateGhost();
  }

  // ------------------------------------------------------------------ levels & phases

  private loadLevel(idx: number, previewSolved = false): void {
    this.cancelTimers();
    this.island?.dispose();
    this.view?.dispose();
    this.ambient?.dispose();
    for (const l of this.labels.values()) l.chip.remove();
    this.labels.clear();
    this.levelIdx = idx;
    const level = LEVELS[idx];
    const palette = PALETTES[level.biome];
    this.stage.setPalette(palette);
    this.stage.setNight(false);
    this.island = new IslandView(level, palette);
    this.stage.world.add(this.island.group);
    this.view = new BoardView(this.island, palette);
    this.stage.world.add(this.view.group);
    this.ambient = new Ambient(this.stage, this.island);
    this.stage.world.add(this.ambient.group);
    this.session = new Session(level);
    this.run = null;
    this.resultShown = false;
    if (previewSolved && level.solution) {
      const solved = new Session(level);
      for (const p of level.solution) {
        solved.select(p.type);
        solved.rot = p.rot;
        solved.tapCell(p.x, p.y);
      }
      this.view.sync(solved.board, false);
      this.view.celebrate();
    } else {
      this.view.sync(this.session.board, false);
    }
    this.intro = 0;
    this.syncLabels(previewSolved);
    this.applyTexts();
  }

  private startLevel(idx: number): void {
    this.loadLevel(idx);
    this.setPhase('day');
  }

  private goMenu(): void {
    this.dom.result.classList.add('hidden');
    this.loadLevel(Math.max(0, this.progress.nextLevel(LEVELS.length) - 1), true);
    this.setPhase('menu');
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    const d = this.dom;
    const show = (e: HTMLElement, on: boolean): void => {
      e.classList.toggle('hidden', !on);
    };
    show(d.menu, p === 'menu');
    show(d.top, p === 'day' || p === 'night');
    show(d.dock, p === 'day');
    show(d.nightbar, p === 'night');
    show(d.labels, p !== 'menu');
    show(d.result, p === 'result');
    this.island?.setIsletsVisible(p !== 'menu');
    this.ui.classList.toggle('night', (p === 'night' || p === 'result') && !!this.run);
    this.setHint(this.dom.hint.textContent ?? '');
    if (p === 'menu') this.renderMenu();
    if (p === 'day' || p === 'menu') {
      // wait a frame so the layout is final before measuring
      requestAnimationFrame(() => {
        this.measureInsets();
        this.stage.fit(this.island?.bounds, this.insets);
      });
    }
  }

  private cancelTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
  }

  private later(fn: () => void, ms: number): void {
    this.timers.push(window.setTimeout(fn, ms));
  }

  // ------------------------------------------------------------------ the night

  private startNight(): void {
    const s = this.session;
    if (!s || !this.view || this.phase !== 'day') return;
    this.sfx.unlock();
    this.view.showGhost(null, null, 0, true);
    this.run = s.runNight();
    const r = this.run.result;
    this.endTick = !r.success && r.firstFailure ? r.firstFailure.tick : r.ticks.length - 1;
    this.nightClock = -NIGHT_LEAD;
    this.nightSpeed = 1;
    this.shownTick = -1;
    this.resultShown = false;
    this.view.resetPower();
    this.stage.setNight(true);
    this.sfx.nightStart();
    this.renderPips(-1);
    this.setPhase('night');
    this.refreshLabels();
  }

  private cancelNight(): void {
    this.cancelTimers();
    this.run = null;
    this.view?.resetPower();
    this.stage.setNight(false);
    this.dom.result.classList.add('hidden');
    this.setPhase('day');
    this.renderForecast(-1);
    this.refreshLabels();
  }

  private renderPips(tick: number): void {
    const n = this.session!.level.night.ticks;
    this.dom.pips.replaceChildren(
      ...Array.from({ length: n }, (_, i) => el('i', i < tick ? 'done' : i === tick ? 'now' : '')),
      el('span', '', tick >= 0 ? t('night.step', { t: tick + 1, n }) : ''),
    );
  }

  private stepNight(dt: number): void {
    const run = this.run;
    const s = this.session;
    if (!run || !s || !this.view || this.phase !== 'night') return;
    this.nightClock += dt * this.nightSpeed;
    const tick = Math.floor(this.nightClock / TICK_SECONDS);
    if (tick >= 0 && tick > this.shownTick && tick <= this.endTick) {
      this.shownTick = tick;
      const flow = computeFlow(s.board, run.result, tick);
      this.view.showTick(s.board, run.result, flow);
      this.sfx.tick(flow.lit.size > 0);
      this.renderPips(tick);
      this.renderForecast(tick);
      this.refreshLabels();
    }
    if (this.nightClock >= (this.endTick + 1) * TICK_SECONDS + END_HOLD / this.nightSpeed && !this.resultShown) {
      this.resultShown = true;
      this.finishNight();
    }
  }

  private finishNight(): void {
    const run = this.run!;
    const s = this.session!;
    const lv = s.level;
    const ok = run.result.success;
    if (ok) {
      this.progress.complete(lv.id, run.stars);
      this.view!.celebrate();
      this.sfx.win();
    } else {
      const f = run.result.firstFailure;
      if (f) this.view!.markAlert(f.cell);
      this.sfx.fail();
    }
    this.later(() => this.showResult(), ok ? 650 : 450);
  }

  private showResult(): void {
    const run = this.run;
    const s = this.session;
    if (!run || !s) return;
    const d = this.dom;
    const lv = s.level;
    const ok = run.result.success;
    const last = this.levelIdx >= LEVELS.length - 1;
    const sheet = el('div', 'card sheet');
    sheet.append(el('h2', '', ok ? t('result.win') : t('result.fail')));

    if (ok) {
      const stars = el('div', 'stars');
      for (let i = 1; i <= 3; i++) {
        const st = el('span', '', ICON.star);
        const svg = st.firstElementChild as SVGElement;
        st.style.cssText = 'display:block;width:56px;height:56px';
        if (i <= run.stars) {
          svg.classList.add('on');
          svg.style.animationDelay = `${0.25 + (i - 1) * 0.28}s`;
          this.later(() => this.sfx.star(i), 250 + (i - 1) * 280);
        }
        stars.append(st);
      }
      sheet.append(stars);
      const info = el('p', 'small', t('result.used', { n: run.pieces }));
      sheet.append(info);
      if (run.stars < 3) sheet.append(el('p', 'small', t('result.goal', { n: lv.stars.three })));
      if (last) sheet.append(el('p', '', t('result.final')));
    } else {
      const f = run.result.firstFailure;
      if (f) sheet.append(el('p', '', t(`fail.${f.reason}` as StrKey, { t: f.tick + 1 })));
    }

    const buttons = el('div', 'stack');
    const mk = (cls: string, text: string, fn: () => void): HTMLButtonElement => {
      const b = el('button', cls);
      b.innerHTML = `<span>${text}</span>`;
      b.addEventListener('click', () => {
        this.sfx.select();
        fn();
      });
      return b;
    };
    if (ok) {
      if (!last) buttons.append(mk('primary', t('result.next'), () => this.startLevel(this.levelIdx + 1)));
      const row = el('div', 'row');
      row.append(
        mk('secondary', t('result.retry'), () => {
          this.startLevel(this.levelIdx);
        }),
        mk('secondary', t('result.menu'), () => this.goMenu()),
      );
      if (last) buttons.append(mk('primary', t('result.menu'), () => this.goMenu()));
      if (!last) buttons.append(row);
      else buttons.append(mk('secondary', t('result.retry'), () => this.startLevel(this.levelIdx)));
    } else {
      buttons.append(mk('primary', t('result.edit'), () => this.cancelNight()));
      buttons.append(mk('secondary', t('result.menu'), () => this.goMenu()));
    }
    sheet.append(buttons);
    d.result.replaceChildren(sheet);
    this.setPhase('result');
  }

  // ------------------------------------------------------------------ labels

  private syncLabels(preview = false): void {
    const s = this.session;
    const v = this.view;
    if (!s || !v) return;
    const seen = new Set<number>();
    if (!preview) {
      s.board.cells.forEach((p, cell) => {
        if (!p || (p.type !== 'generator' && p.type !== 'consumer' && p.type !== 'battery')) return;
        seen.add(cell);
        if (this.labels.has(cell)) return;
        const chip = el('div', `chip ${p.type === 'generator' ? 'gen' : p.type === 'consumer' ? 'con' : 'bat'}`);
        this.dom.labels.append(chip);
        const height = p.type === 'battery' ? 0.85 : 1.3;
        this.labels.set(cell, { chip, type: p.type, cell, anchor: v.anchor(cell, s.board.w, height) });
      });
    }
    for (const [cell, l] of [...this.labels]) {
      if (!seen.has(cell)) {
        l.chip.remove();
        this.labels.delete(cell);
      }
    }
  }

  private refreshLabels(): void {
    const s = this.session;
    if (!s) return;
    const night = this.phase === 'night' || (this.phase === 'result' && !!this.run);
    const tick = Math.max(0, Math.min(this.shownTick, (this.run?.result.ticks.length ?? 1) - 1));
    const bp = batteryParams(s.level);
    for (const l of this.labels.values()) {
      const p = s.board.cells[l.cell];
      if (!p) continue;
      let text = '';
      let cls = '';
      let icon = ICON.bolt;
      if (l.type === 'generator') {
        text = night && this.shownTick >= 0 ? `+${profileText(this.at(p.output, tick))}` : profileText(p.output);
      } else if (l.type === 'consumer') {
        icon = ICON.bulb;
        const res = this.run?.result.consumers.find((c) => c.cell === l.cell);
        if (night && res && this.shownTick >= 0) {
          const dem = res.demand[tick];
          const del = res.delivered[tick];
          text = `${del}/${dem}`;
          cls = del >= dem ? 'ok' : 'bad';
        } else text = profileText(p.demand);
      } else {
        const c = night && this.shownTick >= 0 ? this.run?.result.ticks[tick].batteries.find((b) => b.cell === l.cell)?.charge : 0;
        text = `${c ?? 0}/${bp.capacity}`;
        icon = ICON.bolt;
      }
      l.chip.className = `chip ${l.type === 'generator' ? 'gen' : l.type === 'consumer' ? 'con' : 'bat'} ${cls}`;
      l.chip.innerHTML = `${icon}<span>${text}</span>`;
    }
  }

  private at(p: number | readonly number[] | undefined, tick: number): number {
    if (p === undefined) return 0;
    if (typeof p === 'number') return p;
    return p[tick % p.length] ?? 0;
  }

  private positionLabels(): void {
    const w = this.stage.width;
    const h = this.stage.height;
    for (const l of this.labels.values()) {
      const p = this.stage.project(l.anchor.x, l.anchor.y, l.anchor.z);
      const inside = p.x > -40 && p.x < w + 40 && p.y > -40 && p.y < h + 40;
      l.chip.style.display = inside ? '' : 'none';
      l.chip.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }

  // ------------------------------------------------------------------ frame

  private frame = (now: number): void => {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.stage.update(dt);
    if (this.intro < 1) {
      this.intro = Math.min(1, this.intro + dt / 0.7);
      const k = 0.82 + 0.18 * easeOutBack(this.intro);
      this.stage.world.scale.setScalar(k);
    } else if (this.stage.world.scale.x !== 1) this.stage.world.scale.setScalar(1);
    this.island?.update(this.stage.time, this.stage.night);
    this.ambient?.update(this.stage.time, this.stage.night);
    this.view?.update(dt, this.stage.time);
    this.stepNight(dt);
    this.positionLabels();
    this.stage.render();
    requestAnimationFrame(this.frame);
  };
}

export type { Board };
