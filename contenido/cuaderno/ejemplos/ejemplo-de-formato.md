---
titulo: Ejemplo de formato: así se ve un artículo
subtitulo: Este texto no es un artículo. Está para mostrar cada recurso que se puede usar al escribir en Markdown, y nunca se publica.
fecha: 2026-12-04
categoria: Proceso creativo
etiquetas: [ejemplo, formato, markdown]
imagen: img/hojeos-3.jpg
imagen_alt: Un ojo dibujado con lápiz rojo
imagen_pie: Pie de la imagen principal. Fotograma de Hojeos usado solo como muestra.
destacado: sí
estado: ejemplo
---

Este es un párrafo común. El texto se escribe tal cual, separado en párrafos con una línea en blanco. Se puede marcar algo en **negrita**, en *cursiva* o ~~tachado~~, y agregar un [enlace a otra página](https://gonzalopalomequemp.github.io/).

Un segundo párrafo, para ver el espacio entre bloques y el largo de línea cómodo para leer. El ancho del texto está limitado para que la vista no tenga que recorrer renglones demasiado largos.

## Un subtítulo

Debajo de un subtítulo se sigue escribiendo normalmente. Los subtítulos ordenan el artículo y tienen su propia dirección, para enlazar directo a esa parte.

### Un subtítulo menor

- Una lista con viñetas.
- Cada elemento empieza con un guion.
- Puede tener **formato** dentro.

1. Una lista numerada.
2. Cada elemento empieza con su número.

>> Una cita destacada se ve así: grande, con una línea roja arriba, para resaltar una idea del texto.
>> — Firma de la cita (opcional)

> Una cita común queda con una línea a la izquierda y en cursiva. Sirve para citar a otra persona dentro del texto.

![Primer plano de una chica con un tapabocas estampado](img/hojeos-2.jpg "Una imagen dentro del texto, con su pie de foto. Fotograma de Hojeos usado solo como muestra.")

![Una chica con tapabocas celeste mira hacia adelante](img/hojeos-1.jpg "Una imagen ancha: ocupa más que la columna de texto."){ancha}

Un fragmento de guion se ve con el formato de la hoja:

```guion
INT. HABITACIÓN – NOCHE

Escena de ejemplo. Una persona escribe frente a una pantalla.

                    PERSONAJE
          Esto es solo una muestra de formato.
```

---

También se puede mostrar `código` dentro de un renglón o en un bloque aparte:

```
python3 herramientas/generar_cuaderno.py --vista-previa
```
