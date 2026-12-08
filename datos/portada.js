/* =========================================================
   Datos editables de la portada (index.html).
   Lo usa js/portada.js (la filmoteca se arma desde datos/cortos.json).
   ========================================================= */
window.PORTADA = {
  // Showreel: pegá la dirección de YouTube o la ruta de un .mp4 (ej.: 'video/showreel.mp4').
  // Mientras esté vacío, el botón «Ver showreel» y el reproductor no aparecen.
  showreel: '',

  // Filmoteca de la primera pantalla: ya no hay fotograma al azar.
  // El orden (el primero es el fotograma inicial: Pulseada) y el fotograma de cada corto
  // se editan en datos/cortos.json («filmoteca» y «fotograma_principal»);
  // herramientas/generar_sitio.py crea las imágenes y arma el bloque en index.html.

  // Escena oculta («post-créditos»): mientras esté vacía no aparece nada.
  // Cuando la escribas, «Fundido a negro.» del pie de la portada se vuelve un botón que la muestra.
  // Formato de guion simple, una línea por renglón:
  //   INT./EXT. … → encabezado ·  NOMBRE EN MAYÚSCULAS → personaje (la línea siguiente es su diálogo)
  //   (entre paréntesis) → acotación ·  CORTE A: (mayúsculas terminadas en «:») → transición ·  lo demás → acción.
  //   Dejá una línea en blanco entre un bloque y el siguiente.
  // Ejemplo:
  //   escenaOculta: `INT. SALA DE MONTAJE – MADRUGADA
  //
  //   Un monitor encendido. Nadie mira.
  //
  //   GONZALO
  //   (en voz baja)
  //   Una toma más.`,
  escenaOculta: ``,

  // Últimas novedades: agregá arriba lo nuevo con el mismo formato.
  // Las de «Fuera de guion» (lo último que viste y la última reseña) se suman solas desde descubrimientos.js.
  novedades: [
    { etiqueta: 'Juego', fecha: 'Noviembre 2026', titulo: 'Xunniverse ya se juega online', texto: 'Creá una sala y jugá con un amigo o contra la IA.', href: 'xunniverse/' }
  ]
};
