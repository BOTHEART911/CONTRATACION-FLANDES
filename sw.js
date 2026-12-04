/* ============================================================
   CONTRATACION-FLANDES · SERVICE WORKER DEL CACHÉ
   Entrega 5.1 (el mismo de CONTRATISTA-FLANDES, con el armazón de esta app)

   Solo el armazón de la app: HTML, CSS, JS e iconos. NADA de datos.

   Por qué NO se cachea la llamada al CORE
     En agosto, el service worker del repo viejo de contratista se
     metió en medio de la llamada a Apps Script y devolvió el HTML de
     una redirección de Google en vez del JSON: ese fue el famoso
     "Unexpected token '<'" al iniciar sesión. Aquí las peticiones que
     no sean del propio sitio se dejan pasar sin tocarlas.

   El otro service worker, firebase-messaging-sw.js, vive en su
   propio scope y no tiene nada que ver con este.
   ============================================================ */

/* El número de versión lo pone la app en un solo sitio, version.js, y de
   ahí sale también el nombre del caché: cada publicación estrena caché y
   la de antes se borra sola en 'activate'. Antes el número estaba escrito
   a mano aquí y había que acordarse de subirlo en dos archivos.

   Los navegadores revisan los scripts importados cuando comprueban si hay
   service worker nuevo, así que cambiar version.js basta para que este
   archivo se dé por cambiado. */
importScripts('./version.js');

var VERSION = 'contratacion-v' + APP_VERSION;
/* 10.1: las siete apps comparten origen (botheart911.github.io) y por tanto el
   almacén de cachés. Antes 'activate' borraba TODA caché que no fuera la suya:
   publicar una app le vaciaba la caché a las otras seis (y a las viejas de
   producción). Ahora solo se borran las de esta app. */
var PREFIJO_CACHE = 'contratacion-v20';   /* '-v20': la vieja de producción usa 'contratista-v3' y no es de esta */

/* La ruta exacta del version.js de la raíz, para distinguirlo de
   kit/version.js sin jugar con expresiones regulares. */
var RUTA_VERSION = new URL('./version.js', self.location.href).pathname;

var ARMAZON = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './js/marca.js',
  './js/app.js',
  './js/contratistas.js',
  './js/informe.js',
  './js/ayuda.js',
  './js/gestion.js',
  /* 10.2 · carga masiva */
  './js/masiva.js',
  './js/ayuda-contratos.js',
  './plantillas/PLANTILLA_CARGA_MASIVA_CONTRATISTAS.xlsx',
  './js/rehacer.js',
  './js/concepto.js',
  './js/revision.js',
  /* 5.4 */
  './js/docs-revision.js',
  './js/oficina.js',
  './js/requerimientos.js',
  './js/comunicados.js',
  './js/reporte.js',
  './js/misregistros.js',
  './js/calidad.js',
  './js/ordenes.js',
  './js/solicitudes.js',
  './js/agenda.js',
  './img/icono-32.png',
  './img/icono-180.png',
  './img/icono-192.png',
  './img/icono-512.png',
  './img/icono-mask-512.png',
  './kit/kit.js',
  './kit/base.css',
  './kit/iconos.js',
  './kit/confirmar.js',
  './kit/version.js',
  './kit/banner.js', './kit/banner.css',
  './kit/sesion.js', './kit/sesion.css',
  './kit/esqueletos.js', './kit/esqueletos.css', './kit/variacion.js', './kit/variacion.css', './kit/teayudo.js', './kit/teayudo.css', './kit/huella.js', './kit/huella.css', './kit/calidad.js', './kit/calidad.css',
  './kit/guardado.js', './kit/guardado.css',
  './kit/conexion.js', './kit/conexion.css',
  './kit/instalar.js', './kit/instalar.css',
  './kit/antidoble.js', './kit/antidoble.css',
  './kit/creditos.js', './kit/creditos.css',
  './kit/guia.js',
  './kit/avisos.js',
  './kit/bienvenida.js', './kit/bienvenida.css',
  './kit/cielo.js', './kit/cielo.css',
  './kit/visor.js', './kit/visor.css',
  './kit/listas.js',
  './kit/insights.js', './kit/insights.css',
  './kit/pastillas.js',
  './kit/personas.js', './kit/personas.css',
  './kit/formato.js', './kit/formato.css',
  './kit/perfil.js',
  /* 5.1.1 · soporte */
  './kit/adjuntos.js', './kit/adjuntos.css',
  './kit/imagenes.js',
  './kit/soporte.js', './kit/soporte.css', './kit/voz.js',
  './kit/fechas.js', './kit/fechas.css',
  /* 5.3 · revisión de cuentas */
  './kit/carrusel.js', './kit/carrusel.css',
  /* 5.4 · reporte en PDF y Excel */
  './kit/exportar.js', './kit/exportar.css', './kit/gerencial.js', './kit/informe-cuentas.js',
  /* 24/10 · el asistente de ayuda: pieza del kit, su base y su adaptador */
  './kit/asistente.js', './kit/asistente.css', './kit/gemini.js',
  './js/asistente-base.js', './js/asistente-app.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION).then(function (c) {
      /* addAll aborta entero si un solo archivo falla; se guarda uno a uno
         para que un recurso perdido no deje la app sin caché. */
      return Promise.all(ARMAZON.map(function (u) {
        /* 25/09 · 'reload': se baja de GitHub, no de la caché del navegador.
           Pages deja cada archivo 10 minutos en esa caché y el armazón NUEVO
           se llenaba con copias VIEJAS (comprobado). */
        /* 24/10 · y con ?v=<versión>: 'reload' salta la caché del navegador
           pero NO la de la red de GitHub Pages, que durante el minuto que tarda
           en propagar una publicación entregó un js/marca.js VIEJO a un armazón
           NUEVO (comprobado en CONTRATISTA). Con la versión en la dirección la
           red de Pages no tiene copia y lo pide al origen. Se guarda con la
           dirección limpia, que es la que pide la app. */
        var sello = u + (u.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(APP_VERSION);
        return fetch(new Request(sello, { cache: 'reload' })).then(function (r) {
          if (r && r.ok) return c.put(new Request(u), r);
        })['catch'](function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.map(function (k) {
        return (k === VERSION || String(k).indexOf(PREFIJO_CACHE) !== 0) ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* ============================================================
   29/09 · MODO FRESCO: LA VERSIÓN NUEVA DESDE LA PRIMERA APERTURA

   El problema (medido en Chromium con red lenta)
     Tras publicar, este service worker (el VIEJO) seguía sirviendo el
     armazón viejo desde su caché mientras el nuevo se instalaba. Con
     red lenta la instalación tardaba más que la visita: la app abría
     vieja, a los ~20 s recargaba y en la apertura siguiente volvía a
     pasar. Por fuera: "publiqué y en los teléfonos sigue la anterior".

   Lo que hace ahora
     En cada apertura (navegación) se pregunta a GitHub el número
     publicado, EN PARALELO con el index.html, sin gastar tiempo extra.
       · Si coincide con el de esta caché: todo sale de la caché (rápido).
       · Si NO coincide (hay publicación nueva y este es el viejo): esa
         apertura se sirve ENTERA de la red, archivo por archivo
         confirmado con GitHub. La persona ve lo nuevo ya, sin recargas,
         y el service worker nuevo se instala por detrás.
       · Sin internet: la caché, como siempre.
     Y le cuenta a la página qué número vio en la red (SW_RED), así la
     app no repite esa pregunta antes de hablar con el CORE.
   ============================================================ */
var ESTADO = null;   /* Promise<{red, fresco}> de la última apertura */

/* 30/09 · CON TOPE. Sin él, en un celular con mala señal esta pregunta
   podía tardar lo que la red quisiera, y TODOS los archivos de la app la
   esperaban antes de salir de la caché: la app no se pintaba. Si GitHub no
   contesta en 1,5 s se sigue con la caché (como antes del 29/09) y la
   versión nueva se ve en la siguiente apertura. */
var TOPE_VERSION = 1500, TOPE_HTML = 4000;

function conTope(promesa, ms, valor) {
  return Promise.race([promesa, new Promise(function (r) { setTimeout(function () { r(valor); }, ms); })]);
}

function versionDeLaRed() {
  return conTope(fetch(RUTA_VERSION + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
    return r.ok ? r.text() : '';
  }).then(function (t) {
    var m = /APP_VERSION\s*=\s*["']([^"']+)["']/.exec(String(t || ''));
    return m ? m[1].trim() : '';
  })['catch'](function () { return ''; }), TOPE_VERSION, '');
}

function comprobarEstado() {
  ESTADO = versionDeLaRed().then(function (red) {
    var fresco = !!red && red !== APP_VERSION;
    if (fresco && self.registration && self.registration.update) {
      try { self.registration.update()['catch'](function () {}); } catch (err) {}
    }
    return { red: red, fresco: fresco };
  });
  return ESTADO;
}

/* De la red, confirmando con GitHub (304 si no cambió); sin red, la caché. */
function deLaRed(req, red) {
  /* 24/10 · con ?v=<versión publicada>: la red de Pages no tiene copia de
     esa dirección y la pide al origen, así una apertura en pleno minuto de
     propagación no mezcla archivos nuevos y viejos. */
  var u = req.url;
  if (red && req.method === 'GET' && u.indexOf('?') < 0) u += '?v=' + encodeURIComponent(red);
  return fetch(u === req.url ? req : new Request(u, { credentials: 'same-origin' }), { cache: 'no-cache' })['catch'](function () {
    return caches.match(req).then(function (r) { return r || Response.error(); });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (err) { return; }

  /* Todo lo de fuera —el CORE, los medios, el SDK de Firebase— va directo
     a la red. El service worker no se mete en medio. */
  if (url.origin !== self.location.origin) return;

  /* El version.js de la RAÍZ nunca pasa por el caché. Ojo, es solo ese:
     kit/version.js es la pieza del kit y se cachea como cualquier script. */
  if (url.pathname === RUTA_VERSION) {
    /* <script src="version.js">: el número del armazón QUE SE ESTÁ
       SIRVIENDO (en modo fresco, el de la red) + lo que vio la red. La
       pregunta "¿hay algo nuevo?" de kit/version.js lleva ?t= y va a la red. */
    if (url.search.indexOf('t=') < 0) {
      e.respondWith((ESTADO || comprobarEstado()).then(function (s) {
        var v = s.fresco ? s.red : APP_VERSION;
        return new Response(
          'var APP_VERSION = "' + v + '";\nvar SW_FRESCO = 1;\nvar SW_RED = "' + (s.red || '') + '";',
          { headers: { 'Content-Type': 'application/javascript; charset=utf-8', 'Cache-Control': 'no-store' } });
      }));
      return;
    }
    e.respondWith(fetch(req, { cache: 'no-store' })['catch'](function () {
      return caches.match(req).then(function (r) { return r || Response.error(); });
    }));
    return;
  }

  /* El HTML siempre de la red, y a la vez la pregunta por la versión. */
  if (req.mode === 'navigate') {
    var estado = comprobarEstado();
    /* 25/09 · 'no-cache': se le pregunta a GitHub si cambió (responde 304
       si no) en vez de fiarse de la copia de 10 minutos del navegador. */
    var deRed = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then(function (r) {
      return estado.then(function (s) {
        /* en modo fresco NO se guarda: esta caché es la de la versión vieja */
        if (!s.fresco && r && r.status === 200) {
          var copia = r.clone();
          caches.open(VERSION).then(function (c) { c.put('./index.html', copia); });
        }
        return r;
      });
    });
    var enCache = function () {
      return caches.open(VERSION).then(function (c) { return c.match('./index.html'); });
    };
    e.respondWith(
      /* 30/09 · con tope: si GitHub no entrega el HTML en 4 s y esta versión
         lo tiene guardado, se abre con el guardado (no se queda en blanco). */
      conTope(deRed.then(function (r) { return { r: r }; }, function () { return { r: null }; }), TOPE_HTML, null)
        .then(function (x) {
          if (x && x.r) return x.r;
          return enCache().then(function (c) {
            if (c) return c;
            return deRed['catch'](function () { return Response.error(); });
          });
        })
    );
    return;
  }

  e.respondWith(
    /* Si el service worker se reinició a media carga, ESTADO está vacío y
       se vuelve a preguntar una vez (sin red, responde '' y sale la caché). */
    (ESTADO || comprobarEstado()).then(function (s) {
      if (s.fresco) return deLaRed(req, s.red);
      /* 29/09 · SOLO de la caché de ESTA versión. caches.match() a secas
         busca en todas y, si la de la versión anterior seguía viva (su
         borrado se cortó), servía de ahí archivos viejos con el service
         worker nuevo al mando (comprobado en Chromium). */
      return caches.open(VERSION).then(function (c) { return c.match(req); }).then(function (hit) {
        if (hit) return hit;
        /* 25/09 · Lo que no está en el armazón también se confirma con GitHub:
           tras publicar, la caché del navegador todavía guarda lo viejo. */
        return fetch(req, { cache: 'no-cache' }).then(function (r) {
          if (r && r.status === 200 && r.type === 'basic') {
            var copia = r.clone();
            caches.open(VERSION).then(function (c) { c.put(req, copia); });
          }
          return r;
        });
      });
    })
  );
});
