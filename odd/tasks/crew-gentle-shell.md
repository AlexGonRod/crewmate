# crew × Gentle Shell parity

Tres tracks de paridad con Gentle Shell (`gentle-pi` 5.1.0): visual (TUI), memoria y gestión de agentes/subagentes. Slices pequeños y revisables por separado.

## Specs

- **S1** — "lo que pido son implementanciones nuevas para que crew se parezca a genle-shell"
- **S2** — "Quiero que visualmente se parezca,uso de memoria,  y el trabajo de gestion de agentes/subagentes sea igual"
- **S3** — "autorizado" (lectura de las rutas de referencia de Gentle Shell)

## Tasks

| ID | Spec | Ruta | Commit |
|----|------|------|--------|
| T1 | S1, S2 | inline | `626a084` — tokens de tema del Gentle.json y ANSI 24-bit |
| T2 | S1, S2 | inline | `626a084` — modelo de layout (header, rail, transcript, regla del editor, barra de estado) |
| T3 | S1, S2 | inline | `9318bf4` — frame TUI (pantalla alternativa, repintado por diff, resize) y `crew shell --tui` |
| T4 | S2 | pendiente | rail real: TODOS, AGENTS, REVIEW con contadores y estados |
| T5 | S2 | pendiente | paridad de memoria: notas durables en el brief y visibles en el shell |
| T6 | S2 | pendiente | paridad de agentes/subagentes: sesiones con estado, foco, cancelación y detalle |
| T7 | S1 | inline | `9318bf4` — ADR 0051 y guía de la TUI |

## Log

- **L1** — Persona: "deja todo el flow de git limpio del proyecto /crew".
- **L2** — Persona: "Bien. Que nuevas tareas podemos implementar?".
- **L3** — Persona: "Pero, estas son tareas que se implemento antres del uso de gentle-shell? Si es asi, lo que pido son implementanciones nuevas para que crew se parezca a genle-shell".
- **L4** — Persona: "Quiero que visualmente se parezca,uso de memoria,  y el trabajo de gestion de agentes/subagentes sea igual".
- **L5** — Persona: "autorizado" (permiso para leer `/Users/alexgonzalez/.pi/agent/npm/node_modules/gentle-pi` y la instalación de Pi).
- **L6** — Referencia leída: `gentle-pi/themes/Gentle.json` (paleta y roles), `docs/gentle-shell.md` (layout fullscreen: header, rail, transcript, regla del editor, barra de estado), `docs/agent-status.md` (`gentle-shell.agent-status/v1`).
- **L7** — Decisión: la TUI entra como `crew shell --tui` (nuevo flag) para no romper el snapshot, `--live`, `--repl` ni los e2e existentes; el default cambia en un slice posterior con su ADR.
- **L8** — Restricción de la casa: cada fichero bajo 200 líneas (`max-lines`), sin dependencias nuevas; ANSI puro, I/O inyectable para tests.
- **L9** — Persona: "sigue" (continuar con la implementación de T1–T3).
- **L10** — Verificación de T1–T3: `pnpm run typecheck`, `pnpm run lint` y `pnpm test` verdes (80 archivos / 562 tests) y smoke real de `crew shell --tui` con SIGINT: exit 0, pinta la barra de estado y restaura la pantalla alternativa.
- **L11** — Entrega en dos slices encadenados, sobre presupuesto: `626a084` (462 líneas: tema, rail, layout y sus tests) y `9318bf4` (303 líneas: frame, CLI, tests, ADR y guía). El total de la rama (765 líneas) supera el presupuesto de ~400 por slice, así que se publica como PR 1 (layout, base `main`) y PR 2 (frame, base la rama de PR 1).
