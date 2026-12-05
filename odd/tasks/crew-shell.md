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
| T6 | S1 | inline | pendiente — acciones del inbox de atención |
| T7 | S1 | inline | pendiente — panel de review |
| T8 | S4 | inline | pendiente — borrar las superficies de lectura que el shell reemplace |

## Log

- **L1** — Persona: "Empieza con el plan #PO. Elimina el codigo que no se necesite. Crea el que necesites. Tareas pequeñas y separadas, que sean faciles de evaluar en review"
- **L2** — Decisión: arrancar por T1 (modelo de vista puro + renderer) como slice vertical y testeable; REPL de terminal sin dependencias nuevas y Herdr sigue siendo el backend de paneles. No se borra código existente hasta que el shell lo reemplace (T8).
- **L3** — Runtime: delegación (`subagent_run`) no disponible en esta sesión; todo el trabajo se hace inline.
- **L4** — Slice: el árbol está apilado sobre `feat/captain-command`. T1+T2 suman 348 líneas propias (331+17); la rama `feat/crew-shell` difiere de `origin/main` en 3 commits / 871 líneas incluyendo el commit previo del capitán. Boundary de entrega: T2.
- **L5** — T3 añade la fase `verifying` y un `focus` (taskId + rol) derivado de runs vivos y del inbox; 98 líneas propias, 9 tests.
- **L6** — T4 añade el plan como checklist (`ShellTodoItem`), derivado de `brief.tasks`; 52 líneas propias, 10 tests.
- **L7** — T5 añade `ShellSession` y la sección Sessions (estado/backend/dead) desde `listAllSessions()`; 87 líneas propias, 11 tests.
