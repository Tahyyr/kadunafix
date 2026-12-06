/**
 * public/js/public.js
 * -------------------
 * Powers public pages: Track a Complaint, Public Reports, Contact,
 * Categories, and Resolved Issues. Privacy-safe (no personal details).
 */

document.addEventListener('DOMContentLoaded', async () => {
  const page = document.body.dataset.page;

  // 0. Home Page live counters + last 5 recent reports (index.html)
  if (page === 'home') {
    try {
      const data = await window.ApiClient.request('/api/public/reports', { method: 'GET' });
      const live = data.liveStats || {};
      const wk = document.getElementById('homeReportsWeek');
      const mo = document.getElementById('homeResolvedMonth');
      const up = document.getElementById('homeTotalUpdates');
      if (wk) wk.textContent = String(live.reports_this_week ?? 0);
      if (mo) mo.textContent = String(live.resolved_this_month ?? 0);
      if (up) up.textContent = String(live.total_status_updates ?? 0);

      const recentBody = document.getElementById('homeRecentBody');
      if (recentBody) {
        window.UI.clearElement(recentBody);
        const rows = (data.reports || []).slice(0, 5);
        if (!rows.length) {
          recentBody.appendChild(
            window.UI.el('tr', {}, [
              window.UI.el('td', { colSpan: 5, className: 'text-center text-muted py-4', text: 'No reports submitted yet.' }),
            ])
          );
        } else {
          rows.forEach((r) => {
            recentBody.appendChild(
              window.UI.el('tr', {}, [
                window.UI.el('td', {}, [
                  window.UI.el('a', {
                    href: `/track.html?code=${encodeURIComponent(r.tracking_code)}`,
                    className: 'tracking-code text-decoration-none',
                    text: r.tracking_code,
                  }),
                ]),
                window.UI.el('td', {}, [window.UI.createCategoryBadge(r.category)]),
                window.UI.el('td', { className: 'small', text: `${r.lga} / ${r.ward}` }),
                window.UI.el('td', {}, [window.UI.createStatusBadge(r.status)]),
                window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(r.created_at) }),
              ])
            );
          });
        }
      }
    } catch (_err) {
      // Keep default 0s if API unavailable
    }
  }

  // 1. Track a Complaint (track.html)
  if (page === 'track') {
    const form = document.getElementById('trackForm');
    const codeInput = document.getElementById('trackCodeInput');
    const alertBox = document.getElementById('trackAlert');
    const resultCard = document.getElementById('trackResultCard');
    const submitBtn = document.getElementById('trackSubmitBtn');

    async function runTrack(code) {
      window.UI.clearAlert(alertBox);
      resultCard.classList.add('d-none');
      try {
        window.UI.setButtonLoading(submitBtn, true, 'Checking...');
        const data = await window.ApiClient.request(
          `/api/public/track/${encodeURIComponent(code)}`,
          { method: 'GET' }
        );
        const c = data.complaint;
        document.getElementById('resTrackCode').textContent = c.tracking_code;
        document.getElementById('resTrackCategory').textContent = c.category;
        document.getElementById('resTrackLgaWard').textContent = `${c.lga} / ${c.ward}`;
        document.getElementById('resTrackCreated').textContent = window.UI.formatDate(c.created_at);
        document.getElementById('resTrackUpdated').textContent = window.UI.formatDate(c.updated_at);

        const statusWrap = document.getElementById('resTrackStatus');
        window.UI.clearElement(statusWrap);
        statusWrap.appendChild(window.UI.createStatusBadge(c.status));

        // Render privacy-safe timeline (status & timestamps only)
        const timelineBox = document.getElementById('resTrackTimeline');
        window.UI.clearElement(timelineBox);
        const ul = window.UI.el('ul', { className: 'timeline' });
        (data.history || []).forEach((h) => {
          ul.appendChild(
            window.UI.el('li', { className: 'timeline-item' }, [
              window.UI.el('span', { className: 'timeline-dot' }),
              window.UI.el('div', { className: 'd-flex flex-wrap align-items-center gap-2' }, [
                window.UI.createStatusBadge(h.new_status),
                window.UI.el('span', {
                  className: 'small text-muted',
                  text: h.old_status ? `from ${h.old_status}` : 'Initial submission',
                }),
                window.UI.el('span', {
                  className: 'small text-muted ms-auto',
                  text: window.UI.formatDate(h.changed_at),
                }),
              ]),
            ])
          );
        });
        timelineBox.appendChild(ul);
        resultCard.classList.remove('d-none');
      } catch (err) {
        window.UI.showAlert(alertBox, err.message || 'Could not find tracking code.');
      } finally {
        window.UI.setButtonLoading(submitBtn, false);
      }
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = codeInput.value.trim();
      if (!code) {
        window.UI.showAlert(alertBox, 'Please enter a tracking code.');
        return;
      }
      runTrack(code);
    });

    const urlCode = new URLSearchParams(window.location.search).get('code');
    if (urlCode) {
      codeInput.value = urlCode;
      runTrack(urlCode);
    }
  }

  // 2. Public Reports (reports.html)
  if (page === 'reports') {
    const filterForm = document.getElementById('publicFilterForm');
    const catSelect = document.getElementById('pubCategoryFilter');
    const statusSelect = document.getElementById('pubStatusFilter');
    const lgaSelect = document.getElementById('pubLgaFilter');
    const resetBtn = document.getElementById('pubResetBtn');
    const tbody = document.getElementById('pubReportsBody');
    const emptyEl = document.getElementById('pubEmptyState');
    const alertBox = document.getElementById('pubAlert');

    try {
      const kData = await window.UI.loadKadunaLocations();
      (kData.lgas || []).forEach((l) => {
        lgaSelect.appendChild(window.UI.el('option', { value: l.name, text: l.name }));
      });
    } catch (_err) {
      // Ignore if LGA list fails
    }

    async function loadReports() {
      const params = new URLSearchParams();
      if (catSelect.value) params.set('category', catSelect.value);
      if (statusSelect.value) params.set('status', statusSelect.value);
      if (lgaSelect.value) params.set('lga', lgaSelect.value);
      const qs = params.toString();

      try {
        const data = await window.ApiClient.request(
          qs ? `/api/public/reports?${qs}` : '/api/public/reports',
          { method: 'GET' }
        );
        window.UI.clearElement(tbody);
        const rows = data.reports || [];
        if (!rows.length) {
          emptyEl.classList.remove('d-none');
          return;
        }
        emptyEl.classList.add('d-none');

        rows.forEach((r) => {
          const trackLink = window.UI.el('a', {
            href: `/track.html?code=${encodeURIComponent(r.tracking_code)}`,
            className: 'tracking-code text-decoration-none',
            text: r.tracking_code,
          });
          tbody.appendChild(
            window.UI.el('tr', {}, [
              window.UI.el('td', {}, [trackLink]),
              window.UI.el('td', {}, [window.UI.createCategoryBadge(r.category)]),
              window.UI.el('td', { className: 'small', text: `${r.lga} / ${r.ward}` }),
              window.UI.el('td', {}, [window.UI.createStatusBadge(r.status)]),
              window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(r.created_at) }),
              window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(r.updated_at) }),
            ])
          );
        });
      } catch (err) {
        window.UI.showAlert(alertBox, err.message || 'Could not load public reports.');
      }
    }

    filterForm.addEventListener('submit', (e) => {
      e.preventDefault();
      loadReports();
    });
    catSelect.addEventListener('change', loadReports);
    statusSelect.addEventListener('change', loadReports);
    lgaSelect.addEventListener('change', loadReports);
    resetBtn.addEventListener('click', () => {
      catSelect.value = '';
      statusSelect.value = '';
      lgaSelect.value = '';
      loadReports();
    });

    await loadReports();
  }

  // 3. Contact Form (contact.html)
  if (page === 'contact') {
    const form = document.getElementById('contactForm');
    const alertBox = document.getElementById('contactAlert');
    const submitBtn = document.getElementById('contactSubmitBtn');

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      window.UI.clearAlert(alertBox);

      const name = document.getElementById('contactName').value.trim();
      const email = document.getElementById('contactEmail').value.trim();
      const subject = document.getElementById('contactSubject').value.trim();
      const message = document.getElementById('contactMessage').value.trim();

      try {
        window.UI.setButtonLoading(submitBtn, true, 'Sending...');
        const res = await window.ApiClient.request('/api/public/contact', {
          method: 'POST',
          body: { name, email, subject, message },
        });
        form.reset();
        window.UI.showAlert(alertBox, res.message || 'Message sent.', 'success');
      } catch (err) {
        window.UI.showAlert(alertBox, err.message || 'Could not send message.');
      } finally {
        window.UI.setButtonLoading(submitBtn, false);
      }
    });
  }

  // 4. Categories Page (categories.html)
  if (page === 'categories') {
    const grid = document.getElementById('categoriesGrid');
    const alertBox = document.getElementById('catAlert');
    try {
      const data = await window.ApiClient.request('/api/public/reports', { method: 'GET' });
      const byCategory = data.byCategory || {};
      window.UI.clearElement(grid);

      const descriptions = {
        Road: 'Potholes, damaged road surfaces, broken culverts, and worn junctions.',
        Water: 'Burst water pipes, leaking mains, and community water supply disruptions.',
        Streetlight: 'Dark streetlamp poles, fallen lighting cables, and faulty timers.',
        'Drainage and Flooding': 'Blocked drains, stormwater overflow, and flood-prone streets.',
        Waste: 'Uncollected refuse heaps and overflowing public waste points.',
        Electricity: 'Damaged power poles, exposed cables, and local transformer faults.',
        Other: 'Shared neighbourhood hazards not covered by the categories above.',
      };

      Object.entries(descriptions).forEach(([cat, desc]) => {
        grid.appendChild(
          window.UI.el('div', { className: 'col-md-6 col-lg-4' }, [
            window.UI.el('div', { className: 'card surface-card h-100 p-3' }, [
              window.UI.el('div', { className: 'card-body d-flex flex-column' }, [
                window.UI.el('div', { className: 'd-flex justify-content-between align-items-center mb-2' }, [
                  window.UI.el('h2', { className: 'h5 fw-bold mb-0', text: cat }),
                  window.UI.el('span', { className: 'badge text-bg-light border text-dark', text: `${byCategory[cat] ?? 0} reports` }),
                ]),
                window.UI.el('p', { className: 'text-muted small mb-3', text: desc }),
                window.UI.el('a', {
                  href: `/reports.html`,
                  className: 'btn btn-outline-primary btn-sm mt-auto align-self-start',
                  text: 'View in Public Reports',
                }),
              ]),
            ]),
          ])
        );
      });
    } catch (err) {
      window.UI.showAlert(alertBox, err.message || 'Could not load category counts.');
    }
  }

  // 5. Resolved Issues Page (resolved.html)
  if (page === 'resolved') {
    const tbody = document.getElementById('resolvedBody');
    const emptyEl = document.getElementById('resolvedEmpty');
    const totalEl = document.getElementById('resolvedTotalCount');
    const alertBox = document.getElementById('resolvedAlert');
    try {
      const data = await window.ApiClient.request('/api/public/reports?status=Resolved', { method: 'GET' });
      totalEl.textContent = String(data.counts ? data.counts.resolved : 0);
      window.UI.clearElement(tbody);
      const rows = data.reports || [];
      if (!rows.length) {
        emptyEl.classList.remove('d-none');
        return;
      }
      emptyEl.classList.add('d-none');
      rows.forEach((r) => {
        tbody.appendChild(
          window.UI.el('tr', {}, [
            window.UI.el('td', {}, [
              window.UI.el('a', {
                href: `/track.html?code=${encodeURIComponent(r.tracking_code)}`,
                className: 'tracking-code text-decoration-none',
                text: r.tracking_code,
              }),
            ]),
            window.UI.el('td', {}, [window.UI.createCategoryBadge(r.category)]),
            window.UI.el('td', { className: 'small', text: `${r.lga} / ${r.ward}` }),
            window.UI.el('td', {}, [window.UI.createStatusBadge(r.status)]),
            window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(r.updated_at) }),
          ])
        );
      });
    } catch (err) {
      window.UI.showAlert(alertBox, err.message || 'Could not load resolved issues.');
    }
  }
});
