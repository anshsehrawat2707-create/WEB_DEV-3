/**
 * ShopVerse Shopping Cart & Checkout Controller (cart.html)
 */

import { api } from './api.js';
import { guardPage } from './auth.js';
import { renderNavbar, updateCartBadgeUI } from './navbar.js';
import { initSocket } from './socket.js';
import { clearFormErrors, escapeHtml, formatPrice, showFormErrors, showToast } from './utils.js';

let activeCart = null;

document.addEventListener('DOMContentLoaded', async () => {
  // Enforce customer-only access
  const allowed = await guardPage(['customer']);
  if (!allowed) return;

  await renderNavbar('cart');
  initSocket();

  await loadCart();

  // Setup Clear Cart Button
  const clearBtn = document.getElementById('clear-cart-btn');
  clearBtn.addEventListener('click', async () => {
    if (!confirm('Are you sure you want to empty your entire cart?')) return;
    try {
      await api('cart', { method: 'DELETE' });
      showToast('Shopping cart cleared', 'info');
      await loadCart();
    } catch (err) {
      showToast(err.message || 'Failed to clear cart', 'danger');
    }
  });

  // Setup Checkout Form Submission
  const checkoutForm = document.getElementById('checkout-form');
  const checkoutAlert = document.getElementById('checkout-alert');
  const checkoutBtn = document.getElementById('checkout-btn');

  checkoutForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    clearFormErrors(checkoutForm, checkoutAlert);

    // Guard: check if any item in cart has an issue
    const hasIssues = activeCart?.items?.some((i) => i.issue);
    if (hasIssues) {
      checkoutAlert.textContent = 'Please update or remove items with stock/availability issues before checking out.';
      checkoutAlert.style.display = 'block';
      return;
    }

    const street = document.getElementById('addr-street').value.trim();
    const city = document.getElementById('addr-city').value.trim();
    const state = document.getElementById('addr-state').value.trim();
    const postalCode = document.getElementById('addr-postalCode').value.trim();
    const country = document.getElementById('addr-country').value.trim();

    checkoutBtn.disabled = true;
    checkoutBtn.textContent = 'Processing Transaction...';

    try {
      const response = await api('orders', {
        method: 'POST',
        body: JSON.stringify({
          deliveryAddress: { street, city, state, postalCode, country },
        }),
      });

      showToast('Order placed successfully! Transaction committed.', 'success');
      updateCartBadgeUI(0);

      // Redirect to orders history
      setTimeout(() => {
        window.location.href = '/orders.html';
      }, 1000);
    } catch (err) {
      checkoutBtn.disabled = false;
      checkoutBtn.textContent = 'Complete Checkout & Pay';
      showFormErrors(checkoutForm, err.errors || [], checkoutAlert, err.message || 'Checkout failed');
    }
  });
});

async function loadCart() {
  const loadingEl = document.getElementById('cart-loading');
  const emptyEl = document.getElementById('cart-empty');
  const contentEl = document.getElementById('cart-content');
  const clearBtn = document.getElementById('clear-cart-btn');

  loadingEl.style.display = 'block';
  emptyEl.style.display = 'none';
  contentEl.style.display = 'none';
  clearBtn.style.display = 'none';

  try {
    const res = await api('cart');
    loadingEl.style.display = 'none';

    activeCart = res.data;
    const items = activeCart?.items || [];

    updateCartBadgeUI(activeCart?.itemCount || 0);

    if (items.length === 0) {
      emptyEl.style.display = 'block';
      return;
    }

    clearBtn.style.display = 'inline-flex';
    contentEl.style.display = 'grid';

    renderCartItems(items);
    renderOrderSummary(activeCart);
  } catch (err) {
    loadingEl.style.display = 'none';
    showToast(err.message || 'Failed to load shopping cart', 'danger');
  }
}

function renderCartItems(items) {
  const container = document.getElementById('cart-items-list');
  container.innerHTML = '';

  let blockingIssueFound = false;

  for (const item of items) {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.display = 'flex';
    card.style.flexDirection = 'column';
    card.style.gap = '0.75rem';

    // Top row with product details and delete action
    const topRow = document.createElement('div');
    topRow.style.display = 'flex';
    topRow.style.justifyContent = 'space-between';
    topRow.style.alignItems = 'flex-start';
    topRow.style.gap = '1rem';

    const infoDiv = document.createElement('div');
    const title = document.createElement('h4');
    title.style.fontSize = '1.05rem';
    title.style.marginBottom = '0.25rem';
    title.textContent = item.product?.name || 'Product';

    const unitPrice = document.createElement('div');
    unitPrice.style.fontSize = '0.85rem';
    unitPrice.style.color = 'var(--gray-600)';
    unitPrice.textContent = `Unit Price: ${formatPrice(item.unitPrice)}`;

    infoDiv.appendChild(title);
    infoDiv.appendChild(unitPrice);

    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'btn btn-secondary btn-sm';
    deleteBtn.textContent = 'Remove';
    deleteBtn.onclick = () => handleRemoveItem(item.product._id);

    topRow.appendChild(infoDiv);
    topRow.appendChild(deleteBtn);

    // Quantity selector & line total
    const bottomRow = document.createElement('div');
    bottomRow.style.display = 'flex';
    bottomRow.style.justifyContent = 'space-between';
    bottomRow.style.alignItems = 'center';
    bottomRow.style.paddingTop = '0.5rem';
    bottomRow.style.borderTop = '1px solid var(--gray-100)';

    const qtyControls = document.createElement('div');
    qtyControls.style.display = 'flex';
    qtyControls.style.alignItems = 'center';
    qtyControls.style.gap = '0.35rem';

    const minusBtn = document.createElement('button');
    minusBtn.className = 'btn btn-secondary btn-sm';
    minusBtn.style.padding = '0.2rem 0.6rem';
    minusBtn.textContent = '−';
    minusBtn.disabled = item.quantity <= 1;
    minusBtn.onclick = () => handleUpdateQuantity(item.product._id, item.quantity - 1);

    const qtySpan = document.createElement('span');
    qtySpan.style.minWidth = '2rem';
    qtySpan.style.textAlign = 'center';
    qtySpan.style.fontWeight = '700';
    qtySpan.textContent = String(item.quantity);

    const plusBtn = document.createElement('button');
    plusBtn.className = 'btn btn-secondary btn-sm';
    plusBtn.style.padding = '0.2rem 0.6rem';
    plusBtn.textContent = '+';
    plusBtn.disabled = item.quantity >= 99 || item.quantity >= (item.availableStock || 99);
    plusBtn.onclick = () => handleUpdateQuantity(item.product._id, item.quantity + 1);

    qtyControls.appendChild(minusBtn);
    qtyControls.appendChild(qtySpan);
    qtyControls.appendChild(plusBtn);

    const lineTotal = document.createElement('div');
    lineTotal.style.fontSize = '1.1rem';
    lineTotal.style.fontWeight = '800';
    lineTotal.style.color = 'var(--primary)';
    lineTotal.textContent = formatPrice(item.lineTotal);

    bottomRow.appendChild(qtyControls);
    bottomRow.appendChild(lineTotal);

    card.appendChild(topRow);
    card.appendChild(bottomRow);

    // Non-destructive Issue Flagging
    if (item.issue === 'PRODUCT_UNAVAILABLE') {
      blockingIssueFound = true;
      const issueDiv = document.createElement('div');
      issueDiv.className = 'alert alert-danger';
      issueDiv.style.margin = '0';
      issueDiv.innerHTML = '<strong>Product Unavailable:</strong> This product has been deactivated or removed by the seller. Please remove it from your cart.';
      card.appendChild(issueDiv);
    } else if (item.issue === 'INSUFFICIENT_STOCK') {
      blockingIssueFound = true;
      const issueDiv = document.createElement('div');
      issueDiv.className = 'alert alert-warning';
      issueDiv.style.margin = '0';
      issueDiv.innerHTML = `<strong>Insufficient Stock:</strong> Only ${item.availableStock} unit(s) remain in stock. Please reduce your quantity to proceed.`;
      card.appendChild(issueDiv);
    }

    container.appendChild(card);
  }

  // Disable checkout button if blocking issues exist
  const checkoutBtn = document.getElementById('checkout-btn');
  if (checkoutBtn) {
    if (blockingIssueFound) {
      checkoutBtn.disabled = true;
      checkoutBtn.title = 'Resolve availability or stock issues before proceeding';
    } else {
      checkoutBtn.disabled = false;
      checkoutBtn.title = '';
    }
  }
}

function renderOrderSummary(cart) {
  document.getElementById('summary-item-count').textContent = String(cart.itemCount || 0);
  document.getElementById('summary-subtotal').textContent = formatPrice(cart.subtotal || 0);
  document.getElementById('summary-total').textContent = formatPrice(cart.total || 0);
}

async function handleUpdateQuantity(productId, newQuantity) {
  if (newQuantity < 1) return;
  try {
    await api(`cart/items/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity: newQuantity }),
    });
    await loadCart();
  } catch (err) {
    showToast(err.message || 'Failed to update quantity', 'danger');
  }
}

async function handleRemoveItem(productId) {
  try {
    await api(`cart/items/${productId}`, {
      method: 'DELETE',
    });
    showToast('Item removed from cart', 'info');
    await loadCart();
  } catch (err) {
    showToast(err.message || 'Failed to remove item', 'danger');
  }
}
