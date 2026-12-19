document.addEventListener('DOMContentLoaded', async () => {
  const token = localStorage.getItem('authToken');
  const status = document.getElementById('dashboard-status');
  const metrics = document.getElementById('dashboard-metrics');
  if (!token) return;
  try {
    const [profileResponse, conversationsResponse] = await Promise.all([
      fetch('/api/auth/profile', { headers: { Authorization: 'Bearer ' + token } }),
      fetch('/api/conversations', { headers: { Authorization: 'Bearer ' + token } })
    ]);
    if (!profileResponse.ok) throw new Error('Please sign in again to view your dashboard.');
    const profile = await profileResponse.json();
    const user = profile.user || {};
    const conversations = conversationsResponse.ok ? await conversationsResponse.json() : { conversations: [] };
    status.textContent = 'Welcome back, ' + (user.firstName || 'member') + '. Your account is ' + (user.isVerified ? 'verified.' : 'not yet verified.');
    const unread = (conversations.conversations || []).reduce((sum, item) => sum + Number(item.unreadCount || 0), 0);
    metrics.textContent = '';
    [ ['Role', user.role || 'member'], ['Trust score', user.trustScore ?? 'Not rated'], ['Unread messages', unread] ].forEach(([label, value]) => {
      const item = document.createElement('span');
      item.className = 'pill pill-primary';
      item.textContent = label + ': ' + value;
      metrics.appendChild(item);
    });
    if (!['seller', 'both', 'admin'].includes(user.role)) document.getElementById('seller-dashboard-link').hidden = true;
  } catch (error) {
    status.textContent = error.message || 'Unable to load dashboard information.';
  }
});