# Guía de uso de `crew`

`crew` es un orquestador de agentes: tú le dices **qué** quieres, el motor
determinista se encarga del **cómo** (worktree aislado, agente, verificación,
tester, commit, pull request, gates) y tú decides **cuándo** se acepta un
cambio.

Esta guía es la ruta corta para working con él. No es la referencia completa
(eso es el [README](../README.md) y los ADR en `docs/adr/`), es el "haz esto,
esto es lo que pasa".

---

## 1. Instalación (una vez)

```sh
cd /ruta/al/repo/crew
pnpm install
pnpm build
npm link          # deja `crew` en el PATH, apuntando a este repo
```

`npm link` crea un enlace global: el comando `crew` **ejecuta el código de este
repo**, así que después de cambiar código solo necesitas:

```sh
pnpm build        # reconstruye dist/crew.js
```

> Si mueves o borras el repo, el enlace global se rompe. Rehaz `npm link` o
> instala el paquete de otra forma.

Comprueba que todo está en su sitio:

```sh
crew doctor      # base de datos, harnesses, paths, worktrees
crew version
```

---

## 2. Configuración global

La configuración global vive en `~/.config/crew/config.yaml` y afecta a todos
los proyectos. No hace falta editar el YAML a mano:

```sh
crew config show                      # lo que hay y lo que se está usando
crew config set harness opencode      # el harness por defecto
crew config set timeout_seconds 900   # timeout por tarea
crew config set scheduling.concurrency 2
crew config set scheduling.mode parallel
crew config path
```

Claves que se pueden fijar: `harness`, `timeout_seconds`, `delivery`,
`review.max_iterations`, `scheduling.concurrency`, `scheduling.mode` y
`agents.{developer,tester}.{harness,agent,model}`.

Cada rol (`developer`, `tester`, `captain`) puede llevar su propio harness,
agente y modelo; si no, usa el global:

```sh
crew config set agents.developer.model openrouter/anthropic/claude-sonnet-5.5 # el modelo del developer
crew config set agents.tester.harness opencode                              # el harness del tester
crew config set agents.captain.agent captain                                # el agente del capitán
crew config set agents.captain.model openrouter/anthropic/claude-sonnet-5.5 # el modelo del capitán
```

El `harness` es el adaptador (`fake`, `opencode`, `pi`), `agent` es el nombre del
agente en ese harness y `model` es el modelo con el que corre.

### Presets de agentes (declarativos)

Un preset agrupa, con un nombre, los overrides por rol, para que puedas
cambiar de "combo" de agentes sin editar el YAML a mano cada vez. Se escribe
directo en el `config.yaml` global o en el `.crew/config.yaml` del proyecto:

```yaml
# ~/.config/crew/config.yaml  (o .crew/config.yaml del proyecto)
preset: cheap          # qué preset está activo
presets:
  cheap:
    agents:
      developer:
        harness: opencode
        model: opencode/glm-5.3-flash-free
      tester:
        harness: opencode
        model: opencode/glm-5.3-flash-free
  premium:
    extends: cheap     # hereda y puede sobrescribir campo a campo
    agents:
      developer:
        model: openrouter/anthropic/claude-sonnet-5.5
```

Reglas:

- `preset: <nombre>` selecciona el preset activo. La precedencia es
  **CREW_PRESET (variable de entorno) > `preset` del proyecto > `preset` de
  global**. Sin selección, el comportamiento es exactamente el de hoy.
- El preset activo se aplica campo a campo sobre los `agents.<rol>.*` ya
  configurados: sobrescribe lo que defina y respeta lo que no toque
  (`crew config set` gana en los campos que el preset no menciona).
- `extends: <otro-preset>` hereda del preset base y el hijo gana campo a
  campo (también cadenas de extends y `extends` entre capas: si dos capas
  definen el mismo nombre, gana el del proyecto).
- Un preset que no existe o es inválido (no es objeto, `extends` roto o en
  bucle) se omite entero con un aviso por stderr: el run sigue con la
  configuración actual, nunca se tumba.

```sh
CREW_PRESET=premium crew task queue <id>   # fuerza el preset de env
```

Los presets se aplican en el mismo punto donde el pipeline lee
`agents.<rol>.{harness,agent,model}`.

---

## 3. El bucle de trabajo

### 3.1 Registrar un proyecto

```sh
cd /ruta/al/proyecto
git init                      # el proyecto tiene que ser un repo
crew init                     # escribe .crew/config.yaml
crew project add . --name mi-proyecto
```

`crew init` detecta el harness, la metodología y los comandos de verificación
de la toolchain (package.json con test/lint/typecheck, Cargo, Go, Python,
Makefile). Edita `.crew/config.yaml` si la detección no acierta o falta algo:

```yaml
schema: crew.project/v1
name: mi-proyecto
default_branch: main
methodology: spec
verify:
  - npm test
  - npm run lint
```

Sin `verify`, el gate de verificación bloquea el merge (por diseño: no se
acepta lo que no se ha comprobado) — de ahí el aviso del CLI al terminar
`crew init` sin detección.

### 3.2 Crear y ejecutar una tarea

```sh
crew task create --project mi-proyecto \
  --title "Añadir GET /health" \
  --request "añade un endpoint de salud que devuelva 200 y el estado" \
  --brief "Devuelve 200 y un JSON con el estado" \
  --methodology spec

crew task run tsk_... --harness auto
crew task run tsk_... --harness pi      # forzar Pi, aunque opencode esté instalado
```

`--request` son las palabras de la persona, sin retocar: el brief del worker las
lleva literales, antes del objetivo. Sin `--request` la CLI rechaza la tarea
(`REQUEST_REQUIRED`); `--no-request` solo es para herramientas que no hablan con
nadie. Lo normal es que la tarea la cree el capitán (`crew ask`).

Con el harness `opencode` o `pi`, el brief (que empieza por `---` de YAML) llega
al agente por la entrada estándar, no como argumento: el agente lo lee y deja el
informe en el worktree. En `pi`, `--print` devuelve la respuesta final en texto y
`agents.<rol>.agent` se ignora porque Pi no tiene `--agent`.

O encola y deja que el daemon la coja:

```sh
crew task queue tsk_...
crew daemon run --once      # procesa lo que haya en la cola
```

### 3.3 La autoridad del merge

Un gate no es "los checks pasan": es **quién tiene la autoridad para
firmar**. Son tres cosas y se resuelven en orden:

1. **La ruta** (en `.crew/config.yaml` del proyecto) dice cuánto rigor
   técnico exige el trabajo:

   ```yaml
   delivery:
     mode: no-mistakes      # no-mistakes | direct-PR | local-only
     yolo: false
   ```

   - `no-mistakes`: verificación + tester independiente + CI + PR.
   - `direct-PR`: PR sin reviewer independiente (la vía rápida).
   - `local-only`: todo el rigor, pero la rama aterriza en local.

2. **La autoridad** decide quién firma. Sin `yolo`, solo una persona fusiona.
   Con `yolo`, el capitán fusiona lo verde y en alcance por su cuenta.

3. **El veto** es absoluto: `yolo` no autoriza un PR rojo, ni un check
   requerido sin reportar, ni un cambio de riesgo `high`. Esos tres escalan
   siempre.

Tu firma es el artefacto que deja la revisión en el editor, no una palabra.

### 3.4 Revisión proporcional (opcional, ADR 0040)

Por defecto el tester independiente corre en todas las tareas. Si tu proyecto
lo declara, el motor puede saltárselo cuando hay señal objetiva de sobra:

```yaml
# .crew/config.yaml del proyecto
verify:            # imprescindible: sin verificación no hay dispensa
  - pnpm test
review:
  mode: proportionate
```

La regla es determinista y fail-closed: solo se salta el tester cuando la
verificación pasa en verde y el riesgo pre-commit (medido sobre el diff del
worktree antes del commit) es `low`. Señal ausente, binarios, ficheros no
medibles o riesgo medio/alto → corre el tester. Cada decisión queda como
artefacto `review_route` (evento `review.routed`), se ve en `task show` junto
al riesgo, y `crew metrics` agrega cuántos runs del tester te ha ahorrado la
política. El humano de la revisión decide igual: la ruta solo quita un run LLM,
no un gate.

### 3.5 Revisar y decidir

Cuando la tarea llega a `review` (y solo entonces), se abre en tu editor:

```sh
crew task review tsk_...
```

El buffer lleva el brief, el riesgo, los gates y el diff. Escribes:

```
crew-decision: accept      # o reject
crew-reason: encaja con el brief
```

- `accept` → mergea pasando los gates (verificación + tester + CI).
- `reject` → la tarea vuelve a la cola con tu motivo, y el agente lo recibe.
- Si cierras sin escribir nada → **no pasa nada**. El valor por defecto nunca
  es aceptar.

El editor se elige con `CREW_EDITOR` > `VISUAL` > `EDITOR` > `nvim`.

### Revisar desde reviewr (herdr-reviewr)

Si la revisión la haces con el plugin **herdr-reviewr** de Herdr (comentas el
diff por líneas en su pane y con `s` los comentarios llegan al input del
agente), el pegado es una decisión cuando lleva una línea `crew-decision:`:

```
crew-decision: reject
Fix each comment, then run the tests.
- el caso 404 no está cubierto
```

El agente que lo recibe la registra con `crew task decision` (ADR 0043), que
aplica los mismos gates que el buffer: los comentarios verbatim quedan como
feedback para el developer en el siguiente intento (`--reject`), o el merge
se ejecuta con la misma autorización que en el editor (`--accept`). Sin esa
línea, el pegado es conversación, no una decisión.

```sh
crew task decision tsk_... "comentarios verbatim" --reject --by alex --origin herdr-reviewr
crew task decision tsk_... --accept --by alex --origin herdr-reviewr
```

### Abrir el tab de reviewr al llegar a review

Crew puede abrir ese pane por ti, sobre el worktree de la tarea y no sobre tu
checkout principal (ADR 0046). Es opt-in por proyecto: en `.crew/config.yaml`

```yaml
review:
  herdr_tab: reviewr        # off (por defecto) | reviewr | <plugin-id>
```

- Al entrar en `review` (desde el daemon o `crew task run`) se ejecuta
  `herdr plugin pane open --plugin <id> --entrypoint pane --placement tab
  --cwd <worktree> --no-focus`.
- Si Herdr no está disponible, el plugin no está instalado o el comando falla,
  la tarea sigue en `review` y el event log anota `review.surface_failed`; el
  tab es una comodidad, nunca un gate.
- Si ya hay un pane del plugin en ese worktree, se enfoca en vez de abrir otro.
- `crew task review <id> --herdr` abre el tab bajo demanda (por ejemplo si lo
  cerraste) sin abrir el editor. Usa `off`/ausente para no abrir nada.

No hace falta activar `auto_open` del plugin: crew abre el pane explícitamente
porque los eventos de worktree de Herdr no ven los worktrees que crew crea con
`git worktree add`. Con el tab abierto, la decisión sigue enviándose igual que
en la sección anterior (`crew-decision:` + `crew task decision`).

### Ver los cambios de una tarea en vivo

Antes de firmar puedes servir el worktree de la tarea y revisar el cambio
funcionando, sin mergear ni tocar tu checkout principal (ADR 0044). Declara en
`.crew/config.yaml` cómo se sirve el proyecto:

```yaml
preview:
  command: npm run dev -- --port {port}
  port: 4321            # opcional; base, por defecto 4321
```

`{port}` se sustituye por el puerto asignado; si el comando no lo contiene,
crew exporta `PORT=<puerto>`. Después:

```sh
crew task preview tsk_...          # arranca y espera a que responda
crew task show tsk_...             # imprime "Preview: http://localhost:4321"
crew task preview tsk_... --stop   # para el proceso y limpia el registro
```

`crew task review` enseña la URL en la cabecera del buffer si la preview está
viva; si no, dice cómo arrancarla. El comando es idempotente: repetirlo devuelve
la misma URL sin duplicar el proceso. `crew task clean` la para antes de borrar
el worktree, y un workspace remoto (`runner.repo_path`) no admite preview
(`PREVIEW_UNSUPPORTED_REMOTE`).

Con dos tareas independientes en review a la vez cada una tiene su worktree, su
rama y su preview en un puerto distinto (4321, 4322…): puedes revisar ambas en
paralelo sin que se pisen. Las ramas ya no comparten ficheros; si dos tareas
comparten fichero, no eran independientes y merecen un único PR encadenado.

### 3.6 Preguntas del agente

Si el agente necesita una decisión, la tarea pasa a `waiting_input`:

```sh
crew task answer tsk_...        # abre el editor con las preguntas
crew task answer tsk_... --text "usa el adaptador que ya existe"
```

---

## 4. El daemon (y por qué como servicio)

El daemon es el que recoge las tareas encoladas, las ejecuta y aplica los
reintentos. Como servicio del sistema sobrevive al cierre de la terminal:

```sh
crew service install        # launchd en macOS, systemd --user en Linux
crew service status
crew service logs --lines 50
crew service uninstall
```

Sin servicio, `crew daemon run` en otra terminal vale, pero se muere al
cerrarla.

Políticas útiles:

```sh
crew daemon run --concurrency 2 --scheduling parallel
crew daemon run --max-attempts 3 --backoff 60   # reintentos con backoff
```

El daemon es silencioso por defecto: solo imprime su resumen por tarea
(`Task <id>: ...`) y no vuelca la consola de los workers en tu terminal. La
salida completa del developer y del tester la tienes en el log del run
(`crew task show tsk_...`). Si quieres verla en vivo mientras corre, es
opt-in con `--stream`; en modo `--json` el daemon sigue callado, muestre o
no stream. `crew task run` no cambia: muestra la salida del agente salvo
`--quiet`.

---

## 5. Ver el agente trabajar

```sh
crew task run tsk_... --session herdr    # o --session tmux, o --session auto
crew sessions list
```

Con **Herdr**, la sesión es un workspace etiquetado `crew-<taskId>-<rol>`: lo
ves en tu TUI, con su estado real (`working`, `blocked`, `done`, `idle`), y
puedes entrar. Con **tmux**, es una sesión `crew-<taskId>-<rol>` y se abre con
`tmux attach -t <nombre>`.

`auto` (el default) usa Herdr si su servidor está corriendo y cae a tmux si no.

### La TUI del shell (`crew shell --tui`)

```sh
crew shell --tui              # pantalla completa; ctrl-c para salir
crew shell --tui --interval 0.5
```

Toma el lenguaje visual de Gentle Shell (`gentle-pi`): cabecera con el proyecto
y los contadores, rail con TODOS, AGENTS y REVIEW, regla del editor con la fase
viva y barra de estado con la rama y el lease. Entra en la pantalla alternativa
y solo repinta las filas que cambian, así que no ensucia el scrollback; por
debajo de 100 columnas el rail desaparece y el cuerpo ocupa todo el ancho.
`--json` sigue ganando y devuelve un único snapshot, y `crew shell` sin flags
mantiene el snapshot de texto. Ver ADR 0051.

### Modo interactivo de agente (Herdr)

Si quieres que cada subagente sea un agente vivo en su propio tab, actívalo
en el proyecto o por entorno (el default es batch y no cambia nada):

```yaml
# .crew/config.yaml
session:
  interactive: true
```

```sh
CREW_SESSION_INTERACTIVE=1 crew task run tsk_...
CREW_SESSION_INTERACTIVE=1 crew daemon run
```

Cada tarea abre UN tab en el workspace compartido `crew-sessions` con
`cwd` = worktree y 3 panes: developer (agente interactivo del harness del
run, `--kind opencode` con OpenCode y `--kind pi` con Pi) en el pane superior
izquierdo, tester en el pane inferior izquierdo, y la columna derecha
reservada al reviewer (el pane del plugin de review se abre ahí al entrar en
review). Nada roba el foco del pane desde el que se lanza. Un harness sin
kind de Herdr (por ejemplo `fake`) falla con un error claro antes de crear el
tab. El modo llega al flujo normal del orquestador: el daemon y las tareas en
cola lo aplican sin `--session` por tarea, y un `--session` explícito sigue
ganando. La prompt solo apunta al brief, al worktree y al informe por ruta
absoluta; el run termina cuando el informe existe y parsea y el agente queda
`idle`/`done`. `blocked` y el timeout fallan con el extracto de `agent read`
y cierran solo el tab de la tarea, nunca el workspace compartido. Un run
correcto deja el agente `idle` en su pane y el tab vivo para el review.
`crew sessions list` enseña el kind real del agente y su tab mientras corren.

Ver ADR 0031 y ADR 0047.

---

## 6. El capitán (hablar con el crew)

El capitán es el agente principal. `crew` lo lanza con un prompt que ya trae su
contrato, el contexto del proyecto y la petición tal cual la escribiste:

```sh
crew ask "añade un endpoint de salud, con tests"   # un turno
crew ask "..." --follow                            # pide, ejecuta y cuéntame
crew chat                                          # conversación multi-turno
```

`crew ask` te devuelve la respuesta del capitán (suele crear y encolar la
tarea). Con `--follow` el motor drena la cola y lanza un turno de seguimiento:
el capitán te cuenta en qué quedó y responde las preguntas que dejen los
workers (`--rounds`, por defecto 2). Si el daemon ya está corriendo, no compite
con él y te lo dice.

`crew chat` mantiene el hilo: con `opencode` continúa la sesión; con cualquier
otro harness el historial se recompone en cada turno. `pi` responde en texto
(`--print`) y usa `--session-id` solo cuando crew le pasa uno. `/exit` para
salir. En cada turno el capitán ve las tareas que esperan respuesta y puede
contestarlas con `crew task answer <id> --text "<respuesta>"`.

El capitán usa la CLI determinista, no edita código y no mergea sin tu firma.
Si quieres que la conversación viva dentro de tu editor, instala el comando
`/crew`:

```sh
crew captain init          # escribe .opencode/commands/crew.md
crew captain init --global # o en ~/.config/opencode/commands/crew.md
crew shell                 # estado, plan y atención en una sola vista
crew shell --live          # la misma vista redibujándose hasta Ctrl-C
crew shell --repl          # acciones (answer/accept/reject/retry) sin salir
```

Escribe `/crew <petición>` y esa sesión concreta actúa como capitán. El comando
es opt-in a propósito: una sesión normal no usa `crew` hasta que lo pides.

Con `crew captain init --agents` se escribe un `AGENTS.md` en su lugar; el
harness lo lee en todas las sesiones, así que el repositorio entero se comporta
como capitán por defecto. Es el modo antiguo y solo tiene sentido si lo quieres
siempre.

El contrato se ajusta por proyecto con `crew role init captain`, que escribe
`.crew/roles/captain.md` (`crew role show captain` te dice de dónde sale). Un
`AGENTS.md` que empiece por `# Captain (crew)` se sigue leyendo como
compatibilidad; un `AGENTS.md` normal no se confunde con el contrato del
capitán.

---

## 7. Varias tareas de golpe (planes)

```yaml
# plan.yaml
schema: crew.plan/v1
tasks:
  - key: api
    title: Añadir GET /health
    brief: Implementa el endpoint de salud
    acceptance:
      - Devuelve 200
  - key: docs
    title: Documentar el endpoint
    brief: Actualiza el README
    depends_on:
      - api
```

```sh
crew plan validate plan.yaml
crew plan apply plan.yaml --queue
```

El motor respeta las dependencias y lanza en paralelo lo que puede.

---

## 8. Skills y conocimiento del proyecto

Los skills son los procedimientos que solo aplican en una situación
concreta: revisar, mergear, decidir si algo es una investigación.

```sh
crew --json skills list      # los que ven tus agentes
```

El brief de cada agente lleva los skills disponibles, así que puede cargarlos
cuando la situación lo pide. Los del crew se instalan como cualquier otro
skill del ecosistema:

```sh
npx skills add AlexGonRod/crewmate --skill crew-review -a opencode
```

| Skill | Para qué |
| --- | --- |
| `crew-review` | revisar una tarea y decidir accept/reject en el editor |
| `crew-merge-authority` | cuándo fusionar sin preguntar y qué escala siempre |
| `crew-guidelines` | dónde vive cada hecho y la regla de un solo dueño |
| `crew-memory` | escribir, corregir y podar la memoria del proyecto |
| `crew-scout` | cuándo investigar en vez de construir |
| `crew-backlog` | partir una idea en historias verticales antes de crear tareas |
| `crew-story` | refinar una historia con criterios y plan listos para `crew task create` |
| `crew-pair` | emparejarse en un worktree manual: test rojo, código mínimo y commit de la persona |
| `stow` | barrer la sesión y archivar lo aprendido |
| `herdr` | usar el CLI de Herdr desde una sesión del crew |
| `herdr-reviewr` | convertir un envío del plugin reviewr en una decisión de crew |

### El `stow`

Al cerrar una sesión con trabajo hecho, el skill `stow` barre lo que se
aprendió y lo archiva donde toca: la memoria del proyecto (convenciones,
decisiones, trampas), las tareas (lo que queda abierto) o `.stow-notes.md`
(la reserva privada). Pregunta una vez si el destino es ambiguo y cierra con
un veredicto honesto de qué se capturó y qué no.

### El `herdr`

Cuando el crew lanza a un agente con `--session herdr` (o `auto` con el
servidor de Herdr arrancado), el agente vive en un pane y puede usar el CLI
de Herdr: leer la salida de panes vecinos, esperar a que otro agente termine,
crear layout. El skill `herdr` (adaptado del de herdrdev/herdr) le enseña
cómo y le pone los límites del crew: los workspaces `crew-<taskId>-<rol>` no
se tocan (el motor registra ahí el código de salida), los `herdr agent ...`
no gobiernan workers del crew y los hallazgos se reportan por el contrato,
no por el pane. Con `--session tmux` la skill queda inactiva: su gate exige
`HERDR_ENV=1` y no pasa.

## 9. Los contratos de rol

Cada rol de `crew` tiene un contrato con la forma de un `AGENTS.md`: reglas
duras por prioridad, procedimiento, definición de terminado y qué se
reporta. Viaja en el brief del agente, así que siempre se lee.

```sh
crew --json role list                  # contratos y de dónde salen
crew --json role show tester           # el contrato del tester
crew --json role init tester           # lo escribe en el proyecto, para editarlo
```

| Rol | Sus reglas duras |
| --- | --- |
| `developer` | no escribe fuera de su worktree, no toca el pipeline, nada hecho sin evidencia, no se sale del brief |
| `tester` | no modifica el código, no confía en el informe del developer, verifica él mismo, rechaza con un hallazgo bloqueante |
| `scout` | solo lee, el informe es el entregable, no arregla "de paso" |
| `captain` | habla con la persona, opera la CLI, no edita código y no mergea sin firma |

Si un proyecto quiere otra disciplina, `crew role init <rol>` escribe el
contrato en `.crew/roles/<rol>.md` y ese manda sobre el del motor. El del
capitán también se edita así; no hace falta un `AGENTS.md` (ADR 0050).

## 10. Memoria del proyecto

Notas durables que llegan al brief de cada agente (convenciones, decisiones,
trampas):

```sh
crew memory add --project mi-proyecto --kind convention \
  --title "Commits en inglés" --body "Usamos imperative mood."
crew memory search "commits" --project mi-proyecto
crew memory sync --project mi-proyecto
```

`crew memory sync` sincroniza la memoria con el repositorio: importa de y
exporta a `.crew/memory.json`, que se commitea con el proyecto, así la
memoria viaja también con las máquinas y las revisiones de código.

---

## 11. Investigación sin cambios

```sh
crew scout --project mi-proyecto --title "Cómo funciona el cache" \
  --brief "Investiga y documenta"
```

Un `scout` no toca código: produce un informe y termina en `review`.

---

## 12. Workers remotos

Si el host remoto tiene el repo, el worktree, el commit y el push ocurren
allí:

```yaml
# .crew/config.yaml del proyecto
runner:
  host: builder@server
  repo_path: /srv/repos/mi-proyecto
  worktree_root: /srv/worktrees
```

```sh
crew task run tsk_... --host builder@server   # sobrescribe el host
crew doctor                                   # comprueba que el host responde
```

Sin `repo_path`, el host remoto tiene que ver la misma ruta del worktree
(sistema de archivos compartido).

---

## 13. Panel web

```sh
crew ui --port 4173
```

Solo lectura: resumen, tareas, gates, riesgo, CI. Bind a `127.0.0.1`.

---

## 14. Referencia rápida

| Quiero… | Comando |
| --- | --- |
| Hablar con el capitán | `crew ask "<petición>" [--follow]` / `crew chat` |
| Ver el estado | `crew shell` |
| Ver una tarea (y su petición) | `crew task show <id>` |
| Ver el progreso en lenguaje claro | `crew progress <id>` |
| Ejecutar una tarea | `crew task run <id> --harness auto` |
| Revisarla en el editor | `crew task review <id>` |
| Verla en vivo antes de firmar | `crew task preview <id>` / `--stop` |
| Aceptarla desde la terminal | `crew task merge <id>` |
| Rechazarla | `crew task reject <id> "motivo"` |
| Responder al agente | `crew task answer <id>` |
| Procesar la cola | `crew daemon run --once` |
| Ver el log de eventos | `crew events --follow` |
| Ver las sesiones | `crew sessions list` |
| Instalar el servicio | `crew service install` |
| Comprobar el estado local | `crew doctor` |

---

## 15. Problemas frecuentes

**"verification is none" y no deja mergear.** El proyecto no tiene comandos
`verify`. Añádelos a `.crew/config.yaml`.

**"merge authority: the captain must authorize".** Sin `yolo`, el merge lo
firma una persona: `crew task review <id>` (abre el diff en el editor) o
`crew task merge <id>` después de una revisión previa. Con `yolo: true` en la
config del proyecto, el capitán puede fusionar lo verde sin preguntar.

**"head matches the reviewed commit: the branch moved after the review".**
Alguien empujó commits nuevos a la rama después de la revisión aprobada, y el
motor no los firma. Haz un ciclo nuevo de revisión (o `crew task review <id>`)
o, si los revisaste tú, `crew task merge <id> --force`.

**"commit hygiene gate blocked the delivery".** El cambio lleva ficheros
prohibidos (`.env`, claves, `__pycache__/`, artefactos generados) o un secreto
en las líneas nuevas. Quita esos ficheros del cambio; si tu proyecto tiene
rutas legítimas que caen en la lista, añade las tuyas a
`hygiene.extra_blocked_paths` o desactiva patrones con
`hygiene.disable_default_patterns: true` en `.crew/config.yaml`.

**"CI is configured but no check has reported".** El CI todavía no ha
reportado. Espera a que reporte: ese veto no se salta con `yolo`.

**"Another daemon holds the lease".** Ya hay un daemon corriendo. `crew
daemon status` para verlo; `crew service status` si es el servicio.

**El agente no arranca con `--session herdr`.** El servidor de Herdr no está
corriendo: `herdr` en otra terminal. Con `--session tmux` funciona igual.

**Una tarea se queda en `failed`.** `crew task show <id>` trae `lastError` y
`crew events --task <id>` el historial. Si el fallo es de cuota o proveedor,
`lastError` incluye el estado y el modelo (por ejemplo, `rate limited (429) on
openrouter/...`). Si es reintentable: `crew task retry <id>`.

**"FATAL ERROR: Ineffective mark-compacts".** Memoria insuficiente en el
proceso del agente: sube `--timeout` no ayuda, pero `--max-iterations` bajo y
`--concurrency 1` sí.

**Quiero empezar de cero con un proyecto.** `crew project add`, `crew task
clean <id> --force` para los worktrees, y `crew doctor` para ver qué queda.

---

## 16. Cómo se desarrolla `crew`

```sh
pnpm test          # 260 tests
pnpm typecheck
pnpm lint
pnpm build         # reconstruye dist/crew.js (necesario tras npm link)
```

Estructura:

| Ruta | Qué hay |
| --- | --- |
| `src/app/` | El motor: pipeline, daemon, merge, review, sessions, workspace |
| `src/adapters/` | Harnesses (fake, opencode, pi) y el backend de procesos |
| `src/store/` | SQLite, eventos, informes, memoria |
| `src/git/`, `src/forges/` | Git y forjas (GitHub, GitLab) |
| `src/cli/main.ts` | La CLI |
| `docs/adr/` | Las decisiones, con su porqué |
| `docs/roadmap.md` | El estado de las fases |

Si cambias una decisión con consecuencias, escribe un ADR: es más rápido
que leer el código dentro de seis meses.
