// Copia la página en www/ para meterla en el APK. Es el mismo código de la web.
const fs = require('fs'), path = require('path');
const raiz = path.join(__dirname, '..'), www = path.join(__dirname, 'www');
fs.rmSync(www, { recursive: true, force: true });
for (const a of ['index.html', 'estilo.css', 'app.js', 'nativo.js', 'reglas.js', 'db.js', 'tema.js', 'version.js', 'recorte.worker.js', 'icono-192.png', 'manifest.webmanifest', 'mimimi', 'modelos', 'sonidos', 'vendor']) {
  fs.cpSync(path.join(raiz, a), path.join(www, a), { recursive: true });
}
