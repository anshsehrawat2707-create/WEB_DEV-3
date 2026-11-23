/**
 * ShopVerse Customer Orders Controller (orders.html)
 */

import { api } from './api.js';
import { guardPage } from './auth.js';
import { renderNavbar } from './navbar.js';
import { initSocket } from './socket.js';
import { escapeHtml, formatDate, formatPrice, showToast } from './utils.js';

document.addEventListener('DOMContentLoaded', async () => {
  const allowed = await guardPage(['customer']);
  if (!allowed) return;

  await renderNavbar('orders');
  initSocket();

  await loadOrders();

  // Listen for real-time status changes pushed via WebSocket
  window.addEventListener('shopverse:order:status', async () => {
    await loadOrders();
  });
});

async function loadOrders() {
  const loadingEl = document.getElementById('orders-loading');
  const emptyEl = document.getElementById('orders-empty');
  const listEl = document.getElementById('orders-list');

  loadingEl.style.display = 'block';
  emptyEl.style.display = 'none';
  listEl.innerHTML = '';

  try {
    const res = await api('orders');
    loadingEl.style.display = 'none';

    const orders = res.data?.orders || [];

    if (orders.length === 0) {
      emptyEl.style.display = 'block';
      return;
    }

    renderOrders(orders);
  } catch (err) {
    loadingEl.style.display = 'none';
    showToast(err.message || 'Failed to load order history', 'danger');
  }
}

function renderOrders(orders) {
  const listEl = document.getElementById('orders-list');
  listEl.innerHTML = '';

  for (const order of orders) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.gap = '1.25rem';

    // Order Header
    const header = document.createElement('div');
    header.style.display = 'flex';
    header.style.justifyContent = 'space-between';
    header.style.alignItems = 'center';
    header.style.flexWrap = 'wrap';
    header.style.gap = '0.75rem';
    header.style.borderBottom = '1px solid var(--gray-100)';
    header.style.paddingBottom = '0.75rem';

    const idDateDiv = document.createElement('div');
    const idEl = document.createElement('h3');
    idEl.style.fontSize = '1.1rem';
    idEl.style.marginBottom = '0.2rem';
    idEl.textContent = `Order #${String(order._id).slice(-8).toUpperCase()}`;

    const dateEl = document.createElement('span');
    dateEl.style.fontSize = '0.82rem';
    dateEl.style.color = 'var(--gray-600)';
    dateEl.textContent = `Placed on ${formatDate(order.createdAt)}`;

    idDateDiv.appendChild(idEl);
    idDateDiv.appendChild(dateEl);

    const statusBadge = document.createElement('span');
    statusBadge.className = `badge badge-${order.status}`;
    statusBadge.textContent = order.status;

    header.appendChild(idDateDiv);
    header.appendChild(statusBadge);

    // Items Table
    const tableContainer = document.createElement('div');
    tableContainer.className = 'table-responsive';

    const table = document.createElement('table');
    table.className = 'table';
    table.innerHTML = `
      <thead>
        <tr>
          <th>Item</th>
          <th>Unit Price Snapshot</th>
          <th style="text-align: center;">Qty</th>
          <th style="text-align: right;">Line Total</th>
        </tr>
      </thead>
      <tbody>
        ${(order.items || [])
          .map(
            (item) => `
          <tr>
            <td>
              <strong style="color: var(--dark);">${escapeHtml(item.name)}</strong>
            </td>
            <td>${formatPrice(item.priceSnapshot)}</td>
            <td style="text-align: center;">${item.quantity}</td>
            <td style="text-align: right; font-weight: 700; color: var(--primary);">
              ${formatPrice((item.priceSnapshot || 0) * (item.quantity || 1))}
            </td>
          </tr>
        `
          )
          .join('')}
      </tbody>
    `;
    tableContainer.appendChild(table);

    // Order Footer / Meta info & Actions
    const footer = document.createElement('div');
    footer.style.display = 'flex';
    footer.style.justifyContent = 'space-between';
    footer.style.alignItems = 'center';
    footer.style.flexWrap = 'wrap';
    footer.style.gap = '1rem';
    footer.style.paddingTop = '0.5rem';

    // Left info (Address + Payment)
    const metaInfo = document.createElement('div');
    metaInfo.style.fontSize = '0.85rem';
    metaInfo.style.color = 'var(--gray-600)';

    const addr = order.deliveryAddress;
    const addrParts = addr
      ? [addr.street, addr.city, [addr.state, addr.postalCode].filter(Boolean).join(' '), addr.country].filter(Boolean)
      : [];
    const addrStr = addrParts.length > 0 ? addrParts.join(', ') : 'Address on file';

    metaInfo.innerHTML = `
      <div><strong>Ship to:</strong> ${escapeHtml(addrStr)}</div>
      <div><strong>Payment:</strong> ${escapeHtml(order.payment?.method || 'SIMULATED')} (${escapeHtml(order.payment?.status || 'completed')})</div>
    `;

    // Right info (Total + Cancel Button)
    const actionSide = document.createElement('div');
    actionSide.style.display = 'flex';
    actionSide.style.alignItems = 'center';
    actionSide.style.gap = '1.25rem';

    const totalEl = document.createElement('div');
    totalEl.style.fontSize = '1.25rem';
    totalEl.style.fontWeight = '800';
    totalEl.style.color = 'var(--primary)';
    totalEl.textContent = `Total: ${formatPrice(order.total)}`;

    actionSide.appendChild(totalEl);

    // Cancel button available only if order status is pending or confirmed
    if (order.status === 'pending' || order.status === 'confirmed') {
      const cancelBtn = document.createElement('button');
      cancelBtn.className = 'btn btn-danger btn-sm';
      cancelBtn.textContent = 'Cancel Order';
      cancelBtn.onclick = () => handleCancelOrder(order._id);
      actionSide.appendChild(cancelBtn);
    }

    footer.appendChild(metaInfo);
    footer.appendChild(actionSide);

    card.appendChild(header);
    card.appendChild(tableContainer);
    card.appendChild(footer);

    listEl.appendChild(card);
  }
}

async function handleCancelOrder(orderId) {
  if (
    !confirm(
      'Are you sure you want to cancel this order? Stock will be atomically restored.'
    )
  ) {
    return;
  }

  try {
    await api(`orders/${orderId}/cancel`, {
      method: 'POST',
    });
    showToast('Order cancelled successfully. Stock restored.', 'info');
    await loadOrders();
  } catch (err) {
    showToast(err.message || 'Failed to cancel order', 'danger');
  }
}
