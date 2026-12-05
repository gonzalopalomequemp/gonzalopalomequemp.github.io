/* =========================================================
   Datos editables de la portada (index.html).
   Lo usan js/portada-foto.js y js/portada.js.
   ========================================================= */
window.PORTADA = {
  // Showreel: pegá la dirección de YouTube o la ruta de un .mp4 (ej.: 'video/showreel.mp4').
  // Mientras esté vacío, el botón «Ver showreel» y el reproductor no aparecen.
  showreel: '',

  // Fotogramas de fondo: se elige uno al azar en cada visita. Todos son de cortos propios.
  // Cada uno necesita img/portada/<id>-800/-1280/-1920 en .jpg y .webp.
  // El primero es el que figura en el HTML (se ve aunque no haya JavaScript).
  fotos: [
    { id: 'gracias-luna-1', obra: 'Gracias, Luna', anio: '2023', foco: '60% 40%', alt: 'Fotograma de Gracias, Luna: un grupo de chicos y un adulto sentados en el piso de un escenario a oscuras' },
    { id: 'hojeos-3', obra: 'Hojeos', anio: '2021', foco: '62% 50%', alt: 'Fotograma de Hojeos: un ojo dibujado con lápiz rojo' },
    { id: 'pulseada-2', obra: 'Pulseada', anio: '2020', foco: '78% 40%', alt: 'Fotograma de Pulseada: una joven de perfil frente a un televisor apagado, en penumbra' },
    { id: 'gracias-luna-2', obra: 'Gracias, Luna', anio: '2023', foco: '55% 60%', alt: 'Fotograma de Gracias, Luna: dos chicos sentados en el piso de madera de un escenario, bajo una luz cálida' }
  ],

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
