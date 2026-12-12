# ADR 0051: una TUI con el lenguaje visual de Gentle Shell

## Contexto

`crew shell` nació como snapshot de texto (`renderShellSnapshot`), con un
`--live` que redibuja ese mismo texto y un `--repl` de una línea. Gentle Shell
(`gentle-pi`) es otra cosa: un frame persistente con cabecera, rail lateral,
regla del editor con la fase y barra de estado. El objetivo declarado es que
`crew` se parezca visualmente a Gentle Shell sin perder su motor determinista.

La casa impone dos restricciones: nada de dependencias nuevas (el paquete vive
con cuatro) y ningún fichero por encima de las 200 líneas efectivas de lint.

## Decisión

1. **Paleta, no tema importado.** `src/app/shell/theme.ts` traduce a ANSI 24-bit
   los tokens de `gentle-pi/themes/Gentle.json` (acento, texto, muted, borde,
   cabecera, verde/rojo de estado). Se desactiva con `NO_COLOR`, `TERM=dumb` o
   un stdout que no es TTY; el resto del código nunca escribe escapes a mano.
2. **Layout puro.** `layout.ts` convierte un `ShellSnapshot` y un tamaño de
   terminal en líneas de segmentos con rol de color; `rail.ts` construye las
   secciones TODOS, AGENTS y REVIEW en ese orden, trabajo vivo primero. Sin
   I/O, se prueba con snapshots y tamaños fijos.
3. **Frame con repintado por diff.** `frame.ts` entra en la pantalla
   alternativa, oculta el cursor, pinta solo las filas que cambiaron y las
   restaura al salir. El tamaño se resuelve en cada frame, así que un resize se
   recoge en el siguiente ciclo. Un `load` fallido pinta un frame de error y
   mantiene el bucle.
4. **Opt-in.** La TUI entra como `crew shell --tui`; el snapshot, `--live`,
   `--repl` y los e2e existentes no cambian. Convertirla en el default es un
   slice posterior con su propio ADR.
5. **I/O inyectable.** `write`, `size`, `wait` y `theme` se inyectan en tests;
   el CLI cablea `process.stdout` y `SIGINT`, igual que ya hacen `--live` y
   `--repl`.

## Consecuencias

- Por debajo de 100 columnas el rail desaparece y el cuerpo ocupa el ancho
  completo, como el modo móvil de Gentle Shell; la fase sigue en la regla del
  editor.
- El snapshot de texto sigue siendo la salida para scripts y `--json`, y la
  fuente de los tests e2e.
- Quedan pendientes, en slices separados, la paridad de memoria (notas del
  proyecto en el brief y visibles en el shell) y la de agentes/subagentes
  (estado, foco y cancelación desde la TUI).

## Referencias

- ADR 0031: backends de sesión visibles (tmux y Herdr).
- ADR 0046: la superficie de review en Herdr.
- ADR 0050: el capitán es un comando.
- `gentle-pi/themes/Gentle.json` y `gentle-pi/docs/gentle-shell.md`.
