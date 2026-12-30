# Planillas de turnos

Web sencilla para generar el cuadrante mensual de técnicos con el ciclo **6-3**. Funciona en el navegador y no necesita instalar nada.

## Cómo se usa

1. Abre `index.html` en el navegador, o la dirección de GitHub Pages si está activada.
2. Pulsa **Importar Excel…** y elige tu cuadrante actual. La web importa el año completo del último mes del Excel. Con los dos últimos meses deduce:
   - en qué turno está cada persona (mañana, tarde o noche);
   - quién va en el 6-3 y en qué punto del ciclo está, y quién es fijo de lunes a viernes (y con qué turno: M2, T2, MT4, N2…);
   - los festivos (los días laborables en los que no trabajó el personal L-V);
   - la alternancia de guardias M / C.
3. A partir del mes siguiente, el cuadrante se genera solo. Muévete por los meses con las flechas.
4. En **Vacaciones y bajas** marca rangos de V, B, P o FI. Por defecto solo se marcan los días que a esa persona le tocaba trabajar. Las bajas no se cubren.
5. Pulsa cualquier casilla para cambiarla a mano. **Automático** la devuelve al patrón.
6. **Excel del mes** descarga el mes que estás viendo. **Excel por años…** descarga uno o varios años completos en un solo archivo, con una pestaña por mes.
7. **Imprimir** saca solo las personas, los días y las guardias, en una página A4 apaisada.
8. **Ver una persona:** en el Cuadrante, el desplegable «Ver» enseña solo a esa persona. Puedes verla en el mes o en el **año completo** (un mes por fila) e imprimirla para enviársela.
9. **Resumen anual:** días y horas trabajadas, horas de cómputo (como en el Excel), vacaciones gastadas y pendientes sobre un cupo (23 días por defecto, o uno propio por persona), bajas, permisos, faltas, días trabajados en fin de semana o festivo, y días y % en T4. Se puede descargar en Excel, y el **Excel por años** añade una pestaña de resumen delante de cada año. En naranja aparece quien se aleja más de 10 puntos de la media de su turno.
10. **Solapes de vacaciones:** en **Ajustes** se fija el máximo de personas de vacaciones a la vez por turno. Si al marcar vacaciones se supera, la web avisa antes de guardarlas, y la fila «Vacaciones M / T / N» del cuadrante sale en rojo ese día.

## Reglas que aplica

- **6-3:** cada persona rotativa trabaja 6 días y libra 3, sin cortes entre meses. El ciclo se guarda como «primer día libre», y se puede cambiar en **Personal**.
- **L-V:** trabaja de lunes a viernes, menos festivos, siempre con el mismo código. Su fila sale en azul claro.
- **Botón «HTML»:** descarga la aplicación entera en un solo archivo .html con los datos de ese momento, para abrirla en local (doble clic) sin internet. Funciona tanto desde la web como desde un archivo ya descargado. Si en ese navegador ya había datos de otro archivo local, se queda con los más recientes.
- **Deshacer / rehacer:** botones arriba a la derecha (o Ctrl+Z / Ctrl+Y). Guarda los últimos 30 cambios de la sesión: casillas, vacaciones, personal, ajustes, importaciones… Al recargar la página el historial empieza de cero.
- **Varios días a la vez:** en el cuadrante, arrastra con el ratón por los días de una persona (o pulsa un día y luego Mayús+clic en otro) y elige el código. En el móvil, pulsa el primer día y pon la fecha en «Hasta el». Por defecto se saltan sus días libres (las vacaciones solo caen en días de trabajo); las bajas (B) se ponen en todos los días.
- **Nunca más en T4 que en T2:** el objetivo de T4 de *Ajustes* es un máximo; si un día hay poca gente en un turno se ponen menos en T4 (5 → 3 en T2 y 2 en T4; 4 → 2 y 2; 3 → 2 y 1). En la fila «M4 / T4 / N4» se marca en rojo cualquier día que no lo cumpla (por cambios a mano).
- **Fin (último día):** en *Personal*, la fecha en que termina un técnico. Ese mes sale hasta ese día y desde el mes siguiente ya no aparece (cuadrante, Excel, resumen). Su cupo de vacaciones de ese año es proporcional. Vacío = sigue en plantilla.
- **Corregir vacaciones a mano:** en el *Resumen anual*, la casilla «Vacaciones» de cada persona se puede editar. Se guarda como ajuste sobre lo calculado (sale «+N a mano»), así lo que marques después en el cuadrante sigue sumando. Vacía = vuelve a lo calculado.
- **V y VA:** «V» son vacaciones del año en que caen; «VA» (mismo rojo que V) son vacaciones del año anterior disfrutadas este año (p. ej. en enero de 2027 pero del cupo de 2026). En el resumen anual, las VA cuentan para el año anterior y no gastan cupo del año en curso (columna «VA de …»).
- **Teletrabajo (TT):** solo aparece en el selector de los coordinadores. Cuenta como día trabajado (horas incluidas) y sale en lila; el resumen anual tiene columna «Teletrabajo».
- **Coordinadores:** sección aparte bajo la noche. Trabajan de lunes a viernes por la mañana, menos festivos: siempre M2 (en *Personal* se puede cambiar a M4 o a alternar M2/M4 según su semana de guardia). No cuentan en los totales de técnicos ni en el reparto T2/T4. Del Excel se importan sus vacaciones y bajas (la sección «Coordinador Servicio» tras las guardias).
- **Festivos:** el calendario oficial de 2027 de la Comunidad de Madrid ya viene cargado (Decreto 82/2026, BOCM 01/10/2026), junto con los locales de Madrid capital (San Isidro y la Almudena). Se pueden editar en **Ajustes**.
- **Terminales:** cada día van a la T4 3 personas de mañana (M4), 2 de tarde (T4) y 2 de noche (N4), y el resto a la T2. MT4 va aparte. Las cifras se cambian en **Ajustes**. Quien ya está en T4 sigue en T4 mientras dura su bloque. Para cubrir los huecos se elige a quien menos T4 ha hecho en las últimas 4 semanas, así el reparto queda equilibrado.
- **Fecha de alta:** se toma del primer día con datos de cada persona en el Excel, y se puede cambiar en **Personal**. Antes de esa fecha no se le ponen turnos, y si empezó durante el año su cupo de vacaciones es proporcional (por ejemplo, alta el 5 de octubre con 23 días de cupo da 6 días).
- **Guardias:** cambian cada semana, de lunes a domingo.
- **Totales:** HT son los días trabajados más las bajas, como en el Excel original. Horas = HT × 8.

## Usarla sin internet

- **Instalarla como aplicación:** en la web, ve a **Ajustes → Usar sin internet → Instalar**. También puedes usar el menú del navegador: «Instalar aplicación» en Chrome o Edge, o «Añadir a pantalla de inicio» en Android y en iPhone (desde Safari). Queda un icono y funciona sin conexión. Cuando hay internet se actualiza sola.
- **Un solo archivo:** descarga `dist/planillas-turnos.html` desde **Ajustes** y ábrelo con doble clic. Lleva todo dentro, también la librería de Excel. No se actualiza solo.
- **Desde el código:** descarga el repositorio (*Code → Download ZIP*) y abre `index.html`.

Después de cambiar el código hay que regenerar el archivo único con `python3 tools/build_single.py`. Los iconos se generan con `python3 tools/make_icons.py`.

## Datos y privacidad

Todo se guarda en el `localStorage` de tu navegador. No se envía nada a ningún servidor. Desde **Ajustes → Descargar copia de seguridad** puedes guardar un `.json` para pasarlo a otro ordenador o navegador.
El `.gitignore` impide subir `.xlsx` y `.json` al repositorio, porque llevan los nombres del personal.

## Archivos

- `index.html`, `css/styles.css`: la interfaz.
- `js/engine.js`: el motor del cuadrante (ciclo, terminales, guardias y totales).
- `js/importer.js`: lee el Excel.
- `js/exporter.js`: genera el `.xlsx`.
- `sw.js`, `manifest.webmanifest`, `icons/`: instalación como aplicación y uso sin conexión.
- `dist/planillas-turnos.html`: la aplicación en un solo archivo (generado).
- `lib/exceljs.min.js`: [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0 (licencia MIT), incluida para que funcione sin internet.
