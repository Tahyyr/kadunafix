/**
 * public/js/resident.js
 * ---------------------
 * Resident dashboard logic:
 * - Displays resident status count cards (Total, Pending, In Progress, Resolved, Rejected)
 * - Lists, searches, and filters only the logged-in resident's complaints
 * - Submits new complaints with optional JPG/PNG photo preview (max 1 MB)
 * - Edits or deletes complaints ONLY while status is Pending (with confirmation modal)
 * - Displays complaint details, photo preview, admin remarks, and chronological status timeline
 */

document.addEventListener('DOMContentLoaded', async () => {
  const user = await window.Auth.requireSession('resident');
  if (!user) return;

  const welcomeEl = document.getElementById('residentWelcome');
  if (welcomeEl) {
    welcomeEl.textContent = `Welcome back, ${user.full_name}`;
  }

  const pageAlert = document.getElementById('pageAlert');
  const tbody = document.getElementById('complaintsTableBody');
  const emptyState = document.getElementById('emptyState');

  // Filter controls
  const searchInput = document.getElementById('searchInput');
  const categoryFilter = document.getElementById('categoryFilter');
  const statusFilter = document.getElementById('statusFilter');
  const filterForm = document.getElementById('filterForm');
  const clearFiltersBtn = document.getElementById('clearFiltersBtn');

  // Create / Edit modal elements
  const complaintModalEl = document.getElementById('complaintModal');
  const complaintModal = new bootstrap.Modal(complaintModalEl);
  const complaintModalTitle = document.getElementById('complaintModalTitle');
  const complaintForm = document.getElementById('complaintForm');
  const modalAlert = document.getElementById('modalAlert');
  const editingIdInput = document.getElementById('editingComplaintId');
  const titleInput = document.getElementById('complaintTitle');
  const categoryInput = document.getElementById('complaintCategory');
  const lgaInput = document.getElementById('complaintLga');
  const wardInput = document.getElementById('complaintWard');
  const locationInput = document.getElementById('complaintLocation');
  const descriptionInput = document.getElementById('complaintDescription');
  const photoInput = document.getElementById('complaintPhoto');
  const photoPreviewContainer = document.getElementById('photoPreviewContainer');
  const removePhotoWrapper = document.getElementById('removePhotoWrapper');
  const removePhotoCheckbox = document.getElementById('removePhotoCheckbox');
  const saveComplaintBtn = document.getElementById('saveComplaintBtn');
  const newComplaintBtn = document.getElementById('newComplaintBtn');

  // Detail & Timeline modal elements
  const detailModal = new bootstrap.Modal(document.getElementById('detailModal'));
  const detailTrackingCode = document.getElementById('detailTrackingCode');
  const detailTitle = document.getElementById('detailTitle');
  const detailCategory = document.getElementById('detailCategory');
  const detailStatus = document.getElementById('detailStatus');
  const detailLocation = document.getElementById('detailLocation');
  const detailLgaWard = document.getElementById('detailLgaWard');
  const detailCreated = document.getElementById('detailCreated');
  const detailUpdated = document.getElementById('detailUpdated');
  const detailDescription = document.getElementById('detailDescription');
  const detailRemarks = document.getElementById('detailRemarks');
  const detailPhotoBox = document.getElementById('detailPhotoBox');
  const detailTimeline = document.getElementById('detailTimeline');

  // Delete confirmation modal elements
  const deleteModal = new bootstrap.Modal(document.getElementById('deleteModal'));
  const deleteTargetLabel = document.getElementById('deleteTargetLabel');
  const confirmDeleteBtn = document.getElementById('confirmDeleteBtn');

  // Withdraw confirmation modal elements
  const withdrawModal = new bootstrap.Modal(document.getElementById('withdrawModal'));
  const withdrawTargetLabel = document.getElementById('withdrawTargetLabel');
  const withdrawReasonInput = document.getElementById('withdrawReasonInput');
  const confirmWithdrawBtn = document.getElementById('confirmWithdrawBtn');

  let pendingDeleteId = null;
  let pendingWithdrawId = null;
  let currentObjectUrl = null;

  function revokeObjectUrl() {
    if (currentObjectUrl) {
      URL.revokeObjectURL(currentObjectUrl);
      currentObjectUrl = null;
    }
  }

  function renderPhotoPreview(srcUrl, caption) {
    window.UI.clearElement(photoPreviewContainer);
    if (!srcUrl) {
      photoPreviewContainer.classList.add('d-none');
      return;
    }
    photoPreviewContainer.classList.remove('d-none');
    const img = window.UI.el('img', {
      src: srcUrl,
      alt: caption || 'Photo preview',
      className: 'photo-preview-img mb-2',
    });
    img.addEventListener('error', () => {
      window.UI.clearElement(photoPreviewContainer);
      photoPreviewContainer.appendChild(
        window.UI.el('span', { className: 'text-muted small', text: 'Preview unavailable.' })
      );
    });
    photoPreviewContainer.appendChild(img);
    if (caption) {
      photoPreviewContainer.appendChild(
        window.UI.el('div', { className: 'small text-muted', text: caption })
      );
    }
  }

  function updateStatCards(counts = {}) {
    document.getElementById('statTotal').textContent = counts.total ?? 0;
    document.getElementById('statPending').textContent = counts.pending ?? 0;
    document.getElementById('statInProgress').textContent = counts.in_progress ?? 0;
    document.getElementById('statResolved').textContent = counts.resolved ?? 0;
    document.getElementById('statRejected').textContent = counts.rejected ?? 0;
    document.getElementById('statWithdrawn').textContent = counts.withdrawn ?? 0;
  }

  function renderComplaintsTable(complaints = []) {
    window.UI.clearElement(tbody);

    if (!complaints.length) {
      emptyState.classList.remove('d-none');
      return;
    }
    emptyState.classList.add('d-none');

    complaints.forEach((c) => {
      const isPending = c.status === 'Pending';

      const viewBtn = window.UI.el('button', {
        type: 'button',
        className: 'btn btn-outline-primary btn-sm',
        text: 'Track / View',
      });
      viewBtn.addEventListener('click', () => openDetailModal(c.id));

      const actionGroup = [viewBtn];

      if (isPending) {
        const editBtn = window.UI.el('button', {
          type: 'button',
          className: 'btn btn-outline-secondary btn-sm',
          text: 'Edit',
        });
        editBtn.addEventListener('click', () => openEditModal(c));

        const withdrawBtn = window.UI.el('button', {
          type: 'button',
          className: 'btn btn-outline-warning text-dark btn-sm',
          text: 'Withdraw',
        });
        withdrawBtn.addEventListener('click', () => openWithdrawModal(c));

        const delBtn = window.UI.el('button', {
          type: 'button',
          className: 'btn btn-outline-danger btn-sm',
          text: 'Delete',
        });
        delBtn.addEventListener('click', () => openDeleteModal(c));

        actionGroup.push(editBtn, withdrawBtn, delBtn);
      } else {
        actionGroup.push(
          window.UI.el('span', {
            className: 'badge text-bg-light border text-muted',
            title: 'Complaints can only be edited, withdrawn, or deleted while Pending',
            text: 'Locked',
          })
        );
      }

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
        window.UI.el('td', {}, [window.UI.createCategoryBadge(c.category)]),
        window.UI.el('td', {}, [window.UI.createStatusBadge(c.status)]),
        window.UI.el('td', { className: 'small text-muted', text: c.has_photo ? 'JPG/PNG' : 'None' }),
        window.UI.el('td', { className: 'small text-muted', text: window.UI.formatDate(c.updated_at) }),
        window.UI.el('td', { className: 'text-end' }, [
          window.UI.el('div', { className: 'd-flex flex-wrap justify-content-end gap-1' }, actionGroup),
        ]),
      ]);

      tbody.appendChild(row);
    });
  }

  async function loadComplaints() {
    const params = new URLSearchParams();
    if (searchInput.value.trim()) params.set('search', searchInput.value.trim());
    if (categoryFilter.value) params.set('category', categoryFilter.value);
    if (statusFilter.value) params.set('status', statusFilter.value);

    const qs = params.toString();
    const url = qs ? `/api/complaints?${qs}` : '/api/complaints';

    try {
      const data = await window.ApiClient.request(url, { method: 'GET' });
      updateStatCards(data.counts);
      renderComplaintsTable(data.complaints);
    } catch (err) {
      window.UI.showAlert(pageAlert, err.message || 'Could not load your complaints.');
    }
  }

  async function openCreateModal() {
    window.UI.clearAlert(modalAlert);
    revokeObjectUrl();
    complaintForm.reset();
    editingIdInput.value = '';
    complaintModalTitle.textContent = 'Report New Complaint';
    saveComplaintBtn.textContent = 'Submit Complaint';
    removePhotoWrapper.classList.add('d-none');
    removePhotoCheckbox.checked = false;
    renderPhotoPreview(null);
    await window.UI.initLgaWardSelects(lgaInput, wardInput, '', '');
    complaintModal.show();
  }

  async function openEditModal(complaint) {
    window.UI.clearAlert(modalAlert);
    revokeObjectUrl();
    complaintForm.reset();
    editingIdInput.value = String(complaint.id);
    complaintModalTitle.textContent = `Edit Complaint (${complaint.tracking_code})`;
    saveComplaintBtn.textContent = 'Save Changes';

    titleInput.value = complaint.title;
    categoryInput.value = complaint.category;
    locationInput.value = complaint.location;
    descriptionInput.value = complaint.description;
    removePhotoCheckbox.checked = false;
    await window.UI.initLgaWardSelects(lgaInput, wardInput, complaint.lga, complaint.ward);

    if (complaint.has_photo) {
      removePhotoWrapper.classList.remove('d-none');
      renderPhotoPreview(
        `/api/complaints/${complaint.id}/photo?t=${Date.now()}`,
        'Current attached photo (choose a new file to replace it)'
      );
    } else {
      removePhotoWrapper.classList.add('d-none');
      renderPhotoPreview(null);
    }

    complaintModal.show();
  }

  async function openDetailModal(complaintId) {
    try {
      const data = await window.ApiClient.request(`/api/complaints/${complaintId}`, {
        method: 'GET',
      });
      const c = data.complaint;

      detailTrackingCode.textContent = c.tracking_code;
      detailTitle.textContent = c.title;

      window.UI.clearElement(detailCategory);
      detailCategory.appendChild(window.UI.createCategoryBadge(c.category));

      window.UI.clearElement(detailStatus);
      detailStatus.appendChild(window.UI.createStatusBadge(c.status));

      detailLocation.textContent = c.location;
      detailLgaWard.textContent = `${c.lga || 'Not specified'} / ${c.ward || 'Not specified'}`;
      detailCreated.textContent = window.UI.formatDate(c.created_at);
      detailUpdated.textContent = window.UI.formatDate(c.updated_at);
      detailDescription.textContent = c.description;
      detailRemarks.textContent = c.admin_remarks || 'No review remarks yet.';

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

      window.UI.renderTimeline(detailTimeline, data.history || []);
      detailModal.show();
    } catch (err) {
      window.UI.showAlert(pageAlert, err.message || 'Could not load complaint details.');
    }
  }

  function openDeleteModal(complaint) {
    pendingDeleteId = complaint.id;
    deleteTargetLabel.textContent = `${complaint.tracking_code} — ${complaint.title}`;
    deleteModal.show();
  }

  function openWithdrawModal(complaint) {
    pendingWithdrawId = complaint.id;
    withdrawTargetLabel.textContent = `${complaint.tracking_code} — ${complaint.title}`;
    withdrawReasonInput.value = '';
    withdrawModal.show();
  }

  // Photo input validation + instant preview
  photoInput.addEventListener('change', () => {
    window.UI.clearAlert(modalAlert);
    revokeObjectUrl();

    const file = photoInput.files[0];
    if (!file) {
      renderPhotoPreview(null);
      return;
    }

    const validationError = window.UI.validateImageFile(file);
    if (validationError) {
      photoInput.value = '';
      renderPhotoPreview(null);
      window.UI.showAlert(modalAlert, validationError);
      return;
    }

    removePhotoCheckbox.checked = false;
    currentObjectUrl = URL.createObjectURL(file);
    const kb = Math.round(file.size / 1024);
    renderPhotoPreview(currentObjectUrl, `${file.name} (${kb} KB)`);
  });

  removePhotoCheckbox.addEventListener('change', () => {
    if (removePhotoCheckbox.checked) {
      photoInput.value = '';
      revokeObjectUrl();
      renderPhotoPreview(null);
    }
  });

  complaintForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    window.UI.clearAlert(modalAlert);

    const editingId = editingIdInput.value;
    const title = titleInput.value.trim();
    const category = categoryInput.value;
    const lga = lgaInput.value;
    const ward = wardInput.value;
    const location = locationInput.value.trim();
    const description = descriptionInput.value.trim();

    if (title.length < 5) {
      window.UI.showAlert(modalAlert, 'Title must be at least 5 characters.');
      return;
    }
    if (!category) {
      window.UI.showAlert(modalAlert, 'Please choose a category.');
      return;
    }
    if (!lga || !ward) {
      window.UI.showAlert(modalAlert, 'Please select both LGA and Ward.');
      return;
    }
    if (location.length < 3) {
      window.UI.showAlert(modalAlert, 'Street / landmark must be at least 3 characters.');
      return;
    }
    if (description.length < 10) {
      window.UI.showAlert(modalAlert, 'Description must be at least 10 characters.');
      return;
    }

    const fd = new FormData();
    fd.append('title', title);
    fd.append('category', category);
    fd.append('lga', lga);
    fd.append('ward', ward);
    fd.append('location', location);
    fd.append('description', description);

    if (photoInput.files[0]) {
      const errMsg = window.UI.validateImageFile(photoInput.files[0]);
      if (errMsg) {
        window.UI.showAlert(modalAlert, errMsg);
        return;
      }
      fd.append('photo', photoInput.files[0]);
    } else if (editingId && removePhotoCheckbox.checked) {
      fd.append('remove_photo', 'true');
    }

    try {
      window.UI.setButtonLoading(saveComplaintBtn, true, editingId ? 'Saving...' : 'Submitting...');
      if (editingId) {
        await window.ApiClient.request(`/api/complaints/${editingId}`, {
          method: 'PUT',
          body: fd,
        });
        window.UI.showAlert(pageAlert, 'Complaint updated successfully.', 'success');
      } else {
        const res = await window.ApiClient.request('/api/complaints', {
          method: 'POST',
          body: fd,
        });
        window.UI.showAlert(
          pageAlert,
          `Complaint submitted! Tracking code: ${res.complaint.tracking_code}`,
          'success'
        );
      }
      complaintModal.hide();
      revokeObjectUrl();
      await loadComplaints();
    } catch (err) {
      window.UI.showAlert(modalAlert, err.message || 'Could not save complaint.');
    } finally {
      window.UI.setButtonLoading(saveComplaintBtn, false);
    }
  });

  confirmDeleteBtn.addEventListener('click', async () => {
    if (!pendingDeleteId) return;
    try {
      window.UI.setButtonLoading(confirmDeleteBtn, true, 'Deleting...');
      await window.ApiClient.request(`/api/complaints/${pendingDeleteId}`, {
        method: 'DELETE',
      });
      deleteModal.hide();
      pendingDeleteId = null;
      window.UI.showAlert(pageAlert, 'Complaint deleted successfully.', 'success');
      await loadComplaints();
    } catch (err) {
      deleteModal.hide();
      window.UI.showAlert(pageAlert, err.message || 'Could not delete complaint.');
    } finally {
      window.UI.setButtonLoading(confirmDeleteBtn, false);
    }
  });

  confirmWithdrawBtn.addEventListener('click', async () => {
    if (!pendingWithdrawId) return;
    try {
      window.UI.setButtonLoading(confirmWithdrawBtn, true, 'Withdrawing...');
      await window.ApiClient.request(`/api/complaints/${pendingWithdrawId}/withdraw`, {
        method: 'PATCH',
        body: { remark: withdrawReasonInput.value.trim() },
      });
      withdrawModal.hide();
      pendingWithdrawId = null;
      window.UI.showAlert(
        pageAlert,
        'Complaint marked as Withdrawn and preserved in your history.',
        'success'
      );
      await loadComplaints();
    } catch (err) {
      withdrawModal.hide();
      window.UI.showAlert(pageAlert, err.message || 'Could not withdraw complaint.');
    } finally {
      window.UI.setButtonLoading(confirmWithdrawBtn, false);
    }
  });

  newComplaintBtn.addEventListener('click', openCreateModal);

  filterForm.addEventListener('submit', (e) => {
    e.preventDefault();
    loadComplaints();
  });
  categoryFilter.addEventListener('change', loadComplaints);
  statusFilter.addEventListener('change', loadComplaints);
  clearFiltersBtn.addEventListener('click', () => {
    searchInput.value = '';
    categoryFilter.value = '';
    statusFilter.value = '';
    loadComplaints();
  });

  complaintModalEl.addEventListener('hidden.bs.modal', revokeObjectUrl);

  await loadComplaints();
});
