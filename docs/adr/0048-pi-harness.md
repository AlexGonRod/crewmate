# ADR 0048 — Harness Pi

Estado: aceptada. Complementa al ADR 0004. Complementado por el ADR 0049
(los skills llegan por ruta, no por harness).

## Contexto

crew ya ejecuta agentes con dos adaptadores de harness, `fake` y `opencode`
(ADR 0004). Pi es un coding agent instalado en la máquina que ya aparecía como
kind de Herdr para el modo interactivo (ADR 0031), pero no había adaptador de
harness: no se podía elegir `--harness pi` ni ejecutar tareas con él.

Pi encaja en el contrato existente (`contracts/harness.v1.schema.json`), con
dos diferencias que condicionan el adaptador:

- El brief de crew empieza por `---` (front matter YAML). Pi lo interpretaría
  como una opción si fuera un argumento, así que va por la entrada estándar.
  Pi antepone el stdin al primer prompt.
- Pi no tiene `--agent`. El campo `agents.<rol>.agent` no tiene equivalente y
  debe ignorarse en este harness.

`pi --print` ejecuta los prompts, escribe el texto final del asistente por
stdout y termina. `--mode json` emite JSONL con un formato propio, distinto del
JSON de opencode que `parseCaptainOutput` entiende.

## Decisión

1. **`pi` es un harness de primera clase**, registrado en
   `src/adapters/harness/registry.ts`. Su manifiesto declara
   `detect.binaries: ['pi']`, ejecución `oneshot`, prompt por `stdin` y timeout
   de 1800 segundos. El manifiesto se valida contra
   `contracts/harness.v1.schema.json`; este ADR no repite el contrato.

2. **Una tarea se lanza como `pi --print --approve`** (más `--model` cuando
   crew pasa uno). El brief viaja por stdin y el entorno exporta el mismo
   `CREW_*` que opencode (`CREW_TASK_ID`, `CREW_RUN_ID`, `CREW_PROJECT_ID`,
   `CREW_ROLE`, `CREW_WORKTREE`, `CREW_BRIEF_PATH`, `CREW_REPORT_PATH`,
   `CREW_DB_PATH`). El cwd es el worktree.

   `--approve` es deliberado: sin confianza en el proyecto, Pi ignora los
   recursos locales del worktree, incluido `.agents/skills`, y el contrato de
   rol que pide cargar los skills del proyecto dejaría de ser cierto. El
   worktree lo crea crew a partir de la rama del propio proyecto, y la
   alternativa (que Pi descarte en silencio los skills) es peor. En el chat no
   se usa `--approve`: el capitán corre en el checkout de la persona y su
   decisión de confianza le pertenece.

3. **El chat del capitán usa texto, no `--mode json`.** `buildChatLaunch`
   construye `pi --print` (más `--model` cuando viene) y añade `--session-id`
   solo si crew pasa uno. Sin sesión, el capitán recompone el historial en cada
   turno y `parseCaptainOutput` toma el stdout como respuesta, que es
   exactamente lo que necesita el chat. No se implementa el formato JSON de Pi
   para el capitán.

4. **`agents.<rol>.agent` se ignora en Pi.** No hay `--agent` que pasar; el
   campo sigue siendo válido para opencode y para la configuración compartida.

5. **`auto` mantiene el orden `opencode`, `pi`.** Quien ya tiene opencode
   instalado no cambia de harness por actualizar crew; `pi` se elige con
   `--harness pi` o con `harness`/`agents.<rol>.harness` en la configuración.

6. **Capacidades honestas.** `resume: true` porque Pi continúa sesiones con
   `--session-id`/`--continue`; `interactive: true` porque tiene TUI y kind de
   Herdr; `mcp: true` porque soporta MCP; `hooks: false` porque las extensiones
   de Pi no son los hooks del contrato de crew; `subagents: false` porque Pi no
   ofrece subagentes como capacidad del harness (una extensión puede embeber
   sesiones, pero eso no es lo que el manifiesto promete).

## Consecuencias

- `crew harness list` muestra `pi` con su disponibilidad y capacidades, y
  `crew doctor` añade el check `harness.pi` sin código nuevo.
- El mismo adaptador sirve para tareas (developer/tester) y para el capitán,
  con una ruta de texto y otra de JSON según el harness.
- El informe sigue siendo la fuente de verdad: `pi --print` puede terminar con
  código distinto de cero por un stop reason del modelo, pero el run solo pasa
  si el informe existe y valida.
- Si Pi cambia su CLI, el adaptador es el único sitio que hay que tocar; el
  núcleo y el pipeline no conocen Pi.

## Alternativas descartadas

- **Pasar el brief como argumento.** Empieza por `---` y Pi lo parsea como
  opción; además el brief puede ser grande. El stdin es el canal correcto.
- **Usar `--mode json` para el capitán.** Obligaría a escribir un segundo
  parser de eventos y a mantenerlo contra el formato de Pi; el chat ya funciona
  recomponiendo historial con texto.
- **Usar `--continue` para el chat.** Continúa la última sesión del cwd, que no
  es necesariamente la del hilo de crew. `--session-id` es la primitiva
  correcta cuando crew tiene un id.
- **Pasar `--approve` también en el chat.** Cambiaría la confianza del
  checkout de la persona sin que ella lo pida.
- **Hacer `pi` el harness por defecto o ponerlo antes que opencode en `auto`.**
  Cambia el comportamiento de quien ya usa opencode y no forma parte de este
  cambio.
