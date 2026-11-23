/**
 * ShopVerse Frontend Utilities
 */

/**
 * Escape HTML special characters to prevent XSS injection
 * @param {string|number|null|undefined} str
 * @returns {string}
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Format numeric amount into currency string with 2 decimals
 * @param {number|string} amount
 * @returns {string}
 */
export function formatPrice(amount) {
  const num = Number(amount);
  if (isNaN(num)) return '$0.00';
  return `$${num.toFixed(2)}`;
}

/**
 * Format ISO date string into readable local format
 * @param {string|Date} dateStr
 * @returns {string}
 */
export function formatDate(dateStr) {
  if (!dateStr) return 'N/A';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return 'N/A';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Display toast notification
 * @param {string} message
 * @param {'success'|'danger'|'warning'|'info'} type
 * @param {number} durationMs
 */
export function showToast(message, type = 'info', durationMs = 4500) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  const icon = type === 'success' ? '✓' : type === 'danger' ? '✕' : type === 'warning' ? '!' : '';
  
  if (icon) {
    const iconSpan = document.createElement('span');
    iconSpan.style.fontWeight = 'bold';
    iconSpan.style.fontSize = '0.9rem';
    iconSpan.textContent = icon;
    toast.appendChild(iconSpan);
  }

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  toast.appendChild(textSpan);
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.animation = 'fadeOut 0.3s ease forwards';
    setTimeout(() => {
      if (toast.parentNode) {
        toast.parentNode.removeChild(toast);
      }
    }, 300);
  }, durationMs);
}

/**
 * Show field-level validation errors from Joi/backend error array
 * @param {HTMLFormElement} form
 * @param {Array<{field: string, message: string}>} errors
 * @param {HTMLElement} [generalAlertEl]
 * @param {string} [generalMessage]
 */
export function showFormErrors(form, errors = [], generalAlertEl = null, generalMessage = '') {
  // Clear existing errors
  clearFormErrors(form, generalAlertEl);

  if (generalAlertEl && generalMessage) {
    generalAlertEl.textContent = generalMessage;
    generalAlertEl.style.display = 'block';
  }

  if (Array.isArray(errors) && errors.length > 0) {
    for (const err of errors) {
      const fieldName = err.field || '';
      const input = form.querySelector(`[name="${fieldName}"]`);
      if (input) {
        input.classList.add('is-invalid');
        const feedback = document.createElement('div');
        feedback.className = 'invalid-feedback';
        feedback.textContent = err.message;
        input.parentNode.appendChild(feedback);
      }
    }
  }
}

/**
 * Clear all form validation error markings
 * @param {HTMLFormElement} form
 * @param {HTMLElement} [generalAlertEl]
 */
export function clearFormErrors(form, generalAlertEl = null) {
  if (generalAlertEl) {
    generalAlertEl.style.display = 'none';
    generalAlertEl.textContent = '';
  }
  const invalids = form.querySelectorAll('.is-invalid');
  invalids.forEach((el) => el.classList.remove('is-invalid'));
  const feedbacks = form.querySelectorAll('.invalid-feedback');
  feedbacks.forEach((el) => el.remove());
}
