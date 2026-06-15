import nodemailer from 'nodemailer';
import { config } from './config.js';

export function buildEmail(stories, iterationPath) {
  const subject = `[Action] ${stories.length} user stor${stories.length === 1 ? 'y' : 'ies'} missing Acceptance Criteria — ${config.ado.sprint}`;

  const rows = stories
    .map(
      (s) => `
      <tr>
        <td style="padding:6px 10px;border:1px solid #ddd;"><a href="${s.url}">#${s.id}</a></td>
        <td style="padding:6px 10px;border:1px solid #ddd;">${escapeHtml(s.title)}</td>
        <td style="padding:6px 10px;border:1px solid #ddd;">${escapeHtml(s.assignedTo)}</td>
        <td style="padding:6px 10px;border:1px solid #ddd;">${escapeHtml(s.state)}</td>
      </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;font-size:14px;color:#222;">
      <p>Hi Sai, Sunil,</p>
      <p>The following <strong>${stories.length}</strong> user stor${stories.length === 1 ? 'y is' : 'ies are'}
         in <strong>${escapeHtml(config.ado.sprint)}</strong> (iteration <code>${escapeHtml(iterationPath)}</code>)
         and are <strong>missing Acceptance Criteria</strong>:</p>
      <table style="border-collapse:collapse;margin:10px 0;">
        <thead>
          <tr style="background:#f3f3f3;">
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">ID</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">Title</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">Assigned To</th>
            <th style="padding:6px 10px;border:1px solid #ddd;text-align:left;">State</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <p>Please add the Acceptance Criteria so these are ready for development.</p>
      <p style="color:#888;font-size:12px;">— Automated report (Project: ${escapeHtml(config.ado.project)})</p>
    </div>`;

  return { subject, html };
}

export async function sendEmail({ subject, html }) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: config.smtp.user,
      pass: config.smtp.appPassword,
    },
  });

  await transporter.sendMail({
    from: config.mail.from,
    to: config.mail.to.join(', '),
    subject,
    html,
  });
}

function escapeHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
