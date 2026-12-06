/**
 * public/js/auth.js
 * -----------------
 * Manages navbar authentication state, logout, and the login/register forms.
 */

const Auth = (() => {
  async function getSession() {
    const data = await window.ApiClient.request('/api/auth/me', { method: 'GET' });
    return data;
  }

  function highlightActiveNavLink() {
    const path = window.location.pathname === '/' ? '/index.html' : window.location.pathname;
    document.querySelectorAll('.site-header .nav-link').forEach((link) => {
      if (link.getAttribute('href') === path) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      } else {
        link.classList.remove('active');
        link.removeAttribute('aria-current');
      }
    });
  }

  function renderNavbar(user) {
    highlightActiveNavLink();

    const navArea = document.getElementById('navAuthArea');
    const reportBtn = document.getElementById('navReportBtn');
    if (reportBtn) {
      if (user && user.role === 'admin') {
        reportBtn.href = '/admin.html';
      } else if (user) {
        reportBtn.href = '/dashboard.html';
      } else {
        reportBtn.href = '/register.html';
      }
    }

    if (!navArea) return;
    window.UI.clearElement(navArea);

    if (!user) {
      navArea.appendChild(
        window.UI.el('a', { className: 'nav-link', href: '/login.html', text: 'Log In' })
      );
      return;
    }

    const dashUrl = user.role === 'admin' ? '/admin.html' : '/dashboard.html';
    const dashLabel = user.role === 'admin' ? 'Admin' : 'My Complaints';

    navArea.appendChild(
      window.UI.el('a', { className: 'nav-link fw-semibold', href: dashUrl, text: dashLabel })
    );

    const logoutBtn = window.UI.el('button', {
      type: 'button',
      className: 'btn btn-outline-light btn-sm',
      text: 'Log Out',
    });

    logoutBtn.addEventListener('click', async () => {
      try {
        window.UI.setButtonLoading(logoutBtn, true, 'Logging out...');
        await window.ApiClient.request('/api/auth/logout', { method: 'POST' });
        window.location.href = '/login.html';
      } catch (_err) {
        window.location.href = '/login.html';
      }
    });

    navArea.appendChild(logoutBtn);
  }

  /**
   * Initializes public pages (index, login, register) and redirects logged-in
   * users away from login/register pages to their proper dashboard.
   */
  async function initPublicPage({ redirectIfLoggedIn = false } = {}) {
    try {
      const session = await getSession();
      renderNavbar(session.authenticated ? session.user : null);

      if (redirectIfLoggedIn && session.authenticated && session.user) {
        window.location.href =
          session.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
        return null;
      }

      // Update hero CTA on index.html if logged in
      const heroCta = document.getElementById('heroPrimaryCta');
      if (heroCta && session.authenticated && session.user) {
        heroCta.href = session.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
        heroCta.textContent =
          session.user.role === 'admin' ? 'Open Admin Dashboard' : 'Go to My Complaints';
      }

      return session;
    } catch (_err) {
      renderNavbar(null);
      return null;
    }
  }

  /**
   * Protects dashboard.html and admin.html by checking session & role on load.
   */
  async function requireSession(expectedRole = null) {
    const session = await getSession();
    if (!session.authenticated || !session.user) {
      window.location.href = '/login.html';
      return null;
    }

    if (expectedRole && session.user.role !== expectedRole) {
      window.location.href =
        session.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
      return null;
    }

    renderNavbar(session.user);
    return session.user;
  }

  function setupLoginForm() {
    const form = document.getElementById('loginForm');
    if (!form) return;

    const alertBox = document.getElementById('authAlert');
    const submitBtn = document.getElementById('loginSubmitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.UI.clearAlert(alertBox);

      const email = document.getElementById('loginEmail').value.trim();
      const password = document.getElementById('loginPassword').value;

      if (!email || !password) {
        window.UI.showAlert(alertBox, 'Please enter both your email and password.');
        return;
      }

      try {
        window.UI.setButtonLoading(submitBtn, true, 'Signing in...');
        const res = await window.ApiClient.request('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        window.UI.showAlert(alertBox, 'Login successful! Redirecting...', 'success');
        const target = res.user.role === 'admin' ? '/admin.html' : '/dashboard.html';
        setTimeout(() => {
          window.location.href = target;
        }, 350);
      } catch (err) {
        window.UI.showAlert(alertBox, err.message || 'Login failed.');
        window.UI.setButtonLoading(submitBtn, false);
      }
    });
  }

  function setupRegisterForm() {
    const form = document.getElementById('registerForm');
    if (!form) return;

    const alertBox = document.getElementById('authAlert');
    const submitBtn = document.getElementById('registerSubmitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.UI.clearAlert(alertBox);

      const full_name = document.getElementById('regName').value.trim();
      const email = document.getElementById('regEmail').value.trim();
      const phone = document.getElementById('regPhone').value.trim();
      const address = document.getElementById('regAddress').value.trim();
      const password = document.getElementById('regPassword').value;
      const confirmPassword = document.getElementById('regConfirmPassword').value;

      if (full_name.length < 2) {
        window.UI.showAlert(alertBox, 'Full name must be at least 2 characters.');
        return;
      }
      if (password.length < 8) {
        window.UI.showAlert(alertBox, 'Password must be at least 8 characters long.');
        return;
      }
      if (password !== confirmPassword) {
        window.UI.showAlert(alertBox, 'Passwords do not match.');
        return;
      }

      try {
        window.UI.setButtonLoading(submitBtn, true, 'Creating account...');
        await window.ApiClient.request('/api/auth/register', {
          method: 'POST',
          body: { full_name, email, phone, address, password },
        });
        window.UI.showAlert(alertBox, 'Account created! Redirecting to your dashboard...', 'success');
        setTimeout(() => {
          window.location.href = '/dashboard.html';
        }, 400);
      } catch (err) {
        window.UI.showAlert(alertBox, err.message || 'Registration failed.');
        window.UI.setButtonLoading(submitBtn, false);
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    const page = document.body.dataset.page;
    if (page === 'login') {
      initPublicPage({ redirectIfLoggedIn: true });
      setupLoginForm();
    } else if (page === 'register') {
      initPublicPage({ redirectIfLoggedIn: true });
      setupRegisterForm();
    } else if (page !== 'resident' && page !== 'admin') {
      initPublicPage({ redirectIfLoggedIn: false });
    }
  });

  return {
    requireSession,
    getSession,
  };
})();

window.Auth = Auth;
