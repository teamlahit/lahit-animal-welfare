let queuedEmail = '';

export function queueRecoveryEmail(email: string) {
  queuedEmail = email.trim();
}

export function takeRecoveryEmail() {
  const email = queuedEmail;
  queuedEmail = '';
  return email;
}
