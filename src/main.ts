import {
  GameEngine,
  numberToWords,
  type GameSnapshot,
  type Operator,
  type AnswerFormat,
} from "./game-engine";
import bananaBunchUrl from "./assets/banana-bunch.png";
import boneUrl from "./assets/bone.png";
import catUrl from "./assets/cat.png";
import dogUrl from "./assets/dog.png";
import fishUrl from "./assets/fish.png";
import monkeyUrl from "./assets/monkey-reference.png";
import buttonClick1Url from "./assets/sounds/button-click-1.mp3";
import buttonClick2Url from "./assets/sounds/button-click-2.mp3";
import lossUrl from "./assets/sounds/loss.wav";
import settingsInputTouchUrl from "./assets/sounds/settings-input-touch.wav";
import tickTock1Url from "./assets/sounds/tick-tock-1.mp3";
import tickTock2Url from "./assets/sounds/tick-tock-2.wav";
import tonalTickTock1Url from "./assets/sounds/tonal-tick-tock-1.wav";
import tonalTickTock2Url from "./assets/sounds/tonal-tick-tock-2.wav";
import typingFail1Url from "./assets/sounds/typing-fail-1.wav";
import typingFail2Url from "./assets/sounds/typing-fail-2.wav";
import winUrl from "./assets/sounds/win.mp3";
import "./style.css";

const STORAGE_KEY = "banana_math_settings_v1";

type MascotId = "monkey" | "cat" | "dog";
type TickingEffect = "basic" | "tonal";
type QuestionFormat = "words" | "digits";

interface MascotTheme {
  animalSrc: string;
  animalAlt: string;
  animalName: string;
  treatSrc: string;
  treatAlt: string;
  treatName: string;
  landingOffset: { x: number; y: number };
}

const MASCOT_THEMES: Record<MascotId, MascotTheme> = {
  monkey: {
    animalSrc: monkeyUrl,
    animalAlt: "A happy monkey",
    animalName: "monkey",
    treatSrc: bananaBunchUrl,
    treatAlt: "Banana bunch",
    treatName: "banana",
    landingOffset: { x: 43, y: 90 },
  },
  cat: {
    animalSrc: catUrl,
    animalAlt: "A happy cat",
    animalName: "cat",
    treatSrc: fishUrl,
    treatAlt: "A fish",
    treatName: "fish",
    landingOffset: { x: 63, y: 110 },
  },
  dog: {
    animalSrc: dogUrl,
    animalAlt: "A happy dog",
    animalName: "dog",
    treatSrc: boneUrl,
    treatAlt: "A bone",
    treatName: "bone",
    landingOffset: { x: 44, y: 120 },
  },
};

interface SavedSettings {
  steps: number;
  durationSeconds: number;
  maxNumber: number;
  minNumber: number;
  operators: Operator[];
  excludeOperandAnswers: boolean;
  mascot: MascotId;
  tickingEffect: TickingEffect;
  questionFormat: QuestionFormat;
  answerFormat: AnswerFormat;
}

const SOUND_FILES = [
  "settings-input-touch.wav",
  "button-click-1.mp3",
  "button-click-2.mp3",
  "typing-fail-1.wav",
  "typing-fail-2.wav",
  "win.mp3",
  "loss.wav",
  "tick-tock-1.mp3",
  "tick-tock-2.wav",
  "tonal-tick-tock-1.wav",
  "tonal-tick-tock-2.wav",
] as const;
type SoundFile = (typeof SOUND_FILES)[number];
const SOUND_URLS: Record<SoundFile, string> = {
  "settings-input-touch.wav": settingsInputTouchUrl,
  "button-click-1.mp3": buttonClick1Url,
  "button-click-2.mp3": buttonClick2Url,
  "typing-fail-1.wav": typingFail1Url,
  "typing-fail-2.wav": typingFail2Url,
  "win.mp3": winUrl,
  "loss.wav": lossUrl,
  "tick-tock-1.mp3": tickTock1Url,
  "tick-tock-2.wav": tickTock2Url,
  "tonal-tick-tock-1.wav": tonalTickTock1Url,
  "tonal-tick-tock-2.wav": tonalTickTock2Url,
};

const sounds = new Map<SoundFile, HTMLAudioElement>();
let soundsPreloaded = false;
let mascotImagesPreloaded = false;
let tickingTrack: SoundFile | null = null;
const mascotImages: HTMLImageElement[] = [];

function getSound(file: SoundFile): HTMLAudioElement {
  let audio = sounds.get(file);
  if (!audio) {
    audio = new Audio(SOUND_URLS[file]);
    audio.preload = "auto";
    sounds.set(file, audio);
  }
  return audio;
}

function preloadSounds(): void {
  if (soundsPreloaded) return;
  soundsPreloaded = true;
  SOUND_FILES.forEach((file) => getSound(file).load());
}

function preloadMascotImages(): void {
  if (mascotImagesPreloaded) return;
  mascotImagesPreloaded = true;
  Object.values(MASCOT_THEMES).forEach((theme) => {
    [theme.animalSrc, theme.treatSrc].forEach((src) => {
      const image = new Image();
      image.src = src;
      mascotImages.push(image);
    });
  });
}

function preloadSettingsAssets(): void {
  preloadSounds();
  preloadMascotImages();
}

function playSound(file: SoundFile): void {
  const audio = getSound(file);
  audio.pause();
  audio.currentTime = 0;
  void audio.play().catch((error: unknown) => {
    console.warn(`Unable to play sound "${file}".`, error);
  });
}

function stopTicking(): void {
  if (tickingTrack) {
    const audio = sounds.get(tickingTrack);
    audio?.pause();
    if (audio) audio.currentTime = 0;
    tickingTrack = null;
  }
}

let bananaJumpTimer: number | null = null;

function clearBananaJumpState(): void {
  if (bananaJumpTimer !== null) {
    window.clearTimeout(bananaJumpTimer);
    bananaJumpTimer = null;
  }
  $("#play-area").classList.remove("banana-landed");
}

function scheduleBananaJumpAfterFlight(): void {
  clearBananaJumpState();

  const onTransitionEnd = (event: TransitionEvent) => {
    if (event.target !== banana || event.propertyName !== "transform") return;
    cleanup();
    if (latestState?.status === "won") {
      $("#play-area").classList.add("banana-landed");
    }
  };

  const cleanup = () => {
    banana.removeEventListener("transitionend", onTransitionEnd);
    if (bananaJumpTimer !== null) {
      window.clearTimeout(bananaJumpTimer);
      bananaJumpTimer = null;
    }
  };

  banana.addEventListener("transitionend", onTransitionEnd);
  bananaJumpTimer = window.setTimeout(() => {
    cleanup();
    if (latestState?.status === "won") {
      $("#play-area").classList.add("banana-landed");
    }
  }, 600);
}

const DEFAULT_SETTINGS: SavedSettings = {
  steps: 5,
  durationSeconds: 35,
  maxNumber: 12,
  minNumber: 1,
  operators: ["+", "-"],
  excludeOperandAnswers: true,
  mascot: "monkey",
  tickingEffect: "basic",
  questionFormat: "words",
  answerFormat: "words",
};

function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function loadSettings(): SavedSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SavedSettings>;
    const minNumber = clampInt(
      parsed.minNumber,
      1,
      50,
      DEFAULT_SETTINGS.minNumber,
    );
    const maxNumber = clampInt(
      parsed.maxNumber,
      minNumber * 2,
      200,
      Math.max(DEFAULT_SETTINGS.maxNumber, minNumber * 2),
    );
    const ops = Array.isArray(parsed.operators)
      ? parsed.operators.filter(
          (op): op is Operator => op === "+" || op === "-",
        )
      : DEFAULT_SETTINGS.operators;
    const mascot =
      parsed.mascot === "cat" || parsed.mascot === "dog"
        ? parsed.mascot
        : DEFAULT_SETTINGS.mascot;
    const tickingEffect: TickingEffect =
      parsed.tickingEffect === "tonal" ? "tonal" : "basic";
    const questionFormat: QuestionFormat =
      parsed.questionFormat === "digits" ? "digits" : "words";
    const answerFormat: AnswerFormat =
      parsed.answerFormat === "digits" || parsed.answerFormat === "both"
        ? parsed.answerFormat
        : "words";

    return {
      steps: clampInt(parsed.steps, 1, 50, DEFAULT_SETTINGS.steps),
      durationSeconds: clampInt(
        parsed.durationSeconds,
        5,
        600,
        DEFAULT_SETTINGS.durationSeconds,
      ),
      maxNumber,
      minNumber,
      operators: ops.length ? ops : [...DEFAULT_SETTINGS.operators],
      excludeOperandAnswers:
        typeof parsed.excludeOperandAnswers === "boolean"
          ? parsed.excludeOperandAnswers
          : DEFAULT_SETTINGS.excludeOperandAnswers,
      mascot,
      tickingEffect,
      questionFormat,
      answerFormat,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings(settings: SavedSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

const app = document.querySelector<HTMLDivElement>("#app")!;

app.innerHTML = `
  <section class="start-screen" id="start-screen">
    <div class="start-card">
      <div class="victory-preview play-area won" id="victory-preview" aria-label="Victory preview">
        <div class="chain-stage preview-stage" id="preview-stage">
          <div class="monkey-wrap animal-wrap" id="preview-animal-wrap">
            <img id="preview-animal" src="${MASCOT_THEMES.monkey.animalSrc}" alt="A happy monkey" />
          </div>
          <img class="flying-banana instant" id="preview-treat" src="${MASCOT_THEMES.monkey.treatSrc}" alt="Banana bunch" />
        </div>
      </div>
      <form class="start-form" id="settings-form">
        <h2 class="settings-title">Sound Settings</h2>
        <label class="field">
          <span>Ticking effect</span>
          <select name="tickingEffect">
            <option value="basic">Basic</option>
            <option value="tonal">Tonal</option>
          </select>
        </label>
        <h2 class="settings-title">Round Settings</h2>
        <label class="field">
          <span>Animal + treat</span>
          <select name="mascot">
            <option value="monkey">Monkey + banana</option>
            <option value="cat">Cat + fish</option>
            <option value="dog">Dog + bone</option>
          </select>
        </label>
        <label class="field">
          <span>Question format</span>
          <select name="questionFormat">
            <option value="words">Letters</option>
            <option value="digits">Digits</option>
          </select>
        </label>
        <label class="field">
          <span>Answer format</span>
          <select name="answerFormat">
            <option value="words">Letters</option>
            <option value="digits">Digits</option>
            <option value="both">Both</option>
          </select>
        </label>
        <label class="field">
          <span>Steps</span>
          <input name="steps" type="text" inputmode="numeric" pattern="[0-9]*" data-min="1" data-max="50" required />
        </label>
        <label class="field">
          <span>Time (sec)</span>
          <input name="durationSeconds" type="text" inputmode="numeric" pattern="[0-9]*" data-min="5" data-max="600" required />
        </label>
        <label class="field" >
          <span>Min number</span>
          <input name="minNumber" type="text" inputmode="numeric" pattern="[0-9]*" data-min="1" data-max="50" required />
        </label>
        <label class="field">
          <span>Max number</span>
          <input name="maxNumber" type="text" inputmode="numeric" pattern="[0-9]*" data-min="2" data-max="200" required />
        </label>
        <div class="field">
          <span>Operations</span>
          <div class="ops-group">
            <label class="check-option">
              <input class="ui-checkbox" type="checkbox" name="opPlus" value="+" />
              <span>+</span>
            </label>
            <label class="check-option">
              <input class="ui-checkbox" type="checkbox" name="opMinus" value="-" />
              <span>-</span>
            </label>
          </div>
        </div>
        <label class="field field-toggle">
          <span>No matching numbers in the question and answer</span>
          <input class="ui-checkbox" name="excludeOperandAnswers" type="checkbox" />
        </label>
        <p class="settings-error" id="settings-error" hidden></p>
        <button class="start-button visible" type="submit">PLAY</button>
      </form>
    </div>
  </section>

  <main class="game" id="game-screen" hidden>
    <header class="hud">
      <div class="progress-wrap">
        <span class="progress-caption" id="step-label">0 / 6</span>
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
      </div>
      <div class="timer" id="timer">
        <span class="timer-clock" aria-hidden="true"></span>
        <strong id="time-label">00:35</strong>
      </div>
      <button class="settings-btn" id="open-settings-button" type="button">Settings</button>
    </header>

    <section class="play-area" id="play-area">
      <div class="chain-scroll" id="chain-scroll">
        <div class="chain-stage" id="chain-stage">
          <div class="chain" id="chain" aria-label="Math examples"></div>
          <div class="monkey-wrap" id="monkey-wrap">
            <img id="game-animal" src="${MASCOT_THEMES.monkey.animalSrc}" alt="A happy monkey" />
          </div>
          <img class="flying-banana" id="flying-banana" src="${MASCOT_THEMES.monkey.treatSrc}" alt="Banana bunch" />
        </div>
      </div>
      <div class="finish-message" id="finish-message" aria-live="polite"></div>
    </section>

    <footer class="footer-bar">
      <p class="hint" id="hint">Write the number in English.</p>
      <button class="start-button" id="restart-button" type="button" aria-hidden="true" tabindex="-1">START</button>
    </footer>
  </main>
`;

const $ = <T extends HTMLElement>(selector: string) =>
  app.querySelector<T>(selector)!;

const startScreen = $("#start-screen");
const gameScreen = $("#game-screen");
const settingsForm = $("#settings-form") as HTMLFormElement;
const settingsError = $("#settings-error");
const openSettingsButton = $("#open-settings-button") as HTMLButtonElement;
const restartButton = $("#restart-button") as HTMLButtonElement;
const chainScroll = $("#chain-scroll");
const chainStage = $("#chain-stage");
const chain = $("#chain");
const monkeyWrap = $("#monkey-wrap");
const banana = $("#flying-banana") as HTMLImageElement;
const previewStage = $("#preview-stage");
const previewAnimalWrap = $("#preview-animal-wrap");
const previewTreat = $("#preview-treat") as HTMLImageElement;

settingsForm
  .querySelectorAll<HTMLInputElement>('input[inputmode="numeric"]')
  .forEach((input) => {
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => {
      const value = Number(input.value);
      const min = Number(input.dataset.min);
      const max = Number(input.dataset.max);
      input.setCustomValidity(
        input.value !== "" && (value < min || value > max)
          ? `Enter a number between ${min} and ${max}.`
          : "",
      );
    });
  });

settingsForm.addEventListener("focusin", (event) => {
  if (
    event.target instanceof HTMLSelectElement ||
    (event.target instanceof HTMLInputElement &&
      event.target.type !== "checkbox")
  ) {
    playSound("settings-input-touch.wav");
  }
});

let currentSettings = loadSettings();
let engine: GameEngine | null = null;
let unsubscribe: (() => void) | null = null;
let latestState: GameSnapshot | null = null;

let renderedHistoryCount = -1;
let renderedStatus: GameSnapshot["status"] | null = null;
let renderedEqKey = "";

function selectedMascot(): MascotId {
  const value = (settingsForm.elements.namedItem("mascot") as HTMLSelectElement)
    .value;
  return value === "cat" || value === "dog" ? value : "monkey";
}

function applyMascot(mascot: MascotId): void {
  const theme = MASCOT_THEMES[mascot];

  $("#game-animal").setAttribute("src", theme.animalSrc);
  $("#game-animal").setAttribute("alt", theme.animalAlt);
  banana.src = theme.treatSrc;
  banana.alt = theme.treatAlt;
  $("#preview-animal").setAttribute("src", theme.animalSrc);
  $("#preview-animal").setAttribute("alt", theme.animalAlt);
  previewTreat.src = theme.treatSrc;
  previewTreat.alt = theme.treatAlt;
  placePreviewTreat(theme);
}

function fillForm(settings: SavedSettings): void {
  (
    settingsForm.elements.namedItem("tickingEffect") as HTMLSelectElement
  ).value = settings.tickingEffect;
  (settingsForm.elements.namedItem("mascot") as HTMLSelectElement).value =
    settings.mascot;
  (
    settingsForm.elements.namedItem("questionFormat") as HTMLSelectElement
  ).value = settings.questionFormat;
  (settingsForm.elements.namedItem("answerFormat") as HTMLSelectElement).value =
    settings.answerFormat;
  (settingsForm.elements.namedItem("steps") as HTMLInputElement).value = String(
    settings.steps,
  );
  (
    settingsForm.elements.namedItem("durationSeconds") as HTMLInputElement
  ).value = String(settings.durationSeconds);
  (settingsForm.elements.namedItem("minNumber") as HTMLInputElement).value =
    String(settings.minNumber);
  (settingsForm.elements.namedItem("maxNumber") as HTMLInputElement).value =
    String(settings.maxNumber);
  (settingsForm.elements.namedItem("opPlus") as HTMLInputElement).checked =
    settings.operators.includes("+");
  (settingsForm.elements.namedItem("opMinus") as HTMLInputElement).checked =
    settings.operators.includes("-");
  (
    settingsForm.elements.namedItem("excludeOperandAnswers") as HTMLInputElement
  ).checked = settings.excludeOperandAnswers;
}

function readForm(): SavedSettings | string {
  const steps = clampInt(
    Number(
      (settingsForm.elements.namedItem("steps") as HTMLInputElement).value,
    ),
    1,
    50,
    DEFAULT_SETTINGS.steps,
  );
  const durationSeconds = clampInt(
    Number(
      (settingsForm.elements.namedItem("durationSeconds") as HTMLInputElement)
        .value,
    ),
    5,
    600,
    DEFAULT_SETTINGS.durationSeconds,
  );
  const minNumber = clampInt(
    Number(
      (settingsForm.elements.namedItem("minNumber") as HTMLInputElement).value,
    ),
    1,
    50,
    DEFAULT_SETTINGS.minNumber,
  );
  const maxNumber = clampInt(
    Number(
      (settingsForm.elements.namedItem("maxNumber") as HTMLInputElement).value,
    ),
    2,
    200,
    DEFAULT_SETTINGS.maxNumber,
  );
  const operators: Operator[] = [];
  if ((settingsForm.elements.namedItem("opPlus") as HTMLInputElement).checked) {
    operators.push("+");
  }
  if (
    (settingsForm.elements.namedItem("opMinus") as HTMLInputElement).checked
  ) {
    operators.push("-");
  }
  const excludeOperandAnswers = (
    settingsForm.elements.namedItem("excludeOperandAnswers") as HTMLInputElement
  ).checked;
  const mascot = selectedMascot();
  const tickingEffect =
    (settingsForm.elements.namedItem("tickingEffect") as HTMLSelectElement)
      .value === "tonal"
      ? "tonal"
      : "basic";
  const questionFormat =
    (settingsForm.elements.namedItem("questionFormat") as HTMLSelectElement)
      .value === "digits"
      ? "digits"
      : "words";
  const answerFormatValue = (
    settingsForm.elements.namedItem("answerFormat") as HTMLSelectElement
  ).value;
  const answerFormat: AnswerFormat =
    answerFormatValue === "digits" || answerFormatValue === "both"
      ? answerFormatValue
      : "words";

  if (!operators.length) return "Select at least one operation (+ or -).";
  // if (maxNumber < minNumber * 2) {
  //   return "Max number must be at least min number * 2.";
  // }
  if (operators.length === 1 && maxNumber < (steps + 1) * minNumber) {
    return "For a single operation, max number is too small for this number of steps.";
  }

  return {
    steps,
    durationSeconds,
    maxNumber,
    minNumber,
    operators,
    excludeOperandAnswers,
    mascot,
    tickingEffect,
    questionFormat,
    answerFormat,
  };
}

function formatQuestionNumber(value: number): string {
  return currentSettings.questionFormat === "digits"
    ? String(value)
    : numberToWords(value);
}

function formatAnswer(answer: number): string {
  if (currentSettings.answerFormat === "digits") return String(answer);
  if (currentSettings.answerFormat === "both") {
    return `${numberToWords(answer)} / ${answer}`;
  }
  return numberToWords(answer);
}

function eqKey(
  eq: { left: number; operator: string; right: number } | null,
): string {
  return eq ? `${eq.left}${eq.operator}${eq.right}` : "";
}

function formatTime(seconds: number): string {
  return `00:${String(Math.ceil(seconds)).padStart(2, "0")}`;
}

function placeBanana(animate: boolean): void {
  if (!latestState) return;
  const stageRect = chainStage.getBoundingClientRect();
  const bananaSize = banana.offsetWidth || 92;
  const gap = 14;
  const theme = MASCOT_THEMES[currentSettings.mascot];

  let targetX = stageRect.width / 2 - bananaSize / 2;
  let targetY = stageRect.height - bananaSize - 16;
  let angle = -18;

  if (latestState.status === "won") {
    const mRect = monkeyWrap.getBoundingClientRect();
    targetX = mRect.left - stageRect.left + theme.landingOffset.x;
    targetY = mRect.top - stageRect.top + theme.landingOffset.y;
    angle = -28;
  } else {
    const rows = chain.querySelectorAll<HTMLElement>(".equation-row");
    const lastRow = rows[rows.length - 1];
    if (lastRow) {
      const rRect = lastRow.getBoundingClientRect();
      const humanNumber = rows.length;
      const isEven = humanNumber % 2 === 0;

      targetX = isEven
        ? rRect.left - stageRect.left - bananaSize - gap
        : rRect.right - stageRect.left + gap;
      targetY = rRect.top - stageRect.top + rRect.height / 2 - bananaSize / 2;
      angle = isEven ? -18 : 18;
    }
  }

  const fromRect = banana.getBoundingClientRect();
  const fromX = fromRect.left - stageRect.left;
  const fromY = fromRect.top - stageRect.top;

  banana.style.setProperty("--banana-x", `${targetX}px`);
  banana.style.setProperty("--banana-y", `${targetY}px`);
  banana.style.setProperty("--banana-rot", `${angle}deg`);

  if (!animate || latestState.status !== "won") {
    if (!animate) banana.classList.add("instant");
    void banana.offsetHeight;
    if (!animate) banana.classList.remove("instant");
    return;
  }

  banana.getAnimations().forEach((a) => a.cancel());
  const flight = banana.animate(
    [
      {
        transform: `translate3d(${fromX}px, ${fromY}px, 0) rotate(${angle}deg)`,
      },
      {
        transform: `translate3d(${targetX}px, ${targetY}px, 0) rotate(${angle}deg)`,
      },
    ],
    {
      duration: 550,
      easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      fill: "none",
    },
  );

  flight.onfinish = () => {
    const timing: KeyframeAnimationOptions = {
      duration: 450,
      iterations: Infinity,
      direction: "alternate",
      easing: "ease-in-out",
    };

    banana.animate(
      [
        {
          transform: `translate3d(${targetX}px, ${targetY}px, 0) rotate(${angle}deg)`,
        },
        {
          transform: `translate3d(${targetX}px, ${targetY - 12}px, 0) rotate(${angle + 10}deg)`,
        },
      ],
      timing,
    );

    monkeyWrap.animate(
      [
        { transform: "translateY(0) rotate(0deg)" },
        { transform: "translateY(-10px) rotate(3deg)" },
      ],
      timing,
    );
  };
}

function placePreviewTreat(theme: MascotTheme): void {
  const stageRect = previewStage.getBoundingClientRect();
  const animalRect = previewAnimalWrap.getBoundingClientRect();
  previewTreat.classList.add("instant");
  previewTreat.style.setProperty(
    "--banana-x",
    `${animalRect.left - stageRect.left + theme.landingOffset.x}px`,
  );
  previewTreat.style.setProperty(
    "--banana-y",
    `${animalRect.top - stageRect.top + theme.landingOffset.y}px`,
  );
  previewTreat.style.setProperty("--banana-rot", "0deg");
  void previewTreat.offsetHeight;
  previewTreat.classList.remove("instant");
}

function scrollToBottom(): void {
  chainScroll.scrollTop = chainScroll.scrollHeight;
}

function createEquationRow(
  item: { left: number; operator: string; right: number; answer?: number },
  index: number,
  active: boolean,
  isNew: boolean,
): HTMLDivElement {
  const row = document.createElement("div");
  const isEvenHuman = (index + 1) % 2 === 0;
  row.className = `equation-row ${isEvenHuman ? "is-even" : "is-odd"} ${active ? "active" : "solved"} ${isNew ? "is-new" : ""} ${index > 0 ? "has-previous-answer" : ""}`;

  const eq = document.createElement("div");
  eq.className = "equation";
  eq.innerHTML = `
    <span class="left-operand">${formatQuestionNumber(item.left)}</span>
    <b class="operator">${item.operator}</b>
    <span>${formatQuestionNumber(item.right)}</span>
    <b class="equals">=</b>
  `;

  if (active) {
    const input = document.createElement("input");
    input.className = "inline-answer-input";
    input.type = "text";
    input.inputMode =
      currentSettings.answerFormat === "digits" ? "numeric" : "text";
    if (currentSettings.answerFormat === "digits") {
      input.pattern = "[0-9]*";
    }
    input.autocomplete = "off";
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.placeholder = "?";
    input.disabled = latestState?.status !== "playing";
    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (!engine || latestState?.status !== "playing") return;

      playSound("settings-input-touch.wav");
      const correct = engine.submit(input.value);
      if (correct) {
        input.value = "";
      } else {
        playSound(
          Math.random() < 0.5 ? "typing-fail-1.wav" : "typing-fail-2.wav",
        );
        input.select();
      }
    });

    eq.appendChild(input);
  } else {
    const span = document.createElement("span");
    span.className = "answer-word";
    span.textContent = formatAnswer(item.answer!);
    eq.appendChild(span);
  }

  row.appendChild(eq);
  return row;
}

function syncChain(
  state: GameSnapshot,
  prevStatus: GameSnapshot["status"] | null,
): void {
  const currentEqKey = eqKey(state.equation);
  const fullReset =
    renderedHistoryCount === -1 ||
    state.history.length < renderedHistoryCount ||
    (state.status === "idle" && renderedStatus !== "idle");

  if (fullReset) {
    chain.innerHTML = "";
    state.history.forEach((item, i) => {
      chain.appendChild(createEquationRow(item, i, false, false));
    });
    if (state.status === "idle") {
      chain.appendChild(
        createEquationRow({ left: 1, operator: "+", right: 1 }, 0, true, false),
      );
    } else if (state.equation) {
      chain.appendChild(
        createEquationRow(state.equation, state.history.length, true, false),
      );
    }
  } else {
    if (state.history.length > renderedHistoryCount) {
      for (let i = renderedHistoryCount; i < state.history.length; i++) {
        const solvedItem = state.history[i];
        const existingActive = chain.querySelector<HTMLElement>(
          ".equation-row.active",
        );
        if (existingActive) {
          existingActive.replaceWith(
            createEquationRow(solvedItem, i, false, false),
          );
        } else {
          chain.appendChild(createEquationRow(solvedItem, i, false, false));
        }
      }
    }

    const existingActive = chain.querySelector<HTMLElement>(
      ".equation-row.active",
    );
    if (state.equation) {
      const activeIndex = state.history.length;
      if (currentEqKey !== renderedEqKey || !existingActive) {
        const newActiveRow = createEquationRow(
          state.equation,
          activeIndex,
          true,
          true,
        );
        if (existingActive) existingActive.replaceWith(newActiveRow);
        else chain.appendChild(newActiveRow);
      }
    } else if (existingActive && state.status === "won") {
      existingActive.remove();
    }
  }

  renderedHistoryCount = state.history.length;
  renderedStatus = state.status;
  renderedEqKey = currentEqKey;

  const activeInput = chain.querySelector<HTMLInputElement>(
    ".inline-answer-input",
  );
  if (activeInput) {
    activeInput.disabled = state.status !== "playing";
    if (state.status === "playing") {
      activeInput.focus();
    }
  }

  const changedStep =
    fullReset || state.history.length > 0 || prevStatus !== state.status;
  requestAnimationFrame(() => {
    scrollToBottom();
    const shouldAnimate = !fullReset && changedStep && state.status !== "idle";
    placeBanana(shouldAnimate);
  });
}

function render(state: GameSnapshot): void {
  const prevStatus = renderedStatus;
  latestState = state;
  if (state.status === "playing") {
    const isUrgent = state.remainingSeconds < 3;
    const nextTrack: SoundFile =
      currentSettings.tickingEffect === "tonal"
        ? isUrgent
          ? "tonal-tick-tock-2.wav"
          : "tonal-tick-tock-1.wav"
        : isUrgent
          ? "tick-tock-2.wav"
          : "tick-tock-1.mp3";
    if (tickingTrack !== nextTrack) {
      stopTicking();
      const audio = getSound(nextTrack);
      audio.loop = true;
      audio.currentTime = 0;
      tickingTrack = nextTrack;
      void audio.play().catch((error: unknown) => {
        console.warn(`Unable to play sound "${nextTrack}".`, error);
      });
    }
  } else {
    stopTicking();
  }
  if (prevStatus !== state.status) {
    if (state.status === "won") playSound("win.mp3");
    if (state.status === "lost") playSound("loss.wav");
  }

  $("#step-label").textContent =
    `${state.completedSteps} / ${state.totalSteps}`;
  $("#progress-fill").style.width = `${state.progress * 100}%`;
  $("#time-label").textContent = formatTime(state.remainingSeconds);
  $("#timer").classList.toggle(
    "urgent",
    state.remainingSeconds <= 10 && state.status === "playing",
  );

  const playArea = $("#play-area");
  playArea.classList.toggle("won", state.status === "won");
  playArea.classList.toggle("lost", state.status === "lost");

  if (state.status !== "won") {
    playArea.classList.remove("banana-landed");
    banana.getAnimations().forEach((a) => a.cancel());
    monkeyWrap.getAnimations().forEach((a) => a.cancel());
  }

  syncChain(state, prevStatus);

  const playing = state.status === "playing";
  restartButton.classList.toggle("visible", !playing);
  restartButton.disabled = playing;
  restartButton.setAttribute("aria-hidden", String(playing));
  restartButton.tabIndex = playing ? -1 : 0;
  restartButton.textContent =
    state.status === "idle"
      ? "START"
      : state.status === "won"
        ? "PLAY AGAIN"
        : "TRY AGAIN";

  const hint = $("#hint");
  const theme = MASCOT_THEMES[currentSettings.mascot];
  if (state.status === "won") {
    $("#finish-message").textContent = "YUMMY!";
    hint.textContent = `The ${theme.animalName} got its ${theme.treatName}!`;
    hint.className = "hint correct";
  } else if (state.status === "lost") {
    $("#finish-message").textContent = "TRY AGAIN";
    hint.textContent = `The ${theme.animalName} is still waiting for its ${theme.treatName}.`;
    hint.className = "hint wrong";
  } else if (state.feedback === "wrong") {
    hint.textContent = "Not quite. Try again!";
    hint.className = "hint wrong";
  } else if (state.feedback === "correct") {
    hint.textContent = "Great! Keep going.";
    hint.className = "hint correct";
  } else {
    hint.textContent =
      currentSettings.answerFormat === "digits"
        ? "Write the answer with digits."
        : currentSettings.answerFormat === "both"
          ? "Write the answer with digits or in English."
          : "Write the answer in English.";
    hint.className = "hint";
  }
}

function startGameWithSettings(
  settings: SavedSettings,
  autoStart: boolean,
): void {
  stopTicking();
  clearBananaJumpState();

  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  if (engine) {
    engine.destroy();
    engine = null;
  }

  renderedHistoryCount = -1;
  renderedStatus = null;
  renderedEqKey = "";

  engine = new GameEngine({
    steps: settings.steps,
    durationSeconds: settings.durationSeconds,
    maxNumber: settings.maxNumber,
    minNumber: settings.minNumber,
    operators: settings.operators,
    excludeOperandAnswers: settings.excludeOperandAnswers,
    answerFormat: settings.answerFormat,
  });
  currentSettings = settings;
  applyMascot(settings.mascot);

  unsubscribe = engine.subscribe(render);

  startScreen.hidden = true;
  gameScreen.hidden = false;

  if (autoStart) {
    engine.start();
  }
}

fillForm(currentSettings);
applyMascot(currentSettings.mascot);
if (document.readyState === "complete") {
  preloadSettingsAssets();
} else {
  window.addEventListener("load", preloadSettingsAssets, { once: true });
}

settingsForm.addEventListener("change", (event) => {
  if (
    event.target instanceof HTMLSelectElement ||
    (event.target instanceof HTMLInputElement &&
      event.target.type === "checkbox")
  ) {
    playSound("settings-input-touch.wav");
  }
  applyMascot(selectedMascot());
  const result = readForm();
  if (typeof result === "string") {
    settingsError.textContent = result;
    settingsError.hidden = false;
    return;
  }
  settingsError.hidden = true;
  currentSettings = result;
  saveSettings(currentSettings);
});

settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  playSound(Math.random() < 0.5 ? "button-click-1.mp3" : "button-click-2.mp3");
  const result = readForm();
  if (typeof result === "string") {
    settingsError.textContent = result;
    settingsError.hidden = false;
    return;
  }
  settingsError.hidden = true;
  currentSettings = result;
  saveSettings(currentSettings);
  startGameWithSettings(currentSettings, true);
});

openSettingsButton.addEventListener("click", () => {
  playSound("settings-input-touch.wav");
  stopTicking();
  if (engine) {
    engine.destroy();
    engine = null;
  }
  fillForm(currentSettings);
  gameScreen.hidden = true;
  startScreen.hidden = false;
  requestAnimationFrame(() => {
    startScreen.scrollTop = 0;
    placePreviewTreat(MASCOT_THEMES[currentSettings.mascot]);
  });
});

window.addEventListener("resize", () => {
  if (!gameScreen.hidden) placeBanana(false);
  if (!startScreen.hidden) {
    placePreviewTreat(MASCOT_THEMES[selectedMascot()]);
  }
});

restartButton.addEventListener("click", () => {
  playSound(Math.random() < 0.5 ? "button-click-1.mp3" : "button-click-2.mp3");
  if (!engine) {
    startGameWithSettings(currentSettings, true);
    return;
  }
  renderedHistoryCount = -1;
  renderedEqKey = "";
  engine.start();
});
