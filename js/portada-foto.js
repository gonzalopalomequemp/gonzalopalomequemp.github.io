/* Fotograma de fondo de la portada: uno distinto en cada visita (datos/portada.js).
   Se carga justo después de la foto, sin «defer», para cambiarla antes de que se pinte. */
(function () {
  var datos = window.PORTADA, fig = document.getElementById('portada-foto');
  if (!datos || !datos.fotos || !datos.fotos.length || !fig) return;
  var f = datos.fotos[Math.floor(Math.random() * datos.fotos.length)];
  if (f.id === datos.fotos[0].id) return; // la primera ya está en el HTML
  var b = 'img/portada/' + f.id + '-';
  var juego = function (ext) { return b + '800.' + ext + ' 800w, ' + b + '1280.' + ext + ' 1280w, ' + b + '1920.' + ext + ' 1920w'; };
  fig.querySelector('source').srcset = juego('webp');
  var im = fig.querySelector('img');
  im.srcset = juego('jpg'); im.src = b + '1280.jpg'; im.alt = f.alt;
  fig.style.setProperty('--foco', f.foco);
  var pie = fig.querySelector('figcaption');
  pie.textContent = 'Fotograma de ';
  var t = document.createElement('i'); t.textContent = f.obra; pie.appendChild(t);
  pie.appendChild(document.createTextNode(' (' + f.anio + ')'));
})();
