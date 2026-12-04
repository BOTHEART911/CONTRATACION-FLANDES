/* ============================================================
   CONTRATACION-FLANDES · APP
   Ecosistema Flandes · Fase 5, entregas 5.1 a 5.4

   Lo que entra en esta entrega
     · La entrada con documento y contraseña (roles CREADOR y REVISOR;
       el DEV entra a todo).
     · El inicio con la misma cara de CONTRATISTA-FLANDES: franja con
       cielo, tu foto, un resumen vivo de los contratos y los accesos
       por bloques.
     · La vista CONTRATISTAS (vive en contratistas.js).
     · 5.2: agregar contratista, adición, cesión y suspensión (gestion.js),
       cada una con su ruta y su permiso (CREADOR; el REVISOR solo mira).

     · 5.3: REVISAR CUENTAS (revision.js): la lista de lo que el
       supervisor ya revisó, el detalle en pestañas con el visor y el
       carrusel del kit, la bitácora que se guarda sin decidir y la
       decisión (aprobar o devolver) a nombre del supervisor.

     · 5.4: REQUERIMIENTOS (requerimientos.js), COMUNICADOS
       (comunicados.js) y REPORTE DE CONTRATACIÓN (reporte.js), con las
       piezas comunes en oficina.js. Y la revisión abre los documentos
       mucho más rápido (docs-revision.js).
     (Soporte entró en la 5.1.1, en el menú del perfil.)

   Reglas que se respetan aquí (las mismas de Contratista)
     · Todo dato de la hoja pasa por K.esc antes de entrar al HTML.
     · La app no conoce ninguna URL: todo sale de marca.js.
     · Modo oscuro de serie (el botón vive en el banner).
     · Abrir la app es UNA llamada al CORE ('inicio').
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var M = window.MARCA || {};
  var app = K.id('app');

  var YO = null;          /* quién entró */
  var ARRANQUE = null;    /* lo que trajo 'inicio' */

  /* ══════════════ el arranque, en UNA sola llamada ══════════════ */

  /*
   * 5.3.1 · LA PÁGINA EN BLANCO. Apps Script responde con una redirección a
   * googleusercontent cuya llave es de UN solo uso; a veces llega vencida y
   * Google devuelve un 404 en HTML aunque el servidor ya contestó. 'inicio'
   * solo lee, así que se reintenta una vez sin preguntarle nada a nadie.
   * Solo se reintenta lo que no escribe.
   */
  function leer(accion, datos, veces) {
    return K.pedir(accion, datos || {}, { ms: 60000 })['catch'](function (e) {
      var red = e && (e.codigo === 'RESPUESTA_NO_JSON' || e.codigo === 'SIN_RED' || e.codigo === 'TIEMPO' || e.codigo === 'SERVIDOR' || e.codigo === 'RED_LENTA');
      if (red && (veces || 0) < 1) return leer(accion, datos, (veces || 0) + 1);
      throw e;
    });
  }

  /* conEsqueleto: solo al abrir la app. Cuando lo pide una vista que ya está
     pintada (el inicio, la lista), NO se reemplaza la pantalla: era lo que la
     dejaba en blanco si 'inicio' fallaba (el esqueleto se llevaba el saludo
     y al quitarlo no quedaba nada). */
  /*
   * 7.0 · RENDIMIENTO (medido el 23/09 con datos reales)
   *   · Cada viaje a Apps Script cuesta 1,6 a 2,2 s de transporte. Entrar eran
   *     DOS viajes seguidos (login + inicio): ahora el login trae el arranque
   *     (pre.arranque) y se ahorra uno entero.
   *   · 'inicio' ya no trae la lista de contratistas (1,2 s de servidor y
   *     68 KB): se pintan los botones y el RESUMEN DE CONTRATOS se llena en
   *     segundo plano, como en CONTRATISTA.
   */
  function arranque(conEsqueleto, pre) {
    var yaVino = pre && pre.arranque ? pre.arranque : null;
    /* 25/09 · al abrir con la sesión ya iniciada: se pinta YA con el último
       arranque guardado y el viaje al CORE se hace por detrás */
    var recordado = (!yaVino && conEsqueleto && K.recuerdo) ? K.recuerdo.leer() : null;
    var quitar = (!yaVino && !recordado && conEsqueleto && K.piezas.esqueletos && app)
      ? K.piezas.esqueletos.poner(app, { forma: 'ficha', cuantos: 1, sitio: 'reemplaza', espera: 'Entrando' })
      : function () {};

    return (yaVino ? Promise.resolve(yaVino) : recordado ? Promise.resolve(recordado) : leer('inicio', { conLista: false, selloAsistente: selloAsistente() })).then(function (d) {
      ARRANQUE = d;
      YO = d.yo || YO;
      if (d.personas && K.piezas.personas) K.piezas.personas.cargar(d.personas);
      /* 24/10 · ASISTENTE: la base viaja SOLO si cambió su sello y queda en el teléfono */
      if (d.asistente && d.asistente.temas && K.piezas.asistente) K.piezas.asistente.base(d.asistente.temas, d.asistente.sello);
      if (d.push && K.piezas.avisos && K.piezas.avisos.configurar) K.piezas.avisos.configurar(d.push);
      if (d.config && K.piezas.guia) K.piezas.guia.configurar(d.config);   /* guías rápidas: el id del PDF de cada app llega en la configuración pública */
      if (d.config && K.piezas.creditos && K.piezas.creditos.configurar) K.piezas.creditos.configurar(d.config);
      /* un CORE viejo (sin la 7.0) todavía manda la lista: se aprovecha */
      if (d.contratistas && window.CONTRATISTAS) window.CONTRATISTAS.recibir(d.contratistas);
      /* la lista sale YA, en paralelo con el pintado del inicio */
      else if (window.CONTRATISTAS && window.CONTRATISTAS.cargar && !(pre && pre.refresco)) window.CONTRATISTAS.cargar()['catch'](function () {});
      if (K.recuerdo) { if (recordado) setTimeout(refrescarArranque, 30); else K.recuerdo.guardar(d); }
      quitar();
      return d;
    }, function (e) {
      quitar();
      throw e;
    });
  }
  /* 25/09 · el 'inicio' de verdad, por detrás: se aplica, se guarda y, si la
     persona sigue en el inicio, se vuelve a pintar con lo nuevo. */
  /** 24/10 · el sello de la base del asistente que ya tiene el teléfono */
  function selloAsistente() { return (K.piezas.asistente && K.piezas.asistente.selloGuardado()) || ''; }

  function refrescarArranque() {
    leer('inicio', { conLista: false, selloAsistente: selloAsistente() }).then(function (d) {
      return arranque(false, { arranque: d, refresco: true });
    }).then(function () {
      var v = String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'inicio';
      if (v === 'inicio') enrutar();
    }, function (e) {
      var m = String((e && e.message) || '');
      if (/SESION|SIN_SESION/.test((e && e.codigo) || '') || (/sesi[oó]n/i.test(m) && /(venci|no valida|no válida|inicia)/i.test(m))) {
        try { K.piezas.sesion.salir(true); } catch (x) {}
      }
    });
  }


  K.listo(function () {
    registrarSW();
    if (K.piezas.instalar) K.piezas.instalar.vigilar();
    if (K.piezas.version) K.piezas.version.vigilar();

    var puerta = K.piezas.bienvenida
      ? K.piezas.bienvenida.abrir({
          titulo: 'Contratación',
          sub: M.MUNICIPIO || 'Alcaldía de Flandes',
          imagen: M.APP_ICON || 'img/icono-512.png'
        })
      : Promise.resolve('saltada');

    puerta.then(function () {
      K.piezas.sesion.entrar({
        titulo: 'CONTRATACIÓN',
        sub: 'Ingresa con tu documento y contraseña',
        imagen: M.APP_ICON || 'img/icono-512.png',
        arranqueEnLogin: true,   /* 7.0: el login trae el inicio en el mismo viaje */
        datosArranque: function () { return { conLista: false, selloAsistente: selloAsistente() }; },   /* 24/10 · y el sello del asistente */
        comprobar: function (login) { return arranque(true, login).then(function (d) { return d.yo; }); },
        alEntrar: arrancar
      });
      /* 24/10 · el asistente también en la entrada (olvidé mi contraseña,
         cómo instalo la app), sin datos de estado */
      if (K.piezas.asistente && window.CONTRATACION_ASISTENTE && !K.token()) {
        K.piezas.asistente.enEntrada(window.CONTRATACION_ASISTENTE.entrada);
      }
    });
  });

  function registrarSW() {
    if (!('serviceWorker' in navigator)) return;
    /* 25/09 · updateViaCache 'none': sw.js toma su número de version.js y,
       sin esto, el navegador revisaba version.js en su caché de 10 minutos
       y no se enteraba de la publicación: el service worker nuevo no se
       instalaba y la app seguía con el armazón viejo. */
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })['catch'](function () {});
  }

  function arrancar(yo) {
    YO = yo || {};
    if (K.piezas.asistente) K.piezas.asistente.salirEntrada();   /* 24/10 */
    montarBanner();

    if (K.piezas.avisos) {
      K.piezas.avisos.autoActivar();
      K.piezas.avisos.alLlegar(function (a) {
        K.aviso(a.titulo ? (a.titulo + ': ' + a.cuerpo) : a.cuerpo, 'info', 6000);
      });
    }

    if (window.AYUDA) {
      window.AYUDA.configurar(function () {
        return { yo: YO, arranque: ARRANQUE, lista: window.CONTRATISTAS ? window.CONTRATISTAS.todas() : [], revision: window.REVISION || null,
                 reqs: window.REQS || null, comus: window.COMUS || null, reporte: window.REPORTE || null };
      });
    }

    if (window.GESTION) {
      window.GESTION.configurar({ app: app, puede: puede, irA: irA, errorCaja: errorCaja });
    }
    /* 10.2 · carga masiva (archivo compartido con ADMIN-FLANDES) */
    if (window.MASIVA) window.MASIVA.configurar({ app: app, puede: puede, irA: irA, errorCaja: errorCaja });

    if (window.REVISION) {
      window.REVISION.configurar({
        app: app, puede: puede, irA: irA, errorCaja: errorCaja,
        /* el número del inicio sigue a la lista sin otro viaje */
        alCambiar: function (n) { if (ARRANQUE) ARRANQUE.porRevisar = n; }
      });
    }

    /* 5.4 · las tres vistas de oficina */
    var cOf = { app: app, puede: puede, irA: irA, errorCaja: errorCaja,
                esDev: function () { return K.norm((YO && YO.rol) || '') === 'DEV'; } };
    if (window.REQS) window.REQS.configurar(cOf);
    if (window.COMUS) window.COMUS.configurar(cOf);
    if (window.REPORTE) window.REPORTE.configurar(cOf);
    if (window.INFORME) window.INFORME.configurar(cOf);   /* 27/10 · informe del contratista */
    /* 06/10 · MIS REGISTROS: lo que hizo cada persona, para descargarlo */
    if (window.MISREGISTROS) window.MISREGISTROS.configurar({ app: app, errorCaja: errorCaja, nombreApp: 'Contratacion' });
    if (window.AGENDA) window.AGENDA.configurar({ modo: 'CONTRATACION', app: app, errorCaja: errorCaja });   /* 15/10 */
    if (window.CALIDAD) window.CALIDAD.configurar({ app: app, errorCaja: errorCaja, nombreApp: 'Contratación' });   /* 10/11 */
    if (window.ORDENES) window.ORDENES.configurar({ app: app, errorCaja: errorCaja });   /* 04/12 · Excel de órdenes de pago y egresos */
    /* 26/09 · SOLICITUDES de los contratistas: el número del inicio sigue a la bandeja sin otro viaje */
    if (window.SOLICITUDES) window.SOLICITUDES.configurar({ app: app, puede: puede, irA: irA, errorCaja: errorCaja,
      alCambiar: function (n) { if (ARRANQUE) ARRANQUE.solicitudes = n; } });

    if (window.CONTRATISTAS) {
      window.CONTRATISTAS.configurar({
        app: app,
        puede: puede,
        irA: irA,
        errorCaja: errorCaja,
        recargarTodo: function () { return arranque(false); }   /* ya no se usa para la lista (7.0) */
      });
    }

    K.cuando('kit:foto', function (r) {
      YO.imagen = r.url || '';
      K.piezas.banner.perfil({ foto: r.foto || '' });
      var cara = document.querySelector('.saludo .kit-perfil-cara');
      if (cara && K.piezas.perfil) cara.parentNode.replaceChild(caraPerfil(), cara);
    });

    /* 28/09 · sin foto de perfil: se le pide UNA vez con el modal de la foto
       ("Ahora no" la pospone 7 días). Espera a que no haya otro modal abierto. */
    if (K.piezas.perfil && K.piezas.perfil.invitar) {
      setTimeout(function () { K.piezas.perfil.invitar({ nombre: YO.nombre || '', foto: YO.imagen || '' }); }, 2500);
    }

    window.addEventListener('hashchange', enrutar);
    enrutar();
  }

  /* ══════════════ permisos ══════════════
   * Lo que se pinta sale de las vistas que el CORE dice que este rol puede
   * abrir (llave PERMISOS de CONFIG). El CORE vuelve a comprobarlo en cada
   * llamada: esconder un botón no es la seguridad, es la cortesía. */
  function puede(vista) {
    if (vista === '*') return true;   /* 06/10 · MIS REGISTROS: cada quien ve lo suyo (lo filtra el CORE) */
    var r = K.norm((YO && YO.rol) || '');
    if (r === 'DEV') return true;   /* DEV va siempre solo; con varios roles el CORE ya manda la unión de sus vistas */
    var v = (YO && YO.vistas) || [];
    for (var i = 0; i < v.length; i++) if (K.norm(v[i]) === K.norm(vista)) return true;
    return false;
  }

  function miFoto(ancho) {
    return K.miniDrive ? K.miniDrive(YO.imagen || '', ancho || 200) : (YO.imagen || '');
  }

  function abrirFoto() {
    if (!K.piezas.perfil) return;
    K.piezas.perfil.abrir({ nombre: YO.nombre || '', foto: miFoto(512) });
  }

  function caraPerfil() {
    return K.piezas.perfil.cara(YO.nombre || '', miFoto(200), {
      tam: 66, fotoActual: function () { return miFoto(512); }
    });
  }

  function montarBanner() {
    K.piezas.banner.montar({
      titulo: 'Contratación',
      nombre: YO.nombre || '',
      rol: rolLegible(YO.rol),
      foto: miFoto(200),
      menu: [
        { texto: 'Foto de perfil', al: abrirFoto },
        { texto: 'Actualizar contraseña', al: function () { K.piezas.sesion.cambiarClave(); } },
        { texto: 'Instalar la app', al: function () { K.piezas.instalar.abrir(); } },
        /* 5.1.1 · soporte en TODAS las apps: se guarda en la hoja SOPORTE
           (la responde ADMIN) y avisa al grupo de desarrollo por WhatsApp */
        /* guías rápidas: el PDF de esta app (carpeta GUÍAS RÁPIDAS de Drive) */
        { texto: 'Mis registros (descargar lo que hice)', al: function () { irA('misregistros'); } },
        { texto: 'Descargar guía rápida', al: function () { if (K.piezas.guia) K.piezas.guia.descargar('CONTRATACION'); } },
        { texto: 'Soporte', al: function () { if (K.piezas.soporte) K.piezas.soporte.abrir({ vista: vistaActual() }); } },
        { texto: 'Cerrar sesión', al: salir, peligro: true }
      ]
    });
    if (K.piezas.cielo) K.piezas.cielo.soloFondo(document.querySelector('.kit-banner'));
  }

  /* 25/09: una persona puede tener varios roles ("REVISOR,CREADOR"): se muestran los dos */
  function rolLegible(r) {
    var l = String(r || '').split(/[,+\/]/).map(function (x) { return K.norm(x); }).filter(Boolean);
    if (l.indexOf('DEV') >= 0) return 'DEV · Desarrollo';
    if (!l.length) return 'Contratación';
    return l.join(' · ') + ' · Contratación';
  }

  function salir() {
    if (K.piezas.avisos) K.piezas.avisos.olvidar();
    if (K.piezas.insights) K.piezas.insights.quitar();
    if (K.piezas.asistente) K.piezas.asistente.olvidar();   /* 24/10 · la conversación no pasa a otra sesión */
    if (window.CONTRATISTAS) window.CONTRATISTAS.olvidar();
    if (window.REVISION) window.REVISION.olvidar();
    if (window.REQS) window.REQS.olvidar();
    if (window.COMUS) window.COMUS.olvidar();
    if (window.REPORTE) window.REPORTE.olvidar();
    if (window.INFORME) window.INFORME.olvidar();
    if (window.MISREGISTROS) window.MISREGISTROS.olvidar();
    if (window.AGENDA) window.AGENDA.olvidar();
    if (window.SOLICITUDES) window.SOLICITUDES.olvidar();
    vistaInicio._reporte = false;
    K.piezas.sesion.salir();
    location.hash = '';
  }

  /* ══════════════ vistas ══════════════ */

  var VISTAS = {
    inicio: vistaInicio,
    contratistas: function (sub) { window.CONTRATISTAS.lista(sub); },
    contratista: function (sub) { window.CONTRATISTAS.detalle(sub); },
    informe: function (sub) { window.INFORME.vista(sub); },   /* 27/10 */
    /* 5.2 */
    agregar: function (sub) { window.GESTION.agregar(sub); },   /* 26/09 · sub = documento que pidió acceso */
    adicion: function (sub) { window.GESTION.adicion(sub); },
    cesion: function (sub) { window.GESTION.cesion(sub); },
    suspension: function (sub) { window.GESTION.suspension(sub); },
    terminacion: function (sub) { window.GESTION.terminacion(sub); },   /* 01/12 */
    editar: function (sub) { window.GESTION.editar(sub); },   /* 5.5 */
    masiva: function () { window.MASIVA.vista(); },            /* 10.2 */
    /* 5.3 */
    revisar: function () { window.REVISION.lista(); },
    cuenta: function (sub) { window.REVISION.detalle(sub); },
    /* 5.4 */
    requerimientos: function () { window.REQS.vista(); },
    comunicados: function () { window.COMUS.vista(); },
    reporte: function () { window.REPORTE.vista(); },
    misregistros: function () { window.MISREGISTROS.vista(); },   /* 06/10 */
    agenda: function () { window.AGENDA.vista(); },               /* 15/10 */
    calidad: function () { window.CALIDAD.vista(); },             /* 10/11 · calidad del primer filtro */
    ordenes: function () { window.ORDENES.vista(); },             /* 04/12 · Excel de órdenes de pago y egresos */
    /* 26/09 */
    solicitudes: function () { window.SOLICITUDES.vista(); }
  };

  var titulos = {
    inicio: 'Contratación',
    contratistas: 'CONTRATISTAS',
    contratista: 'DETALLES DEL CONTRATISTA',
    informe: 'INFORME DEL CONTRATISTA',
    agregar: 'AGREGAR CONTRATISTA',
    adicion: 'ADICIÓN',
    cesion: 'CESIÓN',
    suspension: 'SUSPENSIÓN',
    terminacion: 'TERMINACIÓN ANTICIPADA',
    editar: 'EDITAR CONTRATO',
    masiva: 'CARGA MASIVA',
    revisar: 'REVISAR CUENTAS',
    cuenta: 'REVISIÓN DE CUENTA',
    requerimientos: 'REQUERIMIENTOS',
    comunicados: 'COMUNICADOS',
    reporte: 'REPORTE',
    misregistros: 'MIS REGISTROS',
    agenda: 'AGENDA DE REVISIÓN',
    calidad: 'CALIDAD DEL PRIMER FILTRO',
    ordenes: 'ÓRDENES DE PAGO Y EGRESOS',
    solicitudes: 'SOLICITUDES'
  };

  /* El permiso de cada vista (llave PERMISOS de CONFIG). El CORE lo vuelve
     a exigir en cada llamada: esto solo evita pintar lo que no se puede. */
  var PERMISO = {
    contratistas: 'contratistas', contratista: 'contratistas', informe: 'contratistas',
    agregar: 'agregarContratista', masiva: 'agregarContratista', adicion: 'adicion', cesion: 'cesion', suspension: 'suspension', terminacion: 'adicion', editar: 'editarContratista',
    revisar: 'revisarCuentas', cuenta: 'revisarCuentas',
    requerimientos: 'requerimientos', comunicados: 'comunicados', reporte: 'reporte',
    misregistros: '*',
    agenda: '*',   /* 15/10 · solo consulta */
    calidad: 'calidadSupervision',   /* 10/11 · permiso nuevo, se asigna en ADMIN */
    ordenes: 'reporte',              /* 04/12 · mismo permiso del REPORTE (el CORE lo exige igual) */
    solicitudes: 'solicitudes'
  };

  function irA(v) { location.hash = '#/' + v; }

  /** El nombre de la vista donde está la persona: va en la solicitud de soporte. */
  function vistaActual() {
    var v = String(location.hash || '').replace(/^#\/?/, '').split('/')[0] || 'inicio';
    return titulos[v] || v;
  }

  function enrutar() {
    var partes = String(location.hash || '').replace(/^#\/?/, '').split('/');
    var v = partes[0] || 'inicio';
    if (!VISTAS[v]) v = 'inicio';
    if (v !== 'inicio' && !puede(PERMISO[v] || v)) v = 'inicio';

    K.piezas.banner.vista(titulos[v]);
    /* la ficha vuelve a la lista (con sus filtros), la lista al inicio y
       adición/cesión/suspensión a la ficha de la que salieron */
    var resto = partes.slice(1).join('/');
    K.piezas.banner.atras(v === 'inicio' ? null : function () {
      if (v === 'adicion' || v === 'cesion' || v === 'suspension' || v === 'terminacion' || v === 'editar' || v === 'informe') irA('contratista/' + resto);
      else if (v === 'contratista' || v === 'agregar' || v === 'masiva') irA('contratistas');
      else if (v === 'cuenta') irA('revisar');
      else irA('inicio');
    });

    app.innerHTML = '';
    if (window.AYUDA) window.AYUDA.montar(v);
    window.scrollTo(0, 0);
    VISTAS[v](resto);
  }

  /* ---------- inicio ---------- */

  /* 18/11/2026 · NUEVO INICIO (igual que CONTRATISTA, DESIGN.md del kit).
     Títulos en frase normal, un ícono propio del kit por acción y la
     tarea principal del rol arriba, grande, con su conteo. No cambia
     permisos, conteos ni viajes: solo cómo se ve. */
  var ICONO_INI = {
    'REVISAR CUENTAS': 'lapiz', 'PLAN DE PAGOS': 'moneda', 'INFORMES FIRMADOS': 'archivo', 'REPORTE': 'pdf',
    'MIS REGISTROS': 'descargar', 'AGENDA DE REVISIÓN': 'calendario', 'MI CALIDAD COMO PRIMER FILTRO': 'estrella',
    'CALIDAD DEL PRIMER FILTRO': 'estrella', 'CONTRATISTAS': 'persona', 'DESCARGAR INFORME': 'documento',
    'REQUERIMIENTOS': 'enviar', 'SOLICITUD A COMUNICACIONES': 'camara', 'COMUNICADOS': 'megafono',
    'DRIVE DE HACIENDA': 'nube', 'IR A SECOP II': 'globo', 'DIRECTORIO INSTITUCIONAL': 'ubicacion', 'DIRECTORIO': 'ubicacion',
    'MI FIRMA Y MI FOTO': 'imagen', 'AGREGAR CONTRATISTA': 'mas', 'CARGA MASIVA': 'hoja', 'SOLICITUDES': 'comentario',
    'ÓRDENES DE PAGO': 'moneda', 'CONFIGURACIÓN': 'herramienta', 'EGRESOS PENDIENTES': 'reloj', 'EGRESOS EMITIDOS': 'check',
    'CUENTAS PAGADAS': 'moneda', 'NUEVA SOLICITUD': 'mas', 'REPARTIR': 'intercambiar', 'SOLICITANTES EXTERNOS': 'persona',
    'SOPORTE': 'salvavidas', 'SOPORTES': 'salvavidas', 'ASISTENTE DE AYUDA': 'robot', 'BITÁCORA · MIS REGISTROS': 'archivo',
    'CUENTAS ATRASADAS': 'vencido', 'MANTENIMIENTO': 'candado', 'MENSAJES Y AVISOS': 'sobre', 'MI BOT': 'whatsapp',
    'RECORDATORIOS': 'campana', 'TABLERO DE RENDIMIENTO': 'velocimetro', 'TABLERO DEL ECOSISTEMA': 'grafica',
    'TUTORIALES EN VIDEO': 'play', 'USUARIOS Y ROLES': 'llave'
  };
  var PALABRA_INI = { secop: 'SECOP', ii: 'II', pdf: 'PDF', dian: 'DIAN', sia: 'SIA', drive: 'Drive', hacienda: 'Hacienda', whatsapp: 'WhatsApp' };
  /* "IR A SECOP II" → "Ir a SECOP II" */
  function frase(t) {
    return String(t || '').toLowerCase().split(/(\s+)/).map(function (w, i) {
      if (PALABRA_INI[w]) return PALABRA_INI[w];
      return i ? w : w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
  }
  /* "OSCAR MAURICIO" → "Oscar Mauricio" */
  function capNombre(n) {
    var chicas = { de: 1, del: 1, la: 1, las: 1, los: 1, y: 1 };
    return String(n || '').toLowerCase().split(/(\s+)/).map(function (w, i) {
      return (i && chicas[w]) ? w : w.charAt(0).toUpperCase() + w.slice(1);
    }).join('');
  }
  /* la tarea principal del rol sale de su bloque y va arriba, grande */
  function iniPrincipal(caja, el) {
    if (!el) return;
    var bloqueViejo = el.closest('.bloque');
    el.classList.add('acceso--principal');
    var s = K.nodo('<section class="ini2-hero" aria-label="Tu trabajo de hoy"></section>');
    s.appendChild(el);
    var saludo = caja.querySelector('.saludo');
    var ref = saludo ? saludo.nextSibling : caja.firstChild;
    while (ref && ref.nodeType === 1 && ref.classList.contains('rv-aviso')) ref = ref.nextSibling;
    caja.insertBefore(s, ref || null);
    /* 18/11 · el cielo de la portada (aurora y globos) en la tarjeta principal */
    if (K.piezas.cielo) K.piezas.cielo.poner(s, { burbujas: 4 });
    if (bloqueViejo && !bloqueViejo.querySelector('.acceso')) bloqueViejo.hidden = true;
  }

  function vistaInicio() {
    var caja = K.nodo('<div class="kit-ancho vista ini2"></div>');
    var saludo = K.nodo(
      '<section class="saludo">' +
      '  <div class="saludo__txt">' +
      '    <p class="saludo__hola">' + K.esc(saludoDelDia()) + ',</p>' +
      '    <h2 class="saludo__nombre">' + K.esc(capNombre(nombreCorto(YO.nombre))) + '</h2>' +
      '    <p class="saludo__doc">' + K.esc(rolLegible(YO.rol)) + ' · ' + K.esc(fechaHumana(new Date())) + '</p>' +
      '  </div>' +
      '</section>'
    );
    if (K.piezas.perfil && K.piezas.personas) saludo.appendChild(caraPerfil());
    caja.appendChild(saludo);

    /* 5.4.1 · el resumen va DEBAJO de los accesos: lo primero es lo que
       la persona vino a hacer; las cifras son consulta. */
    var destino = K.nodo('<section class="resumen"></section>');

    var primero = null;
    function bloque(titulo, tarjetas) {
      var s = K.nodo('<section class="bloque" aria-label="' + K.esc(titulo) + '">' +
        '<h3 class="bloque__t">' + K.esc(frase(titulo)) + '</h3></section>');
      var r = K.nodo('<div class="kit-rejilla kit-rejilla--auto accesos"></div>');
      tarjetas.forEach(function (t) { r.appendChild(t); });
      s.appendChild(r);
      caja.appendChild(s);
      if (!primero) primero = s;
      return s;
    }

    if (puede('contratistas')) {
      bloque('CONTRATOS', [
        acceso('CONTRATISTAS', 'Todos los contratos: busca, filtra por secretaría o supervisor y abre la ficha',
          'img/contratista.webp', function () { irA('contratistas'); })
      ].concat(puede('agregarContratista') ? [
        /* 5.3: la imagen era un código QR (contratista_2.webp); esta es una
           ficha de persona con lápiz y visto bueno: registrar a alguien */
        acceso('AGREGAR CONTRATISTA', 'Registra un contrato: primero se valida el documento, después lo demás',
          'img/datos_de_procesos.webp', function () { irA('agregar'); }),
        /* 10.2 · no hay imagen de Excel en ALCALDIA-MEDIOS: va el icono del kit */
        accesoIcono('CARGA MASIVA', 'Varios contratos de una vez con la plantilla de Excel: se revisan antes de registrar',
          'hoja', function () { irA('masiva'); })
      ] : []));
    }

    var accRev = null;
    if (puede('revisarCuentas')) {
      accRev = acceso('REVISAR CUENTAS', 'Las cuentas que el supervisor ya revisó: documentos, evidencias, notas y decisión',
        'img/procesos_de_cuenta.webp', function () { irA('revisar'); });
      /* 15/10 · qué días llega cuánto trabajo y de quiénes */
      bloque('CUENTAS', [accRev, accesoIcono('AGENDA DE REVISIÓN', 'Qué días llegan las cuentas a Supervisión y de quiénes, según el corte de cada contratista',
        'calendario', function () { irA('agenda'); })].concat(puede('calidadSupervision') ? [
        /* 10/11 · calidad del primer filtro: una tarjeta por supervisor, de mayor a menor, con su informe */
        accesoIcono('CALIDAD DEL PRIMER FILTRO', 'Qué tan completas llegan las cuentas que aprueba cada supervisor: ranking e informe para mejorar',
          'grafica', function () { irA('calidad'); })] : []));
    }

    /* 5.4 · la oficina: pedir, informar y rendir cuentas */
    var oficina = [];
    /* 26/09 · lo que piden los contratistas (acceso por contrato nuevo, adición, cesión…). El número llega con el arranque. */
    if (puede('solicitudes')) {
      var nSol = (ARRANQUE && typeof ARRANQUE.solicitudes === 'number') ? ARRANQUE.solicitudes : 0;
      var accSol = accesoIcono('SOLICITUDES', nSol ? 'Hay ' + nSol + (nSol === 1 ? ' solicitud' : ' solicitudes') + ' de contratistas por responder'
        : 'Lo que piden los contratistas: acceso, adición, cesión, modificación, suspensión', 'sobre', function () { irA('solicitudes'); });
      if (nSol) accSol.insertAdjacentHTML('beforeend', '<b class="acceso__burbuja rv-burbuja" aria-label="' + nSol + ' por responder">' + (nSol > 99 ? '99+' : nSol) + '</b>');
      oficina.push(accSol);
    }
    if (puede('requerimientos')) {
      oficina.push(acceso('REQUERIMIENTOS', 'Pídele algo a uno o a varios contratistas y sigue si ya lo atendieron',
        'img/tramites_y_solicitudes.webp', function () { irA('requerimientos'); }));
    }
    if (puede('comunicados')) {
      oficina.push(acceso('COMUNICADOS', 'Publica avisos con documentos: llegan como notificación al teléfono de los contratistas',
        'img/chat.webp', function () { irA('comunicados'); }));
    }
    if (puede('reporte')) {
      oficina.push(acceso('REPORTE', 'Cuentas aprobadas y devueltas por fechas y por quién las revisó, en PDF o Excel',
        'img/pdf.webp', function () { irA('reporte'); }));
      /* 04/12 · el Excel de órdenes de pago y egresos (app actual + Drive de la app anterior) */
      oficina.push(accesoIcono('ÓRDENES DE PAGO Y EGRESOS', 'La orden y el egreso de cada cuenta en Excel, de la app y de Drive: todos, por secretaría o por contratista',
        'moneda', function () { irA('ordenes'); }));
    }
    /* 06/10 · MIS REGISTROS: todos los roles (cada quien descarga lo suyo) */
    oficina.push(accesoIcono('MIS REGISTROS', 'Lo que has hecho: cuentas revisadas, ingresos, adiciones, cesiones y suspensiones. Descárgalo en PDF o Excel',
      'descargar', function () { irA('misregistros'); }));
    if (oficina.length) bloque('OFICINA', oficina);

    var sRes = K.nodo('<section class="bloque" aria-label="Resumen de contratos"><h3 class="bloque__t">Resumen de contratos</h3></section>');
    sRes.appendChild(destino);
    caja.appendChild(sRes);

    iniPrincipal(caja, accRev);
    app.appendChild(caja);
    K.piezas.creditos.montar(caja);

    var espera = (window.CONTRATISTAS && window.CONTRATISTAS.cargar)
      ? window.CONTRATISTAS.cargar() : Promise.resolve([]);
    K.piezas.esqueletos.mientras(destino, espera, { forma: 'ficha', cuantos: 1 })
      .then(function () { pintarResumen(destino); })
      ['catch'](function (e) { destino.appendChild(errorCaja(e)); });

    /* 5.3.1 · el número de REVISAR CUENTAS llega DESPUÉS, sin frenar el
       inicio: contarlo dentro de 'inicio' obligaba a leer la hoja CUENTAS
       entera (~2 s) en cada entrada. Y de paso la lista queda lista. */
    if (accRev && window.REVISION) {
      window.REVISION.cargar(false).then(function (l) {   /* 29/09 · NO va de fondo: es la lista de trabajo del revisor (medido: de fondo llegaba 1,7 s después) */
        var n = (l && l.cuentas) ? l.cuentas.length : 0;
        var p = accRev.querySelector('.acceso__p');
        if (n) accRev.insertAdjacentHTML('beforeend', '<b class="acceso__burbuja rv-burbuja" aria-label="' + n + ' por revisar">' + (n > 99 ? '99+' : n) + '</b>');
        else if (p) p.textContent = 'Estás al día: no hay cuentas esperando revisión';
      }, function () { /* sin número: la vista lo vuelve a pedir */ });
    }

    /* 5.4.1 · el reporte se trae en segundo plano UNA vez por sesión, un
       rato después de pintar el inicio: al abrir REPORTE ya está en el
       teléfono. Si falla no pasa nada, la vista lo vuelve a pedir. */
    if (puede('reporte') && window.REPORTE && !vistaInicio._reporte) {
      /* 29/09 · temporizador de la VISTA y cola de fondo: si la persona se va
         antes de los 3,5 s no se pide (se intentará en la próxima visita) */
      K.vista.luego(function () {
        vistaInicio._reporte = true;
        window.REPORTE.cargar(false, true)['catch'](function () { vistaInicio._reporte = false; });
      }, 3500);
    }
  }

  /* El resumen del inicio: cuatro cifras que se tocan y llevan a la lista
     ya filtrada. Se cuentan en el teléfono sobre la lista que trajo el
     arranque; no cuestan un viaje. */
  function pintarResumen(destino) {
    var L = window.CONTRATISTAS ? window.CONTRATISTAS.todas() : [];
    var act = L.filter(function (f) { return f.estado === 'ACTIVO'; });
    var adic = act.filter(function (f) { return f.adic; }).length;
    var ced = act.filter(function (f) { return f.cedido; }).length;
    var porSec = {};
    act.forEach(function (f) { var s = f.sec || 'SIN SECRETARÍA'; porSec[s] = (porSec[s] || 0) + 1; });
    var secs = Object.keys(porSec).sort(function (a, b) { return porSec[b] - porSec[a]; });

    destino.innerHTML = '';
    var caja = K.nodo('<div class="kit-tarjeta resumen__caja ct-resumen"></div>');
    /* 5.2 · Refrescar también aquí: las cifras salen de la misma lista */
    var ref = K.nodo('<button type="button" class="kit-btn kit-btn--plano ct-recargar ct-recargar--mini" aria-label="Refrescar las cifras">' +
      K.icono('recargar', 16) + '<span>Refrescar</span></button>');
    ref.addEventListener('click', function () {
      ref.disabled = true; ref.classList.add('kit-ocupado');
      window.CONTRATISTAS.cargar(true).then(function () { pintarResumen(destino); K.aviso('Cifras al día.', 'ok', 2000); },
        function (e) { K.aviso((e && e.message) || 'No se pudo refrescar.', 'malo', 5000); ref.disabled = false; ref.classList.remove('kit-ocupado'); });
    });
    caja.appendChild(ref);
    var cifras = K.nodo('<div class="ct-cifras"></div>');
    [
      [act.length, 'Activos', 'activos'],
      [adic, 'Adicionados', 'adicionados'],
      [ced, 'Cedidos', 'cedidos'],
      [L.length, 'En total', 'todos']
    ].forEach(function (c) {
      var b = K.nodo('<button type="button" class="ct-cifra"><b>' + K.numero(c[0]) + '</b><span>' + K.esc(c[1]) + '</span></button>');
      b.addEventListener('click', function () { K.vibrar(6); irA('contratistas/' + c[2]); });
      cifras.appendChild(b);
    });
    caja.appendChild(cifras);

    if (secs.length) {
      caja.appendChild(K.nodo('<p class="ct-resumen__t">Activos por secretaría</p>'));
      var barras = K.nodo('<div class="ct-barras"></div>');
      var max = porSec[secs[0]] || 1;
      secs.forEach(function (s) {
        var b = K.nodo(
          '<button type="button" class="ct-barra">' +
          '  <span class="ct-barra__n">' + K.esc(nombrePropio(s)) + '</span>' +
          '  <span class="ct-barra__v"><i style="width:' + Math.max(4, Math.round(porSec[s] * 100 / max)) + '%"></i></span>' +
          '  <b>' + porSec[s] + '</b>' +
          '</button>'
        );
        b.addEventListener('click', function () { K.vibrar(6); irA('contratistas/sec/' + encodeURIComponent(s)); });
        barras.appendChild(b);
      });
      caja.appendChild(barras);
    }
    destino.appendChild(caja);
  }

  /** 10.2 · Sin imagen en ALCALDIA-MEDIOS para la acción: el icono del kit, del mismo tamaño. */
  function accesoIcono(titulo, texto, icono, al) {
    var b = K.nodo(
      '<button type="button" class="kit-tarjeta acceso">' +
      '  <span class="acceso__img acceso__img--icono" aria-hidden="true">' + K.icono(ICONO_INI[titulo] || icono, 40) + '</span>' +
      '  <span class="acceso__txt">' +
      '    <span class="acceso__t">' + K.esc(frase(titulo)) + '</span>' +
      '    <span class="acceso__p">' + K.esc(texto) + '</span>' +
      '  </span>' +
      '</button>'
    );
    b.addEventListener('click', function () { K.vibrar(8); al(); });
    return b;
  }

  function acceso(titulo, texto, medio, al, cuenta) {
    var b = K.nodo(
      '<button type="button" class="kit-tarjeta acceso">' +
      '  <span class="acceso__img acceso__img--icono" aria-hidden="true">' + K.icono(ICONO_INI[titulo] || 'documento', 40) + '</span>' +
      (cuenta ? '  <b class="acceso__burbuja rv-burbuja" aria-label="' + cuenta + ' por revisar">' + (cuenta > 99 ? '99+' : cuenta) + '</b>' : '') +
      '  <span class="acceso__txt">' +
      '    <span class="acceso__t">' + K.esc(frase(titulo)) + '</span>' +
      '    <span class="acceso__p">' + K.esc(texto) + '</span>' +
      '  </span>' +
      '</button>'
    );
    b.addEventListener('click', function () { K.vibrar(8); al(); });
    return b;
  }

  /* 24/10 · lo que el asistente (js/asistente-app.js) lee de la app, sin viajar */
  window.CONTRATACION_APP = {
    arranque: function () { return ARRANQUE; },
    yo: function () { return YO || {}; },
    puede: puede,
    permiso: function (v) { return PERMISO[v] || v; },
    abrirFoto: abrirFoto,
    vistaActual: vistaActual,
    irA: irA
  };

  /* ══════════════ auxiliares ══════════════ */

  function saludoDelDia() {
    var h = new Date().getHours();
    return h < 12 ? 'Buenos días' : (h < 19 ? 'Buenas tardes' : 'Buenas noches');
  }

  function fechaHumana(d) {
    var dias = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
    var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
                 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    return dias[d.getDay()] + ' ' + d.getDate() + ' de ' + meses[d.getMonth()];
  }

  function nombreCorto(n) {
    var p = String(n || '').trim().split(/\s+/);
    if (!p[0]) return '';
    return p.length > 1 ? (p[0] + ' ' + p[1]) : p[0];
  }

  function nombrePropio(s) {
    var t = K.piezas.personas ? K.piezas.personas.nombrePropio(s) : String(s || '');
    /* SECRETARÍA DE HACIENDA → Secretaría de Hacienda */
    return t.replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); })
            .replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); });
  }

  function errorCaja(e, alReintentar) {
    var msg = (e && e.message) ? e.message : 'No se pudo cargar.';
    var c = K.nodo(
      '<section class="kit-tarjeta error">' +
      '  <p class="error__t">' + K.esc(msg) + '</p>' +
      '  <button type="button" class="kit-btn kit-btn--plano">Reintentar</button>' +
      '</section>'
    );
    c.querySelector('button').addEventListener('click', function () {
      if (alReintentar) alReintentar(); else enrutar();
    });
    return c;
  }
}());
