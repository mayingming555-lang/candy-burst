export type HudHandlers = {
  onShuffle: () => void;
  onMute: () => void;
  onMusic: () => void;
  onNext: () => void;
  onReplay: () => void;
  onRestart: () => void;
  onStart: () => void;
};

export class Hud {
  readonly root: HTMLElement;
  private readonly handlers: HudHandlers;

  constructor(root: HTMLElement, handlers: HudHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="pill"><span>关卡</span><strong data-level>1</strong></div>
        <div class="pill wide"><span>得分</span><strong data-score>0</strong><em data-best>最高 0</em></div>
        <div class="pill"><span>炮弹</span><strong data-shots>0</strong></div>
        <button type="button" class="icon-btn" data-shuffle>换阵</button>
        <button type="button" class="icon-btn" data-mute>音效</button>
        <button type="button" class="icon-btn" data-music>旋律</button>
      </div>
      <div class="brand" aria-label="作者 Grok">
        <svg viewBox="0 0 32 32" width="18" height="18" aria-hidden="true">
          <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" stroke-width="1.6"/>
          <path d="M10 17.5c1.6 3.2 10.4 3.2 12 0" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>
          <circle cx="12.2" cy="13" r="1.3" fill="currentColor"/>
          <circle cx="19.8" cy="13" r="1.3" fill="currentColor"/>
        </svg>
        <span>Grok</span>
      </div>
      <div class="overlay" data-title>
        <div class="card title-card">
          <p class="eyebrow">原创街机</p>
          <h1>糖果风暴</h1>
          <p class="sub">3D 糖果弹射</p>
          <p class="hint">拖动或移动瞄准，松手或点击发射<br/>同色三连爆裂，悬糖坠入倍率槽</p>
          <button type="button" class="primary" data-start>点击开始</button>
          <div class="card-brand">Grok</div>
        </div>
      </div>
      <div class="overlay hidden" data-result>
        <div class="card">
          <p class="eyebrow" data-result-kicker>过关</p>
          <h2 data-result-title>糖阵清空</h2>
          <dl class="stats">
            <div><dt>本关得分</dt><dd data-level-score>0</dd></div>
            <div><dt>最高一炮</dt><dd data-best-burst>0</dd></div>
            <div><dt>最高连撞</dt><dd data-best-combo>0</dd></div>
          </dl>
          <div class="row">
            <button type="button" class="primary" data-next>下一关</button>
            <button type="button" class="ghost" data-replay>重玩</button>
            <button type="button" class="ghost hidden" data-restart>一键重开</button>
          </div>
          <div class="card-brand">Grok</div>
        </div>
      </div>
      <div class="float-layer" data-floats></div>
    `;

    this.bind("[data-shuffle]", () => this.handlers.onShuffle());
    this.bind("[data-mute]", () => this.handlers.onMute());
    this.bind("[data-music]", () => this.handlers.onMusic());
    this.bind("[data-start]", () => this.handlers.onStart());
    this.bind("[data-next]", () => this.handlers.onNext());
    this.bind("[data-replay]", () => this.handlers.onReplay());
    this.bind("[data-restart]", () => this.handlers.onRestart());
    this.root.querySelector("[data-title]")?.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });
    this.root.querySelector("[data-result]")?.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
    });
  }

  private bind(sel: string, fn: () => void): void {
    const el = this.root.querySelector(sel);
    el?.addEventListener("click", (e) => {
      e.stopPropagation();
      fn();
    });
    el?.addEventListener("pointerdown", (e) => e.stopPropagation());
  }

  setStats(level: number, score: number, best: number, shots: number): void {
    this.text("[data-level]", String(level));
    this.text("[data-score]", String(score));
    this.text("[data-best]", `最高 ${best}`);
    this.text("[data-shots]", String(shots));
  }

  setAudio(muted: boolean, musicOn: boolean): void {
    const mute = this.root.querySelector("[data-mute]");
    const music = this.root.querySelector("[data-music]");
    if (mute) mute.textContent = muted ? "静音" : "音效";
    if (music) music.textContent = musicOn && !muted ? "旋律" : "旋律关";
    mute?.classList.toggle("off", muted);
    music?.classList.toggle("off", !musicOn || muted);
  }

  hideTitle(): void {
    this.root.querySelector("[data-title]")?.classList.add("hidden");
  }

  showResult(kind: "win" | "lose", levelScore: number, bestBurst: number, bestCombo: number): void {
    const overlay = this.root.querySelector("[data-result]");
    overlay?.classList.remove("hidden");
    this.text("[data-result-kicker]", kind === "win" ? "过关" : "本局结束");
    this.text("[data-result-title]", kind === "win" ? "糖阵清空" : "炮弹用尽");
    this.text("[data-level-score]", String(levelScore));
    this.text("[data-best-burst]", `${bestBurst} 颗`);
    this.text("[data-best-combo]", `${bestCombo} 下`);
    this.root.querySelector("[data-next]")?.classList.toggle("hidden", kind !== "win");
    this.root.querySelector("[data-replay]")?.classList.toggle("hidden", kind !== "win");
    this.root.querySelector("[data-restart]")?.classList.toggle("hidden", kind !== "lose");
  }

  hideResult(): void {
    this.root.querySelector("[data-result]")?.classList.add("hidden");
  }

  float(text: string, x: number, y: number, tone: "score" | "combo" | "jackpot"): void {
    const layer = this.root.querySelector("[data-floats]");
    if (!layer) return;
    const el = document.createElement("div");
    el.className = `floater ${tone}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    layer.appendChild(el);
    window.setTimeout(() => el.remove(), 1100);
  }

  private text(sel: string, value: string): void {
    const el = this.root.querySelector(sel);
    if (el) el.textContent = value;
  }
}
