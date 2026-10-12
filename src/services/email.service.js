const transporter = require('../config/mailer');
const formatMoney = require('../utils/formatMoney');
const { formatHora } = require('../utils/hora');

const EMPRESA_NOMBRE = process.env.EMPRESA_NOMBRE || 'Interfajas';

function formatFecha(fecha) {
  if (!fecha) return '—';
  return new Date(fecha).toLocaleDateString('es-CO', { year: 'numeric', month: 'long', day: 'numeric' });
}

function formatFechaHora(fecha, hora) {
  const texto = formatFecha(fecha);
  return fecha && hora ? `${texto}, ${formatHora(hora)}` : texto;
}

function construirHtmlArregloListo({ cliente, arreglo, saldoPendiente }) {
  const tieneSaldo = saldoPendiente > 0;
  const bloqueSaldo = tieneSaldo
    ? `<p style="background:#fff7ed;border:1px solid #fdba74;border-radius:8px;padding:12px 16px;color:#9a3412;">
         <strong>Tienes un saldo pendiente de ${formatMoney(saldoPendiente)}.</strong><br/>
         Por favor cancélalo al momento de recoger tu arreglo.
       </p>`
    : `<p style="background:#f0fdf4;border:1px solid #86efac;border-radius:8px;padding:12px 16px;color:#166534;">
         Tu arreglo está completamente pagado. ¡No tienes ningún saldo pendiente!
       </p>`;

  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1e293b;">
      <h2 style="color:#1e3a8a;">${EMPRESA_NOMBRE}</h2>
      <p>Hola <strong>${cliente.nombre_completo}</strong>,</p>
      <p>Tu arreglo <strong>#${arreglo.id_arreglo}</strong> (${arreglo.descripcion || 'sin descripción'}) ya está <strong>listo para recoger</strong>.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px;">
        <tr><td style="padding:4px 0;color:#64748b;">Fecha de ingreso</td><td style="text-align:right;">${formatFechaHora(arreglo.fecha_ingreso, arreglo.hora_ingreso)}</td></tr>
        ${arreglo.fecha_entrega ? `<tr><td style="padding:4px 0;color:#64748b;">Fecha de entrega</td><td style="text-align:right;">${formatFechaHora(arreglo.fecha_entrega, arreglo.hora_entrega)}</td></tr>` : ''}
        <tr><td style="padding:4px 0;color:#64748b;">Valor total</td><td style="text-align:right;">${formatMoney(arreglo.valor)}</td></tr>
      </table>
      ${bloqueSaldo}
      <p style="margin-top:24px;">¡Gracias por confiar en nosotros!</p>
      <p style="color:#64748b;font-size:12px;">${EMPRESA_NOMBRE} — Este es un correo automático, por favor no respondas a este mensaje.</p>
    </div>
  `;
}

function construirHtmlRecuperacion({ nombre, enlace, minutos }) {
  return `
    <div style="font-family:Arial,Helvetica,sans-serif;max-width:520px;margin:0 auto;color:#1e293b;">
      <h2 style="color:#1e3a8a;">${EMPRESA_NOMBRE}</h2>
      <p>Hola <strong>${escaparHtml(nombre)}</strong>,</p>
      <p>Recibimos una solicitud para restablecer la contraseña de tu cuenta.</p>
      <p style="text-align:center;margin:28px 0;">
        <a href="${enlace}" style="background:#1e3a8a;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:8px;display:inline-block;font-weight:bold;">
          Restablecer contraseña
        </a>
      </p>
      <p style="font-size:13px;color:#475569;">El enlace vence en ${minutos} minutos y solo se puede usar una vez.</p>
      <p style="font-size:13px;color:#475569;">Si no fuiste tú, ignora este correo: tu contraseña no cambiará.</p>
      <p style="color:#64748b;font-size:12px;margin-top:24px;">${EMPRESA_NOMBRE} — Este es un correo automático, por favor no respondas a este mensaje.</p>
    </div>
  `;
}

function escaparHtml(texto) {
  return String(texto ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Envía el enlace para restablecer la contraseña. Lanza el error si el envío falla. */
async function enviarRecuperacionContrasena({ correo, nombre, enlace, minutos }) {
  await transporter.sendMail({
    from: process.env.MAIL_FROM,
    to: correo,
    subject: `${EMPRESA_NOMBRE} — Restablecer contraseña`,
    html: construirHtmlRecuperacion({ nombre, enlace, minutos }),
  });
}

async function enviarArregloListo({ cliente, arreglo, saldoPendiente }) {
  if (!cliente.correo) {
    return { enviado: false, motivo: 'El cliente no tiene correo registrado' };
  }

  try {
    await transporter.sendMail({
      from: process.env.MAIL_FROM,
      to: cliente.correo,
      subject: `${EMPRESA_NOMBRE} — Tu arreglo #${arreglo.id_arreglo} está listo para recoger`,
      html: construirHtmlArregloListo({ cliente, arreglo, saldoPendiente }),
    });
    return { enviado: true };
  } catch (err) {
    console.error('Error enviando correo de arreglo listo:', err.message);
    return { enviado: false, motivo: 'Error al enviar el correo' };
  }
}

module.exports = { enviarRecuperacionContrasena, enviarArregloListo };
