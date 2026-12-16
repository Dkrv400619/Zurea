const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface PasswordValidationResult {
  valid: boolean;
  score: number; // 0..5
  errors: string[];
}

export function sanitizeTextInput(raw: string, maxLength = 200): string {
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLength);
}

export function validateEmail(raw: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = sanitizeTextInput(raw, 254).toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Informe um endereço de e-mail.' };
  }
  if (!EMAIL_REGEX.test(normalized)) {
    return { valid: false, normalized, error: 'Formato de e-mail inválido.' };
  }
  return { valid: true, normalized };
}

export function validateStrongPassword(password: string): PasswordValidationResult {
  const errors: string[] = [];
  let score = 0;

  if (password.length >= 10) score += 1;
  else errors.push('Mínimo de 10 caracteres');

  if (/[A-Z]/.test(password)) score += 1;
  else errors.push('Pelo menos 1 letra maiúscula');

  if (/[a-z]/.test(password)) score += 1;
  else errors.push('Pelo menos 1 letra minúscula');

  if (/[0-9]/.test(password)) score += 1;
  else errors.push('Pelo menos 1 número');

  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  else errors.push('Pelo menos 1 símbolo (ex: !@#$%)');

  return {
    valid: errors.length === 0,
    score,
    errors,
  };
}
