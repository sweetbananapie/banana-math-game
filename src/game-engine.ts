export type GameStatus = "idle" | "playing" | "won" | "lost";
export type Operator = "+" | "-";
export type AnswerFormat = "words" | "digits" | "both";

export interface GameConfig {
  /** Number of correct answers needed to win. */
  steps: number;
  /** Total round time in seconds. */
  durationSeconds: number;
  /** Upper bound for every operand AND every answer. */
  maxNumber: number;
  /** Lowest generated operand. Answers may not go below this value. */
  minNumber: number;
  /** Allowed operations. */
  operators: Operator[];
  /** Timer update interval in milliseconds. */
  tickMs: number;
  /** Exclude answers that match either operand (by value or word). */
  excludeOperandAnswers: boolean;
  /** Accepted answer formats. */
  answerFormat: AnswerFormat;
}

export interface Equation {
  left: number;
  operator: Operator;
  right: number;
  answer: number;
}

export interface GameSnapshot {
  status: GameStatus;
  equation: Equation | null;
  history: Equation[];
  completedSteps: number;
  totalSteps: number;
  remainingSeconds: number;
  progress: number;
  feedback: "correct" | "wrong" | null;
}

const DEFAULT_CONFIG: GameConfig = {
  steps: 6,
  durationSeconds: 45,
  maxNumber: 12,
  minNumber: 1,
  operators: ["+", "-"],
  tickMs: 100,
  excludeOperandAnswers: true,
  answerFormat: "words",
};

export class GameEngine {
  readonly config: GameConfig;
  private status: GameStatus = "idle";
  private equation: Equation | null = null;
  private history: Equation[] = [];
  private completedSteps = 0;
  private deadline = 0;
  private timerId: ReturnType<typeof setInterval> | null = null;
  private feedback: "correct" | "wrong" | null = null;
  private listeners = new Set<(state: GameSnapshot) => void>();

  constructor(config: Partial<GameConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    if (!Number.isInteger(this.config.steps) || this.config.steps < 1) {
      throw new Error("steps должен быть целым числом больше нуля");
    }
    if (!Number.isInteger(this.config.minNumber) || this.config.minNumber < 1) {
      throw new Error("minNumber должен быть целым числом не меньше 1");
    }
    if (
      !Number.isInteger(this.config.maxNumber) ||
      this.config.maxNumber > 9999 ||
      this.config.maxNumber < this.config.minNumber * 2
    ) {
      throw new Error(
        "maxNumber должен быть целым числом от minNumber * 2 до 9999",
      );
    }
    if (
      !this.config.operators.length ||
      this.config.operators.some((op) => op !== "+" && op !== "-")
    ) {
      throw new Error("Нужна хотя бы одна поддерживаемая операция: + или -");
    }
    if (
      this.config.operators.length === 1 &&
      this.config.maxNumber < (this.config.steps + 1) * this.config.minNumber
    ) {
      throw new Error(
        "Для одного типа операции maxNumber слишком мал для такого количества шагов",
      );
    }
  }

  subscribe(listener: (state: GameSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => this.listeners.delete(listener);
  }

  get snapshot(): GameSnapshot {
    const remainingSeconds =
      this.status === "playing" || this.status === "won"
        ? Math.max(0, (this.deadline - Date.now()) / 1000)
        : 0;
    return {
      status: this.status,
      equation: this.equation,
      history: [...this.history],
      completedSteps: this.completedSteps,
      totalSteps: this.config.steps,
      remainingSeconds,
      progress: this.completedSteps / this.config.steps,
      feedback: this.feedback,
    };
  }

  start(): void {
    this.stopTimer();
    this.status = "playing";
    this.completedSteps = 0;
    this.history = [];
    this.feedback = null;
    this.deadline = Date.now() + this.config.durationSeconds * 1000;
    const possibleStarts = Array.from(
      { length: this.config.maxNumber - this.config.minNumber + 1 },
      (_, index) => this.config.minNumber + index,
    ).filter((left) => this.hasValidOperation(left, this.config.steps - 1));
    if (!possibleStarts.length) {
      this.status = "idle";
      throw new Error(
        "С этими настройками невозможно построить цепочку примеров",
      );
    }
    this.equation = this.createEquation(
      possibleStarts[randomInt(0, possibleStarts.length - 1)],
      this.config.steps - 1,
    );
    this.timerId = setInterval(() => this.tick(), this.config.tickMs);
    this.emit();
  }

  submit(rawAnswer: string): boolean {
    if (this.status !== "playing" || !this.equation) return false;
    const trimmed = rawAnswer.trim();
    const normalizedWords = trimmed
      .trim()
      .toLowerCase()
      .replace(/[-\s]+/g, " ");
    const normalizedDigits = /^\d+$/.test(trimmed) ? Number(trimmed) : null;
    const answerWord = numberToWords(this.equation.answer);
    const accepted =
      (this.config.answerFormat === "words" ||
        this.config.answerFormat === "both") &&
      normalizedWords === answerWord;
    const acceptedDigits =
      (this.config.answerFormat === "digits" ||
        this.config.answerFormat === "both") &&
      normalizedDigits === this.equation.answer;
    if (!accepted && !acceptedDigits) {
      this.feedback = "wrong";
      this.emit();
      return false;
    }

    const completedEquation = this.equation;
    this.history.push(completedEquation);
    this.completedSteps += 1;
    this.feedback = "correct";

    if (this.completedSteps >= this.config.steps) {
      this.status = "won";
      this.equation = null;
      this.stopTimer();
    } else {
      // Chain rule: the next expression starts with the previous answer.
      this.equation = this.createEquation(
        completedEquation.answer,
        this.config.steps - this.completedSteps - 1,
      );
    }
    this.emit();
    return true;
  }

  restart(): void {
    this.start();
  }

  destroy(): void {
    this.stopTimer();
    this.listeners.clear();
  }

  private maxRightFor(
    left: number,
    operator: Operator,
    remainingAfterThis: number,
  ): number {
    const { minNumber, maxNumber, operators } = this.config;
    const reserve = operators.length === 1 ? remainingAfterThis * minNumber : 0;
    return operator === "+"
      ? maxNumber - left - reserve
      : left - minNumber - reserve;
  }

  private hasValidOperation(left: number, remainingAfterThis: number): boolean {
    return this.config.operators.some(
      (operator) =>
        this.maxRightFor(left, operator, remainingAfterThis) >=
        this.config.minNumber,
    );
  }

  private isValidAnswer(left: number, right: number, answer: number): boolean {
    if (!this.config.excludeOperandAnswers) return true;
    if (answer === left || answer === right) return false;
    const answerWord = numberToWords(answer);
    return (
      answerWord !== numberToWords(left) && answerWord !== numberToWords(right)
    );
  }

  private createEquation(left: number, remainingAfterThis: number): Equation {
    const { minNumber, maxNumber, operators } = this.config;
    if (left < minNumber || left > maxNumber) {
      throw new Error(
        `Первый операнд ${left} выходит за диапазон ${minNumber}..${maxNumber}`,
      );
    }

    const candidates: Equation[] = [];
    for (const operator of operators) {
      const maxRight = this.maxRightFor(left, operator, remainingAfterThis);
      if (maxRight < minNumber) continue;

      for (let right = minNumber; right <= maxRight; right++) {
        const answer = operator === "+" ? left + right : left - right;
        if (
          left > maxNumber ||
          right > maxNumber ||
          answer > maxNumber ||
          answer < minNumber
        ) {
          continue;
        }
        candidates.push({ left, operator, right, answer });
      }
    }

    if (!candidates.length) {
      throw new Error(
        `Невозможно сгенерировать пример для ${left}; проверьте maxNumber/minNumber/operators`,
      );
    }

    const filtered = candidates.filter((eq) =>
      this.isValidAnswer(eq.left, eq.right, eq.answer),
    );
    const pool = filtered.length ? filtered : candidates;
    return pool[randomInt(0, pool.length - 1)];
  }

  private tick(): void {
    if (this.status !== "playing") return;
    if (Date.now() >= this.deadline) {
      this.status = "lost";
      this.stopTimer();
    }
    this.emit();
  }

  private stopTimer(): void {
    if (this.timerId !== null) clearInterval(this.timerId);
    this.timerId = null;
  }

  private emit(): void {
    const state = this.snapshot;
    this.listeners.forEach((listener) => listener(state));
  }
}

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

const ONES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const TENS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

export function numberToWords(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 9999) {
    throw new RangeError("Поддерживаются целые числа от 0 до 9999");
  }
  if (value < 20) return ONES[value];
  if (value < 100) {
    const remainder = value % 10;
    return `${TENS[Math.floor(value / 10)]}${remainder ? ` ${ONES[remainder]}` : ""}`;
  }
  if (value < 1000) {
    const remainder = value % 100;
    return `${ONES[Math.floor(value / 100)]} hundred${remainder ? ` ${numberToWords(remainder)}` : ""}`;
  }
  const remainder = value % 1000;
  return `${numberToWords(Math.floor(value / 1000))} thousand${remainder ? ` ${numberToWords(remainder)}` : ""}`;
}
