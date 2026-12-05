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
| T1 | S1, S3, S5 | inline | pendiente — `shell`: modelo de vista + renderer + tests |
| T2 | S1, S3 | inline | pendiente — comando `crew shell` en modo snapshot (`--json`) |
| T3 | S1 | inline | pendiente — derivar la fase del capitán desde la actividad |
| T4 | S1 | inline | pendiente — renderizar el plan como todo vivo |
| T5 | S1 | inline | pendiente — agentes en vivo desde runs/sesiones |
| T6 | S1 | inline | pendiente — acciones del inbox de atención |
| T7 | S1 | inline | pendiente — panel de review |
| T8 | S4 | inline | pendiente — borrar las superficies de lectura que el shell reemplace |

## Log

- **L1** — Persona: "Empieza con el plan #PO. Elimina el codigo que no se necesite. Crea el que necesites. Tareas pequeñas y separadas, que sean faciles de evaluar en review"
- **L2** — Decisión: arrancar por T1 (modelo de vista puro + renderer) como slice vertical y testeable; REPL de terminal sin dependencias nuevas y Herdr sigue siendo el backend de paneles. No se borra código existente hasta que el shell lo reemplace (T8).
- **L3** — Runtime: `subagent_run`/delegación no disponible en esta sesión; todo el trabajo se hace inline.
