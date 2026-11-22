// Same masking rule as the server (Admin\SupportRequestController::maskEmail): first character, then asterisks, then @domain.
export function maskEmail(e) {
  if (!e || typeof e !== 'string' || !e.includes('@')) return '';
  const i = e.indexOf('@');
  const local = Array.from(e.slice(0, i));
  return `${local[0] || ''}${'*'.repeat(Math.max(2, local.length - 1))}@${e.slice(i + 1)}`;
}
