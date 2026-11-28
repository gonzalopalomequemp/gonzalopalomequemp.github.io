# Xunniverse · juego online (fase 3)

Mesa para jugar Xunniverse entre dos personas por internet o contra la IA, con el reglamento aplicado y los efectos de las 220 cartas automáticos.

- `index.html`, `style.css`: la página.
- `engine.js`: lee el texto de los efectos de las 220 cartas y los convierte en efectos que el juego entiende.
- `rules.js`: el reglamento (fases, límites por turno, costes, Resonancia, combate, efectos).
- `app.js`: la mesa, el armado de mazos y la conexión entre jugadores.
- `bot.js`: el rival controlado por la IA (Kotar).
- `data/cards.json`: las 220 cartas de la Base de datos 0.4.
- `img/`: el frente de cada carta (ORG-xxx.jpg), el dorso y el logo.
- `net.js` y `js/mqtt.min.js`: conectan a los dos jugadores a través de servidores públicos de mensajes (MQTT), así funciona en cualquier red. (`js/peerjs.min.js` ya no se usa.)

Para probar en una sola computadora: abrir dos pestañas con `?local=1` al final de la dirección.
