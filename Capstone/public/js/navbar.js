/**
 * ShopVerse Shared Navigation Bar Component
 */

import { getUser, getAccessToken, initAuth, logout } from './auth.js';
import { api } from './api.js';
import { getNotifications, getUnreadCount, clearUnreadCount } from './socket.js';
import { escapeHtml, formatDate } from './utils.js';

export async function renderNavbar(activePage = '') {
  const header = document.getElementById('app-header');
  if (!header) return;

  // Ensure user session is verified and restored on every page
  const auth = await initAuth();
  const user = getUser();
  const loggedIn = Boolean(auth?.accessToken && user);

  const nav = document.createElement('nav');
  nav.className = 'navbar';

  const container = document.createElement('div');
  container.className = 'container';

  // Brand logo
  const brand = document.createElement('a');
  brand.href = '/index.html';
  brand.className = 'nav-brand';
  brand.textContent = 'ShopVerse';

  // Navigation Links
  const menu = document.createElement('ul');
  menu.className = 'nav-menu';

  // 1. Products (Public link)
  const productsLi = document.createElement('li');
  const productsA = document.createElement('a');
  productsA.href = '/index.html';
  productsA.className = `nav-link ${activePage === 'products' ? 'active' : ''}`;
  productsA.textContent = 'Catalog';
  productsLi.appendChild(productsA);
  menu.appendChild(productsLi);

  // 2. Role-specific links
  if (loggedIn) {
    if (user.role === 'customer') {
      // Cart
      const cartLi = document.createElement('li');
      const cartA = document.createElement('a');
      cartA.href = '/cart.html';
      cartA.className = `nav-link ${activePage === 'cart' ? 'active' : ''}`;
      cartA.id = 'nav-cart-link';
      cartA.textContent = 'Cart';
      cartLi.appendChild(cartA);
      menu.appendChild(cartLi);

      // Orders
      const ordersLi = document.createElement('li');
      const ordersA = document.createElement('a');
      ordersA.href = '/orders.html';
      ordersA.className = `nav-link ${activePage === 'orders' ? 'active' : ''}`;
      ordersA.textContent = 'My Orders';
      ordersLi.appendChild(ordersA);
      menu.appendChild(ordersLi);

      // Load initial cart count in background
      loadCartBadge();
    } else if (user.role === 'seller') {
      const sellerLi = document.createElement('li');
      const sellerA = document.createElement('a');
      sellerA.href = '/seller.html';
      sellerA.className = `nav-link ${activePage === 'seller' ? 'active' : ''}`;
      sellerA.textContent = 'Seller Portal';
      sellerLi.appendChild(sellerA);
      menu.appendChild(sellerLi);
    } else if (user.role === 'admin') {
      const adminLi = document.createElement('li');
      const adminA = document.createElement('a');
      adminA.href = '/admin.html';
      adminA.className = `nav-link ${activePage === 'admin' ? 'active' : ''}`;
      adminA.textContent = 'Admin Console';
      adminLi.appendChild(adminA);
      menu.appendChild(adminLi);
    }
  }

  // Right-hand side (Auth / Notifications / Logout)
  const navRight = document.createElement('div');
  navRight.className = 'nav-right';

  if (loggedIn) {
    // Notification Bell
    const bellBtn = document.createElement('button');
    bellBtn.className = 'notification-bell-btn';
    bellBtn.title = 'View Live Notifications';
    bellBtn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
      </svg>
      <span class="notification-badge" id="nav-notification-badge" style="display: none;">0</span>
    `;
    bellBtn.onclick = () => openNotificationsModal();
    navRight.appendChild(bellBtn);

    // User details pill
    const userPill = document.createElement('div');
    userPill.className = 'user-pill';
    
    const userNameSpan = document.createElement('span');
    userNameSpan.textContent = user.name;
    
    const roleTag = document.createElement('span');
    roleTag.className = `user-role-tag ${user.role}`;
    roleTag.textContent = user.role;

    userPill.appendChild(userNameSpan);
    userPill.appendChild(roleTag);
    navRight.appendChild(userPill);

    // Logout button
    const logoutBtn = document.createElement('button');
    logoutBtn.className = 'btn btn-secondary btn-sm';
    logoutBtn.textContent = 'Logout';
    logoutBtn.onclick = () => logout();
    navRight.appendChild(logoutBtn);
  } else {
    // Guest links
    const loginBtn = document.createElement('a');
    loginBtn.href = '/login.html';
    loginBtn.className = 'btn btn-secondary btn-sm';
    loginBtn.textContent = 'Sign In';

    const registerBtn = document.createElement('a');
    registerBtn.href = '/register.html';
    registerBtn.className = 'btn btn-primary btn-sm';
    registerBtn.textContent = 'Register';

    navRight.appendChild(loginBtn);
    navRight.appendChild(registerBtn);
  }

  container.appendChild(brand);
  container.appendChild(menu);
  container.appendChild(navRight);
  header.innerHTML = '';
  header.appendChild(container);

  // Setup badge listener
  window.addEventListener('shopverse:notification-count', (e) => {
    updateNotificationBadgeUI(e.detail.count);
  });

  // Check initial count
  updateNotificationBadgeUI(getUnreadCount());
}

function updateNotificationBadgeUI(count) {
  const badge = document.getElementById('nav-notification-badge');
  if (!badge) return;
  if (count > 0) {
    badge.textContent = count > 99 ? '99+' : String(count);
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

async function loadCartBadge() {
  try {
    const res = await api('cart', { skipAuthRedirect: true });
    if (res && res.data) {
      updateCartBadgeUI(res.data.itemCount || 0);
    }
  } catch {
    // Ignore cart badge load failure if unauthenticated or error
  }
}

export function updateCartBadgeUI(count) {
  const cartLink = document.getElementById('nav-cart-link');
  if (!cartLink) return;
  const existing = cartLink.querySelector('.cart-count-badge');
  if (existing) existing.remove();

  if (count > 0) {
    const badge = document.createElement('span');
    badge.className = 'cart-count-badge';
    badge.textContent = String(count);
    cartLink.appendChild(badge);
  }
}

/**
 * Open modal dialog showing recent real-time notifications
 */
function openNotificationsModal() {
  clearUnreadCount();

  let modal = document.getElementById('notifications-modal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'notifications-modal';
    modal.className = 'modal-overlay';
    document.body.appendChild(modal);
  }

  const list = getNotifications();

  modal.innerHTML = `
    <div class="modal-content">
      <div class="modal-header">
        <h3>Live Notifications</h3>
        <button class="modal-close-btn" id="close-notifications-btn">&times;</button>
      </div>
      <div id="notifications-list" style="max-height: 380px; overflow-y: auto;">
        ${
          list.length === 0
            ? '<p style="text-align: center; color: var(--gray-600); padding: 2rem 0;">No notifications received in this session yet.</p>'
            : list
                .map((n) => `
              <div style="padding: 0.75rem; border-bottom: 1px solid var(--gray-100); display: flex; flex-direction: column; gap: 0.25rem;">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                  <strong style="font-size: 0.9rem;">${escapeHtml(n.title)}</strong>
                  <span style="font-size: 0.75rem; color: var(--gray-400);">${formatDate(n.date)}</span>
                </div>
                <div style="font-size: 0.85rem; color: var(--gray-700);">
                  ${
                    n.type === 'order:new'
                      ? `Order #${escapeHtml(String(n.data.orderId).slice(-6))} received ($${Number(n.data.total || 0).toFixed(2)})`
                      : n.type === 'order:status'
                      ? `Order #${escapeHtml(String(n.data.orderId).slice(-6))} moved to <strong>${escapeHtml(n.data.status)}</strong>`
                      : `Product "${escapeHtml(n.data.productName)}" stock low (${n.data.currentStock} remaining)`
                  }
                </div>
              </div>
            `)
                .join('')
        }
      </div>
      <div style="text-align: right; margin-top: 1rem;">
        <button class="btn btn-secondary btn-sm" id="dismiss-notifications-btn">Close</button>
      </div>
    </div>
  `;

  modal.classList.add('open');

  const closeBtn = document.getElementById('close-notifications-btn');
  const dismissBtn = document.getElementById('dismiss-notifications-btn');
  const closeModal = () => modal.classList.remove('open');
  closeBtn.onclick = closeModal;
  dismissBtn.onclick = closeModal;
  modal.onclick = (e) => {
    if (e.target === modal) closeModal();
  };
}
