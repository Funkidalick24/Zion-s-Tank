document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('authToken');
  const status = document.getElementById('dashboard-status');
  const metrics = document.getElementById('dashboard-metrics');
  if (!token) return;
  try {
    const [profileResponse, conversationsResponse, notificationsResponse] = await Promise.all([
      fetch('/api/auth/profile', { headers: { Authorization: 'Bearer ' + token } }),
      fetch('/api/conversations', { headers: { Authorization: 'Bearer ' + token } }),
      fetch('/api/notifications', { headers: { Authorization: 'Bearer ' + token } })
    ]);
    if (!profileResponse.ok) throw new Error('Please sign in again to view your dashboard.');
    const profile = await profileResponse.json();
    const user = profile.user || {};
    const conversations = conversationsResponse.ok ? await conversationsResponse.json() : { conversations: [] };
    const notifications = notificationsResponse.ok ? await notificationsResponse.json() : { notifications: [] };
    renderDashboardNotifications(notifications, token);
    const notificationHeader = document.createElement('p');
    notificationHeader.textContent = 'Unread notifications: ' + Number(notifications.unreadCount || 0);
    notificationTarget.appendChild(notificationHeader);
    const markAll = document.createElement('button');
    markAll.type = 'button';
    markAll.className = 'btn-secondary';
    markAll.textContent = 'Mark all as read';
    markAll.addEventListener('click', async () => {
      const response = await fetch('/api/notifications/read-all', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } });
      if (response.ok) await loadDashboardNotifications(token);
    });
    notificationTarget.appendChild(markAll);
    (notifications.notifications || []).forEach(item => {
      const entry = document.createElement('article');
      entry.className = 'review-item';
      const title = document.createElement('strong');
      title.textContent = item.title || 'Notification';
      const body = document.createElement('p');
      body.textContent = item.body || '';
      const date = document.createElement('small');
      date.textContent = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
      const read = document.createElement('button');
      read.type = 'button';
      read.className = 'btn-secondary';
      read.textContent = 'Mark read';
      read.addEventListener('click', async () => {
        const response = await fetch('/api/notifications/' + item.id + '/read', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } });
        if (response.ok) await loadDashboardNotifications(token);
      });
      entry.append(title, body, date);
      if (!item.isRead) entry.appendChild(read);
      notificationTarget.appendChild(entry);
    });
    if (!(notifications.notifications || []).length) notificationTarget.textContent = 'You are all caught up.';
    status.textContent = 'Welcome back, ' + (user.firstName || 'member') + '. Your account is ' + (user.isVerified ? 'verified.' : 'not yet verified.');
    const unread = (conversations.conversations || []).reduce((sum, item) => sum + Number(item.unreadCount || 0), 0);
    metrics.textContent = '';
    [ ['Role', user.role || 'member'], ['Trust score', user.trustScore ?? 'Not rated'], ['Unread messages', unread] ].forEach(([label, value]) => {
      const item = document.createElement('span');
      item.className = 'pill pill-primary';
      item.textContent = label + ': ' + value;
      metrics.appendChild(item);
    });
    if (!['seller', 'both', 'admin'].includes(user.role)) {
      document.getElementById('seller-dashboard-link').hidden = true;
      document.getElementById('seller-tools').hidden = true;
    } else {
      await loadSellerProducts(token);
      document.getElementById('seller-product-form').addEventListener('submit', event => createSellerProduct(event, token));
    }
  } catch (error) {
    status.textContent = error.message || 'Unable to load dashboard information.';
  }
});

async function loadSellerProducts(token) {
  const target = document.getElementById('seller-products-list');
  try {
    const response = await fetch('/api/my/products', { headers: { Authorization: 'Bearer ' + token } });
    if (!response.ok) throw new Error('Unable to load your listings.');
    const result = await response.json();
    target.textContent = '';
    (result.products || []).forEach(product => {
      const card = document.createElement('article');
      card.className = 'review-item';
      const heading = document.createElement('h4');
      heading.textContent = product.name;
      const state = document.createElement('p');
      state.textContent = product.isActive ? (product.isApproved ? 'Approved and live' : 'Awaiting approval') : 'Inactive';
      const note = document.createElement('p');
      note.textContent = product.moderationNote ? 'Admin feedback: ' + product.moderationNote : '';
      const form = document.createElement('form');
      form.className = 'filter-grid';
      const fields = [
        ['name', 'Product name', 'text', product.name],
        ['price', 'Price (USD)', 'number', product.price],
        ['inventoryCount', 'Inventory', 'number', product.inventoryCount],
        ['description', 'Description', 'text', product.description || '']
      ];
      fields.forEach(([name, labelText, type, value]) => {
        const wrapper = document.createElement('label');
        wrapper.textContent = labelText;
        const input = name === 'description' ? document.createElement('textarea') : document.createElement('input');
        input.name = name;
        input.type = type;
        input.value = value;
        input.className = 'filter-control';
        if (name === 'name') input.maxLength = 160;
        if (name === 'description') input.maxLength = 5000;
        if (name === 'price') { input.min = '0.01'; input.step = '0.01'; }
        if (name === 'inventoryCount') { input.min = '0'; input.step = '1'; }
        wrapper.appendChild(input);
        form.appendChild(wrapper);
      });
      const save = document.createElement('button');
      save.type = 'submit';
      save.className = 'cta-button';
      save.textContent = 'Save changes';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-secondary';
      remove.textContent = product.isActive ? 'Deactivate listing' : 'Inactive';
      remove.disabled = !product.isActive;
      form.append(save, remove);
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const data = Object.fromEntries(new FormData(form).entries());
        data.price = Number(data.price);
        data.inventoryCount = Number(data.inventoryCount);
        save.disabled = true;
        try {
          const updated = await fetch('/api/my/products/' + product.id, {
            method: 'PUT', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
            body: JSON.stringify(data)
          });
          const payload = await updated.json();
          if (!updated.ok) throw new Error(payload.message || 'Unable to update listing.');
          document.getElementById('seller-product-feedback').textContent = payload.message;
          await loadSellerProducts(token);
        } catch (error) {
          document.getElementById('seller-product-feedback').textContent = error.message;
        } finally { save.disabled = false; }
      });
      remove.addEventListener('click', async () => {
        if (!window.confirm('Deactivate this listing?')) return;
        const removed = await fetch('/api/my/products/' + product.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
        if (removed.ok) await loadSellerProducts(token);
      });
      card.append(heading, state, note, form);
      target.appendChild(card);
    });
    if (!(result.products || []).length) target.textContent = 'You have not created any listings yet.';
  } catch (error) { target.textContent = error.message; }
}

function readFileAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Unable to read selected image.'));
    reader.readAsDataURL(file);
  });
}

async function uploadSellerImage(file, token) {
  const image = await readFileAsDataUrl(file);
  const response = await fetch('/api/my/products/images', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ image })
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.message || 'Image upload failed.');
  return result.url;
}

async function createSellerProduct(event, token) {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById('seller-product-feedback');
  const submit = form.querySelector('button[type="submit"]');
  const data = Object.fromEntries(new FormData(form).entries());
  const files = Array.from(document.getElementById('seller-product-images').files || []);
  if (files.length > 5) { feedback.textContent = 'Choose no more than five images.'; return; }
  data.price = Number(data.price);
  data.inventoryCount = Number(data.inventoryCount);
  delete data.images;
  submit.disabled = true;
  try {
    data.imageUrls = [];
    for (const file of files) data.imageUrls.push(await uploadSellerImage(file, token));
    const response = await fetch('/api/my/products', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || 'Unable to create listing.');
    feedback.textContent = result.message;
    form.reset();
    await loadSellerProducts(token);
  } catch (error) { feedback.textContent = error.message; }
  finally { submit.disabled = false; }
}

async function loadDashboardNotifications(token) {
  const response = await fetch('/api/notifications?limit=20', { headers: { Authorization: 'Bearer ' + token } });
  const result = response.ok ? await response.json() : { notifications: [], unreadCount: 0 };
  renderDashboardNotifications(result, token);
}
function renderDashboardNotifications(notifications, token) {
  const notificationTarget = document.getElementById('dashboard-notifications');
  if (!notificationTarget) return;
  notificationTarget.textContent = '';
  const notificationHeader = document.createElement('p');
  notificationHeader.textContent = 'Unread notifications: ' + Number(notifications.unreadCount || 0);
  notificationTarget.appendChild(notificationHeader);
  const markAll = document.createElement('button');
  markAll.type = 'button';
  markAll.className = 'btn-secondary';
  markAll.textContent = 'Mark all as read';
  markAll.disabled = !notifications.unreadCount;
  markAll.addEventListener('click', async () => {
    const response = await fetch('/api/notifications/read-all', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } });
    if (response.ok) await loadDashboardNotifications(token);
  });
  notificationTarget.appendChild(markAll);
  (notifications.notifications || []).forEach(item => {
    const entry = document.createElement('article');
    entry.className = 'review-item';
    const title = document.createElement('strong');
    title.textContent = item.title || 'Notification';
    const body = document.createElement('p');
    body.textContent = item.body || '';
    const date = document.createElement('small');
    date.textContent = item.createdAt ? new Date(item.createdAt).toLocaleString() : '';
    entry.append(title, body, date);
    if (!item.isRead) {
      const read = document.createElement('button');
      read.type = 'button';
      read.className = 'btn-secondary';
      read.textContent = 'Mark read';
      read.addEventListener('click', async () => {
        const response = await fetch('/api/notifications/' + item.id + '/read', { method: 'PATCH', headers: { Authorization: 'Bearer ' + token } });
        if (response.ok) await loadDashboardNotifications(token);
      });
      entry.appendChild(read);
    }
    notificationTarget.appendChild(entry);
  });
  if (!(notifications.notifications || []).length) notificationTarget.append('No notifications yet.');
}
