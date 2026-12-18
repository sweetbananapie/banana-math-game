# Banana Math

A small browser game built with Vite + TypeScript, without a UI framework.

## Run locally

Requires Node.js 20.19+ or 22.12+.

```bash
npm install
npm run dev
npm run build
```

## Game configuration

In `src/main.ts`:

```ts
const engine = new GameEngine({
  steps: 6,
  durationSeconds: 35,
  maxNumber: 12,
  minNumber: 1,
  operators: ["+", "-"],
});
```

- `maxNumber` limits every operand and every answer. Set it to `12` for a learner who knows number words through `twelve`.
- `minNumber` is the lowest generated operand and answer.
- `steps` is the number of correct answers required to win.
- `durationSeconds` is the total round time.
- `operators` controls allowed operations.

Every next expression starts with the previous answer.

The settings screen offers three paired themes: monkey + banana, cat + fish,
and dog + bone. Its victory preview uses the same scene layout and sprite sizes
as the game. To adjust where a treat lands, edit `landingOffset.x` and
`landingOffset.y` in `MASCOT_THEMES` in `src/main.ts`; both values are pixel
offsets from the top-left of the animal container.

## Structure

- `src/game-engine.ts` — game rules and state machine.
- `src/main.ts` — DOM rendering and event handling.
- `src/style.css` — responsive visual layout.
- `public/assets/` — animal and treat sprites used by the selectable themes.
