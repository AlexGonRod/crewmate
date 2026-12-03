# ADR 0050 — El capitán se invoca con `/crew`, no por defecto

Estado: aceptada.

## Contexto

La capa capitán se instalaba escribiendo un `AGENTS.md` en el repositorio
(ADR 0015). Ese fichero tiene una propiedad que en su momento era la virtud y
hoy es el problema: el harness lo lee en **todas** las sesiones. Instalar el
capitán equivalía a que cualquier conversación en ese repositorio usara la CLI
de `crew` sin que la persona lo pidiera.

Además, `resolveRoleAgents('captain')` trataba cualquier `AGENTS.md` como el
contrato del capitán. Un proyecto con instrucciones generales para sus agentes
veía esas instrucciones convertidas en el contrato del capitán, sin relación
con `crew`.

La persona quiere decidir cuándo entra el crew: escribir `/crew` y que ese
turno sea del capitán, no que el capitán sea el estado por defecto del
repositorio.

## Decisión

1. **El comando es la puerta.** `crew captain init` escribe
   `.opencode/commands/crew.md` (o `~/.config/opencode/commands/crew.md` con
   `--global`) y no escribe ningún `AGENTS.md`. El comando carga el contrato
   con `crew role show captain` y añade la petición de la persona con
   `$ARGUMENTS`: el capitán solo existe en la sesión donde se invoca.

2. **El modo siempre-encendido queda detrás de `--agents`.** `crew captain
   init --agents` sigue escribiendo el `AGENTS.md` histórico. No es el valor
   por defecto porque convierte el repositorio entero en capitán; se conserva
   para quien lo quiera y para no romper una instalación existente.

3. **El contrato vive en `.crew/roles/captain.md`.** `crew role init captain`
   ya no está prohibido: escribe el contrato como el de cualquier otro rol.
   `resolveRoleAgents('captain')` lee primero ese fichero y después, como
   compatibilidad, un `AGENTS.md` que empiece por `# Captain (crew)`. Un
   `AGENTS.md` genérico se ignora.

4. **El comando es un puntero, no una copia.** El markdown del comando no
   duplica el contrato: lo pide a `crew role show captain` en el momento de la
   invocación. Así el contrato tiene un solo dueño y una edición del proyecto
   llega al comando sin reinstalarlo.

## Consecuencias

- Una sesión normal del repositorio ya no usa la CLI de `crew`: el capitán es
  una decisión explícita por turno.
- El comando es específico de OpenCode (`.opencode/commands/`). Los harness que
  no leen comandos siguen usando `crew ask`/`crew chat`, que no cambian.
- Un repositorio con el `AGENTS.md` antiguo sigue comportándose como capitán
  hasta que la persona lo borre o lo sustituya por el comando; es el coste de
  no romper instalaciones existentes.
- El contrato deja de depender de un fichero que el harness auto-carga, así que
  un `AGENTS.md` general del proyecto no se confunde con el del capitán.
- `crew role list` y `crew role show captain` ahora señalan
  `.crew/roles/captain.md` como ruta preferida; la ruta `AGENTS.md` solo
  aparece cuando es el contrato legado que se está leyendo.

## Alternativas descartadas

- **Mantener `AGENTS.md` como valor por defecto.** Es exactamente el
  comportamiento que la persona no quiere: el capitán corre sin pedirlo.
- **Un alias de shell o un wrapper de `crew ask`.** No da el flujo del capitán
  dentro del agente del editor, que es donde vive la conversación.
- **Copiar el contrato dentro del comando al instalarlo.** Se separa en cuanto
  el proyecto edita su contrato; el comando pasaría a mentir.
