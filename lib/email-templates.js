import { SITE_URL } from './site.js';

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function renderEmail({ title, preheader, section, body, footer }) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#edf2ee;font-family:Arial,Helvetica,sans-serif;color:#17382c">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all" aria-hidden="true">${escapeHtml(preheader)}${'&#847;&zwnj;&nbsp;'.repeat(54)}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#edf2ee">
    <tr><td align="center" style="padding:28px 12px">
      <!--[if mso]><table role="presentation" width="520" align="center" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px">
        <tr><td bgcolor="#153c2f" style="border-radius:16px 16px 0 0;padding:20px 24px">
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td width="54"><img src="${escapeHtml(`${SITE_URL}/lahit.png`)}" width="40" height="40" alt="" style="display:block;border-radius:9px"></td>
              <td style="font-family:Arial,Helvetica,sans-serif;color:#ffffff;font-size:21px;font-weight:700;line-height:24px">LAHIT<br><span style="font-size:13px;font-weight:400;color:#d6e9dd">Animal Welfare Group</span></td>
            </tr>
          </table>
        </td></tr>
        <tr><td bgcolor="#d9ebad" height="4" style="height:4px;font-size:0;line-height:0">&nbsp;</td></tr>
        <tr><td bgcolor="#ffffff" style="padding:26px 24px 28px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:24px;color:#263c33">
          <p style="margin:0 0 9px;color:#37634f;font-size:12px;font-weight:700;line-height:18px;letter-spacing:1.2px;text-transform:uppercase">${escapeHtml(section)}</p>
          <h1 style="margin:0 0 18px;color:#153b2d;font-size:28px;line-height:34px;font-weight:700">${escapeHtml(title)}</h1>
          ${body}
        </td></tr>
        <tr><td bgcolor="#f6f8f5" style="padding:18px 24px 20px;border-top:1px solid #e2e9e2;border-radius:0 0 16px 16px;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;color:#4c6156">
          <p style="margin:0 0 8px">${escapeHtml(footer)}</p>
          <p style="margin:0;font-weight:700;color:#345643">LAHIT Animal Welfare Group · Uttarkashi</p>
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`;
}

function actionButton(label, url) {
  return `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 18px">
    <tr><td bgcolor="#1b4b38" style="border-radius:8px">
      <a href="${escapeHtml(url)}" style="display:inline-block;border:1px solid #1b4b38;border-radius:8px;padding:13px 18px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-weight:700;font-size:15px;line-height:20px;text-decoration:none">${escapeHtml(label)}</a>
    </td></tr>
  </table>`;
}

export function passwordResetEmail({ name, link, otp }) {
  const subject = 'LAHIT password reset code';
  const instructions = link ? 'Use this code on the password reset page.' : 'Enter this code in LAHIT Connect.';
  const footer = 'If you did not request a password reset, you can ignore this email.';
  const guidance = 'The code expires in 15 minutes. Keep it private.';
  return {
    subject,
    text: `Hello ${name},\n\n${instructions}\n\nYour reset code: ${otp}\n${guidance}${link ? `\n\nOpen password reset: ${link}` : ''}\n\n${footer}`,
    html: renderEmail({
      title: 'Reset your password',
      preheader: 'Open this email for your password reset code. It expires in 15 minutes.',
      section: 'Account security',
      body: `<p style="margin:0 0 16px">Hello ${escapeHtml(name)},</p>
        <p style="margin:0 0 18px">${instructions}</p>
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 14px">
          <tr><td align="center" bgcolor="#eef5e9" style="border:1px solid #dae8d6;border-radius:10px;padding:15px 10px">
            <p style="margin:0 0 5px;color:#37634f;font-size:13px;font-weight:700;line-height:18px">Your reset code</p>
            <p style="margin:0;color:#153b2d;font-family:Consolas,'Courier New',monospace;font-size:34px;line-height:42px;font-weight:700;letter-spacing:4px">${escapeHtml(otp)}</p>
          </td></tr>
        </table>
        <p style="margin:0${link ? ' 0 18px' : ''};color:#4c6156;font-size:14px;line-height:22px">${guidance}</p>
        ${link ? actionButton('Open password reset', link) : ''}`,
      footer,
    }),
  };
}

export function volunteerInvitationEmail({ name, setNewPasswordLink, loginLink }) {
  const subject = 'Welcome to LAHIT — set up your volunteer account';
  const instructions = 'Your volunteer application has been approved. Set a password to activate your LAHIT volunteer account.';
  const expiry = 'Your setup link expires in 48 hours.';
  const footer = 'If you did not apply to volunteer with LAHIT, you can ignore this email.';
  return {
    subject,
    text: `Hello ${name},\n\n${instructions}\n\nSet up my account: ${setNewPasswordLink}\n${expiry}\n\nAlready set a password? Sign in: ${loginLink}\n\n${footer}`,
    html: renderEmail({
      title: 'Welcome to the team',
      preheader: 'Your volunteer application was approved. Set a password to activate your account.',
      section: 'Volunteer onboarding',
      body: `<p style="margin:0 0 16px">Hello ${escapeHtml(name)},</p>
        <p style="margin:0 0 20px">${instructions}</p>
        ${actionButton('Set up my account', setNewPasswordLink)}
        <p style="margin:0 0 16px;color:#4c6156;font-size:14px;line-height:22px">${expiry}</p>
        <p style="margin:0;padding-top:14px;border-top:1px solid #e2e9e2;color:#4c6156;font-size:14px;line-height:22px">Already set a password? <a href="${escapeHtml(loginLink)}" style="color:#1b4b38;font-weight:700;text-decoration:underline">Sign in</a></p>`,
      footer,
    }),
  };
}
