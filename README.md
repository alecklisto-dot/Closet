# Clóset

Una app para el celular que arma outfits con tu propia ropa. Le tomas una foto a cada prenda, la app la recorta y te dice qué ponerte según el clima, la ocasión y lo que usaste hace poco.

**[Abrir Clóset](https://alecklisto-dot.github.io/Closet/)**

![Clóset: tu ropa, qué ponerte hoy y qué usaste cada día](vista-previa.jpg)

## Qué puedes hacer

- **Recibir tres outfits al día,** casuales, formales o para hacer deporte, con ideas de camisetilla, correa, medias y accesorios.
- **Saber por qué combinan los colores** de cada outfit, y si alguna mezcla es arriesgada.
- **Replicar un look de Pinterest:** compartes la imagen, marcas cada prenda y la app busca lo más parecido en tu clóset, aunque esté en lavado. Te puede avisar cuando ya se pueda completar.
- **Combinar una prenda** que ya elegiste.
- **Armar tu propio outfit** pieza por pieza, empezando por la que quieras: la app pone primero lo que mejor combina.
- **No repetir:** las camisetas descansan una semana y los pantalones, después de tres usos. Puedes cambiarlo en cada prenda.
- **Apartar una prenda por hoy** si no está disponible: no se sugiere y al día siguiente vuelve sola.
- **Llevar el lavado:** marcas lo que va a la lavadora y vuelve cuando esté limpio, o solo a los 7 días.
- **Buscar en el clóset** y marcar tus favoritas.
- **Ver en el calendario** qué te pusiste cada día y corregirlo. Si usas varios outfits el mismo día, guarda cada uno aparte, con su camisetilla, correa y medias.
- **Retocar el recorte** con el dedo y tomar el color exacto con un gotero.

No pide cuenta. Las fotos y el recorte se quedan en tu celular. Solo sale tu ubicación aproximada, si quieres el clima automático.

## Instalar

1. Abre el enlace en Chrome desde tu Android.
2. En el menú de tres puntos, toca **Instalar app** o **Agregar a pantalla principal**.
3. Registra tu primera prenda con wifi: la primera vez descarga 59 MB para poder recortar. Después funciona sin internet.

Las versiones nuevas llegan solas. También puedes buscarlas en **Ajustes**.

### Como app de Android

También está como APK en [Releases](https://github.com/alecklisto-dot/Closet/releases/latest/download/closet.apk), para Android 10 o superior. Recorta sin internet desde el primer día y se actualiza desde **Ajustes**. La página y la app guardan la ropa por separado: para pasarla, guarda una copia en una y recupérala en la otra.

## Conviene saber

- Tu clóset vive solo en ese celular. Si borras los datos de Chrome, se pierde: guarda una copia desde **Ajustes**.
- Deja espacio alrededor de la prenda en la foto. Si toca la orilla, el recorte puede comerse un pedazo.

## Para desarrollar

JavaScript sin dependencias que instalar ni paso de compilación.

```sh
python -m http.server 8123
node --test reglas.test.js
```

Las reglas están en `reglas.js`, las pantallas en `app.js`, el recorte en `recorte.worker.js` y el guardado en `db.js`. Lo que solo existe en la app de Android está en `nativo.js` y en `apk/`. Para publicar las dos, sube el número en `version.js` y haz push a `main`: GitHub Actions firma el APK con los secretos `KEYSTORE_BASE64` y `KEYSTORE_PASSWORD`.

El recorte usa [ONNX Runtime](https://onnxruntime.ai) y un modelo de [U-2-Net](https://github.com/xuebinqin/U-2-Net). La letra es Familjen Grotesk. Sus licencias están junto a cada archivo.
