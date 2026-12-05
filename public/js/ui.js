/**
 * public/js/ui.js
 * ---------------
 * Safe DOM helpers and shared UI components.
 * All dynamic strings are rendered via textContent (never raw innerHTML)
 * to ensure escaped output and prevent Cross-Site Scripting (XSS).
 */

const UI = (() => {
  /**
   * Builds a DOM element safely using textContent for strings.
   */
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);

    Object.entries(attrs).forEach(([key, value]) => {
      if (value === null || value === undefined) return;
      if (key === 'className') {
        node.className = value;
      } else if (key === 'text') {
        node.textContent = String(value);
      } else if (key === 'dataset' && typeof value === 'object') {
        Object.entries(value).forEach(([dk, dv]) => {
          node.dataset[dk] = String(dv);
        });
      } else if (key in node && typeof value === 'boolean') {
        node[key] = value;
      } else {
        node.setAttribute(key, String(value));
      }
    });

    const list = Array.isArray(children) ? children : [children];
    list.forEach((child) => {
      if (child === null || child === undefined) return;
      if (typeof child === 'string' || typeof child === 'number') {
        node.appendChild(document.createTextNode(String(child)));
      } else {
        node.appendChild(child);
      }
    });

    return node;
  }

  function clearElement(node) {
    while (node && node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  /**
   * Displays a dismissible Bootstrap 5 alert inside a target container.
   */
  function showAlert(container, message, type = 'danger') {
    if (!container) return;
    clearElement(container);

    const alertDiv = el(
      'div',
      {
        className: `alert alert-${type} alert-dismissible fade show`,
        role: 'alert',
      },
      [
        el('span', { text: message }),
        el('button', {
          type: 'button',
          className: 'btn-close',
          'data-bs-dismiss': 'alert',
          'aria-label': 'Close',
        }),
      ]
    );

    container.appendChild(alertDiv);
    container.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  function clearAlert(container) {
    if (container) {
      clearElement(container);
    }
  }

  /**
   * Formats ISO timestamps cleanly in the user's local timezone.
   */
  function formatDate(isoString) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  /**
   * Creates a color-coded Bootstrap badge for complaint status.
   */
  function createStatusBadge(status) {
    const classMap = {
      Pending: 'badge-status-pending',
      'In Progress': 'badge-status-in-progress',
      Resolved: 'badge-status-resolved',
      Rejected: 'badge-status-rejected',
      Withdrawn: 'badge-status-withdrawn',
    };
    const cls = classMap[status] || 'text-bg-secondary';
    return el('span', {
      className: `badge rounded-pill ${cls}`,
      text: status || 'Unknown',
    });
  }

  /**
   * Creates a clean category badge.
   */
  function createCategoryBadge(category) {
    return el('span', {
      className: 'badge text-bg-light border text-dark',
      text: category || 'Other',
    });
  }

  /**
   * Renders the chronological status history timeline safely.
   */
  function renderTimeline(container, historyItems = []) {
    clearElement(container);

    if (!historyItems.length) {
      container.appendChild(
        el('p', { className: 'text-muted small mb-0', text: 'No status history recorded yet.' })
      );
      return;
    }

    const ul = el('ul', { className: 'timeline' });
    historyItems.forEach((item) => {
      const actor = item.changed_by_name
        ? `${item.changed_by_name} (${item.changed_by_role || 'user'})`
        : 'System';

      const headerLine = el('div', { className: 'd-flex flex-wrap align-items-center gap-2 mb-1' }, [
        createStatusBadge(item.new_status),
        item.old_status
          ? el('span', { className: 'small text-muted', text: `from ${item.old_status}` })
          : el('span', { className: 'small text-muted', text: 'Initial submission' }),
        el('span', { className: 'small text-muted ms-auto', text: formatDate(item.changed_at) }),
      ]);

      const li = el('li', { className: 'timeline-item' }, [
        el('span', { className: 'timeline-dot' }),
        headerLine,
        item.remark
          ? el('p', { className: 'mb-1 small', text: item.remark })
          : null,
        el('div', { className: 'small text-muted', text: `Updated by: ${actor}` }),
      ]);

      ul.appendChild(li);
    });

    container.appendChild(ul);
  }

  /**
   * Validates a selected image file on the client before upload (JPG/PNG, max 1 MB).
   */
  function validateImageFile(file) {
    if (!file) return null;
    const allowed = ['image/jpeg', 'image/png'];
    if (!allowed.includes(file.type)) {
      return 'Only JPG and PNG images are allowed.';
    }
    if (file.size > 1024 * 1024) {
      return 'Photo must not exceed 1 MB.';
    }
    return null;
  }

  /**
   * Toggles button spinner state while an async request is running.
   */
  function setButtonLoading(button, isLoading, loadingText = 'Please wait...') {
    if (!button) return;
    if (isLoading) {
      button.dataset.originalText = button.textContent;
      button.disabled = true;
      clearElement(button);
      button.appendChild(
        el('span', {
          className: 'spinner-border spinner-border-sm me-2',
          role: 'status',
          'aria-hidden': 'true',
        })
      );
      button.appendChild(document.createTextNode(loadingText));
    } else {
      button.disabled = false;
      if (button.dataset.originalText) {
        button.textContent = button.dataset.originalText;
      }
    }
  }

  return {
    el,
    clearElement,
    showAlert,
    clearAlert,
    formatDate,
    createStatusBadge,
    createCategoryBadge,
    renderTimeline,
    validateImageFile,
    setButtonLoading,
  };
})();

window.UI = UI;
