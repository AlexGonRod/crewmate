# crew shell

Superficie de terminal unificada para el capitán: un solo cuadro con transcript, fase, plan, agentes en vivo, inbox de atención y review. Se construye en slices pequeños y revisables por separado.

## Specs

- **S1** — Plan P0 propuesto y referenciado por la persona: "Un `crew shell` de verdad. Una TUI (o envoltorio de Herdr) que una: transcript del capitán + fase actual + todo del plan + agentes en vivo + inbox de atención + review."
- **S2** — "Empieza con el plan #PO."
- **S3** — "Tareas pequeñas y separadas, que sean faciles de evaluar en review"
- **S4** — "Elimina el codigo que no se necesite."
- **S5** — "Crea el que necesites."

## Tasks

| ID | Spec | Ruta | Commit |
|----|------|------|--------|
| T1 | S1, S3, S5 | inline | 83a643e — `shell`: modelo de vista + renderer + tests |
| T2 | S1, S3 | inline | ff51550 — comando `crew shell` snapshot (`--json`) |
| T3 | S1 | inline | 8805aa9 — fase y foco desde la actividad viva |
| T4 | S1 | inline | 59f045d — plan como checklist vivo |
| T5 | S1 | inline | f6a32cb — sesiones vivas junto a los agentes |
| T6 | S1 | inline | 8f834c2 + 68e11f2 — acciones del inbox de atención (modelo, comandos y parser con tests) |
| T7 | S1 | inline | 3d2927a — panel de review en el snapshot |
| T8 | S4 | inline | hecho en `f72036a` — eliminados `crew status` y `crew captain brief`; prompts y docs apuntan a `crew shell` |
| T9 | S3, S5 | inline | f6503d3 — extracción de `shell.ts` en módulos bajo 200 líneas (cierra L10) |
| T10 | S1, S5 | inline | pendiente de commit — render vivo (`crew shell --live`) |
| T11 | S1, S5 | inline | pendiente de commit — prompt interactivo (`crew shell --repl`) |

## Log

- **L1** — Persona: "Empieza con el plan #PO. Elimina el codigo que no se necesite. Crea el que necesites. Tareas pequeñas y separadas, que sean faciles de evaluar en review"
- **L2** — Decisión: arrancar por T1 (modelo de vista puro + renderer) como slice vertical y testeable; REPL de terminal sin dependencias nuevas y Herdr sigue siendo el backend de paneles. No se borra código existente hasta que el shell lo reemplace (T8).
- **L3** — Runtime: delegación (`subagent_run`) no disponible en esta sesión; todo el trabajo se hace inline.
- **L4** — Slice: el árbol está apilado sobre `feat/captain-command`. T1+T2 suman 348 líneas propias (331+17); la rama `feat/crew-shell` difiere de `origin/main` en 3 commits / 871 líneas incluyendo el commit previo del capitán. Boundary de entrega: T2.
- **L5** — T3 añade la fase `verifying` y un `focus` (taskId + rol) derivado de runs vivos y del inbox; 98 líneas propias, 9 tests.
- **L6** — T4 añade el plan como checklist (`ShellTodoItem`), derivado de `brief.tasks`; 52 líneas propias, 10 tests.
- **L7** — T5 añade `ShellSession` y la sección Sessions (estado/backend/dead) desde `listAllSessions()`; 87 líneas propias, 11 tests.
- **L8** — T6: el modelo de acciones (`ShellActionKind`, `ShellAction`, `attentionCommand`, `parseShellAction`) ya vivía en `8f834c2`; se cierra con 45 líneas de tests en `68e11f2` que fijan el mapeo de cada estado a su comando y el contrato del parser.
- **L9** — T7 añade `ShellReviewItem` y la sección Review derivada de `brief.tasks` (risk/ci/tester/pr/advisories); 50 líneas de código y 46 de tests en `3d2927a`.
- **L10** — Deuda: `src/app/shell.ts` y `test/unit/shell.test.ts` superan el límite `max-lines` (200) desde el commit previo `8f834c2`; se añaden a la lista de excepción de `eslint.config.js` como backlog de extracción (partir en un PR aparte, con tests en verde).
- **L11** — Persona (decisión): "Diferir T8 (no borrar nada aún)". El shell es un snapshot, no un REPL, así que borrar `crew brief`/`crew status` perdería funcionalidad. T8 queda en backlog hasta que exista el REPL o el render vivo.
- **L12** — Entrega en slices (stacked). Ramas locales: `slice/01-captain-command` (98917ac, 523 líneas: 469+/54-), `slice/02-shell-snapshot` (ff51550, 348+), `slice/03-shell-live` (f6a32cb, 245+/29-), `slice/04-shell-review` (62c347d, 243+/4-). Orden: cada PR apunta a la rama anterior; `slice/01` apunta a `origin/main` (19e97c2). `slice/01` supera el presupuesto de ~400 (523) porque incluye el ADR y la guía; partirlo exige reescribir `98917ac` (docs y código mezclados), así que se reporta como overage para excepción de tamaño o para un PR de docs posterior. El push y la apertura de PRs quedan a decisión de la persona.
- **L13** — Entrega completada: la pila se fusionó a `main` por squash en orden — #13 `81fe348`, #14 `75cb723`, #15 `bb0aa4f`, #16 `68d8da5`. Retargetear cada slice a `main` tras el squash dio conflictos `add/add` en `odd/tasks/crew-shell.md`, `src/app/shell.ts`, `src/cli/main.ts` y `test/unit/shell.test.ts`; se resolvieron mergeando `main` dentro de cada slice a favor del árbol de la slice (verificado idéntico al tip previo) y push normal, sin force-push. Decisión de la persona: registrar la entrega y actualizar `feat/crew-shell`.
- **L14** — Persona autoriza T8 ("borrar crew brief y crew status") pese a L11. Se eliminan los comandos `crew status` y `crew captain brief` de `src/cli/main.ts`; `captain-prompt.ts` y `role-agents.ts` pasan a `crew shell`; los tests e2e de ambas superficies se retiran (el de aceptación verifica `counts.review` por `shell --json`); README y guía actualizados. `pnpm run typecheck`, `pnpm run lint` y `pnpm test` verdes (72 archivos / 545 tests; `verify.test.ts` falló una vez por carrera del log y pasa aislado y en la suite completa). Sin commit: ruta pequeña, queda a decisión de la persona.
- **L15** — Extracción de `shell.ts` (cierra L10): `src/app/shell/` con `types.ts`, `model.ts` (fase + snapshot), `brief.ts` (adaptador del capitán), `actions.ts` (inbox) y `render.ts`; `src/app/shell.ts` queda como barrel de re-exports, así que `src/cli/main.ts` no cambia. Tests partidos por concern en `test/unit/shell/`. Se eliminan las dos entradas de la excepción `max-lines` y todos los ficheros quedan bajo 200. Slice: 754+/738- en 13 ficheros, movimiento mecánico sin cambio de comportamiento; forma de entrega: un solo PR porque la extracción es atómica y partirla dejaría duplicación. Verificación: `pnpm run typecheck`, `pnpm run lint` y `pnpm test` verdes (75 archivos / 545 tests). Commit `f6503d3`.
- **L16** — T10, render vivo (la mitad viva que L11 esperaba para el shell): `src/app/shell/live.ts` expone `runShellLive`, un bucle con `load()` inyectado, `wait()` inyectable para tests, cursor oculto/restaurado y limpieza de pantalla por frame; una lectura fallida pinta un frame de error y sigue. CLI: `crew shell --live [--interval <segundos>]` (default 2s, mínimo 0.25s) con `SIGINT` para salir; `--json` sigue ganando y devuelve un único snapshot. Tests nuevos en `test/unit/shell/live.test.ts` (2): redibuja hasta abortar y sobrevive a un load fallido. Verificación: `pnpm run typecheck`, `pnpm run lint` y `pnpm test` verdes (76 archivos / 547 tests) más smoke real de `--live` cortando con SIGINT. El `signal` es obligatorio y el wait por defecto usa `node:timers/promises` con `{ signal }`: un abort corta la espera pendiente y el `while` sale por condición, no por excepción. Commit y push a cargo de la persona. T8 ya estaba hecho en `main` (`f72036a`); esta entrada no lo reabre.
- **L17** — T11, REPL de acciones (`crew shell --repl`): `src/app/shell/repl.ts` expone `runShellRepl`, un bucle puro con `read`/`write`/`execute`/`redraw` inyectados y `signal` obligatorio; imprime la ayuda, parsea con `parseShellAction` (el parser ya existía), ejecuta, redibuja y sobrevive a un fallo (`fallo: <motivo>`). El CLI cablea `readline` sobre stdin, `SIGINT` para salir y un ejecutor que reutiliza las puertas existentes: `answer` → `store.answerTask`, `retry` → `store.retryTask`, `accept`/`reject` → `decideTask` con `origin: 'shell'` y `authorizedBy: 'user'` (los gates de merge se respetan). `--json` sigue ganando y devuelve un snapshot. Tests nuevos en `test/unit/shell/repl.test.ts` (4). Verificación: `pnpm run typecheck`, `pnpm run lint` y `pnpm test` verdes (77 archivos / 552 tests) más smoke real: `q` cierra con exit 0, un id inexistente imprime `fallo: Task not found`, una línea desconocida no ejecuta nada y `--repl --json` devuelve un único snapshot. Commit y push a cargo de la persona.
