# ADR 0049 — Los skills se cargan por ruta, no por harness

Estado: aceptada. Complementa los ADR 0033 y 0048.

## Contexto

El ADR 0033 hizo que el crew descubriera skills y los anunciara en el brief; el
ADR 0048 añadió Pi como harness y confió en `--approve` para que Pi leyera
`.agents/skills` del worktree. Cada harness descubre roots distintos:

- OpenCode lee `.opencode/skills` y `.claude/skills`, entre otros.
- Pi lee `~/.pi/agent/skills`, `<cwd>/.pi/skills`, `~/.agents/skills` y el
  `.agents/skills` del proyecto cuando confía en él.
- Ninguno lee `skills/`, el directorio nativo de proyecto donde este repositorio
  guarda sus procedimientos, y ninguno lee los roots propietarios del otro.

El brief anunciaba los skills **sin su ruta** y con un tope de diez. Con doce
skills instalados, el undécimo (`herdr-reviewr`) nunca llegaba al agente, y los
que sí aparecían (`crew-backlog`, `crew-story`, `crew-pair`) no eran cargables
por Pi: no estaban en ninguno de sus roots. El índice del brief y lo que el
agente podía abrir no coincidían.

## Decisión

1. **`skills/` es un root de proyecto más.** `skillRoots` y `discoverSkills`
   añaden `<root>/skills` después de `.opencode/skills`, `.claude/skills` y
   `.agents/skills`, de modo que el proyecto gana un nombre repetido. No hay una
   lista de nombres: lo que se añade o se instala se descubre en el siguiente
   arranque. `findProjectRoot` lo trata como marca de proyecto.

2. **El brief y el prompt del capitán llevan la ruta absoluta de cada
   `SKILL.md`.** Se listan todos los skills descubiertos, sin tope: el tamaño lo
   decide lo que la persona tiene instalado. El agente lee el fichero cuando la
   situación encaja con la descripción.

3. **El contrato es agnóstico al harness.** Un skill es un fichero, no una
   capacidad del agente. Cualquier harness con herramienta de lectura carga la
   misma lista, sin flags propietarios, sin instalar y sin reiniciar. `--approve`
   en Pi sigue sirviendo solo para los recursos nativos del worktree; no es la
   vía por la que llegan los skills del crew.

4. **No se añaden flags por harness.** Ni `--skill` ni `--no-skills` en Pi, ni
   equivalentes en otros: atarían la lista a cada CLI y volverían a dejar fuera
   al harness que no los tuviera. Pi conserva sus defaults y sus skills de
   extensión.

## Consecuencias

- Un worker, el capitán y un tab interactivo de Herdr ven la misma lista,
  incluidos `crew-backlog`, `crew-story`, `crew-pair` y `herdr-reviewr` aunque
  no estén en `~/.agents/skills`.
- `crew skills list` y el brief coinciden; ya no hay skills anunciados que no
  se puedan abrir ni skills ocultos por el tope.
- Los skills del crew se instalan enlazados a todos los agentes (`-a '*'`), no
  solo a OpenCode, para que el mismo procedimiento sirva a Pi, Claude o el que
  uses.
- El brief crece con cada skill instalado. Es coste real y aceptado: se copia
  nombre, descripción truncada y ruta, nunca el contenido.
- Un `skills/` del proyecto que no sea de agentes puede aparecer en el índice;
  la convención de OpenCode hace que sea poco probable.

## Alternativas descartadas

- **`--skill` en Pi.** Funciona solo en Pi y obliga a repetir la lógica en cada
  harness; OpenCode, Claude y el harness `fake` no lo tienen. No es agnóstico.
- **Instalar o enlazar cada skill en todos los roots** (`.agents/skills`,
  `.opencode/skills`, `.claude/skills`, `~/.agents/skills`…) para que cada CLI
  lo descubra solo. Multiplica copias que se desincronizan y no cubre agentes
  no previstos.
- **Mantener el tope de diez.** Ocultaba `herdr-reviewr` y hacía que el brief y
  `crew skills list` dijeran cosas distintas.
- **Copiar el contenido del skill en el brief.** Lo paga cada tarea de cada
  agente y deja de ser una carga bajo demanda.
