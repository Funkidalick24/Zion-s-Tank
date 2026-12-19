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
    const notificationTarget = document.getElementById('dashboard-notifications');
    notificationTarget.textContent = '';
    (notifications.notifications || []).forEach(item => {
      const entry = document.createElement('p');
      entry.textContent = (item.sender?.businessName || ((item.sender?.firstName || 'A member') + ' ' + (item.sender?.lastName || ''))) + ': ' + item.preview;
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
      const row = document.createElement('div');
      row.className = 'review-item';
      const name = document.createElement('strong');
      name.textContent = product.name;
      const state = document.createElement('span');
      state.textContent = product.isActive ? (product.isApproved ? 'Approved and live' : 'Pending approval') : 'Inactive';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn-secondary';
      remove.textContent = 'Remove listing';
      remove.disabled = !product.isActive;
      remove.addEventListener('click', async () => {
        if (!window.confirm('Remove this listing from the marketplace?')) return;
        const result = await fetch('/api/my/products/' + product.id, { method: 'DELETE', headers: { Authorization: 'Bearer ' + token } });
        if (result.ok) loadSellerProducts(token);
      });
      row.append(name, document.createTextNode(' — '), state, document.createTextNode(' '), remove);
      target.appendChild(row);
    });
    if (!(result.products || []).length) target.textContent = 'You have not created any listings yet.';
  } catch (error) { target.textContent = error.message; }
}

async function createSellerProduct(event, token) {
  event.preventDefault();
  const form = event.currentTarget;
  const feedback = document.getElementById('seller-product-feedback');
  const data = Object.fromEntries(new FormData(form).entries());
  data.price = Number(data.price);
  data.inventoryCount = Number(data.inventoryCount);
  try {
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
}
