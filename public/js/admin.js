/**
 * public/js/admin.js
 * ------------------
 * Administrator dashboard logic:
 * - Loads summary counts by status and category
 * - Lists, searches, and filters complaints from all residents
 * - Views complaint details, photo preview, and chronological status history
 * - Updates complaint status & official remarks (appending to status history)
 * - Edits complaint details or deletes complaints (with confirmation modal)
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.Auth.requireSession('admin');
  if (!user) return;

  const adminWelcome = document.getElementById('adminWelcome');
  if (adminWelcome) {
    adminWelcome.textContent = `Signed in as Administrator: ${user.full_name}`;
  }

  const pageAlert = document.getElementById('pageAlert');
  const tbody = document.getElementById('adminComplaintsBody');
  const emptyState = document.getElementById('adminEmptyState');
  const categoryBadgesEl = document.getElementById('categoryStats');
  const contactsBody = document.getElementById('adminContactsBody');
  const contactsEmpty = document.getElementById('adminContactsEmpty');
  const contactUnreadBadge = document.getElementById('adminContactUnreadBadge');

  // Filter controls
  const searchInput = document.getElementById('adminSearchInput');
  const categoryFilter = document.getElementById('adminCategoryFilter');
  const statusFilter = document.getElementById('adminStatusFilter');
  const filterForm = document.getElementById('adminFilterForm');
  const clearFiltersBtn = document.getElementById('adminClearFiltersBtn');

  // Detail + Status Update Modal
  const detailModal = new bootstrap.Modal(document.getElementById('adminDetailModal'));
  const detailAlert = document.getElementById('adminDetailAlert');
  const detailTracking = document.getElementById('adminDetailTracking');
  const detailTitle = document.getElementById('adminDetailTitle');
  const detailResident = document.getElementById('adminDetailResident');
  const detailCategory = document.getElementById('adminDetailCategory');
  const detailStatus = document.getElementById('adminDetailStatus');
  const detailLocation = document.getElementById('adminDetailLocation');
  const detailDates = document.getElementById('adminDetailDates');
  const detailDescription = document.getElementById('adminDetailDescription');
  const detailPhotoBox = document.getElementById('adminDetailPhotoBox');
  const detailTimeline = document.getElementById('adminDetailTimeline');
  const statusForm = document.getElementById('adminStatusForm');
  const statusSection = document.getElementById('adminStatusSection');
  const withdrawnNotice = document.getElementById('adminWithdrawnNotice');
  const statusSelect = document.getElementById('adminStatusSelect');
  const remarkInput = document.getElementById('adminRemarkInput');
  const saveStatusBtn = document.getElementById('saveStatusBtn');

  // Admin Edit Modal
  const editModalEl = document.getElementById('adminEditModal');
  const editModal = new bootstrap.Modal(editModalEl);
  const editAlert = document.getElementById('adminEditAlert');
  const editForm = document.getElementById('adminEditForm');
  const editIdInput = document.getElementById('adminEditId');
  const editTitleInput = document.getElementById('adminEditTitle');
  const editCategoryInput = document.getElementById('adminEditCategory');
  const editLgaInput = document.getElementById('adminEditLga');
  const editWardInput = document.getElementById('adminEditWard');
  const editLocationInput = document.getElementById('adminEditLocation');
  const editDescInput = document.getElementById('adminEditDescription');
  const editPhotoInput = document.getElementById('adminEditPhoto');
  const editPhotoPreview = document.getElementById('adminEditPhotoPreview');
  const editRemovePhotoCheck = document.getElementById('adminEditRemovePhoto');
  const editSaveBtn = document.getElementById('adminEditSaveBtn');

  // Delete Confirmation Modal
  const deleteModal = new bootstrap.Modal(document.getElementById('adminDeleteModal'));
  const deleteTargetLabel = document.getElementById('adminDeleteTargetLabel');
  const confirmDeleteBtn = document.getElementById('adminConfirmDeleteBtn');

  let activeComplaintId = null;
  let pendingDeleteId = null;
  let currentObjectUrl = null;

  function revokeObjectUrl() {
    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = null;
    }
  }

  function renderEditPhotoPreview(srcUrl, caption) {
    window.UI.clearElement(editPhotoPreview);
    if (!srcUrl) {
      editPhotoPreview.classList.add('d-none');
      return;
    }
    editPhotoPreview.classList.remove('d-none');
    const img = window.UI.el('img', {
      src: srcUrl,
      alt: caption || 'Photo preview',
      className: 'photo-preview-img mb-2',
    });
    editPhotoPreview.appendChild(img);
    if (caption) {
      editPhotoPreview.appendChild(
        window.UI.el('div', { className: 'small text-muted', text: caption })
      );
    }
  }

  function renderStats(stats) {
    const counts = stats.counts || {};
    document.getElementById('adminStatTotal').textContent = counts.total ?? 0;
    document.getElementById('adminStatPending').textContent = counts.pending ?? 0;
    document.getElementById('adminStatInProgress').textContent = counts.in_progress ?? 0;
    document.getElementById('adminStatResolved').textContent = counts.resolved ?? 0;
    document.getElementById('adminStatRejected').textContent = counts.rejected ?? 0;
    document.getElementById('adminStatWithdrawn').textContent = counts.withdrawn ?? 0;

    window.UI.clearElement(categoryBadgesEl);
    const byCategory = stats.byCategory || {};
    ['Road', 'Water', 'Streetlight', 'Drainage and Flooding', 'Waste', 'Electricity', 'Other'].forEach((cat) => {
      categoryBadgesEl.appendChild(
        window.UI.el('span', {
          className: 'badge text-bg-light border text-dark px-3 py-2',
          text: `${cat}: ${byCategory[cat] ?? 0}`,
        })
      );
    });
  }

  function renderComplaintsTable(complaints = []) {
    window.UI.clearElement(tbody);

    if (!complaints.length) {
      emptyState.classList.remove('d-none');
      return;
    }
    emptyState.classList.add('d-none');

    complaints.forEach((c) => {
      const manageBtn = window.UI.el('button', {
        type: 'button',
        className: 'btn btn-primary btn-sm',
        text: 'Manage / Status',
      });
      manageBtn.addEventListener('click', () => openDetailModal(c.id));

      const editBtn = window.UI.el('button', {
        type: 'button',
        className: 'btn btn-outline-secondary btn-sm',
        text: 'Edit',
      });
      editBtn.addEventListener('click', () => openEditModal(c));

      const deleteBtn = window.UI.el('button', {
        type: 'button',
        className: 'btn btn-outline-danger btn-sm',
        text: 'Delete',
      });
      deleteBtn.addEventListener('click', () => openDeleteModal(c));

      const row = window.UI.el('tr', {}, [
        window.UI.el('td', {}, [
          window.UI.el('span', { className: 'tracking-code', text: c.tracking_code }),
        ]),
        window.UI.el('td', {}, [
          window.UI.el('div', { className: 'fw-semibold', text: c.title }),
          window.UI.el('div', {
            className: 'small text-muted',
            text: `${c.lga || 'Not specified'} • ${c.ward || 'Not specified'} — ${c.location}`,
          }),
        ]),
        window.UI.el('td', {}, [
          window.UI.el('div', { className: 'small fw-semibold', text: c.resident_name }),
          window.UI.el('div', { className: 'small text-muted', text: c.resident_email }),
        ]),
        window.UI.el('td', {}, [window.UI.createCategoryBadge(c.category)]),
        window.UI.el('td', {}, [window.UI.createStatusBadge(c.status)]),
        window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(c.updated_at) }),
        window.UI.el('td', { className: 'text-end' }, [
          window.UI.el('div', { className: 'd-flex flex-wrap justify-content-end gap-1' }, [
            manageBtn,
            editBtn,
            deleteBtn,
          ]),
        ]),
      ]);

      tbody.appendChild(row);
    });
  }

  async function loadDashboard() {
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (categoryFilter.value) params.set('category', categoryFilter.value);
    if (statusFilter.value) params.set('status', statusFilter.value);

    const qs = params.toString();
    const listUrl = qs ? `/api/admin/complaints?${qs}` : '/api/admin/complaints';

    try {
      const [stats, listData, contactData] = await Promise.all([
        window.ApiClient.request('/api/admin/stats', { method: 'GET' }),
        window.ApiClient.request(listUrl, { method: 'GET' }),
        window.ApiClient.request('/api/admin/contacts', { method: 'GET' }),
      ]);
      renderStats(stats);
      renderComplaintsTable(listData.complaints);
      renderContactsTable(contactData.messages || []);
    } catch (err) {
      window.UI.showAlert(pageAlert, err.message || 'Could not load admin dashboard.');
    }
  }

  function renderContactsTable(messages = []) {
    if (!contactsBody) return;
    window.UI.clearElement(contactsBody);

    const unreadCount = messages.filter((m) => !m.is_read).length;
    if (contactUnreadBadge) {
      contactUnreadBadge.textContent = String(unreadCount);
    }

    if (!messages.length) {
      contactsEmpty.classList.remove('d-none');
      return;
    }
    contactsEmpty.classList.add('d-none');

    messages.forEach((m) => {
      const actionCell = window.UI.el('td', { className: 'text-end' });
      if (!m.is_read) {
        const markBtn = window.UI.el('button', {
          type: 'button',
          className: 'btn btn-outline-primary btn-sm',
          text: 'Mark Read',
        });
        markBtn.addEventListener('click', async () => {
          try {
            await window.ApiClient.request(`/api/admin/contacts/${m.id}/read`, { method: 'PATCH' });
            await loadDashboard();
          } catch (err) {
            window.UI.showAlert(pageAlert, err.message || 'Could not mark message as read.');
          }
        });
        actionCell.appendChild(markBtn);
      } else {
        actionCell.appendChild(
          window.UI.el('span', { className: 'small text-muted', text: 'Read' })
        );
      }

      const row = window.UI.el('tr', {}, [
        window.UI.el('td', {}, [
          window.UI.el('div', { className: 'fw-semibold small', text: m.name }),
          window.UI.el('div', { className: 'small text-muted', text: m.email }),
        ]),
        window.UI.el('td', {}, [
          window.UI.el('div', { className: 'fw-semibold small', text: m.subject }),
          window.UI.el('div', { className: 'small text-muted', text: m.message }),
        ]),
        window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(m.created_at) }),
        window.UI.el('td', {}, [
          window.UI.el('span', {
            className: m.is_read ? 'badge text-bg-light border text-muted' : 'badge text-bg-warning',
            text: m.is_read ? 'Read' : 'New',
          }),
        ]),
        actionCell,
      ]);
      contactsBody.appendChild(row);
    });
  }

  function populateDetailView(c, history) {
    activeComplaintId = c.id;
    detailTracking.textContent = c.tracking_code;
    detailTitle.textContent = c.title;
    detailResident.textContent = `${c.resident_name} (${c.resident_email}${
      c.resident_phone ? ` • ${c.resident_phone}` : ''
    })`;

    window.UI.clearElement(detailCategory);
    detailCategory.appendChild(window.UI.createCategoryBadge(c.category));

    window.UI.clearElement(detailStatus);
    detailStatus.appendChild(window.UI.createStatusBadge(c.status));

    detailLocation.textContent = `${c.lga || 'Not specified'} • ${c.ward || 'Not specified'} — ${c.location}`;
    detailDates.textContent = `Submitted ${window.UI.formatDate(c.created_at)} • Updated ${window.UI.formatDate(c.updated_at)}`;
    detailDescription.textContent = c.description;

    if (c.status === 'Withdrawn') {
      statusSection.classList.add('d-none');
      withdrawnNotice.classList.remove('d-none');
    } else {
      statusSection.classList.remove('d-none');
      withdrawnNotice.classList.add('d-none');
      statusSelect.value = c.status;
      remarkInput.value = '';
    }

    window.UI.clearElement(detailPhotoBox);
    if (c.has_photo) {
      const img = window.UI.el('img', {
        src: `/api/complaints/${c.id}/photo?t=${Date.now()}`,
        alt: 'Complaint evidence photo',
        className: 'photo-preview-img',
      });
      img.addEventListener('error', () => {
        window.UI.clearElement(detailPhotoBox);
        detailPhotoBox.appendChild(
          window.UI.el('p', { className: 'text-muted small mb-0', text: 'Photo could not be loaded.' })
        );
      });
      detailPhotoBox.appendChild(img);
    } else {
      detailPhotoBox.appendChild(
        window.UI.el('p', { className: 'text-muted small mb-0', text: 'No photo attached.' })
      );
    }

    window.UI.renderTimeline(detailTimeline, history || []);
  }

  async function openDetailModal(complaintId) {
    window.UI.clearAlert(detailAlert);
    try {
      const data = await window.ApiClient.request(`/api/admin/complaints/${complaintId}`, {
        method: 'GET',
      });
      populateDetailView(data.complaint, data.history);
      detailModal.show();
    } catch (err) {
      window.UI.showAlert(pageAlert, err.message || 'Could not load complaint details.');
    }
  }

  async function openEditModal(c) {
    window.UI.clearAlert(editAlert);
    revokeObjectUrl();
    editForm.reset();
    editIdInput.value = String(c.id);
    editTitleInput.value = c.title;
    editCategoryInput.value = c.category;
    editLocationInput.value = c.location;
    editDescInput.value = c.description;
    editRemovePhotoCheck.checked = false;
    await window.UI.initLgaWardSelects(editLgaInput, editWardInput, c.lga, c.ward);

    if (c.has_photo) {
      renderEditPhotoPreview(
        `/api/complaints/${c.id}/photo?t=${Date.now()}`,
        'Current attached photo'
      );
    } else {
      renderEditPhotoPreview(null);
    }
    editModal.show();
  }

  function openDeleteModal(c) {
    pendingDeleteId = c.id;
    deleteTargetLabel.textContent = `${c.tracking_code} — ${c.title}`;
    deleteModal.show();
  }

  statusForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!activeComplaintId) return;
    window.UI.clearAlert(detailAlert);

    const status = statusSelect.value;
    const remark = remarkInput.value.trim();

    try {
      window.UI.setButtonLoading(saveStatusBtn, true, 'Updating...');
      const res = await window.ApiClient.request(
        `/api/admin/complaints/${activeComplaintId}/status`,
        {
          method: 'PATCH',
          body: { status, remark },
        }
      );
      populateDetailView(res.complaint, res.history);
      window.UI.showAlert(detailAlert, 'Status and remarks updated.', 'success');
      await loadDashboard();
    } catch (err) {
      window.UI.showAlert(detailAlert, err.message || 'Could not update status.');
    } finally {
      window.UI.setButtonLoading(saveStatusBtn, false);
    }
  });

  editPhotoInput.addEventListener('change', () => {
    window.UI.clearAlert(editAlert);
    revokeObjectUrl();
    const file = editPhotoInput.files[0];
    if (!file) {
      renderEditPhotoPreview(null);
      return;
    }
    const errMsg = window.UI.validateImageFile(file);
    if (errMsg) {
      editPhotoInput.value = '';
      renderEditPhotoPreview(null);
      window.UI.showAlert(editAlert, errMsg);
      return;
    }
    editRemovePhotoCheck.checked = false;
    currentObjectUrl = URL.createObjectURL(file);
    renderEditPhotoPreview(currentObjectUrl, `${file.name} (${Math.round(file.size / 1024)} KB)`);
  });

  editRemovePhotoCheck.addEventListener('change', () => {
    if (editRemovePhotoCheck.checked) {
      editPhotoInput.value = '';
      revokeObjectUrl();
      renderEditPhotoPreview(null);
    }
  });

  editForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.UI.clearAlert(editAlert);

    const id = editIdInput.value;
    const fd = new FormData();
    fd.append('title', editTitleInput.value.trim());
    fd.append('category', editCategoryInput.value);
    fd.append('lga', editLgaInput.value);
    fd.append('ward', editWardInput.value);
    fd.append('location', editLocationInput.value.trim());
    fd.append('description', editDescInput.value.trim());

    if (editPhotoInput.files[0]) {
      const errMsg = window.UI.validateImageFile(editPhotoInput.files[0]);
      if (errMsg) {
        window.UI.showAlert(editAlert, errMsg);
        return;
      }
      fd.append('photo', editPhotoInput.files[0]);
    } else if (editRemovePhotoCheck.checked) {
      fd.append('remove_photo', 'true');
    }

    try {
      window.UI.setButtonLoading(editSaveBtn, true, 'Saving...');
      await window.ApiClient.request(`/api/admin/complaints/${id}`, {
        method: 'PUT',
        body: fd,
      });
      editModal.hide();
      revokeObjectUrl();
      window.UI.showAlert(pageAlert, 'Complaint updated by admin.', 'success');
      await loadDashboard();
    } catch (err) {
      window.UI.showAlert(editAlert, err.message || 'Could not update complaint.');
    } finally {
      window.UI.setButtonLoading(editSaveBtn, false);
    }
  });

  confirmDeleteBtn.addEventListener('click', async () => {
    if (!pendingDeleteId) return;
    try {
      window.UI.setButtonLoading(confirmDeleteBtn, true, 'Deleting...');
      await window.ApiClient.request(`/api/admin/complaints/${pendingDeleteId}`, {
        method: 'DELETE',
      });
      deleteModal.hide();
      pendingDeleteId = null;
      window.UI.showAlert(pageAlert, 'Complaint deleted.', 'success');
      await loadDashboard();
    } catch (err) {
      deleteModal.hide();
      window.UI.showAlert(pageAlert, err.message || 'Could not delete complaint.');
    } finally {
      window.UI.setButtonLoading(confirmDeleteBtn, false);
    }
  });

  filterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    loadDashboard();
  });
  categoryFilter.addEventListener('change', loadDashboard);
  statusFilter.addEventListener('change', loadDashboard);
  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    categoryFilter.value = '';
    statusFilter.value = '';
    loadDashboard();
  });

  editModalEl.addEventListener('hidden.bs.modal', revokeObjectUrl);

  await loadDashboard();
});
