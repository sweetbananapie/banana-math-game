import { GameEngine, numberToWords, type GameSnapshot } from "./game-engine";
import "./style.css";

const engine = new GameEngine({
  steps: 1,
  durationSeconds: 35,
  maxNumber: 12,
  minNumber: 1,
  operators: ["+", "-"],
});

const app = document.querySelector<HTMLDivElement>("#app")!;
let latestState: GameSnapshot = engine.snapshot;

app.innerHTML = `
  <main class="game">
    <header class="hud">
      <div class="progress-wrap">
        <span class="progress-caption" id="step-label">0 / 6</span>
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
      </div>
      <div class="timer" id="timer">
        <span class="timer-clock" aria-hidden="true"></span>
        <strong id="time-label">00:35</strong>
      </div>
    </header>

    <section class="play-area" id="play-area">
      <div class="chain-scroll" id="chain-scroll">
        <div class="chain-stage" id="chain-stage">
          <div class="chain" id="chain" aria-label="Math examples"></div>
          <div class="monkey-wrap" id="monkey-wrap">
            <img src="/assets/monkey-reference.png" alt="A happy monkey" />
          </div>
          <img class="flying-banana" id="flying-banana" src="/assets/banana-bunch.png" alt="" />
        </div>
      </div>
      <div class="finish-message" id="finish-message" aria-live="polite"></div>
    </section>

    <footer class="footer-bar">
      <p class="hint" id="hint">Write the number in English.</p>
      <button class="start-button" id="restart-button" type="button">START</button>
    </footer>
  </main>
`;

const $ = <T extends HTMLElement>(selector: string) =>
  app.querySelector<T>(selector)!;
const restartButton = $("#restart-button") as HTMLButtonElement;
const chainScroll = $("#chain-scroll");
const chainStage = $("#chain-stage");
const chain = $("#chain");
const monkeyWrap = $("#monkey-wrap");
const banana = $("#flying-banana") as HTMLImageElement;

let renderedHistoryCount = -1;
let renderedStatus: GameSnapshot["status"] | null = null;
let renderedEqKey = "";

function eqKey(
  eq: { left: number; operator: string; right: number } | null,
): string {
  return eq ? `${eq.left}${eq.operator}${eq.right}` : "";
}

function formatTime(seconds: number): string {
  return `00:${String(Math.ceil(seconds)).padStart(2, "0")}`;
}

/**
 * Координаты внутри .chain-stage:
 * - для чётного примера (2-й, 4-й, 6-й -> 1-based even) банан слева от элемента
 * - для нечётного примера (1-й, 3-й, 5-й -> 1-based odd) банан справа от элемента
 * - при won — к обезьянке
 */
function placeBanana(animate: boolean): void {
  const stageRect = chainStage.getBoundingClientRect();
  const bananaSize = banana.offsetWidth || 92;
  const gap = 14;

  let targetX = stageRect.width / 2 - bananaSize / 2;
  let targetY = stageRect.height - bananaSize - 16;
  let angle = -18;

  if (latestState.status === "won") {
    const mRect = monkeyWrap.getBoundingClientRect();
    // Слева снизу от спрайта, примерно на уровне рук (подстрой коэффициенты под свой PNG)
    targetX = mRect.left - stageRect.left - bananaSize * 0.1;
    targetY = mRect.top - stageRect.top + mRect.height * 0.7 - bananaSize * 0.5;
    angle = -28;
  } else {
    const rows = chain.querySelectorAll<HTMLElement>(".equation-row");
    const lastRow = rows[rows.length - 1];
    if (lastRow) {
      const rRect = lastRow.getBoundingClientRect();
      const humanNumber = rows.length; // 1-based: 1, 2, 3...
      const isEven = humanNumber % 2 === 0;

      targetX = isEven
        ? rRect.left - stageRect.left - bananaSize - gap
        : rRect.right - stageRect.left + gap;
      targetY = rRect.top - stageRect.top + rRect.height / 2 - bananaSize / 2;
      angle = isEven ? -18 : 18;
    }
  }

  if (!animate) banana.classList.add("instant");
  banana.style.setProperty("--banana-x", `${targetX}px`);
  banana.style.setProperty("--banana-y", `${targetY}px`);
  banana.style.setProperty("--banana-rot", `${angle}deg`);
  if (!animate) {
    void banana.offsetHeight;
    banana.classList.remove("instant");
  }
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
  row.className = `equation-row ${isEvenHuman ? "is-even" : "is-odd"} ${active ? "active" : "solved"} ${isNew ? "is-new" : ""}`;

  const eq = document.createElement("div");
  eq.className = "equation";
  eq.innerHTML = `
    <span>${numberToWords(item.left)}</span>
    <b class="operator">${item.operator}</b>
    <span>${numberToWords(item.right)}</span>
    <b class="equals">=</b>
  `;

  if (active) {
    const input = document.createElement("input");
    input.className = "inline-answer-input";
    input.type = "text";
    input.autocomplete = "off";
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.placeholder = "?";
    input.disabled = latestState.status !== "playing";

    input.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      if (latestState.status !== "playing") return;

      const correct = engine.submit(input.value);
      if (correct) {
        input.value = "";
      } else {
        input.select();
      }
    });

    eq.appendChild(input);
  } else {
    const span = document.createElement("span");
    span.className = "answer-word";
    span.textContent = numberToWords(item.answer!);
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
    // Превращаем прошлую активную строку в решённую без пересоздания всей цепочки
    if (state.history.length > renderedHistoryCount) {
      for (let i = renderedHistoryCount; i < state.history.length; i++) {
        const solvedItem = state.history[i];
        const existingActive = chain.querySelector<HTMLElement>(
          ".equation-row.active",
        );
        if (existingActive) {
          const solvedRow = createEquationRow(solvedItem, i, false, false);
          existingActive.replaceWith(solvedRow);
        } else {
          chain.appendChild(createEquationRow(solvedItem, i, false, false));
        }
      }
    }

    // Обновляем или добавляем активный пример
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
    // Стартовую позицию ставим без анимации, перелёт при ответе/победе — с анимацией
    const shouldAnimate = !fullReset && changedStep && state.status !== "idle";
    placeBanana(shouldAnimate);
  });
}

function render(state: GameSnapshot): void {
  const prevStatus = renderedStatus;
  latestState = state;

  $("#step-label").textContent =
    `${state.completedSteps} / ${state.totalSteps}`;
  $("#progress-fill").style.width = `${state.progress * 100}%`;
  $("#time-label").textContent = formatTime(state.remainingSeconds);
  $("#timer").classList.toggle(
    "urgent",
    state.remainingSeconds <= 10 && state.status === "playing",
  );
  $("#play-area").classList.toggle("won", state.status === "won");
  $("#play-area").classList.toggle("lost", state.status === "lost");

  syncChain(state, prevStatus);

  const playing = state.status === "playing";
  restartButton.classList.toggle("visible", !playing);
  restartButton.textContent =
    state.status === "idle"
      ? "START"
      : state.status === "won"
        ? "PLAY AGAIN"
        : "TRY AGAIN";

  const hint = $("#hint");
  if (state.status === "won") {
    $("#finish-message").textContent = "YUMMY!";
    hint.textContent = "The monkey got its banana!";
    hint.className = "hint correct";
  } else if (state.status === "lost") {
    $("#finish-message").textContent = "TRY AGAIN";
    hint.textContent = "The monkey is still waiting for its banana.";
    hint.className = "hint wrong";
  } else if (state.feedback === "wrong") {
    hint.textContent = "Not quite. Try again!";
    hint.className = "hint wrong";
  } else if (state.feedback === "correct") {
    hint.textContent = "Great! Keep going.";
    hint.className = "hint correct";
  } else {
    hint.textContent = "Write the number in English.";
    hint.className = "hint";
  }
}

window.addEventListener("resize", () => placeBanana(false));

restartButton.addEventListener("click", () => {
  renderedHistoryCount = -1;
  renderedEqKey = "";
  engine.start();
});

engine.subscribe(render);
