/* ============================================================
   CONTRATACION-FLANDES · AYUDA POR VISTA (Insights)
   Ecosistema Flandes · Fase 5, entrega 5.1 (5.4: requerimientos, comunicados y reporte)

   El mismo patrón de CONTRATISTA-FLANDES (4.9): cada vista tiene una
   GUÍA que habla de lo que hay en pantalla y PREGUNTAS RÁPIDAS con la
   respuesta calculada en el teléfono. Nada viaja al servidor ni pasa
   por una IA: los números salen de la lista que trajo el arranque.
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var CTX = function () { return {}; };

  function ctx() { try { return CTX() || {}; } catch (e) { return {}; } }
  function nombre(s) {
    var t = K.piezas.personas ? K.piezas.personas.nombrePropio(s) : String(s || '');
    return t.replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); })
            .replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); });
  }
  function primerNombre(s) { return nombre(String(s || '').trim().split(/\s+/)[0] || ''); }
  function hola() { var y = ctx().yo || {}; return y.nombre ? primerNombre(y.nombre) + ', ' : ''; }
  function pesos(v) { return '$ ' + K.pesos(v || 0).replace(/^\$\s*/, ''); }
  function CT() { return window.CONTRATISTAS || null; }
  function todas() { return CT() ? CT().todas() : []; }
  function activos() { return todas().filter(function (f) { return f.estado === 'ACTIVO'; }); }

  function top(filas, campo, n) {
    var m = {};
    filas.forEach(function (f) { var v = f[campo] || 'SIN DATO'; m[v] = (m[v] || 0) + 1; });
    return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).slice(0, n || 99)
      .map(function (k) { return { k: k, n: m[k] }; });
  }

  function parseFecha(s) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || ''));
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }

  /** Los activos que terminan en los próximos 30 días (o ya se pasaron). */
  function porVencer(filas) {
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    var en30 = new Date(hoy.getTime() + 30 * 864e5);
    return filas.filter(function (f) {
      var d = parseFecha(f.fin);
      return f.estado === 'ACTIVO' && d && d <= en30;
    }).sort(function (a, b) { return parseFecha(a.fin) - parseFecha(b.fin); });
  }

  function sinFecha(filas) {
    return filas.filter(function (f) { return f.estado === 'ACTIVO' && (!f.inicio || !f.fin); });
  }

  function listaCorta(filas, fmt, max) {
    max = max || 8;
    var t = filas.slice(0, max).map(fmt).join('\n');
    if (filas.length > max) t += '\n… y ' + (filas.length - max) + ' más.';
    return t;
  }

  /* ══════════════ las guías ══════════════ */

  var GUIAS = {

    inicio: function () {
      var a = activos(), L = todas();
      var t = hola() + 'este es el inicio de Contratación. ';
      if (L.length) {
        t += 'Hay **' + a.length + ' contratos activos** de ' + L.length + ' registrados. ';
        var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
        var v = porVencer(L).filter(function (f) { return parseFecha(f.fin) >= hoy; });
        if (v.length) t += '**' + v.length + '** ' + (v.length === 1 ? 'termina' : 'terminan') + ' en los próximos 30 días. ';
      }
      t += 'Toca una cifra o una secretaría del resumen y la lista se abre ya filtrada.';
      return {
        guia: t,
        botones: [
          { texto: '¿Qué secretaría tiene más contratos?', responde: function () {
              var s = top(activos(), 'sec', 5);
              if (!s.length) return 'Todavía no hay contratos activos.';
              return 'Contratos **activos** por secretaría:\n' + s.map(function (x) { return '· ' + nombre(x.k) + ': **' + x.n + '**'; }).join('\n');
            } },
          { texto: '¿Cuáles terminan pronto?', responde: function () {
              var v = porVencer(todas());
              var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
              var pasados = v.filter(function (f) { return parseFecha(f.fin) < hoy; });
              var pronto = v.filter(function (f) { return parseFecha(f.fin) >= hoy; });
              if (!v.length) return 'Ningún contrato activo termina en los próximos 30 días.';
              var t = '';
              if (pronto.length) t += 'Terminan en los próximos 30 días:\n' +
                listaCorta(pronto, function (f) { return '· **' + nombre(f.nombre) + '** — contrato ' + f.contrato + ', el ' + f.fin; }) + '\n\n';
              if (pasados.length) t += '**' + pasados.length + '** siguen ACTIVOS con la fecha de terminación ya pasada. ' +
                'Si tienen adición o prórroga, la fecha de la hoja puede ser la del contrato inicial; si no, conviene revisarlos:\n' +
                listaCorta(pasados, function (f) { return '· ' + nombre(f.nombre) + ' — contrato ' + f.contrato + ', terminó el ' + f.fin + (f.adic ? ' (adicionado)' : ''); }, 6);
              return t.trim();
            } },
          { texto: '¿Cuánto suman los contratos activos?', responde: function () {
              var a = activos(), s = 0;
              a.forEach(function (f) { s += Number(f.valor) || 0; });
              return 'Los ' + a.length + ' contratos activos suman **' + pesos(s) + '** (valor final: el inicial más sus adiciones).';
            } },
          { texto: '¿Cómo cambio mi foto?', responde: function () {
              return 'Toca tu foto (o tus iniciales) en el saludo, o el menú de tu perfil → **Foto de perfil**. Es la misma en todas las apps de la Alcaldía.';
            } }
        ]
      };
    }
  };


  /* ══════════════ 5.3 · revisar cuentas ══════════════ */
  function RV() { return window.REVISION || null; }
  function diasDe(f) {
    var d = parseFecha(f); if (!d) return null;
    var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
    return Math.round((hoy - d) / 864e5);
  }

  GUIAS.revisar = function () {
    return {
      guia: 'Aquí están las cuentas que el **supervisor ya revisó** y esperan a Contratación, de la más antigua a la más nueva. ' +
            '**Sin abrir** nadie las ha tocado; **En revisión** alguien ya dejó notas (solo es un aviso, no bloquea); **Vuelven corregidas** ya se devolvieron antes. ' +
            'La pastilla **Primer filtro N %** dice qué tan completa llegó la cuenta cuando el supervisor la aprobó, medida con los mismos 6 bombillos (verde 80 % o más, ámbar 60 a 79 %, rojo menos de 60 %; con ≈ es aproximada).',
      botones: [
        { texto: '¿Cuál lleva más días esperando?', responde: function () {
            var c = RV() ? RV()._cuentas() : [];
            if (!c.length) return '¡Ninguna! Estás al día.';
            var o = c.slice().sort(function (a, b) { return (diasDe(b.radicada) || 0) - (diasDe(a.radicada) || 0); });
            return listaCorta(o, function (x) {
              var d = diasDe(x.radicada);
              return '· **' + nombre(x.nombre) + '** — cuenta ' + x.informe + ' de ' + x.total + (d !== null ? ', radicada hace ' + d + (d === 1 ? ' día' : ' días') : '');
            }, 6);
          } },
        { texto: '¿Cuáles vuelven corregidas?', responde: function () {
            var c = (RV() ? RV()._cuentas() : []).filter(function (x) { return x.devoluciones; });
            if (!c.length) return 'Ninguna: todas llegan por primera vez.';
            return listaCorta(c, function (x) {
              return '· **' + nombre(x.nombre) + '** (cuenta ' + x.informe + ')' + (x.ultimaDevolucion && x.ultimaDevolucion.motivo ? ': «' + x.ultimaDevolucion.motivo + '»' : '');
            }, 6);
          } },
        { texto: '¿Cuáles llegan con menos calidad?', responde: function () {
            var c = (RV() ? RV()._cuentas() : []).filter(function (x) { return x.calidad && x.calidad.cal !== null && x.calidad.cal !== undefined; });
            if (!c.length) return 'Ninguna cuenta de la lista trae todavía su medida del primer filtro.';
            c.sort(function (a, b) { return a.calidad.cal - b.calidad.cal; });
            return listaCorta(c, function (x) { return '· **' + nombre(x.nombre) + '** (cuenta ' + x.informe + '): **' + x.calidad.cal + ' %**' + (x.sup ? ' — la pasó ' + nombre(x.sup) : ''); }, 6);
          } },
        { texto: '¿Quién está revisando qué?', responde: function () {
            var c = (RV() ? RV()._cuentas() : []).filter(function (x) { return x.revision; });
            if (!c.length) return 'Nadie tiene revisiones a medias.';
            return listaCorta(c, function (x) {
              return '· **' + nombre(x.revision.por) + '** con ' + nombre(x.nombre) + ' (desde ' + x.revision.desde + ', ' + x.revision.notas + ' notas)';
            }, 8);
          } }
      ]
    };
  };

  GUIAS.cuenta = function () {
    return {
      guia: 'Revisa por pestañas: **Contrato**, **Pago**, **Planilla** y **Actividades**. Cada documento se abre en el visor (lo puedes encoger y mover) y cada evidencia en el carrusel con zoom. En **Actividades**, cada obligación trae sus imágenes y, si el contratista los adjuntó, sus **archivos de evidencia** (hasta 5, PDF, Word o Excel) numerados **1.1**, **1.2**…: toca cualquiera y se abre en el visor (aunque esté minimizado); con las flechas pasas a los demás, ya precargados. ' +
              'Debajo de cada actividad sale **Calidad de la actividad** con **6 bombillos** en lenguaje técnico (no hay que tocar nada): si diferenció lo realizado (o si la **estructura** es igual a la cuenta anterior, una **plantilla rellenada** o el mismo orden de frases), si **cuantificó** y acompañó la cifra, si indicó **destinatario**, si dejó **entregable**, si ubicó la actividad **en el periodo** y si tiene **soporte** (naranja si solo dijo dónde verificarlo, verde si lo cargó o declaró que no requiere adjunto). Toca un bombillo verde y se resalta el fragmento. Toca uno **rojo** (o ámbar) y sale **qué falta** en una línea y una **frase sugerida** armada con su texto y [corchetes] donde debe completar; con **Pasar a la observación para el contratista** queda escrita como observación de esa obligación (si devuelves la cuenta, sale en el motivo y puedes editarla antes). Si alguno está en rojo, **Lo que «Te ayudo» le indica al contratista** muestra la pista que el botón del borrador le da con ese texto (qué le falta, con ejemplos entre [corchetes]). Con **Comparar con la cuenta anterior** ves, lado a lado, lo que escribió antes en esa obligación. **Evidencias de cuentas anteriores** abre la galería de imágenes y adjuntos de TODAS sus cuentas anteriores en esa obligación. Si una evidencia de esta cuenta ya se presentó antes (aunque salte cuentas), sale marcada: **rojo «Igual a la de la cuenta N»** cuando es el mismo archivo o la misma imagen vuelta a subir, y **ámbar «Muy parecida»** cuando se ve igual pero puede ser otra captura de la misma pantalla con otros datos (compáralas en la galería). Si es igual a la de **otro contrato** (p. ej. la foto de una reunión compartida) solo se informa. El bombillo de **soporte** también lo dice. Se mide la forma de escribir, no el vocabulario: repetir los términos de la obligación no cuenta. En **Tomar decisión** sale el resumen por obligación. ' +
            'Arriba, **Calidad del primer filtro** dice qué tan completa llegó la cuenta cuando el supervisor la aprobó (una casilla por obligación; pasa el dedo o el mouse para ver sus bombillos). Si Supervisión no la mandó, se mide aquí y se guarda sola. ' +
            'Marca con ✓ lo revisado. En cada obligación y documento tienes dos cajas: **Nota interna** (solo el equipo) y **Para el contratista**. **Guardar revisión** no cambia el estado: la retomas donde quedaste. ' +
            'Al **devolver**, el motivo sale ya escrito con tus observaciones para el contratista, en orden; lo editas y confirmas. Las notas internas nunca le llegan, y si apruebas, las observaciones no se envían. ' +
            'Si tu usuario no decide, deja tu **Visto bueno** (sugieres aprobar) o **Con inconsistencia** (sugieres devolver): se arma tu **informe de revisión** (PDF interno). Quien decide ve arriba de **Tomar decisión** lo que sugirieron el revisor de Supervisión y el de Contratación, con sus informes; si el de Contratación sugirió devolver y se aprueba, se escribe una línea de por qué.',
      botones: [
        { texto: '¿Qué le llega al contratista si devuelvo?', responde: function () {
            var r = RV(); if (!r || !r._detalle()) return 'La cuenta todavía está cargando.';
            var t = r._observaciones ? r._observaciones() : '';
            return t ? 'Esto sale ya escrito en el motivo (lo puedes editar al decidir):\n\n' + t : 'Todavía no hay observaciones para el contratista. Déjalas con **Para el contratista** en cada obligación o documento.';
          } },
        { texto: '¿Qué me falta por mirar?', responde: function () {
            var r = RV(); if (!r || !r._detalle()) return 'La cuenta todavía está cargando.';
            var B = r._bitacora(), docs = r._docs(), d = r._detalle();
            var fd = docs.filter(function (x) { return !B.vistos['doc:' + x.id]; });
            var fo = d.obligaciones.filter(function (o) { return !B.vistos['obl:' + o.n]; });
            if (!fd.length && !fo.length) return 'Nada: ya marcaste todo como revisado.';
            var t = [];
            if (fo.length) t.push('**Obligaciones:** ' + fo.map(function (o) { return o.n; }).join(', '));
            if (fd.length) t.push('**Documentos:** ' + fd.map(function (x) { return x.titulo; }).join(', '));
            return t.join('\n');
          } },
        { texto: '¿Cuadran los saldos?', responde: function () {
            var r = RV(), d = r && r._detalle(); if (!d) return 'La cuenta todavía está cargando.';
            if (d.historialPendiente) return 'El historial del contrato todavía está llegando: pregunta de nuevo en un momento.';
            var k = d.cuenta.campos || {}, h = d.historial || [];
            var s = K.aNumero(k.saldo), c = K.aNumero(k.cobro), n = K.aNumero(k.nuevoSaldo);
            var t = 'Saldo **' + pesos(s) + '** − cobro **' + pesos(c) + '** = ' + pesos(s - c) + (Math.abs(s - c - n) > 1 ? ' ⚠ y declaró **' + pesos(n) + '**.' : ' ✓');
            var i = -1; h.forEach(function (x, j) { if (x.actual) i = j; });
            if (i > 0) {
              var a = h[i - 1];
              t += '\nLa cuenta ' + a.informe + ' dejó **' + pesos(a.nuevoSaldo) + '**' + (Math.abs(a.nuevoSaldo - s) > 1 ? ' ⚠ no coincide con el saldo actual.' : ' ✓ coincide.');
            }
            return t;
          } },
        { texto: '¿Por qué la devolvieron antes?', responde: function () {
            var r = RV(), d = r && r._detalle(); if (!d) return 'La cuenta todavía está cargando.';
            if (d.historialPendiente) return 'El historial del contrato todavía está llegando: pregunta de nuevo en un momento.';
            var dev = (d.traza.eventos || []).filter(function (e) { return e.estado === 'DEVUELTA'; });
            if (!dev.length) return 'Es la primera vez que llega: no la han devuelto.';
            return dev.map(function (e) { return '· **' + e.fecha + '**' + (e.quien ? ' (' + nombre(e.quien) + ')' : '') + ': «' + (e.motivo || 'sin motivo escrito') + '»'; }).join('\n');
          } },
        { texto: '¿A nombre de quién sale el aviso?', responde: function () {
            var r = RV(), d = r && r._detalle(); if (!d) return 'La cuenta todavía está cargando.';
            return 'Lo firmas **tú** (' + nombre(d.yo && d.yo.nombre) + ') · Oficina de Contratación: al contratista y al grupo del supervisor. Cuando devuelve el supervisor, firma él. El texto se edita en ADMIN › Configuración › Avisos.\n' +
              'Si el administrador te marcó **SIN CONTRATO**, hacia afuera no sale tu nombre: el WhatsApp dice **Usuario Contratación** y el estado de cuenta y los informes dicen **Usuario revisor** (o el texto que ADMIN haya puesto). Por dentro queda que fuiste tú.';
          } }
      ]
    };
  };

  /* ══════════════ 5.4 · oficina ══════════════ */

  function RQ() { return window.REQS || null; }
  function CM() { return window.COMUS || null; }
  function RP() { return window.REPORTE || null; }

  GUIAS.requerimientos = function () {
    return {
      guia: 'En **Contratistas** eliges a quién pedirle algo: toca **Redactar** o marca varios y redacta una sola vez (máximo 20). ' +
            'Le llega como notificación y por WhatsApp, y queda en su buzón. En **Historial** ves todo lo pedido; márcalo **atendido** cuando lo resuelva.',
      botones: [
        { texto: '¿Cuántos siguen abiertos?', responde: function () {
            var d = RQ() && RQ()._datos(); if (!d) return 'Todavía está cargando.';
            var ab = d.lista.filter(function (r) { return r.estado !== 'ATENDIDO'; });
            if (!d.lista.length) return 'Todavía no se ha hecho ningún requerimiento desde la app nueva.';
            if (!ab.length) return 'Ninguno: los ' + d.lista.length + ' requerimientos están atendidos. ✓';
            return '**' + ab.length + '** abiertos de ' + d.lista.length + '. El más viejo es del **' + ab[ab.length - 1].fecha.split('-').reverse().join('/') + '** (' + nombre(ab[ab.length - 1].nombre) + ').';
          } },
        { texto: '¿Quién tiene más pendientes?', responde: function () {
            var d = RQ() && RQ()._datos(); if (!d) return 'Todavía está cargando.';
            var ab = d.lista.filter(function (r) { return r.estado !== 'ATENDIDO'; });
            if (!ab.length) return 'Nadie tiene requerimientos abiertos.';
            return listaCorta(top(ab, 'nombre', 99), function (x) { return '· **' + nombre(x.k) + '**: ' + x.n; }, 6);
          } },
        { texto: '¿A quién no le llegó el aviso?', responde: function () {
            var d = RQ() && RQ()._datos(); if (!d) return 'Todavía está cargando.';
            var m = d.lista.filter(function (r) { return /falló|SIN/.test(r.aviso || ''); });
            if (!m.length) return 'A todos les salió el aviso por algún canal. ✓';
            return listaCorta(m, function (r) { return '· **' + nombre(r.nombre) + '** (' + r.id + '): ' + r.aviso; }, 6) +
              '\nRevisa su teléfono en DATOS PERSONALES del contratista.';
          } }
      ]
    };
  };

  GUIAS.comunicados = function () {
    return {
      guia: 'Toca **Nuevo comunicado**: escribe, adjunta documentos (PDF, fotos, Word, Excel…) y publica. Llega como notificación a los teléfonos de los contratistas. ' +
            'Si te equivocaste, **Retirar** lo quita de su app sin borrarlo. Los documentos se abren en el visor.',
      botones: [
        { texto: '¿Cuántos teléfonos lo reciben?', responde: function () {
            var d = CM() && CM()._datos(); if (!d) return 'Todavía está cargando.';
            if (d.telefonos === null || d.telefonos === undefined) return 'No pude contar los teléfonos ahora.';
            return '**' + d.telefonos + '** teléfonos de contratistas tienen los avisos activados. Los demás lo ven cuando abren la app.';
          } },
        { texto: '¿Qué he publicado yo?', responde: function () {
            var d = CM() && CM()._datos(); if (!d) return 'Todavía está cargando.';
            var m = d.lista.filter(function (c) { return c.mio; });
            if (!m.length) return 'Todavía no has publicado comunicados desde la app nueva.';
            return listaCorta(m, function (c) { return '· ' + (c.fecha ? c.fecha.split('-').reverse().join('/') + ' · ' : '') + (c.estado === 'RETIRADO' ? '(retirado) ' : '') + '«' + String(c.texto || '').slice(0, 60) + '»'; }, 6);
          } }
      ]
    };
  };

  GUIAS.reporte = function () {
    return {
      guia: 'Elige el **rango** (o toca un atajo), filtra por **estado**, **quién revisó** o **secretaría**, y descarga en **PDF** o **Excel**. ' +
            'Quién revisó sale de lo que se registra al decidir; en las cuentas viejas, del registro histórico de Contratación, **nunca del supervisor**.',
      botones: [
        { texto: 'Resúmeme el rango', responde: function () {
            var r = RP(); var f = r ? r._filtradas() : []; if (!r || !r._datos()) return 'Todavía está cargando.';
            if (!f.length) return 'No hay cuentas decididas en ' + r._rango().toLowerCase() + '.';
            var a = f.filter(function (x) { return x.estado === 'A'; }).length;
            return '**' + r._rango() + '**: ' + f.length + ' cuentas, **' + a + '** aprobadas y **' + (f.length - a) + '** devueltas (' + Math.round((f.length - a) * 100 / f.length) + '% se devuelve).';
          } },
        { texto: '¿Por qué se devuelve más?', responde: function () {
            var r = RP(); var f = r ? r._filtradas().filter(function (x) { return x.estado === 'D' && x.motivo; }) : [];
            if (!f.length) return 'No hay devoluciones con motivo en este rango.';
            var temas = { 'Planilla / seguridad social': /planilla|pila|seguridad social|eps|arl|pension/i, 'Saldos y valores': /saldo|valor|cobro|\$/i,
                          'Firmas': /firma/i, 'RUT': /\brut\b/i, 'Evidencias / informe': /evidencia|informe|actividad|anexo/i, 'Fechas / periodo': /fecha|periodo|mes/i };
            var c = {};
            f.forEach(function (x) { Object.keys(temas).forEach(function (t) { if (temas[t].test(x.motivo)) c[t] = (c[t] || 0) + 1; }); });
            var ks = Object.keys(c).sort(function (a, b) { return c[b] - c[a]; });
            if (!ks.length) return 'Los motivos no caen en un tema común. Mira la lista de devueltas.';
            return ks.map(function (k) { return '· **' + k + '**: ' + c[k]; }).join('\n') + '\n(de ' + f.length + ' devoluciones con motivo; una puede contar en varios temas)';
          } },
        { texto: '¿Quién revisó más?', responde: function () {
            var r = RP(); var f = r ? r._filtradas() : []; if (!f.length) return 'No hay cuentas en este rango.';
            return listaCorta(top(f.map(function (x) { return { k: x.revisor || 'Sin registro' }; }), 'k', 99), function (x) { return '· **' + nombre(x.k) + '**: ' + x.n; }, 6);
          } }
      ]
    };
  };

  /* 26/09 · SOLICITUDES de los contratistas */
  function SB() { return window.SOLICITUDES || null; }
  GUIAS.solicitudes = function () {
    return {
      guia: 'Aquí llega lo que piden los contratistas: **acceso** (desde la entrada de la app, cuando su contrato está inactivo o todavía no están registrados) y **adición, cesión, modificación o corrección y suspensión** (desde su app). ' +
            'Toca **Responder** (le llega por WhatsApp o en su app, sin evaluación), registra una **Gestión** con lo que hiciste, o **borra** las que sean basura. ' +
            'En las de **contrato nuevo** y **adición**, toca **Validar**: valida el documento (y, en la adición, la secretaría y que el contrato siga ACTIVO) y abre el registro con los datos precargados y el clausulado o el otrosí al lado. ' +
            'En el contrato nuevo, el objeto y las obligaciones ya vienen sacados del clausulado: revísalos. Al guardar, la solicitud sale sola de la bandeja.',
      botones: [
        { texto: '¿Cuántas faltan por responder?', responde: function () {
            var d = SB() && SB()._datos(); if (!d) return 'Todavía está cargando.';
            var p = d.lista.filter(function (r) { return SB()._grupo(r) === 'PENDIENTE'; });
            if (!p.length) return 'Ninguna: estás al día. ✓';
            var vieja = p[p.length - 1];
            return '**' + p.length + '** por responder. La que más espera es la **' + vieja.id + '** de ' + nombre(vieja.nombre) + ' (' + String(vieja.fecha).slice(0, 10) + ').';
          } },
        { texto: '¿Quiénes piden acceso?', responde: function () {
            var d = SB() && SB()._datos(); if (!d) return 'Todavía está cargando.';
            var p = d.lista.filter(function (r) { return r.origen === 'LOGIN' && SB()._grupo(r) === 'PENDIENTE'; });
            if (!p.length) return 'Nadie está esperando acceso.';
            return listaCorta(p, function (r) { return '· **' + nombre(r.nombre) + '** (' + r.documento + ')' + (r.activoAhora ? ' · ya tiene contrato ACTIVO' : ''); }, 8);
          } },
        { texto: '¿Qué es CORREO SIN DRIVE?', responde: function () {
            var d = SB() && SB()._datos();
            var n = d ? d.lista.filter(function (r) { return r.tipo === 'CORREO SIN DRIVE' && SB()._grupo(r) === 'PENDIENTE'; }).length : 0;
            return 'La pone el sistema cuando no logra compartir en Drive las carpetas de las cuentas con el correo del contratista (ese correo no tiene cuenta de Google o está mal escrito). ' +
                   'Pídele un correo con cuenta de Google y que lo cambie en **DATOS PERSONALES**: en unos minutos el sistema le comparte sus carpetas, le quita el acceso al correo anterior y **cierra sola** la solicitud (responde «SISTEMA»). ' +
                   'En la app sigue viendo sus documentos igual.' + (n ? '\n\nHoy hay **' + n + '** pendiente' + (n > 1 ? 's' : '') + '.' : '');
          } },
        { texto: '¿Qué es una gestión suelta?', responde: function () {
            return 'Lo que la oficina hizo por un contrato sin que el contratista lo pidiera (lo atendieron, se tramitó algo). Se registra con **Registrar gestión** y el contratista la ve en su panel.';
          } }
      ]
    };
  };

  /* 06/10 · MIS REGISTROS: dónde descargar lo que hice */
  function MRG() { return window.MISREGISTROS || null; }
  GUIAS.misregistros = function () {
    return {
      guia: 'Aquí está **todo lo que has hecho** en la app (cuentas aprobadas y devueltas, ingresos, adiciones, cesiones, suspensiones y correcciones), con fecha y hora. Elige el **periodo**, filtra por **qué hiciste** y descárgalo en **PDF** (un bloque por registro) o en **Excel** (una fila por registro). El archivo baja con tu nombre y las fechas.',
      botones: [
        { texto: 'Resúmeme el periodo', responde: function () {
            var r = MRG(); var f = r ? r._filtradas() : []; if (!r || !r._datos()) return 'Todavía está cargando.';
            if (!f.length) return 'No hay registros en este periodo.';
            var m = {}; f.forEach(function (x) { m[x.tipo] = (m[x.tipo] || 0) + 1; });
            return '**' + f.length + '** registros:\n' + Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).map(function (k) { return '· **' + k + '**: ' + m[k]; }).join('\n');
          } },
        { texto: '¿Cómo lo descargo?', responde: function () {
            return 'Elige el periodo arriba (o **Otro rango** con las fechas) y toca **Descargar PDF** o **Descargar Excel**. Baja solo lo que ves en la lista: si filtras por un tipo o buscas algo, el archivo sale igual.';
          } }
      ]
    };
  };

  /* 17/10 · AGENDA DE REVISIÓN: la guía y las preguntas viven en js/agenda.js
     (el mismo archivo en SUPERVISIÓN, CONTRATACIÓN y ADMIN) */
  GUIAS.agenda = function () {
    return window.AGENDA && window.AGENDA.ayuda ? window.AGENDA.ayuda()
      : { guia: 'Aquí ves qué días te llega cuánto trabajo y de quiénes.', botones: [] };
  };

  /* 10/11 · CALIDAD DEL PRIMER FILTRO: la guía vive en js/calidad.js (mismo archivo en CONTRATACIÓN, ADMIN y SUPERVISIÓN) */
  GUIAS.calidad = function () {
    return window.CALIDAD && window.CALIDAD.ayuda ? window.CALIDAD.ayuda()
      : { guia: 'Qué tan completas llegan a Contratación las cuentas que aprueba cada supervisor.', botones: [] };
  };

  var TITULOS = { inicio: 'Tu inicio', misregistros: 'Mis registros',
                  revisar: 'Revisar cuentas', cuenta: 'Revisión de cuenta',
                  requerimientos: 'Requerimientos', comunicados: 'Comunicados', reporte: 'Reporte de Contratación', solicitudes: 'Solicitudes' };
  TITULOS.agenda = 'Agenda de revisión';
  TITULOS.calidad = 'Calidad del primer filtro';

  /* 04/12 · ÓRDENES DE PAGO Y EGRESOS EN EXCEL: la guía vive en js/ordenes.js */
  GUIAS.ordenes = function () {
    return window.ORDENES && window.ORDENES.ayuda ? window.ORDENES.ayuda()
      : { guia: 'Descarga en Excel la orden de pago y el egreso de cada cuenta.', botones: [] };
  };
  TITULOS.ordenes = 'Órdenes de pago y egresos';

  /* 10.2 · las guías de contratistas (lista, ficha, gestión y carga masiva) viven en
     js/ayuda-contratos.js, el mismo archivo de ADMIN-FLANDES */
  if (window.AYUDA_CONTRATOS) window.AYUDA_CONTRATOS.sumar(GUIAS, TITULOS);

  function montar(vista, extra) {
    if (!K.piezas.insights) return;
    var g = GUIAS[vista];
    if (!g) return;
    var base = g();
    var cfg = {
      vista: (extra && extra.vista) || TITULOS[vista] || vista,
      clave: vista,   /* 24/10 · el asistente sabe en qué vista está (preguntas frecuentes) */
      guia: function () { return g().guia; },
      botones: base.botones || [],
      alto: !!base.alto
    };
    if (base.filas) { cfg.filas = base.filas; cfg.medidas = base.medidas; cfg.filtros = base.filtros; }
    K.piezas.insights.montar(cfg);
  }

  window.AYUDA = {
    configurar: function (fn) { if (typeof fn === 'function') CTX = fn; },
    montar: montar,
    tiene: function (v) { return !!GUIAS[v]; },
    _guias: GUIAS
  };
}());
