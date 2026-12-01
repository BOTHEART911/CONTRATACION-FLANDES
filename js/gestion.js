/* ============================================================
   CONTRATACION-FLANDES · GESTIÓN DE CONTRATOS
   Ecosistema Flandes · Fase 5, entrega 5.2

   Cuatro vistas, cada una con su ruta (así el botón atrás del banner y el
   del teléfono hacen lo que se espera):
     #/agregar              registrar un contrato
     #/adicion/<id>         1ª o 2ª adición (o corregir la última)
     #/cesion/<id>          ceder el contrato a otra persona
     #/suspension/<id>      registrar o cambiar la suspensión
     #/terminacion/<id>     terminación anticipada (01/12)

   10.2 · ARCHIVO COMPARTIDO: el mismo en CONTRATACION-FLANDES y en
   ADMIN-FLANDES (ADMIN llega a las mismas funciones del CORE por sus
   rutas con su nombre). La CESIÓN ahora crea la fila del cesionario y
   parte plazo, valor e informes entre los dos.

   La app vieja (referencia, no copia) tenía todo en formularios de 20
   campos que se enviaban para descubrir el error al final. Aquí:
     · el documento se valida ANTES de mostrar el resto del formulario;
     · cada campo dice lo que falta mientras se escribe (CDP de 10 dígitos
       con el año ya puesto, valor en letras en vivo, obligaciones contadas);
     · el servidor decide si una adición es la 1ª o la 2ª y vuelve a validar
       TODO: el front solo avisa antes.
     · antes de guardar sale el resumen; al guardar, el cohete.

   Lo que devuelve el CORE al guardar trae la lista de contratistas fresca:
   la vista CONTRATISTAS queda al día sin otro viaje.
   ============================================================ */
(function () {
  'use strict';

  var K = window.KIT;
  var C = {};                       /* lo que da app.js: app, puede, irA, errorCaja */
  var OPCIONES = null;              /* secretarías, supervisores y tipos */
  var ULTIMA = null;                /* lo que está en pantalla, para Insights */

  function configurar(o) { C = o || {}; }

  /* ══════════════ piezas de formulario ══════════════ */

  function ayuda(c, texto) {
    if (texto) c.appendChild(K.nodo('<small class="campo__ayuda">' + texto + '</small>'));
  }

  function campoTexto(donde, D, clave, titulo, texto, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var inp = o.area
      ? K.nodo('<textarea rows="' + (o.filas || 3) + '"></textarea>')
      : K.nodo('<input type="text" autocomplete="off"' + (o.numerico ? ' inputmode="numeric"' : '') + '>');
    if (o.marcador) inp.placeholder = o.marcador;
    inp.value = D[clave] || '';
    c.appendChild(inp);
    ayuda(c, texto);
    inp.addEventListener('input', function () {
      if (o.numerico) inp.value = inp.value.replace(/\D/g, '').slice(0, o.numerico);
      if (o.mayus) {
        var p = inp.selectionStart;
        inp.value = inp.value.toUpperCase();
        try { inp.setSelectionRange(p, p); } catch (e) {}
      }
      D[clave] = inp.value.trim();
      if (o.alCambiar) o.alCambiar(D[clave]);
    });
    donde.appendChild(c);
    return inp;
  }

  function campoLista(donde, D, clave, titulo, texto, opciones, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var sel = K.nodo('<select><option value="">Selecciona</option></select>');
    opciones.forEach(function (op) {
      var x = document.createElement('option');
      x.value = op.valor;
      x.textContent = op.texto;
      if (op.bloqueada) { x.disabled = true; x.textContent += ' — ya tiene contrato activo aquí'; }
      if (op.valor === D[clave]) x.selected = true;
      sel.appendChild(x);
    });
    c.appendChild(sel);
    ayuda(c, texto);
    sel.addEventListener('change', function () { D[clave] = sel.value; if (o.alCambiar) o.alCambiar(sel.value); });
    donde.appendChild(c);
    return sel;
  }

  function campoFecha(donde, D, clave, titulo, texto, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var inp = K.nodo('<input type="text" readonly data-kit-fecha placeholder="dd/mm/aaaa" data-titulo="' + K.esc(titulo) + '"' +
      (o.anioFijo ? ' data-anio-fijo="' + o.anioFijo + '"' : '') +
      (o.desde ? ' data-desde="' + o.desde + '"' : '') + '>');
    inp.value = D[clave] || '';
    c.appendChild(inp);
    ayuda(c, texto);
    inp.addEventListener('change', function () {
      /* la rueda deja ISO; a la hoja va dd/mm/aaaa, como el resto de CONTRATISTAS */
      D[clave] = K.fecha(inp.value.trim());
      if (o.alCambiar) o.alCambiar(D[clave]);
    });
    donde.appendChild(c);
    return inp;
  }

  /** Pesos: se escribe en números y se ve con puntos; debajo, en letras. */
  function campoPesos(donde, D, clave, titulo, texto, o) {
    o = o || {};
    var c = K.nodo('<label class="campo"><span>' + K.esc(titulo) + '</span></label>');
    var caja = K.nodo('<div class="cta-pesos"><span class="cta-pesos__signo" aria-hidden="true">$</span></div>');
    var inp = K.nodo('<input type="tel" inputmode="numeric" class="cta-inp cta-inp--pesos" autocomplete="off">');
    if (D[clave]) inp.value = K.numero(D[clave]);
    caja.appendChild(inp);
    c.appendChild(caja);
    var eco = K.nodo('<p class="gs-letras" aria-live="polite"></p>');
    c.appendChild(eco);
    ayuda(c, texto);
    function pintar() {
      var n = K.aNumero(D[clave]);
      eco.textContent = n ? letras(n) : '';
      if (o.alCambiar) o.alCambiar(n);
    }
    K.pesosEnVivo(inp, function (limpio) { D[clave] = limpio; pintar(); });
    pintar();
    donde.appendChild(c);
    return inp;
  }

  /**
   * CDP: 10 dígitos que empiezan por el año de la vigencia. El año se
   * pone solo (como el RP en CONTRATISTA) y se escribe el final: 526 queda
   * 2026000526. Si se pega el número completo, también sirve.
   */
  function campoCodigo(donde, D, clave, titulo, texto, anio) {
    anio = String(anio);
    var c = K.nodo('<label class="campo campo--rp"><span>' + K.esc(titulo) + '</span></label>');
    var caja = K.nodo('<div class="rp"></div>');
    var pre = K.nodo('<span class="rp__anio" aria-hidden="true">' + K.esc(anio) + '</span>');
    var inp = K.nodo('<input type="text" inputmode="numeric" class="rp__final" autocomplete="off" maxlength="10" placeholder="Ej: 526">');
    var previo = String(D[clave] || '');
    inp.value = previo.length === 10 ? previo.slice(4).replace(/^0+/, '') : previo;
    caja.appendChild(pre);
    caja.appendChild(inp);
    c.appendChild(caja);
    var eco = K.nodo('<p class="rp__eco" aria-live="polite"></p>');
    c.appendChild(eco);
    ayuda(c, texto);
    function repintar() {
      var d = inp.value.replace(/\D/g, '').slice(0, 10);
      inp.value = d;
      var full = !d ? '' : (d.length > 6 ? d : anio + ('000000' + d).slice(-6));
      D[clave] = full;
      var ok = full.length === 10 && full.indexOf(anio) === 0;
      c.classList.toggle('campo--ok', ok);
      eco.textContent = full ? (ok ? 'Va a quedar como ' + full : (full.length !== 10 ? 'Un CDP completo tiene 10 dígitos' : full + ' no empieza por ' + anio)) : '';
    }
    inp.addEventListener('input', repintar);
    pre.addEventListener('click', function () { inp.focus(); });
    repintar();
    donde.appendChild(c);
    return inp;
  }

  function botones(donde, textoSi, alGuardar, alCancelar) {
    var fila = K.nodo('<div class="campo-fila campo-fila--botones"></div>');
    var no = K.nodo('<button type="button" class="kit-btn kit-btn--plano">Cancelar</button>');
    var si = K.nodo('<button type="submit" class="kit-btn kit-btn--marca">' + K.esc(textoSi) + '</button>');
    fila.appendChild(no);
    fila.appendChild(si);
    no.addEventListener('click', alCancelar);
    donde.appendChild(fila);
    return si;
  }

  /* ══════════════ números en letras (igual que el CORE) ══════════════
     Solo para enseñar mientras se escribe: el texto que se guarda lo
     escribe el servidor. Probado contra las 223 filas de la hoja: 220
     iguales; las tres distintas tienen el error en la hoja (DIESCISIETE,
     VENTISEIS y un 7.000.000 escrito como SETECIENTOS MIL). */
  function letras(numero) {
    var U = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
    var D = ['', 'DIEZ', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
    var Cc = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS',
              'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];
    var E = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
    function dec(n) {
      if (n < 10) return U[n];
      if (n < 20) return E[n - 10];
      if (n === 20) return 'VEINTE';
      if (n < 30) return 'VEINTI' + U[n % 10];
      return D[Math.floor(n / 10)] + (n % 10 ? ' Y ' + U[n % 10] : '');
    }
    function cen(n) {
      if (n === 100) return 'CIEN';
      if (n > 100) return (Cc[Math.floor(n / 100)] + ' ' + dec(n % 100)).trim();
      return dec(n);
    }
    function mil(n) {
      if (n < 1000) return cen(n);
      if (n < 1000000) {
        var m = Math.floor(n / 1000), r = n % 1000;
        return ((m === 1 ? 'MIL' : cen(m) + ' MIL') + (r ? ' ' + cen(r) : '')).trim();
      }
      var mi = Math.floor(n / 1000000), re = n % 1000000;
      return ((mi === 1 ? 'UN MILLON' : cen(mi) + ' MILLONES') + ' ' + (re ? mil(re) : 'DE')).trim();
    }
    var n = Math.round(Number(numero) || 0);
    return n ? (mil(n) + ' PESOS M/CTE').replace(/\s+/g, ' ') : '';
  }

  /* ══════════════ REGLA ÚNICA DE OBLIGACIONES (07/10/2026) ══════════════
     El MISMO código vive en js/gestion.js (CONTRATACION y ADMIN) y en
     Obligaciones.gs del CORE: si se cambia aquí, se cambia en los tres.

     Inicio de obligación = número 1 a 26 + separador (. ) - : – —).
       · Puede ir sin espacio después ("11.Realizar", "3-Organizar",
         "4)Atender") y en cualquier parte del texto, no solo al comienzo
         del renglón: basta que antes haya un final de frase (. ; :), un
         salto de renglón o el comienzo del texto.
       · Con espacio después ("4. Apoyar") vale también en medio de una
         frase, como en la app vieja.
       · El orden manda: solo cuenta el número que sigue (1, 2, 3…).
       · NO cuentan: números pegados a otros dígitos o letras ("2026.",
         "A1."), referencias ("594/2000", "CPS-250-2026", "10:30", "3.5",
         "1.000.000"), ni números que van después de "artículo", "numeral",
         "literal", "No.", "ley", "decreto"… ("artículo 5. Del…").
     Devuelve { lista, avisos }. Los avisos no impiden guardar: obligan a
     confirmar el conteo. */
  var OBL_TOPE = 26;

  /* 07/10 · CELULAR DEL CONTRATISTA: el real o vacío, nunca un genérico.
     Misma regla que FC_celularRevisar_ (Contratacion.gs del CORE). Sin
     celular, la contraseña inicial es su documento y no sale WhatsApp. */
  var SIN_CEL_TXT = 'Sin celular: no le llega el mensaje. Su contraseña será su documento: díselo al contratista.';
  function celularGenerico(t) {
    var r = t.slice(1);
    if (/^(\d)\1+$/.test(r)) return true;
    if (/(\d)\1{6,}/.test(t)) return true;
    if (/^(\d\d)\1{3,}/.test(r)) return true;
    if ('01234567890'.indexOf(r) >= 0 || '98765432109'.indexOf(r) >= 0) return true;
    return ['3001234567', '3000000001', '3001112233'].indexOf(t) >= 0;
  }
  function celularRevisar(v) {
    var t = String(v === null || v === undefined ? '' : v).replace(/\D/g, '');
    if (t.length === 12 && t.indexOf('57') === 0) t = t.slice(2);
    if (!t) return { tel: '', error: '' };
    if (t.length !== 10) return { tel: t, error: 'El celular ' + t + ' no tiene 10 dígitos. Escribe el real o déjalo vacío.' };
    if (t.charAt(0) !== '3') return { tel: t, error: 'El celular ' + t + ' no empieza por 3. Escribe el real o déjalo vacío.' };
    if (celularGenerico(t)) return { tel: t, error: 'El celular ' + t + ' es un número genérico. Escribe el real o déjalo vacío (sin celular, su contraseña será su documento).' };
    return { tel: t, error: '' };
  }
  var OBL_REF = /^(?:art[ií]culos?|arts?|numerales?|literal(?:es)?|incisos?|par[aá]grafos?|leyes|ley|decretos?|resoluci[oó]n(?:es)?|acuerdos?|ordenanzas?|circular(?:es)?|sentencias?|cap[ií]tulos?|[ií]tems?|puntos?|anexos?|cl[aá]usulas?|tomos?|folios?|p[aá]ginas?|p[aá]gs?|tablas?|cuadros?|figuras?|gr[aá]ficos?|versi[oó]n|fases?|etapas?|lotes?|grados?|niveles?|pisos?|calles?|carreras?|cras?|kras?|cll?|kr|manzanas?|mz|casas?|apto|apartamentos?|torres?|bloques?|comunas?|sectores?|zonas?|vigencias?|n[uú]meros?|n[uú]m|nros?|no|n|nº|n°)$/i;
  var OBL_LETRA = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ¿¡"“«'(\[]/;
  var OBL_MAYUS = /[A-ZÁÉÍÓÚÜÑ¿¡"“«'(\[]/;

  var OBL_INVISIBLES = /[\u00AD\u200B-\u200D\u2060\uFEFF]/g;              /* espacios de ancho cero que trae el PDF */
  function oblLimpia(s) { return String(s || '').replace(OBL_INVISIBLES, '').replace(/\s+/g, ' ').trim(); }
  function oblCorto(s, n) { s = oblLimpia(s); return s.length > n ? s.slice(0, n) + '…' : s; }

  /** Todas las marcas posibles "N." del texto, con su fuerza. */
  function oblMarcas(t) {
    var re = /(\d{1,2})[ \t]*([.)\-:–—])[.)\-:–—]?/g, m, out = [];     /* "5." "5.-" "5)." */
    while ((m = re.exec(t)) !== null) {
      var i = m.index, n = +m[1], fin = i + m[0].length;
      var prev = i > 0 ? t.charAt(i - 1) : '';
      var parentesis = prev === '(' && m[2] === ')';
      if (parentesis) { i--; prev = i > 0 ? t.charAt(i - 1) : ''; }                       /* "(4) Atender" */
      if (prev && /[0-9A-Za-zÁÉÍÓÚÜÑáéíóúüñ\/\-–—°º_@#$%+=*&]/.test(prev)) continue;   /* pegado a otra cosa */
      if (prev === ',') continue;                                                          /* 1,5 · listas de cifras */
      /* lo que sigue al separador: espacios y luego una letra */
      var j = fin, conEspacio = false;
      while (j < t.length && /\s/.test(t.charAt(j))) { j++; conEspacio = true; }
      if (conEspacio && /[.\-–—:]/.test(t.charAt(j))) {                                  /* "5. .Apoyar" · "5. - Apoyar" */
        j++; while (j < t.length && /\s/.test(t.charAt(j))) j++;
      }
      var sig = t.charAt(j);
      if (!sig || !OBL_LETRA.test(sig)) continue;                                          /* 3.5 · 10:30 · 12-03-2026 · fin del texto */
      /* la palabra de antes ("artículo 5.", "No. 5.") lo vuelve referencia */
      var antes = t.slice(Math.max(0, i - 40), i);
      var pal = /([A-Za-zÁÉÍÓÚÜÑáéíóúüñºª°]+)\.?\s*$/.exec(antes);
      var finFrase = /[.;:!?)\]"”»]\s*$/.test(antes) && !/\d[.;:]\s*$/.test(antes) || /\n[ \t]*$/.test(antes);
      if (pal && OBL_REF.test(pal[1]) && !/[;:]\s*$/.test(antes)) {
        /* "artículo 5." es referencia; "…del artículo. 5. Hacer" no, porque hay punto de frase */
        var conPunto = /\.\s*$/.test(antes) && !/^(?:no|n|nros?|n[uú]m|arts?|p[aá]gs?)$/i.test(pal[1]);
        if (!conPunto) continue;
      }
      var inicioTexto = t.slice(0, i).trim() === '';
      out.push({
        i: i, fin: j, n: n,                       /* fin = donde empieza el texto de la obligación */
        limite: finFrase || inicioTexto,          /* hay final de frase, renglón o comienzo antes */
        espacio: conEspacio && !parentesis,       /* "diez (10) días" no parte una frase */
        pegadoMayus: !conEspacio && /\s/.test(prev) && OBL_MAYUS.test(sig),   /* "… entidad 2.Hacer" */
        fuerte: (finFrase || inicioTexto) && OBL_MAYUS.test(sig)
      });
    }
    return out;
  }

  function oblPartir(texto) {
    var t = String(texto || '').replace(/\r\n?/g, '\n').replace(OBL_INVISIBLES, '');
    var res = { lista: [], avisos: [] };
    if (!t.trim()) return res;
    var marcas = oblMarcas(t), buenas = [], esperado = 1;
    marcas.forEach(function (x) {
      /* la siguiente en orden: con espacio vale en cualquier parte (regla vieja);
         sin espacio necesita final de frase, renglón, el comienzo del texto o
       una mayúscula detrás ("… entidad 2.Hacer"); "(N)" necesita final de frase */
      if (x.n === esperado && (x.espacio || x.limite || x.pegadoMayus)) { x.buena = true; buenas.push(x); esperado++; return; }
      if (!x.fuerte || !buenas.length) return;
      if (x.n > esperado && x.n <= 40) res.avisos.push({ tipo: 'salto', n: esperado - 1,
        texto: 'Después de la ' + (esperado - 1) + ' aparece la ' + x.n + ': falta la ' + esperado + (x.n > esperado + 1 ? ' (o más)' : '') + '.' });
      else if (x.n < esperado) res.avisos.push({ tipo: 'repetido', n: esperado - 1,
        texto: 'El número ' + x.n + ' aparece otra vez dentro de la obligación ' + (esperado - 1) + '.' });
    });
    if (!buenas.length) {
      res.lista = [oblLimpia(t)];
      res.avisos.push({ tipo: 'sinNumero', n: 1, texto: 'El texto no trae numeración (1. 2. 3. …): todo queda como UNA sola obligación.' });
      return res;
    }
    var pre = oblLimpia(t.slice(0, buenas[0].i));
    if (pre) res.avisos.push({ tipo: 'antes', n: 0, texto: 'Lo que va antes de la 1 no se guarda: «' + oblCorto(pre, 60) + '».' });
    var crudos = [];
    for (var k = 0; k < buenas.length; k++) {
      var crudo = t.slice(buenas[k].fin, k + 1 < buenas.length ? buenas[k + 1].i : t.length);
      var parte = oblLimpia(crudo);
      if (!parte) { res.avisos.push({ tipo: 'vacia', n: k + 1, texto: 'La obligación ' + (k + 1) + ' está vacía.' }); continue; }
      res.lista.push(parte);
      crudos.push(crudo);
    }
    /* muy larga frente a las demás: posible obligación pegada */
    if (res.lista.length >= 3) {
      var largos = res.lista.map(function (x) { return x.length; }).sort(function (a, b) { return a - b; });
      var mediana = largos[Math.floor(largos.length / 2)];
      res.lista.forEach(function (x, k) {
        if (x.length > 400 && x.length > mediana * 2.5) res.avisos.push({ tipo: 'larga', n: k + 1,
          texto: 'La obligación ' + (k + 1) + ' es mucho más larga que las demás (' + x.length + ' letras): revisa que no traiga otra pegada.' });
      });
    }
    /* después del último número, un renglón aparte que parece otra obligación */
    var ult = crudos[crudos.length - 1] || '';
    var reng = ult.split('\n').map(function (r) { return r.trim(); });
    for (var r = 1; r < reng.length; r++) {
      var resto = oblLimpia(reng.slice(r).join(' '));
      if (/[.;]$/.test(reng[r - 1]) && reng[r] && OBL_MAYUS.test(reng[r].charAt(0)) && resto.length >= 25) {
        res.avisos.push({ tipo: 'cola', n: res.lista.length,
          texto: 'Después de la ' + res.lista.length + ' sigue un renglón aparte sin número: «' + oblCorto(resto, 60) + '». Si es otra obligación, ponle su número.' });
        break;
      }
    }
    if (res.lista.length > OBL_TOPE) res.avisos.push({ tipo: 'tope', n: res.lista.length,
      texto: 'Son ' + res.lista.length + ': el máximo es ' + OBL_TOPE + '.' });
    return res;
  }

  /** Una lista ya partida, vuelta a numerar y partida otra vez, debe dar lo mismo.
      Si no, alguna obligación trae adentro el comienzo de otra. Devuelve el
      número de la primera que falla (0 = bien). */
  function oblPegada(lista) {
    /* lo que sobra al comienzo (".Apoyar", "- Apoyar") no cuenta como diferencia */
    function sin(x) { return oblLimpia(x).replace(/^[.\-–—:;,)\s]+/, ''); }
    var l = (lista || []).map(sin).filter(Boolean);
    if (!l.length) return 0;
    var otra = oblPartir(l.map(function (o, i) { return (i + 1) + '. ' + o; }).join('\n')).lista;
    for (var i = 0; i < l.length; i++) if (sin(otra[i]) !== l[i]) return i + 1;
    return otra.length !== l.length ? l.length : 0;
  }

  /** Lo que usan el alta, el editar y la masiva: la lista partida. */
  function partirObligaciones(texto) { return oblPartir(texto).lista; }

  /**
   * Vista previa en vivo debajo del campo: la lista numerada TAL COMO se va
   * a guardar (número + comienzo de cada una) y los avisos. Devuelve el
   * análisis para que el guardado lo use sin volver a partir.
   */
  function pintarObligaciones(caja, texto) {
    var r = oblPartir(texto);
    var l = r.lista, marca = {};
    r.avisos.forEach(function (a) { if (a.n) marca[a.n] = true; });
    if (!String(texto || '').trim()) { caja.innerHTML = ''; return r; }
    caja.innerHTML =
      '<p class="gs-obl__n"><b>' + l.length + '</b> ' + (l.length === 1 ? 'obligación' : 'obligaciones') +
        (l.length > OBL_TOPE ? ' — pasan de ' + OBL_TOPE : '') + ' · así se van a guardar</p>' +
      (r.avisos.length ? '<ul class="gs-obl__av" role="alert">' + r.avisos.map(function (a) {
        return '<li>' + K.icono('aviso', 14) + '<span>' + K.esc(a.texto) + '</span></li>';
      }).join('') + '</ul>' : '') +
      '<ol>' + l.slice(0, 40).map(function (x, i) {
        return '<li' + (marca[i + 1] ? ' class="gs-obl__ojo"' : '') + '><b class="gs-obl__num">' + (i + 1) + '.</b>' +
          '<span>' + K.esc(oblCorto(x, 110)) + '</span>' +
          '<small>' + x.length + '</small></li>';
      }).join('') + '</ol>';
    return r;
  }

  /** Con cualquier aviso, nadie guarda a ciegas: se confirma el conteo. */
  function confirmarObligaciones(r) {
    if (!r || !r.avisos.length) return Promise.resolve(true);
    var n = r.lista.length;
    return K.piezas.confirmar.preguntar({
      titulo: 'Vas a guardar ' + n + (n === 1 ? ' obligación' : ' obligaciones'),
      lista: r.avisos.map(function (a) { return [a.n ? 'Obligación ' + a.n : 'Texto', a.texto]; }),
      nota: 'Si el conteo está bien, sigue. Si no, toca Revisar y corrige el texto: la vista previa te muestra cómo queda.',
      si: 'Sí, son ' + n, no: 'Revisar'
    });
  }

  /* ══════════════ listas del formulario ══════════════ */

  function opciones() {
    if (OPCIONES) return Promise.resolve(OPCIONES);
    return K.pedir('opciones').then(function (d) { OPCIONES = d; return d; });
  }

  function nombre(s) { return K.piezas.personas ? K.piezas.personas.nombrePropio(s) : String(s || ''); }
  function titulo(s) {
    return nombre(s).replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); })
                    .replace(/ (De|Del|La|Las|Los|Y|E|En) /g, function (m) { return m.toLowerCase(); });
  }

  function cabecera(caja, icono, t, p) {
    caja.appendChild(K.nodo(
      '<header class="ct-cab">' +
      '  <span class="ct-cab__ico">' + K.icono(icono, 22) + '</span>' +
      '  <div><h2 class="ct-cab__t">' + K.esc(t) + '</h2>' +
      '  <p class="ct-cab__p">' + p + '</p></div>' +
      '</header>'));
  }

  function mal(e) { K.aviso((e && e.message) || 'No se pudo guardar.', 'malo', 9000); }

  /** Guardar = resumen → cohete → CORE → lista fresca → a la ficha. */
  function guardar(o) {
    return K.piezas.confirmar.abrir({
      titulo: o.titulo, lista: o.lista, nota: o.nota, si: o.si || 'Guardar', no: 'Revisar'
    }).then(function (ok) {
      if (!ok) return null;
      K.ocupado = true;
      return K.piezas.guardado.mientras(K.pedir(o.accion, o.datos, { ms: 90000 }), {
        titulo: o.cohete, sub: o.sub || 'No cierres la app.', pasos: o.pasos
      }).then(function (r) {
        K.ocupado = false;
        /* 27/10 · el alta devuelve solo su fila (soloFila): se parcha la lista en memoria */
        if (r && r.contratista && window.CONTRATISTAS && window.CONTRATISTAS.parchar) window.CONTRATISTAS.parchar(r.contratista);
        else if (r && r.contratistas && window.CONTRATISTAS) window.CONTRATISTAS.recibir(r.contratistas);
        /* 10.2 · ADMIN apunta la bitácora que trae la respuesta */
        if (r && window.GESTION_EXTRA && window.GESTION_EXTRA.alGuardar) window.GESTION_EXTRA.alGuardar(r);
        return r;
      }, function (e) { K.ocupado = false; mal(e); return null; });
    });
  }

  /* 27/10 · el aviso del contrato nuevo queda en cola en el CORE: se manda de fondo apenas
     llega la respuesta (no hace esperar a nadie). Si la red falla, el reloj lo manda en minutos. */
  function avisosDeFondo(r) {
    var cola = r && r.aviso && r.aviso.cola;
    if (!cola) return;
    K.pedir('altaAvisos', { cola: cola }, { ms: 90000 }).then(function (x) {
      if (x && x.ok === false) K.aviso('Quedó registrado, pero el aviso al contratista no salió: ' + (x.errores || []).join('; ') + '.', 'aviso', 9000);
    }, function () { /* lo manda el reloj */ });
  }

  function avisoEnvio(r) {
    /* el CORE dice si el WhatsApp o el push salieron; si no, se dice aquí */
    var a = r && (r.aviso && (r.aviso.contrato || r.aviso));
    if (a && a.ok === false) {
      K.aviso('Quedó guardado, pero el aviso al contratista no salió: ' + (a.error || 'sin canal disponible') + '.', 'aviso', 9000);
    }
  }

  /* ══════════════ AGREGAR ══════════════ */

  /* 26/09 · sub = documento que pidió acceso desde SOLICITUDES: llega ya escrito y validado */
  function agregar(sub) {
    var caja = K.nodo('<div class="kit-ancho vista gs"></div>');
    C.app.appendChild(caja);
    cabecera(caja, 'mas', 'AGREGAR CONTRATISTA',
      'Primero el documento: así sabes si se puede registrar antes de llenar nada.');

    var D = {};
    var V = null;                                   /* lo que dijo validarDocumento */
    var paso1 = K.nodo('<form class="kit-tarjeta formulario gs-paso" novalidate></form>');
    caja.appendChild(paso1);
    var docInp = campoTexto(paso1, D, 'documento', 'Documento del contratista', 'Sin puntos ni espacios. De 6 a 10 dígitos.',
      { numerico: 10, marcador: 'Ej: 1070602493', alCambiar: function () { if (V) invalidar(); } });
    var bVal = K.nodo('<button type="submit" class="kit-btn kit-btn--marca">' + K.icono('buscar', 16) + ' Validar documento</button>');
    paso1.appendChild(bVal);
    var veredicto = K.nodo('<div class="gs-veredicto" aria-live="polite"></div>');
    paso1.appendChild(veredicto);

    var paso2 = K.nodo('<form class="kit-tarjeta formulario gs-paso" novalidate hidden></form>');
    caja.appendChild(paso2);
    K.piezas.creditos.montar(caja);
    var docPedido = String(sub ? decodeURIComponent(sub) : '').replace(/\D/g, '');
    if (/^\d{6,10}$/.test(docPedido)) {
      D.documento = docPedido;
      docInp.value = docPedido;
      setTimeout(function () { bVal.click(); }, 0);
    }

    function invalidar() {
      V = null;
      veredicto.innerHTML = '';
      paso2.hidden = true;
      paso2.innerHTML = '';
    }

    paso1.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (!/^\d{6,10}$/.test(D.documento || '')) { K.aviso('El documento tiene de 6 a 10 dígitos.', 'aviso', 4000); docInp.focus(); return; }
      bVal.disabled = true;
      bVal.classList.add('kit-ocupado');
      Promise.all([K.pedir('validarDocumento', { documento: D.documento }), opciones()])
        .then(function (r) { V = r[0]; pintarVeredicto(); pintarPaso2(); })
        ['catch'](mal)
        .then(function () { bVal.disabled = false; bVal.classList.remove('kit-ocupado'); });
    });

    function pintarVeredicto() {
      var html = '';
      if (V.tipo === 'NUEVO') {
        html = '<p class="gs-ok"><b>Documento libre.</b> No está en CONTRATISTAS: es una persona nueva. Su contraseña inicial será su número de documento; con celular le llega <b>un solo mensaje</b> con su acceso.</p>';
      } else if (V.tipo === 'NUEVO_CONTRATO') {
        html = '<p class="gs-ok"><b>' + K.esc(nombre(V.nombre)) + '</b> ya trabajó con la Alcaldía (' +
          V.contratos.map(function (c) { return 'contrato ' + K.esc(c.contrato) + ' · ' + K.esc(titulo(c.secretaria)); }).join('; ') +
          ', todos INACTIVOS). Es un <b>contrato nuevo</b>: se traen sus datos personales, su firma y la misma contraseña.</p>' +
          (V.sinCelular ? '<p class="gs-alerta">No tiene contraseña ni celular registrado: su contraseña será su documento. Díselo al contratista.</p>' : '');
      } else {
        html = '<p class="gs-alerta"><b>' + K.esc(nombre(V.nombre)) + '</b> tiene contrato ACTIVO en: ' +
          V.activas.map(function (a) { return K.esc(titulo(a.secretaria)) + ' (contrato ' + K.esc(a.contrato) + ')'; }).join(', ') +
          '. Solo se le puede registrar en <b>otra secretaría</b>. Para renovar en la misma, primero tiene que quedar INACTIVO.</p>';
      }
      veredicto.innerHTML = html;
    }

    function pintarPaso2() {
      paso2.innerHTML = '';
      paso2.hidden = false;
      var bloqueadas = (V.activas || []).map(function (a) { return K.norm(a.secretaria); });
      var anio = OPCIONES.vigencia;
      D.nombre = V.nombre || '';
      /* 25/11 · los datos de la solicitud del contratista (una vez por validación) */
      var sol = V.solicitud && V.solicitud.datos ? V.solicitud : null;
      if (sol && !V._pre) {
        V._pre = true;
        var x = sol.datos;
        D.contrato = x.contrato || ''; D.fechaContrato = x.fechaContrato || ''; D.proceso = x.proceso || '';
        D.tipo = igualOpcion(OPCIONES.tipos || [], x.tipo) || '';
        D.valor = x.valor ? String(x.valor) : ''; D.pagos = x.pagos ? String(x.pagos) : ''; D.cdp = x.cdp || '';
        if (x.secretaria) D.secretaria = igualOpcion((OPCIONES.secretarias || []).map(function (s) { return s.nombre; }), x.secretaria) || D.secretaria;
      }
      var cintaC = sol ? cintaSolicitud(paso2, sol, 'clausulado') : null;
      /* 25/11 noche · objeto y obligaciones sacados del clausulado (una vez por validación) */
      var sug = sol && sol.sugerencia;
      if (sug && !V._preSug) {
        V._preSug = true;
        if (sug.objeto && !D.objeto) D.objeto = sug.objeto;
        if (sug.obligaciones && sug.obligaciones.length && !D.obligaciones) D.obligaciones = numerar(sug.obligaciones);
      }

      paso2.appendChild(K.nodo('<h3 class="grupo__t">La persona</h3>'));
      var inpNom = campoTexto(paso2, D, 'nombre', 'Nombre completo', V.tipo === 'NUEVO' ? 'Como está en la cédula: nombres y apellidos.' : 'Viene de sus contratos anteriores.', { mayus: true });
      if (V.tipo !== 'NUEVO') { inpNom.readOnly = true; inpNom.classList.add('campo--quieto'); }
      if (V.tipo === 'NUEVO') {
        var fila0 = K.nodo('<div class="campo-fila"></div>');
        campoTexto(fila0, D, 'telefono', 'Celular (opcional)', 'Si lo tiene, ahí le llega el mensaje con su acceso. Si no, déjalo vacío. Su contraseña inicial es su documento. Nunca un número genérico.', { numerico: 10, marcador: '10 dígitos, empieza por 3' });
        campoTexto(fila0, D, 'correo', 'Correo (opcional)', '', { marcador: 'nombre@correo.com' });
        paso2.appendChild(fila0);
      } else if (V.telefono) {
        paso2.appendChild(K.nodo('<p class="formulario__nota">El aviso le llega al celular que ya tiene registrado (' + K.esc(V.telefono) + ').</p>'));
      }

      paso2.appendChild(K.nodo('<h3 class="grupo__t">El contrato</h3>'));
      campoLista(paso2, D, 'secretaria', 'Secretaría', 'Su carpeta de Drive se crea dentro de la de la secretaría.',
        OPCIONES.secretarias.map(function (s) { return { valor: s.nombre, texto: titulo(s.nombre), bloqueada: bloqueadas.indexOf(K.norm(s.nombre)) >= 0 }; }));
      campoLista(paso2, D, 'supervisor', 'Supervisor(a)', 'Los avisos de sus cuentas van al grupo de WhatsApp de esta persona.',
        OPCIONES.supervisores.map(function (s) { return { valor: s.nombre, texto: nombre(s.nombre) }; }));
      var fila1 = K.nodo('<div class="campo-fila"></div>');
      campoTexto(fila1, D, 'contrato', 'N° de contrato', 'Tres dígitos.', { numerico: 3, marcador: 'Ej: 027' });
      campoFecha(fila1, D, 'fechaContrato', 'Fecha del contrato', '', { anioFijo: anio });
      paso2.appendChild(fila1);
      /* 21/11 · el N° de proceso SECOP II lo registra Contratación al crear (antes lo escribía el contratista).
         Va impreso en los formatos de todas sus cuentas como CPS-021-año. */
      campoTexto(paso2, D, 'proceso', 'N° de proceso SECOP II', 'El número del medio en CPS-(aquí)-' + anio + ' del clausulado. Ejemplo: 021.', { numerico: 3, marcador: 'Ej: 021' });
      campoLista(paso2, D, 'tipo', 'Tipo de contrato', '',
        OPCIONES.tipos.map(function (t) { return { valor: t, texto: t.charAt(0) + t.slice(1).toLowerCase() }; }));
      campoPesos(paso2, D, 'valor', 'Valor del contrato', 'El valor en letras se escribe solo.');
      /* 27/10 · el total de informes lo fija Contratación: el contratista ve "1 de N" sin escribirlo */
      campoTexto(paso2, D, 'pagos', 'Cantidad de pagos (informes)', 'Los informes o pagos que fija el clausulado, de 1 a 24. El contratista lo verá desde su primer informe y no tendrá que escribirlo.', { numerico: 2, marcador: 'Ej: 10' });
      campoCodigo(paso2, D, 'cdp', 'CDP', 'Escribe el final del CDP; el año lo pone la app. No puede estar usado en otro contrato.', anio);
      var objInp = campoTexto(paso2, D, 'objeto', 'Objeto del contrato', 'Se guarda en mayúsculas y en un solo párrafo.', { area: true, filas: 3 });

      var obl = campoTexto(paso2, D, 'obligaciones', 'Obligaciones',
        'Pégalas del clausulado con su numeración (1. 2. 3. …). Se separan por el número, no por los saltos de línea. Debajo ves cómo quedan. Máximo 26.',
        { area: true, filas: 8 });
      var cuenta = K.nodo('<div class="gs-obl" aria-live="polite"></div>');
      obl.parentNode.appendChild(cuenta);
      function pintarObl() { pintarObligaciones(cuenta, D.obligaciones); }
      obl.addEventListener('input', pintarObl);
      obl.addEventListener('input', function () { obl.style.height = 'auto'; obl.style.height = (obl.scrollHeight + 4) + 'px'; });

      botones(paso2, 'Registrar contrato', null, function () { C.irA('contratistas'); });
      if (K.piezas.fechas) K.piezas.fechas.montar(paso2);
      if (D.obligaciones) { pintarObl(); setTimeout(function () { obl.style.height = 'auto'; obl.style.height = (obl.scrollHeight + 4) + 'px'; }, 0); }
      /* 25/11 noche · el clausulado al lado (texto seleccionable y PDF) */
      if (sol && (sol.adjuntos || []).length) {
        var PC = panelClausulado(caja, cintaC, sol);
        if (sug && sug.texto) PC.texto(sug.texto);
        else {
          K.pedir('solicitudTexto', { id: sol.id }, { ms: 60000 }).then(function (r) {
            if (!caja.isConnected) return;
            PC.texto(r.texto);
            /* llena lo que siga vacío (no pisa lo que ya escribieron) */
            if (r.objeto && !String(D.objeto || '').trim()) { objInp.value = r.objeto; objInp.dispatchEvent(new Event('input', { bubbles: true })); }
            if (r.obligaciones && r.obligaciones.length && !String(D.obligaciones || '').trim()) {
              obl.value = numerar(r.obligaciones); obl.dispatchEvent(new Event('input', { bubbles: true }));
            }
          }, function (e) { if (caja.isConnected) PC.falla((e && e.message) || 'No se pudo leer el clausulado. Mira el PDF.'); });
        }
      }
      paso2.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    paso2.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var falta = faltaAlta(D, V);
      if (falta.length) { K.aviso('Te falta: ' + falta.join(', ') + '.', 'aviso', 7000); return; }
      var cel = V.tipo === 'NUEVO' ? celularRevisar(D.telefono) : { error: '' };
      if (cel.error) { K.aviso(cel.error, 'aviso', 8000); return; }
      var oblR = oblPartir(D.obligaciones);
      confirmarObligaciones(oblR).then(function (si) { if (si) registrar(oblR.lista); });
    });

    function registrar(obls) {
      var datos = {
        documento: D.documento, nombre: D.nombre, telefono: V.tipo === 'NUEVO' ? celularRevisar(D.telefono).tel : '', correo: D.correo || '',
        secretaria: D.secretaria, supervisor: D.supervisor, contrato: D.contrato, tipo: D.tipo,
        fechaContrato: D.fechaContrato, valor: String(K.aNumero(D.valor)), cdp: D.cdp, pagos: String(K.aNumero(D.pagos)),
        proceso: procesoCorto(D.proceso),   /* 21/11 · el CORE lo guarda como CPS-021-año */
        objeto: String(D.objeto || '').replace(/\s+/g, ' ').trim().toUpperCase(), obligaciones: obls,
        soloFila: true,   /* 27/10 · vuelve solo su fila (se parcha la lista), no la lista entera */
        /* 07/10 · el CORE las vuelve a partir con la misma regla y compara */
        obligacionesTexto: String(D.obligaciones || ''), nObl: obls.length
      };
      ULTIMA = { vista: 'agregar', datos: datos };
      var sinCel = V.tipo === 'NUEVO' ? !datos.telefono : !!V.sinCelular;
      guardar({
        titulo: 'Revisa antes de registrar',
        lista: [
          ['Contratista', nombre(D.nombre)], ['Documento', D.documento],
          ['Contrato', ('00' + D.contrato).slice(-3) + ' · ' + D.fechaContrato],
          ['N° de proceso', procesoTexto(D.proceso, OPCIONES.vigencia)],
          ['Secretaría', titulo(D.secretaria)], ['Supervisor(a)', nombre(D.supervisor)],
          ['Valor', K.pesos(D.valor)], ['Pagos (informes)', String(K.aNumero(D.pagos))], ['CDP', D.cdp], ['Obligaciones', String(obls.length)]
        ],
        /* 27/10 · un solo mensaje: el del contrato, con su acceso */
        nota: sinCel ? 'Se crea su carpeta de Drive. ' + SIN_CEL_TXT
            : V.tipo === 'NUEVO' ? 'Se crea su carpeta de Drive y le llega un solo mensaje: entra con su número de documento, que también es su contraseña inicial.'
                                 : 'Se crea su carpeta de Drive y le llega un solo mensaje con el aviso del contrato nuevo (entra con la misma contraseña que ya usa).',
        si: 'Registrar', accion: 'agregarContratista', datos: datos,
        cohete: 'Registrando el contrato', pasos: ['Revisando que no esté repetido', 'Creando su carpeta', 'Guardando']
      }).then(function (r) {
        if (!r) return;
        avisoEnvio(r);
        avisosDeFondo(r);
        if (r.sinCelular) K.aviso('Contrato ' + r.contrato + ' registrado. Sin celular: no le llega el mensaje. ' +
          (r.claveEsDocumento === false ? 'Entra con la misma contraseña que ya usa.' : 'Su contraseña es su documento: díselo al contratista.'), 'aviso', 10000);
        else K.aviso('Contrato ' + r.contrato + ' registrado.', 'ok', 4000);
        C.irA('contratista/' + encodeURIComponent(r.idContrato));
      });
    }
  }

  function faltaAlta(D, V) {
    var f = [];
    var anio = OPCIONES ? OPCIONES.vigencia : new Date().getFullYear();
    if (String(D.nombre || '').trim().split(/\s+/).length < 2) f.push('el nombre completo');
    if (!D.secretaria) f.push('la secretaría');
    if (!D.supervisor) f.push('el supervisor');
    if (!D.contrato) f.push('el N° de contrato');
    if (!D.fechaContrato) f.push('la fecha del contrato');
    if (!procesoValido(D.proceso)) f.push('el N° de proceso SECOP II');
    if (!D.tipo) f.push('el tipo de contrato');
    if (!K.aNumero(D.valor)) f.push('el valor');
    var pg = K.aNumero(D.pagos);
    if (!pg || pg < 1 || pg > 24) f.push('la cantidad de pagos (de 1 a 24)');
    if (!new RegExp('^' + anio + '\\d{6}$').test(D.cdp || '')) f.push('el CDP');
    if (String(D.objeto || '').trim().length < 20) f.push('el objeto');
    var n = partirObligaciones(D.obligaciones).length;
    if (!n) f.push('las obligaciones');
    if (n > OBL_TOPE) f.push('máximo ' + OBL_TOPE + ' obligaciones');
    return f;
  }

  /* ══════════════ lo común a adición, cesión y suspensión ══════════════ */

  function conContrato(sub, icono, t, p, pintar, ruta) {
    var id = decodeURIComponent(String(sub || ''));
    var caja = K.nodo('<div class="kit-ancho vista gs"></div>');
    C.app.appendChild(caja);
    cabecera(caja, icono, t, p);
    var cuerpo = K.nodo('<div class="gs-cuerpo"></div>');
    caja.appendChild(cuerpo);
    K.piezas.creditos.montar(caja);
    var espera = K.pedir(ruta || 'contratoPara', { idContrato: id });
    K.piezas.esqueletos.mientras(cuerpo, espera, { forma: 'texto', cuantos: 6 })
      .then(function (c) {
        ULTIMA = { vista: t, contrato: c };
        cuerpo.innerHTML = '';   /* el esqueleto deja su hueco si no se limpia */
        cuerpo.appendChild(resumenContrato(c));
        if (c.estado !== 'ACTIVO') {
          cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">Este contrato está ' +
            K.esc(c.estado) + ': solo se gestionan contratos ACTIVOS.</p>'));
          return;
        }
        pintar(cuerpo, c);
      })
      ['catch'](function (e) { cuerpo.appendChild(C.errorCaja(e)); });
  }

  function resumenContrato(c) {
    var g = K.nodo('<section class="kit-tarjeta grupo gs-resumen"></section>');
    var cab = K.nodo('<div class="ct-t__cab"></div>');
    if (K.piezas.personas) cab.appendChild(K.piezas.personas.avatar(c.nombre, { tam: 44, foto: c.img || c.imagen || '' }));
    cab.appendChild(K.nodo('<div class="ct-t__quien"><h3 class="ct-t__n">' + K.esc(nombre(c.nombre)) + '</h3>' +
      '<p class="ct-t__doc">Contrato ' + K.esc(c.contrato) + ' · ' + K.esc(c.tramo || 'PRIMARIO') + (c.cesion ? ' · CEDIDO' : '') + '</p></div>'));
    g.appendChild(cab);
    var inf = c.informes || {};
    var filas = [
      ['Plazo', (c.fechaInicio || '—') + ' → ' + (c.fechaFinal || '—')],
      ['Ejecución', c.ejecucion || '—'],
      ['Valor inicial', K.pesos(c.valorInicial)],
      c.adicion1 ? ['1ª adición', K.pesos(c.adicion1)] : null,
      c.adicion2 ? ['2ª adición', K.pesos(c.adicion2)] : null,
      ['Valor final', K.pesos(c.valorFinal)],
      ['Informes', (inf.primario || '—') + (inf.adicion1 ? ' + ' + inf.adicion1 : '') + (inf.adicion2 ? ' + ' + inf.adicion2 : '') + (inf.total && (inf.adicion1 || inf.adicion2) ? ' = ' + inf.total : '')],
      c.suspTexto ? ['Suspendido', c.suspTexto] : null,
      c.ultimaCuenta ? ['Última cuenta', 'Informe ' + c.ultimaCuenta.informe + ' · ' + c.ultimaCuenta.estado] : ['Cuentas', 'Todavía no ha radicado']
    ].filter(Boolean);
    g.appendChild(K.nodo('<dl class="ct-t__datos">' + filas.map(function (x) {
      return '<div><dt>' + K.esc(x[0]) + '</dt><dd>' + K.esc(x[1]) + '</dd></div>';
    }).join('') + '</dl>'));
    return g;
  }

  function volverAFicha(c) { C.irA('contratista/' + encodeURIComponent(c.idContrato)); }

  /* ══════════════ ADICIÓN ══════════════ */

  function adicion(sub) {
    conContrato(sub, 'mas', 'ADICIÓN', 'Más tiempo y más plata para el mismo contrato. La app sabe si es la 1ª o la 2ª.', function (cuerpo, c) {
      var corrigiendo = false;
      var zona = K.nodo('<div></div>');
      cuerpo.appendChild(zona);

      if (!c.fechaInicio) {
        zona.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">El contratista todavía no ha puesto las fechas de su acta de inicio (DATOS DEL PROCESO en su app). Sin la fecha de inicio no se puede calcular el tiempo total de la adición.</p>'));
        return;
      }

      function pintar() {
        zona.innerHTML = '';
        var cual = corrigiendo ? (c.adicion2 ? 2 : 1) : c.siguienteAdicion;
        if (!corrigiendo && !cual) {
          zona.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota ct-aviso">Este contrato ya tiene sus dos adiciones.</p>'));
        }
        if (c.siguienteAdicion !== 1) {
          var t = K.nodo('<button type="button" class="kit-btn kit-btn--plano gs-corregir">' + K.icono('lapiz', 16) + ' ' +
            (corrigiendo ? 'Registrar una adición nueva' : 'Corregir la ' + (c.adicion2 ? '2ª' : '1ª') + ' adición') + '</button>');
          t.addEventListener('click', function () { corrigiendo = !corrigiendo; pintar(); });
          zona.appendChild(t);
        }
        if (!cual) return;
        zona.appendChild(formAdicion(c, cual, corrigiendo));
      }
      pintar();
    });
  }

  function formAdicion(c, cual, corrigiendo) {
    var f = K.nodo('<form class="kit-tarjeta formulario" novalidate></form>');
    var anio = c.vigencia;
    var ord = cual === 1 ? '1ª' : '2ª';
    f.appendChild(K.nodo('<h3 class="grupo__t">' + (corrigiendo ? 'Corregir la ' : 'Registrar la ') + ord + ' adición</h3>'));
    var D = {};
    if (corrigiendo) {
      D.inicio = c.inicioAdicion; D.fin = c.finAdicion;
      D.valor = String(cual === 1 ? c.adicion1 : c.adicion2);
      D.cdp = String(cual === 1 ? c.cdpAdicion : c.cdpAdicion2).replace(/\D/g, '');
    }
    /* 25/11 · los datos del otrosí que adelantó el contratista (solicitud de ADICIÓN abierta) */
    var solAd = !corrigiendo && c.solicitudAdicion && c.solicitudAdicion.datos ? c.solicitudAdicion : null;
    if (solAd) {
      /* 25/11 noche · VALIDAR: el documento, la secretaría y que el contrato siga ACTIVO
         (un contratista puede tener contratos en dos secretarías) */
      var val = [
        { ok: c.estado === 'ACTIVO', t: 'Contrato ' + c.contrato + (c.estado === 'ACTIVO' ? ' ACTIVO' : ' en estado ' + c.estado + ': no se puede adicionar') },
        { ok: !solAd.documento || solAd.documento === c.documento, t: 'Documento ' + c.documento + (!solAd.documento || solAd.documento === c.documento ? ' coincide' : ' NO coincide con el de la solicitud (' + solAd.documento + ')') },
        { ok: !solAd.secretaria || !c.secretaria || K.norm(solAd.secretaria) === K.norm(c.secretaria),
          t: 'Secretaría ' + (c.secretaria || '—') + ((!solAd.secretaria || !c.secretaria || K.norm(solAd.secretaria) === K.norm(c.secretaria)) ? ' coincide' : ' NO coincide con la de la solicitud (' + solAd.secretaria + ')') }
      ];
      D.inicio = solAd.datos.inicio || ''; D.fin = solAd.datos.fin || '';
      D.valor = solAd.datos.valor ? String(solAd.datos.valor) : ''; D.cdp = solAd.datos.cdp || '';
      cintaSolicitud(f, solAd, 'otrosí', val);
    }
    var inf = c.informes || {};
    /* informes: el primario se congela una sola vez (si ya está, no se pide) */
    var primarioFijo = !!inf.primario;   /* TOTAL INFORMES PRIMARIO ya congelado */
    D.informesPrimario = String(inf.primario || c.informesCuentas || c.meses || '');
    D.informesAdicion = corrigiendo ? String(cual === 1 ? inf.adicion1 : inf.adicion2 || '') : '';
    if (solAd && solAd.datos.pagos) { D.informesAdicion = String(solAd.datos.pagos); D._tocadoInf = true; D._pagosSol = Number(solAd.datos.pagos); }

    var fila = K.nodo('<div class="campo-fila"></div>');
    campoFecha(fila, D, 'inicio', 'Inicio de la adición', '', { anioFijo: anio, alCambiar: calc });
    campoFecha(fila, D, 'fin', 'Fin de la adición', 'Pasa a ser la fecha final del contrato.', { anioFijo: anio, alCambiar: calc });
    f.appendChild(fila);
    var plazo = K.nodo('<p class="gs-calc" aria-live="polite"></p>');
    f.appendChild(plazo);

    campoPesos(f, D, 'valor', 'Valor de la adición', 'Hasta el 50 % del valor inicial (' + K.pesos(c.valorInicial) + '), sumando las dos adiciones.', { alCambiar: calc });
    var tope = K.nodo('<p class="gs-calc" aria-live="polite"></p>');
    f.appendChild(tope);
    campoCodigo(f, D, 'cdp', 'CDP de la ' + ord + ' adición', 'El final del CDP; el año lo pone la app.', anio);

    f.appendChild(K.nodo('<h3 class="grupo__t grupo__t--sub">Informes (pagos)</h3>'));
    var fila2 = K.nodo('<div class="campo-fila"></div>');
    var iP = campoTexto(fila2, D, 'informesPrimario', 'Antes de la adición',
      primarioFijo ? 'Congelado: no cambia.' : 'Los pagos del contrato inicial.', { numerico: 2, alCambiar: calc });
    if (primarioFijo) { iP.readOnly = true; iP.classList.add('campo--quieto'); }
    var iAd = campoTexto(fila2, D, 'informesAdicion', 'Total de pagos de la adición', 'Se propone según el valor. Se suma al total de informes de sus cuentas.', { numerico: 2, alCambiar: calc });
    iAd.addEventListener('input', function () { D._tocadoInf = true; });
    f.appendChild(fila2);
    var totalInf = K.nodo('<p class="gs-calc gs-calc--total" aria-live="polite"></p>');
    f.appendChild(totalInf);

    function calc() {
      /* los campos se pintan uno a uno y el de valor avisa al nacer: hasta
         que exista el último rótulo no hay nada que calcular */
      if (!totalInf) return;
      var ini = fechaDe(D.inicio), fin = fechaDe(D.fin);
      if (ini && fin) {
        if (fin < ini) plazo.textContent = 'El fin está antes del inicio.';
        else {
          var p = plazoEntre(ini, fin);
          var tot = plazoEntre(fechaDe(c.fechaInicio), fin);
          plazo.textContent = 'Adición de ' + tiempo(p.meses, p.dias) + '. El contrato queda en ' + tiempo(tot.meses, tot.dias) +
            (c.suspTexto ? ' menos ' + c.suspTexto.toLowerCase() + ' suspendidos' : '') + ', hasta el ' + D.fin + '.';
        }
      } else plazo.textContent = '';
      var v = K.aNumero(D.valor);
      var otra = cual === 1 ? (c.adicion2 || 0) : (c.adicion1 || 0);
      if (v) {
        var pasa = (v + otra) * 2 > c.valorInicial;
        D._supera = pasa;
        /* 01/12 (Oss, caso WILSON 313) · pasar del 50 % ya no frena: sale el aviso y se confirma al guardar */
        tope.textContent = pasa ? 'Aviso: pasa del 50 % del valor inicial (el tope es ' + K.pesos(Math.max(0, Math.floor(c.valorInicial / 2) - otra)) +
                                  '). Si el otrosí firmado dice este valor, se guarda con tu confirmación. Valor final: ' + K.pesos(c.valorInicial + v + otra) + '.'
                                : 'Valor final del contrato: ' + K.pesos(c.valorInicial + v + otra) + '.';
        tope.classList.toggle('gs-calc--mal', pasa);
        /* los informes de la adición se proponen con el valor de cada pago,
           HACIA ARRIBA (27/11, caso LINA 255): 1 mes y 7 días = 4.316.667 con
           cuotas de 3.500.000 son 2 pagos (el mes y los 7 días), no 1 */
        var cuota = c.valorInicial && K.aNumero(D.informesPrimario) ? c.valorInicial / K.aNumero(D.informesPrimario) : 0;
        if (cuota && !D._tocadoInf && !corrigiendo) {
          var prop = Math.ceil(v / cuota - 0.001);
          if (prop) { D.informesAdicion = String(prop); iAd.value = D.informesAdicion; }
        }
      } else tope.textContent = '';
      var a = K.aNumero(D.informesPrimario), b = K.aNumero(D.informesAdicion);
      var previo = cual === 2 ? (inf.adicion1 || 0) : 0;
      totalInf.innerHTML = (a && b) ? 'Total de informes del contrato: <b>' + (a + previo + b) + '</b> (' + a + (previo ? ' + ' + previo : '') + ' + ' + b + ')' : '';
      /* 25/11 · si el contratista escribió los pagos, se muestra lo que daría el valor cuando no coincide */
      if (D._pagosSol && v) {
        var cuota2 = c.valorInicial && a ? c.valorInicial / a : 0, porValor = cuota2 ? Math.round(v / cuota2) : 0;
        if (porValor && porValor !== b) totalInf.innerHTML += '<br><span class="gs-calc--mal">Por el valor serían ' + porValor + ' pagos; el contratista escribió ' + D._pagosSol + '. Revísalo en el otrosí.</span>';
      }
    }

    botones(f, corrigiendo ? 'Guardar la corrección' : 'Registrar la adición', null, function () { volverAFicha(c); });
    if (K.piezas.fechas) K.piezas.fechas.montar(f);
    setTimeout(calc, 0);

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var falta = [];
      if (!D.inicio) falta.push('el inicio');
      if (!D.fin) falta.push('el fin');
      if (!K.aNumero(D.valor)) falta.push('el valor');
      if (!new RegExp('^' + anio + '\\d{6}$').test(D.cdp || '')) falta.push('el CDP');
      if (!K.aNumero(D.informesPrimario)) falta.push('los informes antes de la adición');
      if (!K.aNumero(D.informesAdicion)) falta.push('el total de pagos de la adición');
      if (falta.length) { K.aviso('Te falta: ' + falta.join(', ') + '.', 'aviso', 6000); return; }
      var datos = {
        idContrato: c.idContrato, inicio: D.inicio, fin: D.fin, valor: String(K.aNumero(D.valor)), cdp: D.cdp,
        informesPrimario: K.aNumero(D.informesPrimario), informesAdicion: K.aNumero(D.informesAdicion), corregir: corrigiendo
      };
      var otraS = cual === 1 ? (c.adicion2 || 0) : (c.adicion1 || 0);
      var supera = (K.aNumero(D.valor) + otraS) * 2 > c.valorInicial;
      if (supera) datos.superaTope = true;   /* 01/12 · la confirmación del resumen es la del aviso */
      guardar({
        titulo: (corrigiendo ? 'Corregir la ' : 'Registrar la ') + ord + ' adición',
        lista: [['Contratista', nombre(c.nombre)], ['Contrato', c.contrato], ['Periodo', D.inicio + ' a ' + D.fin],
                ['Valor', K.pesos(D.valor)], ['CDP', D.cdp], ['Informes', D.informesPrimario + ' + ' + D.informesAdicion]],
        nota: (supera ? '⚠ Esta adición PASA DEL 50 % del valor inicial (' + K.pesos(c.valorInicial) + '). Guárdala solo si el otrosí firmado dice este valor: queda anotado en la bitácora.\n' : '') +
              'Se actualizan sus cuentas: el total de informes en todas y el valor de la adición sumado al saldo de su última cuenta. Al contratista le llega el aviso (actualizar el RP de la adición).',
        si: 'Guardar', accion: 'adicion', datos: datos, cohete: 'Guardando la adición'
      }).then(function (r) {
        if (!r) return;
        avisoEnvio(r);
        /* 15/10 · lo que quedó en CUENTAS (el CORE lo hace en el mismo viaje) */
        var cu = r.cuentas, extra = '';
        if (cu && cu.cuentas) extra = ' Sus ' + cu.cuentas + ' cuentas quedan en ' + r.total + ' informes' +
          (cu.filaSaldo ? ' y el saldo de la cuenta ' + cu.cuentaSaldo + ' pasa a ' + K.pesos(cu.saldoNuevo) : '') + '.';
        else if (cu) extra = ' Aún no tiene cuentas: la primera arranca con el valor final.';
        K.aviso((r.cual === 1 ? '1ª' : '2ª') + ' adición guardada. El contrato queda en ' + r.total + ' informes.' + extra, 'ok', 8000);
        volverAFicha(c);
      });
    });
    return f;
  }

  /* ══════════════ SUSPENSIÓN ══════════════ */

  function suspension(sub) {
    conContrato(sub, 'pausa', 'SUSPENSIÓN', 'El tiempo que el contrato estuvo parado. Corre la fecha final lo mismo.', function (cuerpo, c) {
      if (!c.fechaInicio || !c.fechaFinal) {
        cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">Sin las fechas del acta de inicio no se puede calcular la suspensión.</p>'));
        return;
      }
      var f = K.nodo('<form class="kit-tarjeta formulario" novalidate></form>');
      f.appendChild(K.nodo('<h3 class="grupo__t">Tiempo TOTAL suspendido</h3>'));
      f.appendChild(K.nodo('<p class="formulario__nota">Escribe el total, no solo lo nuevo' + (c.suspTexto ? ': hoy tiene <b>' + K.esc(c.suspTexto) + '</b>' : '') +
        '. Para quitar la suspensión, deja 0 y 0.</p>'));
      var D = { meses: String(c.suspMeses || 0), dias: String(c.suspDias || 0) };
      var fila = K.nodo('<div class="campo-fila"></div>');
      campoTexto(fila, D, 'meses', 'Meses', '', { numerico: 2, alCambiar: calc });
      campoTexto(fila, D, 'dias', 'Días', '', { numerico: 2, alCambiar: calc });
      f.appendChild(fila);
      var eco = K.nodo('<p class="gs-calc gs-calc--total" aria-live="polite"></p>');
      f.appendChild(eco);
      function nuevaFin() {
        var fin = fechaDe(c.fechaFinal);
        var dm = (+D.meses || 0) - (c.suspMeses || 0), dd = (+D.dias || 0) - (c.suspDias || 0);
        var x = masMeses(fin, dm);
        return new Date(x.getFullYear(), x.getMonth(), x.getDate() + dd);
      }
      function calc() {
        var nf = nuevaFin();
        var igual = (+D.meses || 0) === (c.suspMeses || 0) && (+D.dias || 0) === (c.suspDias || 0);
        eco.innerHTML = igual ? 'Sin cambios.' : 'La fecha final pasa del <b>' + K.esc(c.fechaFinal) + '</b> al <b>' + dmy(nf) + '</b>.';
      }
      calc();
      botones(f, 'Guardar la suspensión', null, function () { volverAFicha(c); });
      cuerpo.appendChild(f);
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var m = +D.meses || 0, d = +D.dias || 0;
        if (m === (c.suspMeses || 0) && d === (c.suspDias || 0)) { K.aviso('No cambiaste el tiempo de suspensión.', 'aviso', 4000); return; }
        guardar({
          titulo: 'Suspensión del contrato ' + c.contrato,
          lista: [['Contratista', nombre(c.nombre)], ['Suspendido en total', (m || d) ? tiempo(m, d) : 'Sin suspensión'],
                  ['Fecha final', c.fechaFinal + ' → ' + dmy(nuevaFin())]],
          nota: 'El tiempo de ejecución queda en lo realmente ejecutado. Al contratista le llega el aviso.',
          accion: 'suspension', datos: { idContrato: c.idContrato, meses: m, dias: d }, cohete: 'Guardando la suspensión'
        }).then(function (r) {
          if (!r) return;
          avisoEnvio(r);
          K.aviso('Suspensión guardada. Termina el ' + r.fechaFinal + '.', 'ok', 5000);
          volverAFicha(c);
        });
      });
    });
  }

  /* ══════════════ TERMINACIÓN ANTICIPADA (01/12) ══════════════
     Caso JULIÁN ARMANDO SALAZAR 1003633905-346. Con el acta: hasta qué día
     presta servicios, el valor ejecutado (el causado del acta) y el PDF. La
     app propone el ejecutado por los días y el total de informes = la última
     cuenta presentada. El CORE (Terminacion1201.gs) vuelve a validar todo,
     mueve la fecha final, deja el total en todas sus cuentas y le resta lo
     liberado al saldo de la última, y avisa al contratista. */
  function diasCom(a, b) {   /* días comerciales (meses de 30), los dos extremos incluidos */
    if (!a || !b || b < a) return 0;
    var d1 = Math.min(a.getDate(), 30), ult = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
    var d2 = b.getDate() === ult ? 30 : Math.min(b.getDate(), 30);
    return (b.getFullYear() - a.getFullYear()) * 360 + (b.getMonth() - a.getMonth()) * 30 + (d2 - d1) + 1;
  }

  function terminacion(sub) {
    conContrato(sub, 'prohibido', 'TERMINACIÓN ANTICIPADA', 'El contrato termina antes por mutuo acuerdo. Con el acta: fecha, valor ejecutado y el PDF. Ajusta sus cuentas y le avisa al contratista.', function (cuerpo, c) {
      var T = c.terminacion || {};
      if (T.ya) {
        cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">Este contrato ya tiene su terminación anticipada: presta servicios hasta el <b>' +
          K.esc(T.ya.fecha) + '</b>, ejecutado ' + K.esc(K.pesos(T.ya.ejecutado)) + ', ' + T.ya.informes + ' informes. La registró ' + K.esc(nombre(T.ya.por)) + ' el ' + K.esc(T.ya.en) + '.</p>'));
        return;
      }
      if (!c.fechaInicio || !c.fechaFinal) {
        cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">Sin las fechas del acta de inicio no se puede registrar la terminación.</p>'));
        return;
      }
      var vf = T.valorFinal || c.valorFinal || c.valorInicial;
      var f = K.nodo('<form class="kit-tarjeta formulario" novalidate></form>');
      f.appendChild(K.nodo('<h3 class="grupo__t">Datos del acta de terminación</h3>'));
      var D = { fecha: '', fechaActa: '', ejecutado: '', informes: String(T.ultimoInforme || ''), detalle: '' };
      var fila = K.nodo('<div class="campo-fila"></div>');
      campoFecha(fila, D, 'fecha', 'Presta servicios hasta', 'La fecha de terminación del acta. Hoy termina el ' + c.fechaFinal + '.', { anioFijo: c.vigencia, alCambiar: proponer });
      campoFecha(fila, D, 'fechaActa', 'Fecha del acta', '', { anioFijo: c.vigencia });
      f.appendChild(fila);
      var iEj = campoPesos(f, D, 'ejecutado', 'Valor ejecutado', 'El causado del acta (lo que se le paga). Valor del contrato: ' + K.pesos(vf) + '.', { alCambiar: calc });
      iEj.addEventListener('input', function () { D._tocadoEj = true; });
      var iInf = campoTexto(f, D, 'informes', 'Total de informes', 'Queda en el de la última cuenta presentada' + (T.ultimoInforme ? ' (la ' + T.ultimoInforme + ')' : '') + '. Hoy: ' + (T.total || '—') + '.', { numerico: 2, alCambiar: calc });
      var eco = K.nodo('<p class="gs-calc gs-calc--total" aria-live="polite"></p>');
      f.appendChild(eco);
      var zonaActa = K.nodo('<div class="campo"><span>PDF del acta de terminación</span></div>');
      f.appendChild(zonaActa);
      var acta = K.piezas.adjuntos ? K.piezas.adjuntos.montar(zonaActa, { acepta: 'application/pdf', varios: false, maximo: 1, maximoMB: 10 }) : null;
      campoTexto(f, D, 'detalle', 'Observación (opcional)', 'Ej: por motivos personales del contratista.', {});

      function proponer() {
        var ini = fechaDe(c.fechaInicio), fin = fechaDe(c.fechaFinal), nf = fechaDe(D.fecha);
        if (ini && fin && nf && !D._tocadoEj) {
          var tot = diasCom(ini, fin), ej = diasCom(ini, nf);
          if (tot) { D.ejecutado = String(Math.round(vf * Math.min(ej, tot) / tot)); iEj.value = K.numero(D.ejecutado); iEj.dispatchEvent(new Event('input')); D._tocadoEj = false; }
        }
        calc();
      }
      function calc() {
        if (!eco) return;
        var ej = K.aNumero(D.ejecutado), lib = vf - ej, u = T.ultima, partes = [];
        if (ej) {
          if (ej > vf) partes.push('<span class="gs-calc--mal">El ejecutado supera el valor del contrato.</span>');
          else if (ej < (T.cobrado || 0)) partes.push('<span class="gs-calc--mal">Ya cobró ' + K.esc(K.pesos(T.cobrado)) + ' en sus cuentas: el ejecutado no puede ser menor.</span>');
          else {
            partes.push('Saldo a liberar: <b>' + K.esc(K.pesos(lib)) + '</b>.');
            if (u) partes.push('La cuenta ' + u.informe + ' (' + K.esc(u.estado) + ') pasa de nuevo saldo ' + K.esc(K.pesos(u.nuevoSaldo)) + ' a <b>' + K.esc(K.pesos(u.nuevoSaldo - lib)) + '</b>.' +
              (u.nuevoSaldo - lib < 0 ? ' <span class="gs-calc--mal">Queda negativo: revisa el ejecutado.</span>' : ''));
            else partes.push('Aún no tiene cuentas: la primera arranca con ' + K.esc(K.pesos(vf - lib)) + '.');
          }
        }
        var n = K.aNumero(D.informes);
        if (n) partes.push('El contrato queda en <b>' + n + '</b> informes' + (T.ultimoInforme && n < T.ultimoInforme ? ' <span class="gs-calc--mal">(ya tiene la cuenta ' + T.ultimoInforme + ')</span>' : '') + '.');
        eco.innerHTML = partes.join('<br>');
      }
      if (K.piezas.fechas) K.piezas.fechas.montar(f);
      botones(f, 'Registrar la terminación', null, function () { volverAFicha(c); });
      cuerpo.appendChild(f);
      setTimeout(calc, 0);

      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var falta = [];
        if (!D.fecha) falta.push('hasta qué día presta servicios');
        if (!D.fechaActa) falta.push('la fecha del acta');
        if (!K.aNumero(D.ejecutado)) falta.push('el valor ejecutado');
        if (!K.aNumero(D.informes)) falta.push('el total de informes');
        if (!acta || !acta.archivos().length) falta.push('el PDF del acta');
        if (falta.length) { K.aviso('Te falta: ' + falta.join(', ') + '.', 'aviso', 6000); return; }
        var ej = K.aNumero(D.ejecutado);
        acta.aBase64().then(function (arr) {
          var a = arr[0] || {};
          return guardar({
            titulo: 'Terminación anticipada · contrato ' + c.contrato,
            lista: [['Contratista', nombre(c.nombre)], ['Termina', c.fechaFinal + ' → ' + D.fecha], ['Acta', D.fechaActa],
                    ['Ejecutado', K.pesos(ej)], ['Saldo a liberar', K.pesos(vf - ej)], ['Informes', String(K.aNumero(D.informes))]],
            nota: 'El total de informes queda igual en todas sus cuentas y el saldo a liberar se le resta a su última cuenta. Al contratista le llega el aviso.',
            si: 'Registrar', accion: 'terminacion', cohete: 'Registrando la terminación',
            datos: { idContrato: c.idContrato, fecha: D.fecha, fechaActa: D.fechaActa, ejecutado: ej, informes: K.aNumero(D.informes),
                     detalle: D.detalle, acta: { nombre: a.nombre, tipo: a.tipo || 'application/pdf', datos: a.datos } }
          });
        }).then(function (r) {
          if (!r) return;
          avisoEnvio(r);
          var cu = r.cuentas || {};
          K.aviso('Terminación registrada: termina el ' + r.fecha + ', ' + r.total + ' informes' +
            (cu.cuentaSaldo ? ' y la cuenta ' + cu.cuentaSaldo + ' queda con nuevo saldo ' + K.pesos(cu.saldoNuevo) : '') + '.', 'ok', 8000);
          volverAFicha(c);
        });
      });
    }, 'terminacionPara');
  }

  /* ══════════════ CESIÓN (10.2: fila nueva y periodos partidos) ══════════════
     Decidido por Oss (24/09): el cesionario entra como contratista NUEVO,
     con su propia fila, y el plazo, el valor y los informes se parten
     entre los dos. La propuesta sale de las cuentas reales del cedente
     (lo ya cobrado es suyo) y se puede ajustar antes de guardar; el CORE
     la vuelve a calcular y valida lo mismo. */

  /** La misma cuenta de FC52_cesionPropuesta_ del CORE. */
  function particion(c, inicioCes) {
    var p = c.particion || {}, out = {
      cobrado: p.cobrado || 0, hechas: p.cuentasHechas || 0, total: p.totalInformes || 0, valor: p.valorTotal || c.valorFinal || 0,
      infCed: p.cuentasHechas || 0, infCes: Math.max(1, (p.totalInformes || 0) - (p.cuentasHechas || 0)), valCed: p.cobrado || 0, partido: false
    };
    var ini = fechaDe(c.fechaInicio), dI = fechaDe(inicioCes);
    if (ini && dI) {
      var finCed = new Date(dI.getFullYear(), dI.getMonth(), dI.getDate() - 1);
      var pl = plazoEntre(ini, finCed);
      var cuota = out.total ? out.valor / out.total : 0;
      out.infCed = Math.max(out.hechas, pl.meses + (pl.dias > 0 ? 1 : 0));
      out.partido = pl.dias > 0;
      out.infCes = Math.max(1, out.total - pl.meses);
      out.valCed = Math.max(out.cobrado, Math.round(cuota * (pl.meses + Math.min(pl.dias, 30) / 30)));
      if (out.valCed >= out.valor) out.valCed = out.cobrado;
      out.finCed = dmy(finCed);
    }
    out.valCes = out.valor - out.valCed;
    return out;
  }

  function cesion(sub) {
    conContrato(sub, 'persona', 'CESIÓN', 'Otra persona sigue con el contrato. Entra como contratista nuevo, con su fila, y el plazo, el valor y los informes se parten entre los dos.', function (cuerpo, c) {
      if ((c.abiertas || []).length) {
        cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">Todavía no se puede ceder: ' +
          c.abiertas.map(function (a) { return 'la cuenta ' + a.informe + ' está en ' + K.esc(a.estado); }).join(', ') +
          '. Primero tiene que llegar al plan de pagos (CERRADA); si no, quedaría entre dos personas.</p>'));
        return;
      }
      if (!c.fechaInicio || !c.fechaFinal) {
        cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">El contrato no tiene las fechas del acta de inicio: sin ellas no se puede partir el plazo. ' +
          'El contratista las diligencia en su app (DATOS DEL CONTRATO).</p>'));
        return;
      }
      var f = K.nodo('<form class="kit-tarjeta formulario" novalidate></form>');
      f.appendChild(K.nodo('<h3 class="grupo__t">Quién recibe el contrato</h3>'));
      var D = {};
      var V = null;
      campoTexto(f, D, 'documento', 'Documento del cesionario', '', { numerico: 10, marcador: 'Sin puntos', alCambiar: function () { V = null; quien.innerHTML = ''; } });
      var quien = K.nodo('<div class="gs-veredicto" aria-live="polite"></div>');
      f.appendChild(quien);
      var inpN = campoTexto(f, D, 'nombre', 'Nombre completo', 'Como está en la cédula.', { mayus: true });
      var fila = K.nodo('<div class="campo-fila"></div>');
      campoTexto(fila, D, 'telefono', 'Celular (opcional)', 'Ahí le llega un solo mensaje con su acceso. Si es nuevo, su contraseña inicial es su documento. Nunca un número genérico.', { numerico: 10, marcador: '10 dígitos, empieza por 3' });
      campoTexto(fila, D, 'correo', 'Correo (opcional)', '');
      f.appendChild(fila);
      f.appendChild(K.nodo('<h3 class="grupo__t">Las fechas</h3>'));
      var fila2 = K.nodo('<div class="campo-fila"></div>');
      campoFecha(fila2, D, 'fechaCesion', 'Fecha de la cesión', '', { anioFijo: c.vigencia });
      campoFecha(fila2, D, 'inicioCesionario', 'Inicio del cesionario', 'El cedente termina el día anterior.', { anioFijo: c.vigencia, alCambiar: function () { proponer(); } });
      f.appendChild(fila2);

      /* ---- la partición ---- */
      f.appendChild(K.nodo('<h3 class="grupo__t">Cómo se parte el contrato</h3>'));
      var zP = K.nodo('<div class="gs-particion"></div>');
      f.appendChild(zP);
      var P = null;
      function proponer() {
        zP.innerHTML = '';
        if (!D.inicioCesionario) {
          zP.appendChild(K.nodo('<p class="formulario__nota">Elige el inicio del cesionario y aquí sale la propuesta: lo ya cobrado (' + K.esc(K.pesos(particion(c).cobrado)) +
            ', ' + particion(c).hechas + ' cuentas) es del cedente.</p>'));
          return;
        }
        P = particion(c, D.inicioCesionario);
        D.informesCedente = String(P.infCed); D.informesCesionario = String(P.infCes); D.valorCedente = String(P.valCed);
        var dos = K.nodo('<div class="gs-partes"></div>');
        var ced = K.nodo('<section class="gs-parte"><h4>Cedente · ' + K.esc(nombre(c.nombre)) + '</h4><p class="gs-parte__p">' +
          K.esc(c.fechaInicio) + ' → ' + K.esc(P.finCed || '') + '</p></section>');
        var ces = K.nodo('<section class="gs-parte gs-parte--nuevo"><h4>Cesionario</h4><p class="gs-parte__p">' +
          K.esc(D.inicioCesionario) + ' → ' + K.esc(c.fechaFinal) + '</p></section>');
        /* lo que repinta repintarCes va ANTES de los campos: campoPesos lo llama al nacer */
        var vCes = K.nodo('<div class="dato"><span class="dato__e">Valor del cesionario</span><span class="dato__v gs-parte__valor"></span></div>');
        var nota = K.nodo('<p class="formulario__nota"></p>');
        campoTexto(ced, D, 'informesCedente', 'Informes del cedente', 'Ya radicó ' + P.hechas + (P.partido ? '; el mes partido le deja una cuenta más.' : '.'), { numerico: 2, alCambiar: repintarCes });
        campoPesos(ced, D, 'valorCedente', 'Valor del cedente', 'Mínimo lo ya cobrado: ' + K.pesos(P.cobrado) + '.', { alCambiar: repintarCes });
        campoTexto(ces, D, 'informesCesionario', 'Informes del cesionario', 'Empieza en su informe 1.', { numerico: 2 });
        ces.appendChild(vCes);
        dos.appendChild(ced); dos.appendChild(ces);
        zP.appendChild(dos);
        zP.appendChild(nota);
        function repintarCes() {
          var vc = K.aNumero(D.valorCedente);
          var rest = P.valor - vc;
          vCes.querySelector('.gs-parte__valor').textContent = rest > 0 ? K.pesos(rest) : 'No queda valor';
          nota.innerHTML = 'Contrato de <b>' + K.esc(K.pesos(P.valor)) + '</b> y <b>' + P.total + '</b> informes. ' +
            (vc < P.cobrado ? '<b class="gs-mal">El cedente ya cobró ' + K.esc(K.pesos(P.cobrado)) + ': su parte no puede ser menor.</b>' : 'Las dos partes suman el valor del contrato.');
        }
        repintarCes();
        if (K.piezas.fechas) K.piezas.fechas.montar(zP);
      }
      proponer();

      f.appendChild(K.nodo('<p class="formulario__nota">Queda escrito quién cedió (<b>' + K.esc(nombre(c.nombre)) + '</b>). Sus cuentas se quedan con él y su contrato termina el día antes del cesionario. ' +
        'El cesionario entra con su <b>propia fila</b>: empieza en su informe 1, diligencia sus datos bancarios y del RUT y, en su primera cuenta, el <b>RP de la cesión</b>.</p>'));

      /* si el cesionario ya estuvo en la Alcaldía, se trae su nombre */
      f.querySelector('input').addEventListener('blur', function () {
        if (!/^\d{6,10}$/.test(D.documento || '') || V) return;
        K.pedir('validarDocumento', { documento: D.documento }).then(function (v) {
          V = v;
          /* 27/10 · un solo mensaje (el de la cesión) que dice con qué contraseña entra */
          if (v.tipo !== 'NUEVO') {
            D.nombre = v.nombre; inpN.value = v.nombre;
            var sinClave = v.tieneClave === false || v.sinCelular;
            quien.innerHTML = '<p class="gs-ok"><b>' + K.esc(nombre(v.nombre)) + '</b> ya está en la Alcaldía: se traen sus datos personales' +
              (sinClave ? '. No tiene contraseña: entrará con su número de documento.' : ' y conserva la contraseña que ya usa.') + '</p>' +
              (v.sinCelular ? '<p class="gs-alerta">No tiene celular registrado: no le llega el mensaje. Su contraseña será su documento. Díselo al contratista.</p>' : '');
          } else {
            quien.innerHTML = '<p class="gs-ok">Persona nueva: su contraseña inicial será su número de documento. Con celular le llega <b>un solo mensaje</b> con la cesión y su acceso.</p>';
          }
        })['catch'](function () {});
      });

      botones(f, 'Ceder el contrato', null, function () { volverAFicha(c); });
      if (K.piezas.fechas) K.piezas.fechas.montar(f);
      cuerpo.appendChild(f);

      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var falta = [];
        if (!/^\d{6,10}$/.test(D.documento || '')) falta.push('el documento');
        if (String(D.nombre || '').trim().split(/\s+/).length < 2) falta.push('el nombre completo');
        if (!D.fechaCesion) falta.push('la fecha de la cesión');
        if (!D.inicioCesionario) falta.push('el inicio del cesionario');
        var fc = fechaDe(D.fechaCesion), fi = fechaDe(D.inicioCesionario);
        if (fc && fi && fi < fc) falta.push('un inicio del cesionario que no sea antes de la cesión');
        var vCed = K.aNumero(D.valorCedente), vCes = P ? P.valor - vCed : 0;
        if (P && vCed < P.cobrado) falta.push('un valor del cedente de al menos ' + K.pesos(P.cobrado));
        if (P && vCes <= 0) falta.push('un valor que le deje algo al cesionario');
        if (P && !(+D.informesCesionario > 0)) falta.push('los informes del cesionario');
        if (falta.length) { K.aviso('Te falta: ' + falta.join(', ') + '.', 'aviso', 6000); return; }
        var celC = celularRevisar(D.telefono);
        if (celC.error) { K.aviso(celC.error, 'aviso', 8000); return; }
        /* 27/10 · quien ya estuvo usa su celular guardado si no se escribe otro */
        var ya = V && V.tipo !== 'NUEVO';
        var sinCelC = !celC.tel && (!ya || !V.telefono || !!V.celularInvalido);
        var claveDoc = !ya || V.tieneClave === false || !!V.sinCelular;
        K.piezas.confirmar.preguntar({
          titulo: '¿Ceder el contrato ' + c.contrato + '?',
          lista: [['Cede', nombre(c.nombre)], ['Recibe', nombre(D.nombre)], ['Documento', D.documento],
                  ['Fecha de cesión', D.fechaCesion], ['Cedente', D.informesCedente + ' informes · ' + K.pesos(vCed) + ' · hasta ' + (P.finCed || '')],
                  ['Cesionario', D.informesCesionario + ' informes · ' + K.pesos(vCes) + ' · desde ' + D.inicioCesionario]],
          nota: 'Se crea la fila del cesionario y el plazo del cedente termina el ' + (P.finCed || '') + '. No se deshace desde la app. ' +
                (sinCelC ? (claveDoc ? SIN_CEL_TXT : 'Sin celular: no le llega el mensaje. Entra con la misma contraseña que ya usa.')
                         : claveDoc ? 'Le llega un solo mensaje: entra con su número de documento, que también es su contraseña inicial.'
                                    : 'Le llega un solo mensaje con la cesión (entra con la misma contraseña que ya usa).'),
          si: 'Sí, ceder', peligro: true
        }).then(function (ok) {
          if (!ok) return;
          K.ocupado = true;
          K.piezas.guardado.mientras(K.pedir('cesion', {
            idContrato: c.idContrato, documento: D.documento, nombre: D.nombre, telefono: celC.tel,
            correo: D.correo || '', fechaCesion: D.fechaCesion, inicioCesionario: D.inicioCesionario,
            informesCedente: D.informesCedente, valorCedente: String(vCed), informesCesionario: D.informesCesionario,
            soloFila: true   /* 27/10 · vuelven las 2 filas que cambian (se parchan), no la lista entera */
          }, { ms: 90000 }), { titulo: 'Cediendo el contrato', pasos: ['Revisando las cuentas', 'Partiendo el plazo y el valor', 'Creando la fila y la carpeta del cesionario'] })
            .then(function (r) {
              K.ocupado = false;
              if (r.contratista && window.CONTRATISTAS && window.CONTRATISTAS.parchar) window.CONTRATISTAS.parchar(r.contratista);
              else if (r.contratistas && window.CONTRATISTAS) window.CONTRATISTAS.recibir(r.contratistas);
              if (window.GESTION_EXTRA && window.GESTION_EXTRA.alGuardar) window.GESTION_EXTRA.alGuardar(r);
              avisoEnvio(r);
              avisosDeFondo(r);   /* 27/10 · el único mensaje sale de fondo (cola FC27) */
              K.aviso('Contrato cedido a ' + nombre(r.cesionario) + ': entra con su propia fila.' + (r.sinCelular ? ' ' +
                (r.claveEsDocumento === false ? 'Sin celular: no le llega el mensaje. Entra con la misma contraseña que ya usa.' : SIN_CEL_TXT) : ''),
                r.sinCelular ? 'aviso' : 'ok', r.sinCelular ? 10000 : 6000);
              C.irA('contratista/' + encodeURIComponent(r.idContrato));
            }, function (e) { K.ocupado = false; mal(e); });
        });
      });
    });
  }

  /* ══════════════ EDITAR (5.5) ══════════════
     Una sola puerta para las dos razones de tocar un contrato registrado:
     · CORRECCIÓN: se escribió mal. Queda quién cambió qué y cuándo.
     · OTROSÍ (la casilla): el contrato cambió de verdad. Además, al
       contratista le llega el aviso de que en su próxima cuenta adjunte
       el OTROSÍ que encuentra en el SECOP II.
     Documento, nombre y N° de contrato no se editan: cambiar de persona
     es una CESIÓN y el número es parte de la llave del contrato. */

  /* 21/11 · N° de proceso SECOP II: se escriben los 3 dígitos del medio (021); se guarda CPS-021-año */
  function procesoCorto(v) {
    var t = String(v || '').trim();
    var m = /(\d{1,4})\D+\d{4}\s*$/.exec(t);
    var n = (m ? m[1] : t.replace(/\D/g, '')).replace(/^0+/, '');
    return n && n.length <= 3 ? ('00' + n).slice(-3) : '';
  }
  function procesoValido(v) { return !!procesoCorto(v); }

  /* ══════════════ 25/11 · PRECARGA DESDE LA SOLICITUD DEL CONTRATISTA ══════════════
     validarDocumento (V.solicitud) y contratoPara (c.solicitudAdicion) traen, en el
     MISMO viaje, la solicitud abierta con los datos que el contratista copió de su
     clausulado u otrosí (Solicitud1125.gs). Todo queda editable. */
  function igualOpcion(lista, v) {
    for (var i = 0; i < lista.length; i++) if (K.norm(lista[i]) === K.norm(v || '')) return lista[i];
    return '';
  }
  function cintaSolicitud(donde, sol, que, validacion) {
    if (!sol || !sol.datos) return null;
    var t = K.nodo('<div class="gs-cinta" role="note"><span class="gs-cinta__ico" aria-hidden="true">' + K.icono('documento', 18) + '</span>' +
      '<div class="gs-cinta__txt"><p class="gs-cinta__t"></p><p class="gs-cinta__p"></p><div class="gs-cinta__b"></div></div></div>');
    t.querySelector('.gs-cinta__t').textContent = 'Datos que escribió el contratista en la solicitud ' + sol.id + (sol.fecha ? ' del ' + sol.fecha : '');
    t.querySelector('.gs-cinta__p').textContent = 'Revísalos contra el ' + que + ': todos los campos se pueden cambiar.';
    var bx = t.querySelector('.gs-cinta__b');
    (sol.adjuntos || []).forEach(function (u) {
      var b = K.nodo('<button type="button" class="kit-btn kit-btn--plano gs-cinta__ver">' + K.icono('pdf', 15) + ' Ver el ' + que + '</button>');
      b.addEventListener('click', function () {
        if (K.piezas.visor && K.piezas.visor.abrir) K.piezas.visor.abrir([{ url: u, titulo: sol.id + ' · ' + que }]);
        else window.open(u, '_blank', 'noopener');
      });
      bx.appendChild(b);
    });
    if (!(sol.adjuntos || []).length && sol.purgado) bx.appendChild(K.nodo('<small class="gs-cinta__nota">El PDF ya se borró (' + K.esc(String(sol.purgado).slice(0, 10)) + ').</small>'));
    /* 25/11 noche · VALIDAR: lo que se comprobó contra el contrato (adición) */
    if (validacion) {
      var vl = K.nodo('<ul class="gs-cinta__val"></ul>');
      validacion.forEach(function (x) {
        var li = K.nodo('<li class="gs-cinta__v' + (x.ok ? '' : ' gs-cinta__v--mal') + '">' + K.icono(x.ok ? 'check' : 'aviso', 14) + ' <span></span></li>');
        li.querySelector('span').textContent = x.t;
        vl.appendChild(li);
      });
      t.querySelector('.gs-cinta__txt').insertBefore(vl, bx.parentNode ? bx : null);
      if (validacion.some(function (x) { return !x.ok; })) t.classList.add('gs-cinta--mal');
    }
    if (!bx.children.length) bx.remove();
    donde.appendChild(t);
    return t;
  }

  /* ══════════════ 25/11 noche · EL CLAUSULADO AL LADO DEL FORMULARIO ══════════════
     PC (1100 px o más): un panel a la derecha con el TEXTO del clausulado (se puede
     seleccionar y copiar) y el PDF. Celular: «Ver el texto» abre una capa con el
     texto seleccionable. El texto lo saca el CORE (cola k:'texto'); si aún no está,
     se pide aquí en segundo plano (solicitudTexto) sin frenar el formulario. */
  function urlVista(u) {
    var m = /\/d\/([-\w]{20,})/.exec(String(u || '')) || /[?&]id=([-\w]{20,})/.exec(String(u || ''));
    return m ? 'https://drive.google.com/file/d/' + m[1] + '/preview' : String(u || '');
  }
  function capaTexto(titulo, texto) {
    var c = K.nodo('<div class="gs-txtcapa" role="dialog" aria-modal="true"><div class="gs-txtcapa__caja">' +
      '<div class="gs-txtcapa__cab"><h3></h3><button type="button" class="kit-btn kit-btn--plano" aria-label="Cerrar">' + K.icono('cerrar', 18) + '</button></div>' +
      '<div class="gs-doc__texto" tabindex="0"></div></div></div>');
    c.querySelector('h3').textContent = titulo;
    c.querySelector('.gs-doc__texto').textContent = texto;
    function cerrar() { c.remove(); document.removeEventListener('keydown', esc); }
    function esc(ev) { if (ev.key === 'Escape') cerrar(); }
    c.querySelector('button').addEventListener('click', cerrar);
    c.addEventListener('click', function (ev) { if (ev.target === c) cerrar(); });
    document.addEventListener('keydown', esc);
    document.body.appendChild(c);
    c.querySelector('.gs-doc__texto').focus();
  }
  /** Monta el panel y devuelve { texto(t) } para llenarlo cuando llegue. */
  function panelClausulado(caja, cinta, sol) {
    var viejo = caja.querySelector('.gs-doc');
    if (viejo) viejo.remove();
    caja.classList.add('gs--con-doc');
    var P = K.nodo('<aside class="gs-doc kit-tarjeta" aria-label="Clausulado de la solicitud">' +
      '<div class="gs-doc__cab"><h3 class="gs-doc__t"></h3>' +
      '<div class="gs-doc__tabs" role="tablist">' +
      '<button type="button" role="tab" aria-selected="true" data-v="texto">' + K.icono('copiar', 15) + ' Texto</button>' +
      '<button type="button" role="tab" aria-selected="false" data-v="pdf">' + K.icono('pdf', 15) + ' PDF</button></div></div>' +
      '<p class="gs-doc__ayuda">Selecciona y copia lo que necesites. El objeto y las obligaciones ya se pasaron al formulario: revísalos.</p>' +
      '<div class="gs-doc__texto" tabindex="0"><p class="gs-doc__leyendo">Leyendo el clausulado…</p></div>' +
      '<iframe class="gs-doc__pdf" title="PDF del clausulado" hidden loading="lazy"></iframe></aside>');
    P.querySelector('.gs-doc__t').textContent = 'Clausulado · ' + sol.id;
    var txt = P.querySelector('.gs-doc__texto'), ifr = P.querySelector('.gs-doc__pdf');
    [].forEach.call(P.querySelectorAll('[role=tab]'), function (b) {
      b.addEventListener('click', function () {
        [].forEach.call(P.querySelectorAll('[role=tab]'), function (x) { x.setAttribute('aria-selected', x === b ? 'true' : 'false'); });
        var pdf = b.getAttribute('data-v') === 'pdf';
        txt.hidden = pdf; ifr.hidden = !pdf;
        if (pdf && !ifr.src && (sol.adjuntos || [])[0]) ifr.src = urlVista(sol.adjuntos[0]);
      });
    });
    caja.appendChild(P);
    var TEXTO = '';
    /* celular: el botón «Ver el texto» en la cinta */
    var bT = null;
    if (cinta) {
      var bx = cinta.querySelector('.gs-cinta__b');
      if (!bx) { bx = K.nodo('<div class="gs-cinta__b"></div>'); cinta.querySelector('.gs-cinta__txt').appendChild(bx); }
      bT = K.nodo('<button type="button" class="kit-btn kit-btn--plano gs-cinta__ver gs-solo-movil" disabled>' + K.icono('copiar', 15) + ' Ver el texto</button>');
      bT.addEventListener('click', function () { if (TEXTO) capaTexto('Clausulado · ' + sol.id, TEXTO); });
      bx.appendChild(bT);
    }
    return {
      texto: function (t) {
        TEXTO = String(t || '');
        txt.textContent = TEXTO || 'No se pudo sacar el texto de este PDF (puede ser escaneado). Mira el PDF.';
        if (bT) bT.disabled = !TEXTO;
      },
      falla: function (m) { txt.innerHTML = ''; txt.appendChild(K.nodo('<p class="gs-doc__leyendo"></p>')).textContent = m; }
    };
  }
  function procesoTexto(v, anio) { var n = procesoCorto(v); return n ? 'CPS-' + n + '-' + (anio || new Date().getFullYear()) : '(vacío)'; }

  var EDITABLES = [
    ['secretaria', 'Secretaría'], ['supervisor', 'Supervisor(a)'], ['tipo', 'Tipo de contrato'],
    ['fechaContrato', 'Fecha del contrato'], ['proceso', 'N° de proceso SECOP II'], ['valorInicial', 'Valor inicial'], ['cdp', 'CDP'],
    ['cdpAdicion', 'CDP 1ª adición'], ['cdpAdicion2', 'CDP 2ª adición'], ['objeto', 'Objeto'], ['obligaciones', 'Obligaciones']
  ];

  function normObjeto(s) { return String(s || '').replace(/\s+/g, ' ').trim().toUpperCase(); }
  function numerar(l) { return (l || []).map(function (o, i) { return (i + 1) + '. ' + o; }).join('\n'); }
  function corto(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }

  /** Lo que cambió respecto a lo que hay en la hoja, igual que lo decide el CORE. */
  function cambiosDe(a, D) {
    var c = {};
    if (K.norm(D.secretaria) !== K.norm(a.secretaria)) c.secretaria = D.secretaria;
    if (K.norm(D.supervisor) !== K.norm(a.supervisor)) c.supervisor = D.supervisor;
    if (K.norm(D.tipo) !== K.norm(a.tipo)) c.tipo = D.tipo;
    if (String(D.fechaContrato || '') !== String(a.fechaContrato || '')) c.fechaContrato = D.fechaContrato;
    /* 21/11 · un CORE viejo no manda el proceso (a.proceso undefined): no se toca */
    if (a.proceso !== undefined && procesoCorto(D.proceso) !== procesoCorto(a.proceso)) c.proceso = procesoCorto(D.proceso);
    if (K.aNumero(D.valorInicial) !== Number(a.valorInicial || 0)) c.valorInicial = String(K.aNumero(D.valorInicial));
    ['cdp', 'cdpAdicion', 'cdpAdicion2'].forEach(function (k) {
      if (String(D[k] || '') !== String(a[k] || '')) c[k] = String(D[k] || '');
    });
    if (normObjeto(D.objeto) !== normObjeto(a.objeto)) c.objeto = normObjeto(D.objeto);
    var l = partirObligaciones(D.obligaciones);
    var antes = (a.obligaciones || []).map(function (o) { return String(o).replace(/\s+/g, ' ').trim(); });
    if (JSON.stringify(l) !== JSON.stringify(antes)) c.obligaciones = l;
    return c;
  }

  function textoDe(k, v) {
    if (k === 'valorInicial') return K.pesos(v);
    if (k === 'proceso') return procesoTexto(v, OPCIONES && OPCIONES.vigencia);
    if (k === 'obligaciones') return (v || []).length + ((v || []).length === 1 ? ' obligación' : ' obligaciones');
    if (k === 'secretaria') return titulo(v);
    if (k === 'supervisor') return nombre(v);
    if (k === 'objeto') return corto(v, 70);
    return String(v || '') || '(vacío)';
  }

  function faltaEdicion(D, anio) {
    var f = [];
    if (!D.secretaria) f.push('la secretaría');
    if (!D.supervisor) f.push('el supervisor');
    if (!D.tipo) f.push('el tipo de contrato');
    if (!D.fechaContrato) f.push('la fecha del contrato');
    if (D.proceso !== undefined && String(D.proceso).trim() && !procesoValido(D.proceso)) f.push('el N° de proceso SECOP II (1 a 3 dígitos)');
    if (!K.aNumero(D.valorInicial)) f.push('el valor inicial');
    var re = new RegExp('^' + anio + '\\d{6}$');
    if (!re.test(D.cdp || '')) f.push('el CDP');
    if (D.cdpAdicion && !re.test(D.cdpAdicion)) f.push('el CDP de la 1ª adición');
    if (D.cdpAdicion2 && !re.test(D.cdpAdicion2)) f.push('el CDP de la 2ª adición');
    if (normObjeto(D.objeto).length < 20) f.push('el objeto');
    var n = partirObligaciones(D.obligaciones).length;
    if (!n) f.push('las obligaciones');
    if (n > OBL_TOPE) f.push('máximo ' + OBL_TOPE + ' obligaciones');
    return f;
  }

  /** La lista del formulario con el valor de hoy aunque ya no esté (supervisor que se fue). */
  function conActual(lista, actual, pinta) {
    var l = lista.slice();
    if (actual && !l.some(function (x) { return K.norm(x) === K.norm(actual); })) l.unshift(actual);
    return l.map(function (x) { return { valor: x, texto: pinta(x) }; });
  }

  function editar(sub) {
    var id = decodeURIComponent(String(sub || ''));
    var caja = K.nodo('<div class="kit-ancho vista gs"></div>');
    C.app.appendChild(caja);
    cabecera(caja, 'lapiz', 'EDITAR CONTRATO',
      'Corrige un dato mal escrito o registra un <b>OTROSÍ</b>. Documento, nombre y N° de contrato no se editan aquí.');
    var cuerpo = K.nodo('<div class="gs-cuerpo"></div>');
    caja.appendChild(cuerpo);
    K.piezas.creditos.montar(caja);
    var espera = K.pedir('contratoEditarPara', { idContrato: id }, { ms: 60000 });
    K.piezas.esqueletos.mientras(cuerpo, espera, { forma: 'texto', cuantos: 8 })
      .then(function (e) {
        ULTIMA = { vista: 'editar', contrato: e };
        cuerpo.innerHTML = '';
        pintarEdicion(cuerpo, e);
      })
      ['catch'](function (err) { cuerpo.innerHTML = ''; cuerpo.appendChild(C.errorCaja(err)); });
  }

  function pintarEdicion(cuerpo, e) {
    var a = e.actual, op = e.opciones, anio = op.vigencia;
    var quien = K.nodo('<section class="kit-tarjeta grupo gs-resumen"></section>');
    var cab = K.nodo('<div class="ct-t__cab"></div>');
    if (K.piezas.personas) cab.appendChild(K.piezas.personas.avatar(e.nombre, { tam: 44, foto: e.img || e.imagen || '' }));
    cab.appendChild(K.nodo('<div class="ct-t__quien"><h3 class="ct-t__n">' + K.esc(nombre(e.nombre)) + '</h3>' +
      '<p class="ct-t__doc">CC/NIT ' + K.esc(e.documento) + ' · Contrato ' + K.esc(e.contrato) + ' · ' + K.esc(e.tramo || 'PRIMARIO') + '</p></div>'));
    quien.appendChild(cab);
    cuerpo.appendChild(quien);

    /* 10.2 · ADMIN edita también contratos inactivos (el CORE lo vuelve a exigir) */
    var puedeInactivo = !!(window.GESTION_EXTRA && window.GESTION_EXTRA.inactivos);
    if ((e.estado !== 'ACTIVO' && !puedeInactivo) || !e.puede) {
      cuerpo.appendChild(K.nodo('<p class="kit-tarjeta formulario__nota formulario__nota--fuerte ct-aviso">' +
        (e.estado !== 'ACTIVO' ? 'Este contrato está ' + K.esc(e.estado) + ': solo se editan contratos ACTIVOS.' : 'Tu rol no puede editar contratos.') + '</p>'));
      pintarHistorial(cuerpo, e.historial);
      return;
    }

    var D = {
      secretaria: a.secretaria, supervisor: a.supervisor, tipo: a.tipo, fechaContrato: a.fechaContrato,
      valorInicial: String(a.valorInicial || ''), cdp: a.cdp,
      proceso: a.proceso === undefined ? undefined : procesoCorto(a.proceso), cdpAdicion: a.cdpAdicion, cdpAdicion2: a.cdpAdicion2,
      objeto: a.objeto, obligaciones: numerar(a.obligaciones)
    };
    var f = K.nodo('<form class="kit-tarjeta formulario gs-paso" novalidate></form>');

    /* ---- la casilla va arriba: decide qué pasa al guardar ---- */
    var otrosi = K.nodo(
      '<label class="gs-otrosi">' +
      '  <input type="checkbox" name="otrosi">' +
      '  <span class="gs-otrosi__txt"><b>Este cambio es por un OTROSÍ</b>' +
      '  <small class="gs-otrosi__sin">Sin marcar es una <b>corrección</b>: queda registrado quién cambió qué y cuándo, sin avisar al contratista.</small>' +
      '  <small class="gs-otrosi__con">Al guardar, al contratista le llega un aviso (notificación y WhatsApp): se efectuó un cambio en su contrato por OTROSÍ y en su próxima cuenta debe adjuntar ese documento, que encuentra en el SECOP II.</small>' +
      '  </span>' +
      '</label>');
    var chk = otrosi.querySelector('input');
    chk.addEventListener('change', function () { otrosi.classList.toggle('gs-otrosi--si', chk.checked); K.vibrar(8); });
    f.appendChild(otrosi);

    f.appendChild(K.nodo('<h3 class="grupo__t">El contrato</h3>'));
    var nomSec = op.secretarias.map(function (x) { return x.nombre; });
    var nomSup = op.supervisores.map(function (x) { return x.nombre; });
    campoLista(f, D, 'secretaria', 'Secretaría', 'Si cambia, su carpeta de Drive se mueve a la de la nueva secretaría.',
      conActual(nomSec, a.secretaria, titulo));
    campoLista(f, D, 'supervisor', 'Supervisor(a)', e.abiertas && e.abiertas.length
      ? 'Si cambia, ' + (e.abiertas.length === 1 ? 'su cuenta abierta pasa' : 'sus ' + e.abiertas.length + ' cuentas abiertas pasan') + ' al nuevo supervisor.'
      : 'Los avisos de sus cuentas van al grupo de WhatsApp de esta persona.',
      conActual(nomSup, a.supervisor, nombre));
    var fila1 = K.nodo('<div class="campo-fila"></div>');
    campoFecha(fila1, D, 'fechaContrato', 'Fecha del contrato', '', { anioFijo: anio });
    campoLista(fila1, D, 'tipo', 'Tipo de contrato', '',
      conActual(op.tipos, a.tipo, function (t) { return t.charAt(0) + t.slice(1).toLowerCase(); }));
    f.appendChild(fila1);
    /* 21/11 · el N° de proceso lo registra Contratación (un CORE viejo no lo manda: no se pinta) */
    if (a.proceso !== undefined) {
      campoTexto(f, D, 'proceso', 'N° de proceso SECOP II', a.proceso ? 'Hoy: ' + a.proceso + '. Escribe el número del medio (021).' :
        'Este contrato no lo tiene: sin él, el contratista no puede ingresar su primera cuenta. Escribe el número del medio en CPS-(aquí)-' + anio + '.', { numerico: 3, marcador: 'Ej: 021' });
    }

    var adic = (e.adicion1 || 0) + (e.adicion2 || 0);
    var ecoTotal = K.nodo('<p class="gs-calc gs-calc--total" aria-live="polite"></p>');
    campoPesos(f, D, 'valorInicial', 'Valor inicial', 'El valor en letras lo escribe el sistema.', {
      alCambiar: function (n) {
        ecoTotal.innerHTML = adic ? 'Con las adiciones, el valor final queda en <b>' + K.esc(K.pesos((n || 0) + adic)) + '</b>.' : '';
      }
    });
    f.appendChild(ecoTotal);
    ecoTotal.innerHTML = adic ? 'Con las adiciones, el valor final queda en <b>' + K.esc(K.pesos(K.aNumero(D.valorInicial) + adic)) + '</b>.' : '';

    campoCodigo(f, D, 'cdp', 'CDP', 'No puede estar usado en otro contrato.', anio);
    if (e.adicion1 || a.cdpAdicion) campoCodigo(f, D, 'cdpAdicion', 'CDP de la 1ª adición', '', anio);
    if (e.adicion2 || a.cdpAdicion2) campoCodigo(f, D, 'cdpAdicion2', 'CDP de la 2ª adición', '', anio);

    var obj = campoTexto(f, D, 'objeto', 'Objeto del contrato', 'Se guarda en mayúsculas y en un solo párrafo.', { area: true, filas: 4 });
    var obl = campoTexto(f, D, 'obligaciones', 'Obligaciones',
      'Una por número (1. 2. 3. …). Se separan por el número, no por los saltos de línea. Debajo ves cómo quedan. Máximo 26.', { area: true, filas: 10 });
    var cuenta = K.nodo('<div class="gs-obl" aria-live="polite"></div>');
    obl.parentNode.appendChild(cuenta);
    function pintarObl() { pintarObligaciones(cuenta, D.obligaciones); }
    function crecer(t) { t.style.height = 'auto'; t.style.height = (t.scrollHeight + 4) + 'px'; }
    obl.addEventListener('input', pintarObl);
    obl.addEventListener('input', function () { crecer(obl); });
    obj.addEventListener('input', function () { crecer(obj); });
    pintarObl();

    botones(f, 'Guardar cambios', null, function () { volverAFicha(e); });
    if (K.piezas.fechas) K.piezas.fechas.montar(f);
    cuerpo.appendChild(f);
    requestAnimationFrame(function () { crecer(obj); crecer(obl); });
    pintarHistorial(cuerpo, e.historial);

    f.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var falta = faltaEdicion(D, anio);
      if (falta.length) { K.aviso('Revisa: ' + falta.join(', ') + '.', 'aviso', 7000); return; }
      var c = cambiosDe(a, D);
      var claves = Object.keys(c);
      if (!claves.length) { K.aviso('No cambiaste nada.', 'aviso', 4000); return; }
      var oblR = c.obligaciones ? oblPartir(D.obligaciones) : null;
      confirmarObligaciones(oblR).then(function (si) { if (si) seguir(c, claves, oblR); });
    });

    function seguir(c, claves, oblR) {
      if (oblR) { c.obligacionesTexto = String(D.obligaciones || ''); c.nObl = oblR.lista.length; }
      var es = chk.checked;
      var lista = EDITABLES.filter(function (x) { return c[x[0]] !== undefined; }).map(function (x) {
        var antes = x[0] === 'valorInicial' ? a.valorInicial : a[x[0]];
        return [x[1], textoDe(x[0], antes) + '  →  ' + textoDe(x[0], c[x[0]])];
      });
      var notas = [];
      if (c.secretaria) notas.push('Su carpeta de Drive se mueve a la de la nueva secretaría.');
      if (c.supervisor && e.abiertas && e.abiertas.length) notas.push('Sus cuentas abiertas pasan al nuevo supervisor.');
      notas.push(es ? 'Es un OTROSÍ: al contratista le llega el aviso para que lo adjunte en su próxima cuenta.'
                    : 'Es una corrección: no se le avisa al contratista.');
      guardar({
        titulo: es ? 'OTROSÍ del contrato ' + e.contrato : 'Corrección del contrato ' + e.contrato,
        lista: lista, nota: notas.join(' '), si: es ? 'Guardar y avisar' : 'Guardar corrección',
        accion: 'contratoEditar', datos: { idContrato: e.idContrato, huella: e.huella, otrosi: es, cambios: c },
        cohete: es ? 'Registrando el OTROSÍ' : 'Guardando la corrección',
        pasos: es ? ['Revisando los datos', 'Guardando', 'Avisando al contratista'] : ['Revisando los datos', 'Guardando']
      }).then(function (r) {
        if (!r) return;
        if (r.aviso && r.aviso.ok === false) avisoEnvio(r);
        else K.aviso(es ? 'OTROSÍ registrado. El contratista ya tiene el aviso.' : 'Contrato corregido.', 'ok', 5000);
        if (typeof r.carpetaMovida === 'string') K.aviso('Se guardó, pero la carpeta de Drive no se pudo mover: ' + r.carpetaMovida, 'aviso', 9000);
        volverAFicha(e);
      });
    }
  }

  function pintarHistorial(cuerpo, h) {
    if (!h || !h.length) return;
    var g = K.nodo('<section class="kit-tarjeta grupo gs-hist"><h3 class="grupo__t">' + K.icono('reloj', 16) + ' Cambios anteriores</h3></section>');
    h.forEach(function (x) {
      var es = x.motivo === 'OTROSI';
      var it = K.nodo('<article class="gs-hist__i">' +
        '<p class="gs-hist__cab"><span class="gs-hist__m' + (es ? ' gs-hist__m--otrosi' : '') + '">' + (es ? 'OTROSÍ' : 'CORRECCIÓN') + '</span>' +
        '<span>' + K.esc(x.fecha) + ' · ' + K.esc(nombre(x.quien)) + '</span></p>' +
        '<ul>' + (x.cambios || []).map(function (c) {
          return '<li><b>' + K.esc(c.titulo) + ':</b> ' + K.esc(corto(c.antes, 60)) + ' → ' + K.esc(corto(c.despues, 60)) + '</li>';
        }).join('') + '</ul>' +
        (es && x.aviso ? '<p class="gs-hist__aviso">Aviso: ' + K.esc(x.aviso) + '</p>' : '') +
        '</article>');
      g.appendChild(it);
    });
    cuerpo.appendChild(g);
  }

  /* ══════════════ fechas ══════════════ */

  function fechaDe(s) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(s || ''));
    return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null;
  }
  function dmy(d) { return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  function masMeses(d, n) {
    var t = d.getMonth() + n, y = d.getFullYear() + Math.floor(t / 12), m = ((t % 12) + 12) % 12;
    return new Date(y, m, Math.min(d.getDate(), new Date(y, m + 1, 0).getDate()));
  }
  /** Igual que FC_plazoContrato_ del CORE (regla recuperada de la hoja
      CONTRATISTAS el 01/10/2026): meses de calendario contados desde el DÍA
      de inicio, con el día final incluido; lo que sobra son días. Si ese día
      no existe en un mes (31 → septiembre), el mes se cumple el 1 del
      siguiente. La cuenta anterior (restar los días de cada mes) daba, por
      ejemplo, 29/01 → 28/07 = 5 meses y 28 días en vez de 6 meses. */
  function mesDesde(a, k) {
    var d = new Date(a.getFullYear(), a.getMonth() + k, a.getDate());
    if (d.getDate() !== a.getDate()) d = new Date(a.getFullYear(), a.getMonth() + k + 1, 1);
    return d;
  }
  function plazoEntre(ini, fin) {
    if (!ini || !fin || fin < ini) return { meses: 0, dias: 0 };
    var a = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate());
    var tope = new Date(fin.getFullYear(), fin.getMonth(), fin.getDate() + 1);
    var meses = 0;
    while (mesDesde(a, meses + 1).getTime() <= tope.getTime()) meses++;
    return { meses: meses, dias: Math.round((tope.getTime() - mesDesde(a, meses).getTime()) / 864e5) };
  }
  function tiempo(m, d) {
    var t = [];
    if (m) t.push(m + (m === 1 ? ' mes' : ' meses'));
    if (d) t.push(d + (d === 1 ? ' día' : ' días'));
    return t.join(' y ') || '0 días';
  }

  window.GESTION = {
    configurar: configurar, agregar: agregar, adicion: adicion, cesion: cesion, suspension: suspension, editar: editar, terminacion: terminacion,
    /* para las pruebas y la ayuda */
    _celular: celularRevisar, _sinCelTxt: SIN_CEL_TXT,
    _letras: letras, _partir: partirObligaciones, _obl: oblPartir, _pegada: oblPegada, _confirmarObl: confirmarObligaciones, _particion: particion, _plazo: plazoEntre, _diasCom: diasCom, _ultima: function () { return ULTIMA; }, _cambios: cambiosDe
  };
}());
