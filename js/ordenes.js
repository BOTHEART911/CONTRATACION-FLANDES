/* ============================================================
   CONTRATACION-FLANDES · ÓRDENES DE PAGO Y EGRESOS EN EXCEL · 04/12/2026

   El Excel «Órdenes de pago digitales» (03/12) como opción de la app:
   lo descargan ellos mismos, con las 21 columnas que dejó Oss, para
   todos, una secretaría o un contratista. Trae las órdenes y egresos de
   la app actual (CUENTAS) y las órdenes de la app anterior que están en
   Drive (carpeta ORDEN -EGRESO o raíz de la cuenta).

   Rendimiento (regla 13)
     · Abrir la vista no viaja: secretarías y contratistas salen de la lista
       que la app ya tiene (carga única de CONTRATISTAS).
     · Descargar es UNA ruta de lectura (CONTRATACION.ordenesPago) que NO
       recorre Drive: el CORE guarda el inventario de Drive de noche (o
       cuando se toca «Revisar Drive ahora») y la descarga solo lo cruza.
     · La respuesta viaja comprimida (gzip) y, si pasa de 95 KB, en partes
       que salen de a dos a la vez. «Todos» pide las dos primeras juntas.
     · El Excel lo arma el teléfono con ExcelJS (se baja del CDN la primera
       vez, de fondo al abrir la vista). Si el CDN no responde, sale con el
       exportador del kit (sin colores).
     · Al salir de la vista se corta lo que esté en camino.
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var C = {};
  var FILTRO_K = 'ordenes.filtro.v1';
  var ESTADO_K = 'ordenes.estado.v1';
  var CDN_EXCELJS = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';

  /* Las 21 columnas del Excel de Oss (03/12), en su orden y con su ancho */
  var COLS = [
    ['Secretaría', 34], ['Contratista', 32], ['Documento', 13], ['Contrato', 9], ['Cuenta', 7],
    ['URL orden de pago', 48], ['Origen de la orden', 20], ['N° orden', 12], ['Fecha orden', 11],
    ['Valor cobrado', 13], ['Valor neto', 13], ['Estado de la cuenta', 22], ['URL egreso', 48],
    ['N° egreso', 12], ['Fecha egreso', 11], ['Periodo', 24], ['Archivo encontrado', 46],
    ['Ubicación', 32], ['Cruce', 36], ['Revisar', 30], ['Fila en CUENTAS', 9]
  ];

  var F = leerFiltro();
  function leerFiltro() {
    var g = K.guardar.leer(FILTRO_K, null) || {};
    return { modo: g.modo || 'todos', sec: g.sec || '', doc: g.doc || '', nombre: g.nombre || '' };
  }
  function guardarFiltro() { K.guardar.escribir(FILTRO_K, F); }

  /* ══════════════ ExcelJS bajo demanda ══════════════ */
  var exceljsListo = null;
  function cargarExcelJS() {
    if (window.ExcelJS) return Promise.resolve(window.ExcelJS);
    if (exceljsListo) return exceljsListo;
    exceljsListo = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = CDN_EXCELJS; s.async = true;
      s.onload = function () { window.ExcelJS ? res(window.ExcelJS) : rej(new Error('ExcelJS')); };
      s.onerror = function () { exceljsListo = null; rej(new Error('CDN')); };
      document.head.appendChild(s);
    });
    return exceljsListo;
  }

  /* ══════════════ la descarga ══════════════ */

  /** base64 gzip → objeto. */
  function abrir(z) {
    var bin = atob(z), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    var flujo = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(flujo).text().then(JSON.parse);
  }
  var GZ = typeof DecompressionStream === 'function';

  function filtroDatos() {
    var d = { gz: GZ };
    if (F.modo === 'sec' && F.sec) d.sec = F.sec;
    if (F.modo === 'ct' && F.doc) d.doc = F.doc;
    return d;
  }

  /** Pide una parte y la deja como {filas, cat?, revisado?, ...}. */
  function parte(n, pq, senal) {
    var d = filtroDatos(); d.parte = n; if (pq) d.pq = pq;
    return K.pedir('ordenesPago', d, { ms: 60000, senal: senal }).then(function (r) {
      var cuerpo = r.gz ? abrir(r.z) : Promise.resolve(r);
      return cuerpo.then(function (b) {
        return { n: r.parte, partes: r.partes, total: r.total, pq: r.pq, al: r.al, filas: b.filas || [], cat: b.cat || null,
                 revisado: b.revisado, pedido: b.pedido };
      });
    });
  }

  /** Todas las partes: la 0 (y la 1 si es «todos»), luego el resto de a dos. */
  function traerTodo(senal, avance) {
    var primeras = [parte(0, '', senal)];
    if (F.modo === 'todos') primeras.push(parte(1, '', senal)['catch'](function () { return null; }));
    return Promise.all(primeras).then(function (rs) {
      var p0 = rs[0], tengo = {}, faltan = [];
      tengo[0] = p0;
      if (rs[1] && rs[1].n === 1 && rs[1].pq === p0.pq) tengo[1] = rs[1];
      for (var i = 1; i < p0.partes; i++) if (!tengo[i]) faltan.push(i);
      avance(Object.keys(tengo).length, p0.partes);
      function siguiente() {
        if (!faltan.length) return Promise.resolve();
        var n = faltan.shift();
        return parte(n, p0.pq, senal).then(function (r) {
          if (r.pq !== p0.pq) throw K.problema('CAMBIO', 'Los datos cambiaron mientras se descargaban. Vuelve a descargar.');
          tengo[n] = r; avance(Object.keys(tengo).length, p0.partes);
          return siguiente();
        });
      }
      return Promise.all([siguiente(), siguiente()]).then(function () {
        var filas = [];
        for (var k = 0; k < p0.partes; k++) filas = filas.concat(tengo[k].filas);
        return { filas: filas, cat: p0.cat, al: p0.al, revisado: p0.revisado, pedido: p0.pedido, total: p0.total };
      });
    });
  }

  /* ══════════════ filas del Excel ══════════════ */

  function fecha(s) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || ''));
    return m ? new Date(Date.UTC(+m[3], +m[2] - 1, +m[1])) : (s || null);
  }
  function url(id) { return id ? 'https://drive.google.com/file/d/' + id + '/view' : ''; }

  /** La columna «Revisar», con la misma regla del Excel del 03/12. */
  function revisar(origen, estado, cruce) {
    if (origen === 'No encontrada') return estado === 'PAGADA' ? 'Sí · cuenta pagada sin orden' : '';
    if (origen === 'App') return '';
    if (cruce.indexOf('ordinal dice cuenta') >= 0) return 'Sí · el nombre dice otra cuenta';
    if (cruce.indexOf('nombre coincide') < 0 && cruce.indexOf('N° de orden en el nombre') < 0) return 'Sí · el nombre no es de este contratista';
    return '';
  }

  function aFilas(d) {
    var c = d.cat;
    return d.filas.map(function (f) {
      var origen = c.origen[f[6]] || '', estado = c.estado[f[11]] || '', cruce = c.cruce[f[18]] || '';
      return [c.sec[f[0]] || '', c.nom[f[1]] || '', String(f[2] || ''), String(f[3] || ''), +f[4] || '',
        f[5] ? url(f[5]) : 'No se registró en la app', origen, String(f[7] || ''), fecha(f[8]),
        f[9] ? +f[9] : null, f[10] ? +f[10] : null, estado, url(f[12]), String(f[13] || ''), fecha(f[14]),
        f[15] || '', f[16] || '', c.ubic[f[17]] || '', cruce, revisar(origen, estado, cruce), +f[19] || ''];
    });
  }

  function nombreArchivo() {
    var h = new Date(), dia = ('0' + h.getDate()).slice(-2) + '-' + ('0' + (h.getMonth() + 1)).slice(-2) + '-' + h.getFullYear();
    var extra = F.modo === 'sec' ? ' ' + F.sec : F.modo === 'ct' ? ' ' + F.nombre : '';
    return ('Ordenes de pago digitales Flandes' + extra + ' ' + dia).replace(/[^\w\u00C0-\u017F .\-]/g, '').replace(/\s+/g, ' ').trim() + '.xlsx';
  }

  function armarExcel(ExcelJS, filas) {
    var wb = new ExcelJS.Workbook();
    wb.creator = 'Contratación · Alcaldía de Flandes';
    var ws = wb.addWorksheet('Órdenes por cuenta', { views: [{ state: 'frozen', ySplit: 1 }] });
    ws.columns = COLS.map(function (x) { return { header: x[0], width: x[1] }; });
    var cab = ws.getRow(1);
    cab.height = 30;
    cab.eachCell(function (cel) {
      cel.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
      cel.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3A5F' } };
      cel.alignment = { vertical: 'middle', wrapText: true };
    });
    filas.forEach(function (f) {
      var r = ws.addRow(f);
      r.font = { name: 'Arial', size: 10 };
      [6, 13].forEach(function (k) {
        var v = f[k - 1];
        if (/^https:/.test(v)) r.getCell(k).value = { text: v, hyperlink: v };
      });
    });
    ws.getColumn(10).numFmt = '#,##0'; ws.getColumn(11).numFmt = '#,##0';
    ws.getColumn(9).numFmt = 'dd/mm/yyyy'; ws.getColumn(15).numFmt = 'dd/mm/yyyy';
    ws.autoFilter = { from: 'A1', to: { row: 1, column: COLS.length } };
    return wb.xlsx.writeBuffer();
  }

  function bajar(buf, nombre) {
    var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    var u = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = u; a.download = nombre; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 2000);
  }

  /** Sin CDN: el exportador del kit (mismas columnas, sin colores). */
  function excelKit(filas) {
    var cols = COLS.map(function (x, i) { return { campo: function (f) { var v = f[i]; return v instanceof Date ? K.fecha(v) : v; }, titulo: x[0] }; });
    return K.piezas.exportar.aExcel(nombreArchivo().replace(/\.xlsx$/, ''), cols, filas);
  }

  /* ══════════════ la vista ══════════════ */

  function vista() {
    var caja = K.nodo('<div class="kit-ancho vista ct op"></div>');
    C.app.appendChild(caja);
    var O = window.OFICINA;
    O.cabecera(caja, 'moneda', 'ÓRDENES DE PAGO Y EGRESOS',
      'Descarga en Excel la orden de pago y el egreso de cada cuenta: los de la app y los de la app anterior que están en Drive.');

    var est = K.guardar.leer(ESTADO_K, null) || {};
    var tarjeta = K.nodo('<section class="kit-tarjeta op-tarjeta"></section>');
    caja.appendChild(tarjeta);
    var zModo = K.nodo('<div></div>'), zSec = K.nodo('<div class="op-sec"></div>'), zCt = K.nodo('<div class="op-ct"></div>');
    tarjeta.appendChild(zModo); tarjeta.appendChild(zSec); tarjeta.appendChild(zCt);

    var acciones = K.nodo('<div class="op-acciones">' +
      '<button type="button" class="kit-btn kit-btn--marca op-bajar">' + K.icono('hoja', 18) + ' <span>Descargar Excel</span></button></div>');
    tarjeta.appendChild(acciones);
    var bBajar = acciones.querySelector('.op-bajar'), tBajar = bBajar.querySelector('span');
    var estado = K.nodo('<p class="op-estado" aria-live="polite"></p>');
    tarjeta.appendChild(estado);

    var drive = K.nodo('<section class="kit-tarjeta op-drive">' +
      '<div class="op-drive__t"><b>Carpetas de Drive</b><p></p></div>' +
      '<button type="button" class="kit-btn kit-btn--plano op-revisar">' + K.icono('nube', 18) + ' <span>Revisar Drive ahora</span></button></section>');
    caja.appendChild(drive);
    var pDrive = drive.querySelector('p'), bRev = drive.querySelector('.op-revisar');
    function pintarDrive() {
      pDrive.textContent = est.pedido
        ? 'Pediste revisarlas: en unos 10 minutos la descarga ya trae lo nuevo.'
        : est.revisado ? 'Revisadas el ' + est.revisado + ' · se revisan solas cada noche.'
          : 'Se revisan solas cada noche. Si acaban de subir órdenes escaneadas, pide revisarlas ahora.';
    }
    pintarDrive();

    /* secretarías y contratistas: de la lista que ya tiene la app */
    var LISTA = [];
    var pSec = null;
    function secretarias() {
      var v = {};
      LISTA.forEach(function (c) { if (c.sec) v[c.sec] = 1; });
      return Object.keys(v).sort();
    }
    function pintarSec() {
      zSec.innerHTML = '';
      zSec.hidden = F.modo !== 'sec';
      if (zSec.hidden) return;
      var s = secretarias();
      if (!s.length) { zSec.appendChild(K.nodo('<p class="op-nota">Cargando las secretarías…</p>')); return; }
      if (s.indexOf(F.sec) < 0) F.sec = s[0];
      pSec = K.piezas.pastillas.montar(zSec, {
        etiqueta: 'Secretaría', valor: F.sec,
        opciones: s.map(function (x) { return { valor: x, texto: O.titulo(x) }; }),
        alCambiar: function (v) { F.sec = v; guardarFiltro(); }
      });
    }
    function pintarCt() {
      zCt.innerHTML = '';
      zCt.hidden = F.modo !== 'ct';
      if (zCt.hidden) return;
      var elegido = K.nodo('<p class="op-elegido"></p>');
      var bus = K.nodo('<label class="ins-buscar">' + K.icono('buscar', 18) +
        '<input type="search" autocomplete="off" enterkeyhint="search" placeholder="Nombre, documento o contrato" aria-label="Buscar contratista"></label>');
      var res = K.nodo('<div class="op-res" role="list"></div>');
      zCt.appendChild(elegido); zCt.appendChild(bus); zCt.appendChild(res);
      var inp = bus.querySelector('input');
      function ponerElegido() {
        elegido.innerHTML = F.doc ? 'Contratista: <b></b>' : 'Busca y toca el contratista.';
        if (F.doc) elegido.querySelector('b').textContent = O.titulo(F.nombre) + ' · ' + F.doc;
      }
      ponerElegido();
      inp.addEventListener('input', K.debounce(function () {
        var q = K.norm(inp.value.trim());
        res.innerHTML = '';
        if (q.length < 3) return;
        var vistos = {}, n = 0;
        LISTA.forEach(function (c) {
          if (n >= 8 || vistos[c.doc] || (c._t || '').indexOf(q) < 0) return;
          vistos[c.doc] = 1; n++;
          var b = K.nodo('<button type="button" class="op-res__b" role="listitem"><b></b><small></small></button>');
          b.querySelector('b').textContent = O.titulo(c.nombre);
          b.querySelector('small').textContent = c.doc + (c.sec ? ' · ' + O.titulo(c.sec) : '');
          b.addEventListener('click', function () {
            F.doc = c.doc; F.nombre = c.nombre; guardarFiltro();
            inp.value = ''; res.innerHTML = ''; ponerElegido();
          });
          res.appendChild(b);
        });
        if (!n) res.appendChild(K.nodo('<p class="op-nota">No hay contratistas con eso.</p>'));
      }, 140));
    }

    K.piezas.pastillas.montar(zModo, {
      etiqueta: 'Qué descargar', valor: F.modo,
      opciones: [{ valor: 'todos', texto: 'Todos' }, { valor: 'sec', texto: 'Por secretaría' }, { valor: 'ct', texto: 'Por contratista' }],
      alCambiar: function (v) { F.modo = v; guardarFiltro(); pintarSec(); pintarCt(); estado.textContent = ''; }
    });
    pintarSec(); pintarCt();

    var espera = (window.CONTRATISTAS && window.CONTRATISTAS.cargar) ? window.CONTRATISTAS.cargar() : Promise.resolve([]);
    espera.then(function (l) { LISTA = l || []; if (F.modo === 'sec') pintarSec(); }, function () {});

    /* la librería de Excel, de fondo, mientras eligen */
    K.vista.luego(function () { cargarExcelJS()['catch'](function () {}); }, 600);

    /* corte al salir de la vista */
    var ctrl = null, miVista = K.vista.actual(), quitarOyente = null;
    quitarOyente = K.cuando('kit:vista', function (e) {
      if (e.vista === miVista) return;
      if (ctrl) { try { ctrl.abort(); } catch (x) {} }
      if (typeof quitarOyente === 'function') { quitarOyente(); quitarOyente = null; }
    });

    bBajar.addEventListener('click', function () {
      if (bBajar.disabled) return;
      if (F.modo === 'ct' && !F.doc) { K.aviso('Primero busca y toca el contratista.', 'aviso', 4000); return; }
      if (F.modo === 'sec' && !F.sec) { K.aviso('Elige la secretaría.', 'aviso', 4000); return; }
      var t0 = performance.now();
      bBajar.disabled = true; bBajar.classList.add('kit-ocupado'); tBajar.textContent = 'Preparando…';
      estado.textContent = 'Trayendo las cuentas…';
      ctrl = (typeof AbortController === 'function') ? new AbortController() : null;
      var tServidor = 0;
      traerTodo(ctrl ? ctrl.signal : undefined, function (n, de) {
        if (de > 1) estado.textContent = 'Trayendo las cuentas (' + n + ' de ' + de + ')…';
      }).then(function (d) {
        tServidor = performance.now() - t0;
        est = { revisado: d.revisado || est.revisado || '', pedido: !!d.pedido, al: d.al || '' };
        K.guardar.escribir(ESTADO_K, est); pintarDrive();
        if (!d.filas.length) { estado.textContent = 'No hay cuentas con ese filtro.'; return null; }
        estado.textContent = 'Armando el Excel de ' + K.numero(d.filas.length) + ' cuentas…';
        var filas = aFilas(d);
        return cargarExcelJS().then(function (X) {
          return armarExcel(X, filas).then(function (buf) { bajar(buf, nombreArchivo()); });
        }, function () { return excelKit(filas); }).then(function () {
          var s = (performance.now() - t0) / 1000;
          estado.textContent = 'Listo: ' + K.numero(d.filas.length) + ' cuentas' + (d.al ? ' · datos al ' + d.al : '') +
            ' · ' + s.toFixed(1).replace('.', ',') + ' s';
          try { console.info('[ordenes] filas', d.filas.length, 'servidor+red ms', Math.round(tServidor), 'total ms', Math.round(performance.now() - t0)); } catch (x) {}
        });
      })['catch'](function (e) {
        if (e && (e.codigo === 'CANCELADA' || e.name === 'AbortError')) return;
        estado.textContent = '';
        K.aviso((e && e.message) || 'No se pudo descargar. Inténtalo de nuevo.', 'malo', 7000);
      }).then(function () {
        bBajar.disabled = false; bBajar.classList.remove('kit-ocupado'); tBajar.textContent = 'Descargar Excel'; ctrl = null;
      });
    });

    bRev.addEventListener('click', function () {
      if (bRev.disabled) return;
      bRev.disabled = true; bRev.classList.add('kit-ocupado');
      K.pedir('ordenesPagoRevisar', {}, { ms: 30000 }).then(function (r) {
        est.pedido = true; if (r && r.revisado) est.revisado = r.revisado;
        K.guardar.escribir(ESTADO_K, est); pintarDrive();
        K.aviso('Listo: en unos 10 minutos se revisan las carpetas.', 'ok', 4000);
      }, function (e) {
        K.aviso((e && e.message) || 'No se pudo pedir. Inténtalo de nuevo.', 'malo', 6000);
      }).then(function () { bRev.disabled = false; bRev.classList.remove('kit-ocupado'); });
    });

    if (K.piezas.creditos) K.piezas.creditos.montar(caja);
  }

  /** La guía del asistente de ayuda. */
  function ayuda() {
    return {
      guia: 'Descarga en **Excel** la orden de pago y el egreso de cada cuenta, para **todos**, una **secretaría** o un **contratista**. ' +
            'Trae lo registrado en la app y, de la app anterior, las órdenes que están en Drive (carpeta **ORDEN -EGRESO** o la raíz de la cuenta). ' +
            'La columna **Revisar** marca lo que conviene mirar: cuentas pagadas sin orden o archivos cuyo nombre no cuadra.',
      botones: [
        { texto: '¿Por qué una orden sale «No encontrada»?', responde: function () {
            return 'No está registrada en la app y en las carpetas de la cuenta no hay un PDF que parezca su orden. Si ya la escanearon y la subieron, toca **Revisar Drive ahora**: en unos 10 minutos la descarga la trae.';
          } },
        { texto: '¿Cada cuánto se revisa Drive?', responde: function () {
            return 'Todas las noches, solo. Y cuando alguien toca **Revisar Drive ahora**, en el siguiente pulso del reloj (unos 10 minutos).';
          } }
      ]
    };
  }

  window.ORDENES = {
    configurar: function (c) { C = c || {}; },
    vista: vista,
    ayuda: ayuda
  };
}());
