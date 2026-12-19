/**
 * Shalom Kerala Stores - Main Application Orchestrator
 * Gorakhpur, Uttar Pradesh | UPI: 7379325499@ybl
 */

document.addEventListener('DOMContentLoaded', () => {
  // App State
  const state = {
    currentCategory: 'all', // 'all', 'kerala-food', 'church-articles', 'stationery'
    currentSubCategory: 'all',
    searchQuery: '',
    sortBy: 'featured',
    onlyInStock: false,
    page: 1,
    pageSize: 36,
    currentView: 'catalog', // 'catalog', 'billing', 'upi', 'invoice'
    selectedDelivery: shalomCart.selectedDelivery || 'upto5km'
  };

  // DOM Elements Cache
  const elements = {
    productsGrid: document.getElementById('productsGrid'),
    categoryTabs: document.getElementById('categoryTabs'),
    subCategoryPills: document.getElementById('subCategoryPills'),
    searchInput: document.getElementById('searchInput'),
    sortSelect: document.getElementById('sortSelect'),
    stockFilterToggle: document.getElementById('stockFilterToggle'),
    productCount: document.getElementById('productCount'),
    loadMoreContainer: document.getElementById('loadMoreContainer'),
    
    // Header & Navigation
    cartTriggerBtn: document.getElementById('cartTriggerBtn'),
    cartBadgeCount: document.getElementById('cartBadgeCount'),
    cartNavTotal: document.getElementById('cartNavTotal'),
    navOrdersBtn: document.getElementById('navOrdersBtn'),
    brandLogoBtn: document.getElementById('brandLogoBtn'),
    mainCategoryMenuBar: document.getElementById('mainCategoryMenuBar'),
    mainCategoryItemsTrack: document.getElementById('mainCategoryItemsTrack'),
    allCatsMenuTrigger: document.getElementById('allCatsMenuTrigger'),
    allCatsBtn: document.getElementById('allCatsBtn'),
    allCatsDropdown: document.getElementById('allCatsDropdown'),
    
    // Cart Drawer

    cartDrawer: document.getElementById('cartDrawer'),
    cartDrawerBackdrop: document.getElementById('cartDrawerBackdrop'),
    closeCartDrawerBtn: document.getElementById('closeCartDrawerBtn'),
    cartDrawerItems: document.getElementById('cartDrawerItems'),
    cartDrawerSubtotal: document.getElementById('cartDrawerSubtotal'),
    cartDrawerGrandTotal: document.getElementById('cartDrawerGrandTotal'),
    cartDrawerDiscount: document.getElementById('cartDrawerDiscount'),
    cartDrawerDiscountRow: document.getElementById('cartDrawerDiscountRow'),
    cartDrawerGst: document.getElementById('cartDrawerGst'),
    cartDrawerDelivery: document.getElementById('cartDrawerDelivery'),
    deliverySelectDrawer: document.getElementById('deliverySelectDrawer'),
    couponInput: document.getElementById('couponInput'),
    applyCouponBtn: document.getElementById('applyCouponBtn'),
    couponFeedback: document.getElementById('couponFeedback'),
    activeCouponTag: document.getElementById('activeCouponTag'),
    proceedToCheckoutBtn: document.getElementById('proceedToCheckoutBtn'),
    
    // Views
    catalogView: document.getElementById('catalogView'),
    billingView: document.getElementById('billingView'),
    upiPaymentView: document.getElementById('upiPaymentView'),
    invoiceView: document.getElementById('invoiceView'),

    // Billing Form
    billingForm: document.getElementById('billingForm'),
    areaSelect: document.getElementById('areaSelect'),
    deliveryOptionsContainer: document.getElementById('deliveryOptionsContainer'),
    addressGroup: document.getElementById('addressGroup'),
    billingSubtotal: document.getElementById('billingSubtotal'),
    billingDiscount: document.getElementById('billingDiscount'),
    billingDiscountRow: document.getElementById('billingDiscountRow'),
    billingDelivery: document.getElementById('billingDelivery'),
    billingGst: document.getElementById('billingGst'),
    billingGrandTotal: document.getElementById('billingGrandTotal'),
    backToCatalogBtn: document.getElementById('backToCatalogBtn'),
    payUpiBtn: document.getElementById('payUpiBtn'),
    
    // UPI Elements
    upiQrContainer: document.getElementById('upiQrContainer'),
    upiAmountDisplay: document.getElementById('upiAmountDisplay'),
    upiTimerDisplay: document.getElementById('upiTimerDisplay'),
    upiOrderIdDisplay: document.getElementById('upiOrderIdDisplay'),
    upiVpaText: document.getElementById('upiVpaText'),
    copyUpiVpaBtn: document.getElementById('copyUpiVpaBtn'),
    simulatePaymentBtn: document.getElementById('simulatePaymentBtn'),
    manualVerifyBtn: document.getElementById('manualVerifyBtn'),
    utrInput: document.getElementById('utrInput'),
    backToBillingBtn: document.getElementById('backToBillingBtn'),

    // Invoice View
    invoiceContainer: document.getElementById('invoiceContainer'),
    printInvoiceBtn: document.getElementById('printInvoiceBtn'),
    downloadInvoiceBtn: document.getElementById('downloadInvoiceBtn'),
    backToShopBtn: document.getElementById('backToShopBtn'),

    // Quick View Modal
    quickViewModal: document.getElementById('quickViewModal'),
    quickViewBackdrop: document.getElementById('quickViewBackdrop'),
    closeQuickViewBtn: document.getElementById('closeQuickViewBtn'),
    quickViewBody: document.getElementById('quickViewBody'),

    // Orders Modal
    ordersModal: document.getElementById('ordersModal'),
    ordersModalBackdrop: document.getElementById('ordersModalBackdrop'),
    closeOrdersModalBtn: document.getElementById('closeOrdersModalBtn'),
    ordersListContainer: document.getElementById('ordersListContainer'),

    // Customer Login Modal
    custLoginModal: document.getElementById('custLoginModal'),
    custLoginBackdrop: document.getElementById('custLoginBackdrop'),
    closeCustLoginBtn: document.getElementById('closeCustLoginBtn'),
    custLoginForm: document.getElementById('custLoginForm'),
    custPhoneInput: document.getElementById('custPhoneInput'),
    custNameInput: document.getElementById('custNameInput'),
    custLoginSubmitBtn: document.getElementById('custLoginSubmitBtn'),
    btnMobileScan: document.getElementById('btnMobileScan'),
    floatingScanFab: document.getElementById('floatingScanFab'),
    drawerScanAddBtn: document.getElementById('drawerScanAddBtn'),

    // Mobile Camera Scanner
    mobileScannerModal: document.getElementById('mobileScannerModal'),
    mobileScannerBackdrop: document.getElementById('mobileScannerBackdrop'),
    closeMobileScannerBtn: document.getElementById('closeMobileScannerBtn'),
    flipCameraBtn: document.getElementById('flipCameraBtn'),
    scannedProductCardContainer: document.getElementById('scannedProductCardContainer'),
    scannerManualForm: document.getElementById('scannerManualForm'),
    scannerManualInput: document.getElementById('scannerManualInput'),

    // Toast Container
    toastContainer: document.getElementById('toastContainer')
  };

  /**
   * Initialize Application
   */
  function init() {
    try { loadStockOverrides(); } catch (e) { console.warn('Stock overrides error', e); }
    syncStockFromCloud();
    try { populateGorakhpurAreas(); } catch (e) { console.warn('Gorakhpur areas error', e); }
    try { renderMainMenu(); } catch (e) { console.warn('Main menu error', e); }
    try { renderShopByCategoryStrip(); } catch (e) { console.warn('Shop by category error', e); }
    try { renderCategories(); } catch (e) { console.warn('Categories error', e); }
    try { updateUnifiedCatalogCounts(); } catch (e) { console.warn('Counts error', e); }
    try { renderProducts(); } catch (e) { console.warn('Products error', e); }
    try { renderCustomerAuthUI(); } catch (e) { console.warn('Customer auth UI error', e); }
    try { initCustomerGoogleAuth(); } catch (e) { console.warn('Customer Google Auth error', e); }
    // Do NOT show sign-in gate on page load; sign-in/sign-up is triggered on Checkout
    try { bindEvents(); } catch (e) { console.warn('Bind events error', e); }
    try { initCampaignAndStoreInfo(); } catch (e) { console.warn('Campaign/StoreInfo error', e); }
    
    // Subscribe to cart
    try {
      shalomCart.subscribe(updateCartUI);
      updateCartUI(shalomCart);
    } catch (e) { console.warn('Cart error', e); }
  }

  /**
   * Populate Gorakhpur Localities
   */
  function populateGorakhpurAreas() {
    if (!elements.areaSelect) return;
    elements.areaSelect.innerHTML = '<option value="">Select Gorakhpur Locality</option>';
    GORAKHPUR_AREAS.forEach(area => {
      const opt = document.createElement('option');
      opt.value = area;
      opt.textContent = area;
      if (area.includes('Basharatpur')) opt.selected = true;
      elements.areaSelect.appendChild(opt);
    });
  }

  /**
   * Campaign Banner, #offers UTM Landing & Store Info Modal
   */
  function initCampaignAndStoreInfo() {
    const promoBanner = document.getElementById('campaignPromoBanner');
    const dismissBtn = document.getElementById('dismissPromoBannerBtn');
    const offersSection = document.getElementById('offers');
    const heroCard = offersSection?.querySelector('.campaign-hero-card');

    const params = new URLSearchParams(window.location.search);
    const isCampaignLanding =
      params.get('utm_source') === 'google' ||
      params.get('utm_campaign') === 'shalom_kerala_stores' ||
      window.location.hash === '#offers' ||
      window.location.pathname.includes('campaign');

    if (promoBanner) {
      const wasDismissed = sessionStorage.getItem('shalom_promo_dismissed') === '1';
      if (wasDismissed && !isCampaignLanding) {
        promoBanner.classList.add('is-dismissed');
      }
      dismissBtn?.addEventListener('click', () => {
        promoBanner.classList.add('is-dismissed');
        try { sessionStorage.setItem('shalom_promo_dismissed', '1'); } catch (e) {}
      });
    }

    if (isCampaignLanding && offersSection) {
      heroCard?.classList.add('utm-highlighted');
      setTimeout(() => {
        offersSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 180);
    }

    // Store Info Modal
    const openInfoBtn = document.getElementById('openStoreInfoBtn');
    const closeInfoBtn = document.getElementById('closeStoreInfoBtn');
    const infoBackdrop = document.getElementById('storeInfoBackdrop');
    const infoModal = document.getElementById('storeInfoModal');

    function openStoreInfoModal() {
      infoModal?.classList.add('open');
      infoBackdrop?.classList.add('visible');
      syncOverlayState();
    }

    function closeStoreInfoModal() {
      infoModal?.classList.remove('open');
      infoBackdrop?.classList.remove('visible');
      syncOverlayState();
    }

    openInfoBtn?.addEventListener('click', openStoreInfoModal);
    closeInfoBtn?.addEventListener('click', closeStoreInfoModal);
    infoBackdrop?.addEventListener('click', closeStoreInfoModal);
  }

  function renderShopByCategoryStrip() {
    const strip = document.getElementById('shopByCategoryStrip');
    if (!strip || typeof SHALOM_CATEGORIES === 'undefined') return;
    const allCard = `
      <button type="button" class="shop-cat-card ${state.currentCategory === 'all' ? 'active' : ''}" data-cat-id="all" style="border-color: ${state.currentCategory === 'all' ? '#d4af37' : '#e5e7eb'};">
        <div class="shop-cat-img-wrap" style="display:flex;align-items:center;justify-content:center;background:linear-gradient(135deg,#0c3c2e,#062b1e);color:#f4df91;font-size:1.8rem;">🌴</div>
        <div class="shop-cat-name">All Items</div>
      </button>`;
    strip.innerHTML = allCard + SHALOM_CATEGORIES.map(cat => `
      <button type="button" class="shop-cat-card ${state.currentCategory === cat.id ? 'active' : ''}" data-cat-id="${cat.id}" style="border-color: ${state.currentCategory === cat.id ? '#d4af37' : '#e5e7eb'};">
        <div class="shop-cat-img-wrap">
          <img src="${cat.image}" alt="${cat.name}" loading="lazy" />
        </div>
        <div class="shop-cat-name">${cat.name}</div>
      </button>
    `).join('');
    strip.querySelectorAll('.shop-cat-card').forEach(btn => {
      btn.addEventListener('click', () => {
        const catId = btn.getAttribute('data-cat-id');
        selectCategory(catId, 'all');
        strip.querySelectorAll('.shop-cat-card').forEach(c => {
          const isSel = c.getAttribute('data-cat-id') === catId;
          c.classList.toggle('active', isSel);
          c.style.borderColor = isSel ? '#d4af37' : '#e5e7eb';
        });
        document.getElementById('productsCatalogSection')?.scrollIntoView({ behavior: 'smooth' });
      });
    });
  }

  /**
   * Unified Category & Subcategory Selection
   */
  function selectCategory(categoryId, subCategory = 'all') {
    state.currentCategory = categoryId;
    state.currentSubCategory = subCategory;
    state.page = 1;

    // Close any open dropdowns
    if (elements.allCatsDropdown) {
      elements.allCatsDropdown.classList.remove('open');
    }
    document.querySelectorAll('.category-dropdown-panel').forEach(panel => {
      panel.classList.remove('open');
    });

    // Update main menu active states
    if (elements.mainCategoryItemsTrack) {
      elements.mainCategoryItemsTrack.querySelectorAll('.main-menu-btn').forEach(btn => {
        if (btn.getAttribute('data-cat') === categoryId) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }

    // Switch to catalog view if currently in another view
    if (state.currentView !== 'catalog') {
      switchView('catalog');
    }

    renderCategories();
    renderSubCategories();
    renderProducts();

    // Smooth scroll to catalog section
    const catalogSection = document.getElementById('productsCatalogSection');
    if (catalogSection) {
      catalogSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /**
   * Render Main Category Menus with Pictures and Dropdowns
   */
  function renderMainMenu() {
    if (!elements.mainCategoryItemsTrack) return;

    // 1. Populate All Categories Dropdown
    if (elements.allCatsDropdown) {
      elements.allCatsDropdown.innerHTML = `
        <div class="all-cats-grid">
          ${SHALOM_CATEGORIES.map(cat => `
            <div class="all-cats-card" data-cat="${cat.id}">
              <img src="${cat.image}" alt="${cat.name}" class="all-cats-card-img" loading="lazy" />
              <div class="all-cats-card-content">
                <div class="all-cats-card-title">${cat.name}</div>
                <div class="all-cats-card-malayalam">${cat.malayalam}</div>
                <div class="all-cats-card-count">${cat.totalCount} items in store</div>
              </div>
            </div>
          `).join('')}
        </div>
      `;

      elements.allCatsDropdown.querySelectorAll('.all-cats-card').forEach(card => {
        card.addEventListener('click', (e) => {
          e.preventDefault();
          const catId = card.getAttribute('data-cat');
          selectCategory(catId, 'all');
        });
      });

      // Toggle click for trigger button
      if (elements.allCatsBtn) {
        elements.allCatsBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          elements.allCatsDropdown.classList.toggle('open');
        });
      }
    }

    // 2. Populate Main Category Items Track (Category picture + Name + Dropdown Items)
    elements.mainCategoryItemsTrack.innerHTML = SHALOM_CATEGORIES.map(cat => `
      <div class="main-menu-item" data-category-id="${cat.id}">
        <button type="button" class="main-menu-btn ${state.currentCategory === cat.id ? 'active' : ''}" data-cat="${cat.id}">
          <img src="${cat.image}" alt="${cat.name}" class="main-menu-cat-pic" loading="lazy" />
          <span class="main-menu-cat-name">${cat.name}</span>
          <span class="menu-caret">▾</span>
        </button>

        <!-- Dropdown panel under main category -->
        <div class="category-dropdown-panel" data-cat-dropdown="${cat.id}">
          <div class="dropdown-header">
            <img src="${cat.image}" alt="${cat.name}" class="dropdown-header-pic" />
            <div class="dropdown-header-info">
              <h4 class="dropdown-cat-title">${cat.name}</h4>
              <div class="dropdown-cat-malayalam">${cat.malayalam}</div>
              <p class="dropdown-cat-desc">${cat.description}</p>
              <span class="dropdown-item-count-badge">${cat.totalCount} items</span>
            </div>
            <button type="button" class="btn btn-primary dropdown-view-all-btn" data-cat="${cat.id}">
              View All ${cat.name} →
            </button>
          </div>

          <div class="dropdown-content-grid">
            <div class="dropdown-subcats-col">
              <div class="dropdown-section-heading">Subcategories & Varieties</div>
              <ul class="dropdown-subcats-list">
                <li>
                  <a href="#productsCatalogSection" class="dropdown-subcat-link ${state.currentCategory === cat.id && state.currentSubCategory === 'all' ? 'active' : ''}" data-cat="${cat.id}" data-subcat="all">
                    <span class="subcat-link-bullet">●</span>
                    <span class="subcat-name">All ${cat.name}</span>
                    <span class="subcat-qty">(${cat.totalCount})</span>
                  </a>
                </li>
                ${cat.subCategories.map(sc => `
                  <li>
                    <a href="#productsCatalogSection" class="dropdown-subcat-link ${state.currentCategory === cat.id && state.currentSubCategory === sc.name ? 'active' : ''}" data-cat="${cat.id}" data-subcat="${sc.name}">
                      <span class="subcat-link-bullet">›</span>
                      <span class="subcat-name">${sc.name}</span>
                      <span class="subcat-qty">(${sc.count})</span>
                    </a>
                  </li>
                `).join('')}
              </ul>
            </div>

            <div class="dropdown-featured-col">
              <div class="dropdown-section-heading">Popular Items</div>
              <div class="dropdown-featured-grid">
                ${cat.featuredItems.filter(item => {
                  const live = SHALOM_PRODUCTS.find(p => p.id === item.id);
                  return (live ? Number(live.stock) : Number(item.stock)) > 0;
                }).map(item => `
                  <div class="dropdown-product-chip" data-product-id="${item.id}" data-cat="${cat.id}">
                    <div class="chip-info">
                      <span class="chip-name" title="${item.name}">${item.name}</span>
                      <div class="chip-price-row">
                        <span class="chip-price">₹${item.price}</span>
                        ${item.mrp > item.price ? `<span class="chip-mrp">₹${item.mrp}</span>` : ''}
                      </div>
                    </div>
                    <button type="button" class="chip-add-btn" data-id="${item.id}" title="Quick Add">
                      + Add
                    </button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `).join('');

    // Bind Category Menu Buttons
    elements.mainCategoryItemsTrack.querySelectorAll('.main-menu-item').forEach(itemWrap => {
      const catBtn = itemWrap.querySelector('.main-menu-btn');
      const dropdown = itemWrap.querySelector('.category-dropdown-panel');
      const catId = itemWrap.getAttribute('data-category-id');

      // Click on main category button
      catBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window.innerWidth < 992) {
          dropdown.classList.toggle('open');
        } else {
          selectCategory(catId, 'all');
        }
      });

      // View All button inside dropdown
      const viewAllBtn = itemWrap.querySelector('.dropdown-view-all-btn');
      if (viewAllBtn) {
        viewAllBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          selectCategory(catId, 'all');
        });
      }

      // Subcategory links inside dropdown
      itemWrap.querySelectorAll('.dropdown-subcat-link').forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const subcat = link.getAttribute('data-subcat');
          selectCategory(catId, subcat);
        });
      });

      // Product Chip Quick Add
      itemWrap.querySelectorAll('.chip-add-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const prodId = btn.getAttribute('data-id');
          const prod = SHALOM_PRODUCTS.find(p => p.id === prodId);
          if (prod) {
            shalomCart.addItem(prod, 1);
            showToast(`Added ${prod.name} (₹${prod.price}) to Kart!`, 'success');
          }
        });
      });

      // Product Chip Click -> quick view
      itemWrap.querySelectorAll('.dropdown-product-chip').forEach(chip => {
        chip.addEventListener('click', (e) => {
          if (e.target.closest('.chip-add-btn')) return;
          const prodId = chip.getAttribute('data-product-id');
          const prod = SHALOM_PRODUCTS.find(p => p.id === prodId);
          if (prod) {
            openQuickView(prod);
          }
        });
      });
    });

    // Close dropdowns when clicking outside
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.main-category-menu-bar')) {
        if (elements.allCatsDropdown) elements.allCatsDropdown.classList.remove('open');
        document.querySelectorAll('.category-dropdown-panel').forEach(p => p.classList.remove('open'));
      }
    });
  }

  /**
   * Phase 2 Helpers: Active Catalog, Currency Formatting, Title Case
   */
  function getActiveCatalogProducts() {
    return SHALOM_PRODUCTS.filter(p => p.inStock && Number(p.stock) > 0);
  }

  function updateUnifiedCatalogCounts() {
    const active = getActiveCatalogProducts();
    const heroEl = document.getElementById('heroCatalogCount');
    if (heroEl) heroEl.textContent = `${active.length.toLocaleString('en-IN')}+`;

    const foodCats = new Set(['kerala-food', 'snacks', 'masalas-spices', 'rice-items', 'oils-ghee', 'beverages', 'grains-flours', 'fish-meat', 'pickles-condiments', 'sweets-bakery', 'raw-items-produce']);
    const churchCats = new Set(['church-articles', 'books-bibles', 'kerala-clothing']);
    const statCats = new Set(['stationery', 'electronics', 'household-cleaning', 'healthcare-items', 'cookware']);

    const foodCount = active.filter(p => foodCats.has(p.category)).length;
    const churchCount = active.filter(p => churchCats.has(p.category)).length;
    const statCount = active.filter(p => statCats.has(p.category)).length;

    const fFood = document.getElementById('footerCountFood');
    const fChurch = document.getElementById('footerCountChurch');
    const fStat = document.getElementById('footerCountStationery');
    if (fFood) fFood.textContent = `${foodCount} items`;
    if (fChurch) fChurch.textContent = `${churchCount} items`;
    if (fStat) fStat.textContent = `${statCount} items`;
  }

  function formatINR(amount) {
    const num = Math.round((Number(amount) || 0) * 100) / 100;
    const hasPaise = Math.abs(num % 1) > 0.001;
    return `₹${num.toLocaleString('en-IN', {
      minimumFractionDigits: hasPaise ? 2 : 0,
      maximumFractionDigits: 2
    })}`;
  }

  function formatTitleCase(str) {
    if (!str) return '';
    const keepUpper = new Set(['USB', 'GB', 'MB', 'LED', 'LCD', 'A3', 'A4', 'A5', 'PC', 'UPI', 'WM', 'MRP', 'GST', 'KG', 'GM', 'ML', 'L']);
    const smallWords = new Set(['and', 'or', 'of', 'in', 'with', 'for', 'to', 'the', 'a', 'an']);
    return String(str).split(/\s+/).map((word, idx) => {
      if (!word) return '';
      const cleanUpper = word.toUpperCase();
      if (keepUpper.has(cleanUpper)) return cleanUpper;
      if (/^\d+(w|g|gm|kg|ml|l|pcs|pc)$/i.test(word)) {
        return word.replace(/[a-zA-Z]+$/, m => m.toUpperCase() === 'W' ? 'W' : m.toLowerCase());
      }
      const lower = word.toLowerCase();
      if (idx > 0 && smallWords.has(lower)) return lower;
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    }).join(' ');
  }

  /**
   * Render Category Pills in Catalog Section
   */
  function renderCategories() {
    if (!elements.categoryTabs) return;

    const activeProducts = getActiveCatalogProducts();
    const inStockTotal = activeProducts.length;
    const allPill = {
      id: 'all',
      name: 'All Items',
      totalCount: inStockTotal,
      image: 'images/hero.jpg'
    };

    const categories = [allPill, ...SHALOM_CATEGORIES.map(c => {
      const availableCount = activeProducts.filter(p => p.category === c.id).length;
      return { ...c, totalCount: availableCount };
    })];

    elements.categoryTabs.innerHTML = categories.map(cat => `
      <button class="category-pill ${state.currentCategory === cat.id ? 'active' : ''}" data-category="${cat.id}">
        <img src="${cat.image}" alt="${cat.name}" class="cat-pill-thumb" loading="lazy" />
        <span class="pill-label">${cat.name} (${cat.totalCount})</span>
      </button>
    `).join('');

    elements.categoryTabs.querySelectorAll('.category-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        const catId = btn.getAttribute('data-category');
        selectCategory(catId, 'all');
      });
    });

    renderSubCategories();
  }

  /**
   * Render Sub-Category Filter Pills (shown only when a specific category is selected)
   */
  function renderSubCategories() {
    if (!elements.subCategoryPills) return;

    if (state.currentCategory === 'all') {
      elements.subCategoryPills.style.display = 'none';
      elements.subCategoryPills.innerHTML = '';
      return;
    }

    elements.subCategoryPills.style.display = 'flex';
    const catObj = SHALOM_CATEGORIES.find(c => c.id === state.currentCategory);
    let subCats = ['All Items'];
    if (catObj && catObj.subCategories) {
      subCats = [`All ${catObj.name}`, ...catObj.subCategories.map(sc => sc.name)];
    }

    elements.subCategoryPills.innerHTML = subCats.map(sc => {
      const isActive = state.currentSubCategory === sc || 
        (state.currentSubCategory === 'all' && (sc === 'All Items' || sc.startsWith('All ')));
      return `
        <button class="sub-pill ${isActive ? 'active' : ''}" data-subcat="${sc}">
          ${sc}
        </button>
      `;
    }).join('');

    elements.subCategoryPills.querySelectorAll('.sub-pill').forEach(btn => {
      btn.addEventListener('click', () => {
        elements.subCategoryPills.querySelectorAll('.sub-pill').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        const scVal = btn.getAttribute('data-subcat');
        state.currentSubCategory = (scVal === 'All Items' || scVal.startsWith('All ')) ? 'all' : scVal;
        state.page = 1;
        renderProducts();
      });
    });
  }

  /**
   * Filter and Sort Products
   */
  function getFilteredProducts() {
    // Only available in-stock items are shown on store index page (sold-out items are hidden)
    let result = getActiveCatalogProducts();

    // Filter by Main Category
    if (state.currentCategory !== 'all') {
      result = result.filter(p => p.category === state.currentCategory);
    }

    // Filter by Sub Category
    if (state.currentSubCategory !== 'all' && !state.currentSubCategory.startsWith('All')) {
      const sc = state.currentSubCategory.toLowerCase();
      if (sc === 'in stock ready') {
        result = result.filter(p => p.inStock);
      } else if (state.currentCategory === 'all') {
        result = result.filter(p => 
          p.categoryName.toLowerCase().includes(sc) || 
          p.subCategory.toLowerCase().includes(sc) || 
          p.name.toLowerCase().includes(sc)
        );
      } else {
        result = result.filter(p => 
          p.subCategory.toLowerCase() === sc || 
          p.subCategory.toLowerCase().includes(sc) || 
          p.name.toLowerCase().includes(sc)
        );
      }
    }

    // In Stock Only toggle
    if (state.onlyInStock) {
      result = result.filter(p => p.inStock);
    }

    // Search Query
    if (state.searchQuery) {
      const q = state.searchQuery.toLowerCase().trim();
      result = result.filter(p => 
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.subCategory.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    }

    // Sort
    if (state.sortBy === 'featured') {
      const priorityRank = {
        'snacks': 1, 'masalas-spices': 2, 'rice-items': 3, 'oils-ghee': 4,
        'beverages': 5, 'grains-flours': 6, 'fish-meat': 7, 'pickles-condiments': 8,
        'sweets-bakery': 9, 'raw-items-produce': 10, 'kerala-food': 11,
        'church-articles': 12, 'books-bibles': 13, 'kerala-clothing': 14,
        'cookware': 15, 'healthcare-items': 16, 'household-cleaning': 17,
        'stationery': 18, 'electronics': 19
      };
      result = [...result].sort((a, b) => {
        const fa = a.featured ? 0 : 1;
        const fb = b.featured ? 0 : 1;
        if (fa !== fb) return fa - fb;
        const ra = priorityRank[a.category] || 50;
        const rb = priorityRank[b.category] || 50;
        if (ra !== rb) return ra - rb;
        return (b.stock || 0) - (a.stock || 0);
      });
    } else if (state.sortBy === 'price-asc') {
      result = [...result].sort((a, b) => a.price - b.price);
    } else if (state.sortBy === 'price-desc') {
      result = [...result].sort((a, b) => b.price - a.price);
    } else if (state.sortBy === 'stock') {
      result = [...result].sort((a, b) => b.stock - a.stock);
    } else if (state.sortBy === 'name') {
      result = [...result].sort((a, b) => a.name.localeCompare(b.name));
    }

    return result;
  }

  /**
   * Render Product Cards with Pagination / Load More
   */
  function renderProducts(append = false) {
    const allFiltered = getFilteredProducts();
    const totalCount = allFiltered.length;

    const catalogHeadingEl = document.getElementById('catalogHeading');
    if (catalogHeadingEl) {
      if (state.searchQuery) {
        catalogHeadingEl.textContent = `Results for "${state.searchQuery}" (${totalCount})`;
      } else {
        catalogHeadingEl.textContent = 'Featured Products';
      }
    }

    if (elements.productCount) {
      elements.productCount.textContent = `Showing ${Math.min(state.page * state.pageSize, totalCount)} of ${totalCount} Shalom items`;
    }

    if (totalCount === 0) {
      elements.productsGrid.innerHTML = `
        <div class="empty-products-placeholder">
          <div class="empty-icon">🍃</div>
          <h3>No items found</h3>
          <p>Try searching for banana chips, spices, bibles, cables or clear your search.</p>
          <button class="btn btn-outline" id="resetCatalogBtn">View All 1,281 Items</button>
        </div>
      `;
      document.getElementById('resetCatalogBtn')?.addEventListener('click', () => {
        state.currentCategory = 'all';
        state.currentSubCategory = 'all';
        state.searchQuery = '';
        state.onlyInStock = false;
        if (elements.searchInput) elements.searchInput.value = '';
        if (elements.stockFilterToggle) elements.stockFilterToggle.checked = false;
        renderCategories();
        renderProducts();
      });
      if (elements.loadMoreContainer) elements.loadMoreContainer.style.display = 'none';
      return;
    }

    const visibleItems = allFiltered.slice(0, state.page * state.pageSize);

    const cardsHtml = visibleItems.map(product => {
      const discountPercentage = product.mrp > product.price 
        ? Math.round(((product.mrp - product.price) / product.mrp) * 100) 
        : 0;

      const isStockAvailable = product.inStock;
      const badgeType = ['church-articles', 'books-bibles', 'kerala-clothing'].includes(product.category) 
        ? 'badge-heritage' 
        : (['grains-flours', 'healthcare-items', 'raw-items-produce', 'rice-items'].includes(product.category) ? 'badge-nature' : 'badge-hot');

      const displayTitle = formatTitleCase(product.name);
      const cardImg = product.image || 'images/hero.jpg';

      return `
        <div class="product-card text-only-card ${!isStockAvailable ? 'item-out-of-stock' : ''}" data-product-id="${product.id}">
          <div class="card-thumb-wrap">
            <img src="${cardImg}" alt="${displayTitle}" class="card-thumb-img" loading="lazy" onerror="this.src='images/hero.jpg'" />
          </div>
          <div class="card-top-bar">
            <span class="card-cat-badge ${badgeType}">
              ${product.subCategory}
            </span>
            <div class="card-badges-right">
              ${discountPercentage > 0 ? `<span class="card-discount-pill">${discountPercentage}% OFF</span>` : ''}
              <span class="card-stock-pill ${isStockAvailable ? 'stock-pill-in' : 'stock-pill-out'}">
                ${isStockAvailable ? `In Stock (${product.stock})` : 'Sold Out'}
              </span>
            </div>
          </div>

          <div class="card-body-content">
            <div class="card-sku-row">
              <span class="card-sku-code">SKU: ${product.code}</span>
              <span class="card-cat-name">${product.categoryName}</span>
            </div>

            <h3 class="product-title" title="${displayTitle}">${displayTitle}</h3>

            <div class="card-meta-row">
              <span class="card-unit-badge">📦 ${product.unit || 'Pack'}</span>
              <span class="origin-pin">📍 Gorakhpur</span>
            </div>
          </div>

          <!-- Price & Action -->
          <div class="product-footer-row">
            <div class="product-price-box">
              <span class="current-price">₹${product.price}</span>
              ${product.mrp > product.price ? `<span class="original-price">₹${product.mrp}</span>` : ''}
            </div>
            <div class="product-actions">
              <button type="button" class="btn btn-outline btn-sm quick-view-btn" data-id="${product.id}" title="View Specs & Details">
                Specs
              </button>
              <button type="button" class="btn btn-primary btn-sm add-to-cart-btn" data-id="${product.id}">
                + Add
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    elements.productsGrid.innerHTML = cardsHtml;

    // Load More Button Visibility
    if (elements.loadMoreContainer) {
      if (visibleItems.length < totalCount) {
        elements.loadMoreContainer.style.display = 'block';
        elements.loadMoreContainer.innerHTML = `
          <button class="btn btn-outline btn-large" id="loadMoreBtn">
            Load More Shalom Items (${totalCount - visibleItems.length} more) ↓
          </button>
        `;
        document.getElementById('loadMoreBtn')?.addEventListener('click', () => {
          state.page += 1;
          renderProducts();
        });
      } else {
        elements.loadMoreContainer.style.display = 'none';
      }
    }

    // Bind Add to Cart Buttons
    elements.productsGrid.querySelectorAll('.add-to-cart-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const prodId = btn.getAttribute('data-id');
        const product = SHALOM_PRODUCTS.find(p => p.id === prodId);
        if (!product) return;
        
        shalomCart.addItem(product, 1);
        showToast(`Added ${product.name} (₹${product.price}) to Kart!`, 'success');

        btn.classList.add('added-pulse');
        setTimeout(() => btn.classList.remove('added-pulse'), 500);
      });
    });

    // Bind Quick View Buttons
    elements.productsGrid.querySelectorAll('.quick-view-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const prodId = btn.getAttribute('data-id');
        const product = SHALOM_PRODUCTS.find(p => p.id === prodId);
        if (product) openQuickView(product);
      });
    });
  }

  /**
   * Update Cart UI
   */
  function updateCartUI(cart) {
    const totals = cart.getTotals();
    
    // Header Badges
    if (elements.cartBadgeCount) {
      elements.cartBadgeCount.textContent = totals.itemCount;
      elements.cartBadgeCount.classList.remove('bounce-badge');
      void elements.cartBadgeCount.offsetWidth;
      elements.cartBadgeCount.classList.add('bounce-badge');
    }
    if (elements.cartNavTotal) {
      elements.cartNavTotal.textContent = formatINR(totals.grandTotal);
    }

    // Drawer Fulfillment & Delivery Zone Sync
    const pickupBtn = document.getElementById('fulfillmentPickupBtn');
    const deliveryBtn = document.getElementById('fulfillmentDeliveryBtn');
    const zonesBox = document.getElementById('drawerDeliveryZones');
    if (pickupBtn && deliveryBtn) {
      const isPickup = cart.fulfillmentMethod === 'pickup';
      pickupBtn.style.background = isPickup ? 'var(--emerald-700)' : '#fff';
      pickupBtn.style.color = isPickup ? '#fff' : '#374151';
      pickupBtn.style.borderColor = isPickup ? 'var(--emerald-700)' : '#d1d5db';
      deliveryBtn.style.background = !isPickup ? 'var(--emerald-700)' : '#fff';
      deliveryBtn.style.color = !isPickup ? '#fff' : '#374151';
      deliveryBtn.style.borderColor = !isPickup ? 'var(--emerald-700)' : '#d1d5db';
      if (zonesBox) zonesBox.style.display = isPickup ? 'none' : 'block';
    }
    if (elements.deliverySelectDrawer) {
      const radios = elements.deliverySelectDrawer.querySelectorAll('input[name="drawerDelivery"]');
      radios.forEach(r => {
        r.checked = (r.value === cart.selectedDelivery);
      });
    }

    // Cart Drawer Items List
    if (elements.cartDrawerItems) {
      if (cart.items.length === 0) {
        elements.cartDrawerItems.innerHTML = `
          <div class="cart-empty-view">
            <div class="empty-pot-icon">🛒</div>
            <h4>Your Shalom Kart is Empty</h4>
            <p>Browse our authentic Kerala groceries, church devotional articles, and stationery.</p>
            <button class="btn btn-primary" id="drawerShopBtn">Browse Store</button>
          </div>
        `;
        document.getElementById('drawerShopBtn')?.addEventListener('click', closeCartDrawer);
        if (elements.proceedToCheckoutBtn) elements.proceedToCheckoutBtn.disabled = true;
      } else {
        if (elements.proceedToCheckoutBtn) elements.proceedToCheckoutBtn.disabled = false;
        elements.cartDrawerItems.innerHTML = cart.items.map(item => `
          <div class="cart-item-card text-only-cart-item" data-cart-id="${item.cartItemId}">
            <div class="cart-item-details">
              <div class="cart-item-name">${item.name}</div>
              <div class="cart-item-meta">${item.categoryName} • SKU: ${item.code || 'SK'}</div>
              <div class="cart-item-price">₹${item.unitPrice} each</div>
              
              <div class="cart-item-controls">
                <div class="qty-stepper">
                  <button class="qty-btn" data-action="decrease" data-id="${item.cartItemId}">−</button>
                  <span class="qty-count">${item.quantity}</span>
                  <button class="qty-btn" data-action="increase" data-id="${item.cartItemId}">+</button>
                </div>
                <div class="cart-item-subtotal">₹${item.unitPrice * item.quantity}</div>
                <button class="item-delete-btn" data-action="delete" data-id="${item.cartItemId}" title="Remove">🗑️</button>
              </div>
            </div>
          </div>
        `).join('');

        elements.cartDrawerItems.querySelectorAll('[data-action]').forEach(btn => {
          btn.addEventListener('click', () => {
            const action = btn.getAttribute('data-action');
            const cartItemId = btn.getAttribute('data-id');
            if (action === 'increase') cart.updateQuantity(cartItemId, 1);
            else if (action === 'decrease') cart.updateQuantity(cartItemId, -1);
            else if (action === 'delete') {
              cart.removeItem(cartItemId);
              showToast('Item removed', 'info');
            }
          });
        });
      }
    }

    // Totals in Drawer
    if (elements.cartDrawerSubtotal) elements.cartDrawerSubtotal.textContent = formatINR(totals.subtotal);
    if (elements.cartDrawerGst) elements.cartDrawerGst.textContent = formatINR(totals.gst);
    const gstBreakdownEl = document.getElementById('cartDrawerGstBreakdown');
    if (gstBreakdownEl) {
      if (totals.gst > 0 && totals.slabBreakdown) {
        const lines = Object.keys(totals.slabBreakdown)
          .map(Number)
          .filter(r => r > 0 && totals.slabBreakdown[r].gst > 0)
          .map(r => {
            const s = totals.slabBreakdown[r];
            return `${r}% GST: CGST ${formatINR(s.cgst)} + SGST ${formatINR(s.sgst)}`;
          });
        gstBreakdownEl.innerHTML = lines.join('<br>');
        gstBreakdownEl.style.display = lines.length ? 'block' : 'none';
      } else {
        gstBreakdownEl.innerHTML = '';
        gstBreakdownEl.style.display = 'none';
      }
    }
    if (elements.cartDrawerDelivery) {
      elements.cartDrawerDelivery.textContent = totals.deliveryFee === 0 ? 'Store Pickup (Free)' : formatINR(totals.deliveryFee);
    }
    if (elements.cartDrawerGrandTotal) elements.cartDrawerGrandTotal.textContent = formatINR(totals.grandTotal);

    // Coupon Tag
    if (elements.cartDrawerDiscountRow && elements.cartDrawerDiscount) {
      if (totals.discount > 0) {
        elements.cartDrawerDiscountRow.style.display = 'flex';
        elements.cartDrawerDiscount.textContent = `- ₹${totals.discount.toLocaleString('en-IN')}`;
      } else {
        elements.cartDrawerDiscountRow.style.display = 'none';
      }
    }

    if (elements.activeCouponTag) {
      if (cart.appliedCoupon) {
        elements.activeCouponTag.innerHTML = `
          <div class="coupon-chip">
            <span>🏷️ <strong>${cart.appliedCoupon.code}</strong> applied</span>
            <button type="button" class="remove-coupon-btn" id="removeCouponBtn">✕</button>
          </div>
        `;
        document.getElementById('removeCouponBtn')?.addEventListener('click', () => {
          cart.removeCoupon();
          showToast('Coupon removed', 'info');
          if (elements.couponFeedback) elements.couponFeedback.textContent = '';
        });
      } else {
        elements.activeCouponTag.innerHTML = '';
      }
    }

    updateBillingSummary();
  }

  /**
   * Update Summary on Billing Page
   */
  function updateBillingSummary() {
    const totals = shalomCart.getTotals();
    if (elements.billingSubtotal) elements.billingSubtotal.textContent = formatINR(totals.subtotal);
    if (elements.billingGst) elements.billingGst.textContent = formatINR(totals.gst);
    if (elements.billingDelivery) {
      elements.billingDelivery.textContent = totals.deliveryFee === 0 ? 'Store Pickup (Free)' : formatINR(totals.deliveryFee);
    }
    if (elements.billingGrandTotal) elements.billingGrandTotal.textContent = formatINR(totals.grandTotal);

    if (elements.billingDiscountRow && elements.billingDiscount) {
      if (totals.discount > 0) {
        elements.billingDiscountRow.style.display = 'flex';
        elements.billingDiscount.textContent = `- ${formatINR(totals.discount)}`;
      } else {
        elements.billingDiscountRow.style.display = 'none';
      }
    }

    // Toggle address requirement based on pickup
    if (elements.addressGroup) {
      if (shalomCart.fulfillmentMethod === 'pickup') {
        elements.addressGroup.style.display = 'none';
      } else {
        elements.addressGroup.style.display = 'block';
      }
    }
  }

  /**
   * View Management
   */
  function switchView(viewName) {
    state.currentView = viewName;
    elements.catalogView.style.display = 'none';
    elements.billingView.style.display = 'none';
    elements.upiPaymentView.style.display = 'none';
    elements.invoiceView.style.display = 'none';

    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (viewName === 'catalog') {
      elements.catalogView.style.display = 'block';
    } else if (viewName === 'billing') {
      elements.billingView.style.display = 'block';
      updateBillingSummary();
    } else if (viewName === 'upi') {
      elements.upiPaymentView.style.display = 'block';
    } else if (viewName === 'invoice') {
      elements.invoiceView.style.display = 'block';
    }
  }

  function syncOverlayState() {
    const hasOpenModal = !!(
      document.querySelector('.modal-dialog.open') ||
      document.querySelector('.cart-drawer.open') ||
      document.querySelector('.modal-backdrop.visible') ||
      document.querySelector('.cart-drawer-backdrop.visible')
    );
    if (hasOpenModal) {
      document.body.classList.add('overlay-open');
    } else {
      document.body.classList.remove('overlay-open');
    }
  }

  function openCartDrawer() {
    elements.cartDrawer.classList.add('open');
    elements.cartDrawerBackdrop.classList.add('visible');
    document.body.style.overflow = 'hidden';
    syncOverlayState();
  }

  function closeCartDrawer() {
    elements.cartDrawer.classList.remove('open');
    elements.cartDrawerBackdrop.classList.remove('visible');
    document.body.style.overflow = '';
    syncOverlayState();
  }

  /**
   * Quick View Modal
   */
  function openQuickView(product) {
    const isStockAvailable = product.inStock;
    const discountPercentage = product.mrp > product.price 
      ? Math.round(((product.mrp - product.price) / product.mrp) * 100) 
      : 0;
    const badgeType = ['church-articles', 'books-bibles', 'kerala-clothing'].includes(product.category) 
      ? 'badge-heritage' 
      : (['grains-flours', 'healthcare-items', 'raw-items-produce', 'rice-items'].includes(product.category) ? 'badge-nature' : 'badge-hot');

    elements.quickViewBody.innerHTML = `
      <div class="quickview-text-modal">
        <div class="quickview-modal-header">
          <div class="quickview-badges-row">
            <span class="card-cat-badge ${badgeType}">${product.subCategory}</span>
            <span class="card-stock-pill ${isStockAvailable ? 'stock-pill-in' : 'stock-pill-out'}">
              ${isStockAvailable ? `In Stock (${product.stock} ${Number(product.stock) === 1 ? 'unit' : 'units'} in Gorakhpur)` : 'Re-ordering / Out of Stock'}
            </span>
            ${discountPercentage > 0 ? `<span class="card-discount-pill">${discountPercentage}% OFF</span>` : ''}
          </div>
          <div class="origin-tag">📍 Shalom Kerala Stores • Gorakhpur, UP</div>
          <h2 class="quickview-title">${formatTitleCase(product.name)}</h2>
          <div class="quickview-sku-meta">
            <span>SKU: <strong>${product.code}</strong></span> • 
            <span>Category: <strong>${product.categoryName}</strong></span> • 
            <span>Pack / Unit: <strong>${product.unit || 'Standard'}</strong></span>
          </div>
        </div>

        <div class="quickview-info-body">
          <div class="quickview-desc-section">
            <h4 class="specs-section-title">Item Specification & Description</h4>
            <p class="quickview-desc">${product.description || 'Authentic store catalog item from Shalom Kerala Stores, Gorakhpur.'}</p>
          </div>

          <div class="quickview-meta-box">
            <div><strong>🏬 Store Address:</strong> Opposite Chaturvedi Cancer Hospital, Medical College Road, Basharatpur, Gorakhpur, UP – 273004</div>
            <div><strong>🕒 Store Hours:</strong> Mon–Sat: 10:00 AM – 8:30 PM (No Break) • Sun: Closed (<a href="tel:+917379325499" style="color: var(--emerald-700); text-decoration: underline;">Urgent Call: +91 73793 25499</a>)</div>
            <div><strong>⚡ Instant Payment:</strong> Official UPI <strong>7379325499@ybl</strong> (PhonePe, GPay, Paytm)</div>
            <div><strong>🛵 Gorakhpur Delivery:</strong> Up to 5 Km: ₹50 • Up to 10 Km: ₹100 • Store Pickup: FREE</div>
            <div style="margin-top: 8px; display: flex; flex-wrap: wrap; gap: 8px;">
              <a href="tel:+917379325499" class="btn btn-outline btn-sm" style="padding: 5px 10px; font-size: 0.78rem;">📞 Call +91 73793 25499</a>
              <a href="https://wa.me/917379325499?text=Hi%20Shalom%20Kerala%20Stores%2C%20I%20would%20like%20to%20order." target="_blank" rel="noopener noreferrer" class="btn btn-emerald btn-sm" style="padding: 5px 10px; font-size: 0.78rem; background: #16a34a; color: #fff; border-color: #16a34a;">💬 Order on WhatsApp</a>
            </div>
          </div>

          <div class="quickview-action-bar">
            <div class="quickview-price-display">
              <span class="quick-current-price">₹${product.price}</span>
              ${product.mrp > product.price ? `<span class="quick-original-price">₹${product.mrp}</span>` : ''}
            </div>
            <button type="button" class="btn btn-primary btn-large" id="modalAddToCartBtn">
              Add to Kart (₹${product.price})
            </button>
          </div>
        </div>
      </div>
    `;

    const addBtn = document.getElementById('modalAddToCartBtn');
    addBtn?.addEventListener('click', () => {
      shalomCart.addItem(product, 1);
      if (addBtn) {
        addBtn.classList.add('btn-added-feedback');
        addBtn.innerHTML = '✓ Added to Kart';
        setTimeout(() => {
          if (addBtn) {
            addBtn.classList.remove('btn-added-feedback');
            addBtn.innerHTML = `Add to Kart (₹${product.price})`;
          }
        }, 1200);
      }
      showToast(`Added ${product.name} (₹${product.price}) to Kart!`, 'success');
      setTimeout(() => {
        closeQuickView();
      }, 350);
    });

    elements.quickViewModal.classList.add('open');
    elements.quickViewBackdrop.classList.add('visible');
    document.body.style.overflow = 'hidden';
    syncOverlayState();
  }

  function closeQuickView() {
    elements.quickViewModal.classList.remove('open');
    elements.quickViewBackdrop.classList.remove('visible');
    document.body.style.overflow = '';
    syncOverlayState();
  }

  /**
   * Customer Session & Auth
   */
  const CUSTOMER_SESSION_KEY = 'shalom_customer_session';

  function getCustomerSession() {
    // 1. Try native Android Bridge (SharedPreferences) first if running inside Android APK
    if (typeof window.ShalomAndroidBridge !== 'undefined' && window.ShalomAndroidBridge.getSavedCustomerProfile) {
      try {
        const nativeJson = window.ShalomAndroidBridge.getSavedCustomerProfile();
        if (nativeJson) {
          const parsed = JSON.parse(nativeJson);
          if (parsed && parsed.name && parsed.phone) {
            localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(parsed));
            return parsed;
          }
        }
      } catch (e) {
        console.warn('Native profile read error', e);
      }
    }

    // 2. Try localStorage on this device
    try {
      const saved = localStorage.getItem(CUSTOMER_SESSION_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  }

  function saveCustomerSession(name, phone, address = '', isVerified = true) {
    const cleanPhone = String(phone).replace(/\D/g, '').slice(-10);
    const session = {
      name: (name || '').trim(),
      phone: cleanPhone,
      address: (address || '').trim(),
      isVerified: isVerified,
      signedInAt: new Date().toISOString()
    };

    // 1. Save to device localStorage
    try {
      localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session));
    } catch (e) {}

    // 2. Save to Android Native Bridge (SharedPreferences)
    if (typeof window.ShalomAndroidBridge !== 'undefined' && window.ShalomAndroidBridge.saveCustomerProfile) {
      try {
        window.ShalomAndroidBridge.saveCustomerProfile(session.name, session.phone, session.address);
      } catch (e) {}
    }

    // 3. Sync to Google Firebase RTDB customers collection
    if (typeof ShalomCloudSync !== 'undefined' && ShalomCloudSync.isReady()) {
      try {
        ShalomCloudSync.db.ref(`customers/${cleanPhone}`).update({
          name: session.name,
          phone: cleanPhone,
          address: session.address,
          lastActiveAt: new Date().toISOString()
        });
      } catch (e) {}
    }

    renderCustomerAuthUI();
    populateBillingFields(session);
    checkAndEnforceCustomerAccessGate();
    return session;
  }

  function clearCustomerSession() {
    localStorage.removeItem(CUSTOMER_SESSION_KEY);
    if (typeof window.ShalomAndroidBridge !== 'undefined' && window.ShalomAndroidBridge.clearCustomerProfile) {
      try {
        window.ShalomAndroidBridge.clearCustomerProfile();
      } catch (e) {}
    }
    try {
      if (typeof firebase !== 'undefined' && firebase.auth) {
        firebase.auth().signOut().catch(() => {});
      }
    } catch (e) {}
    renderCustomerAuthUI();
    checkAndEnforceCustomerAccessGate();
    showToast('You have signed out.', 'info');
  }

  function populateBillingFields(session) {
    if (!session) return;
    const nameEl = document.getElementById('billingName');
    const phoneEl = document.getElementById('billingPhone');
    const addressEl = document.getElementById('billingAddress');

    if (nameEl) nameEl.value = session.name || '';
    if (phoneEl) phoneEl.value = session.phone || '';
    if (addressEl && !addressEl.value) addressEl.value = session.address || '';
  }

  function checkAndEnforceCustomerAccessGate() {
    const overlay = document.getElementById('customerAccessGateOverlay');
    if (!overlay) return;
    // Never block storefront browsing; sign-in/sign-up is prompted at checkout
    overlay.classList.add('authenticated');
    document.body.style.overflow = '';
    const session = getCustomerSession();
    if (session) {
      populateBillingFields(session);
    }
  }

  function openEditCustomerProfileModal() {
    const overlay = document.getElementById('customerAccessGateOverlay');
    if (!overlay) return;

    const session = getCustomerSession() || {};
    const nameInput = document.getElementById('gateCustName');
    const phoneInput = document.getElementById('gateCustPhone');
    const addrInput = document.getElementById('gateCustAddress');
    const titleEl = overlay.querySelector('.access-gate-title');
    const taglineEl = overlay.querySelector('.access-gate-tagline');
    const submitBtn = document.getElementById('gateSubmitBtn');

    if (nameInput) nameInput.value = session.name || '';
    if (phoneInput) phoneInput.value = session.phone || '';
    if (addrInput) addrInput.value = session.address || '';

    if (titleEl) titleEl.textContent = 'EDIT DELIVERY PROFILE';
    if (taglineEl) taglineEl.textContent = 'Update your name, contact number, or home delivery address below:';
    if (submitBtn) submitBtn.innerHTML = '<span>Save Profile Changes →</span>';

    overlay.classList.remove('authenticated');
    document.body.style.overflow = 'hidden';
    nameInput?.focus();
  }

  function escapeHtml(text) {
    if (!text) return '';
    const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;' };
    return String(text).replace(/[&<>"']/g, m => map[m]);
  }

  function renderCustomerAuthUI() {
    try {
      const container = document.getElementById('customerAuthContainer');
      if (!container) return;
      const session = getCustomerSession();
      if (session && (session.name || session.email) && (session.phone || session.uid)) {
        const avatarImg = session.photoURL
          ? `<img src="${escapeHtml(session.photoURL)}" alt="" style="width:20px;height:20px;border-radius:50%;object-fit:cover;">`
          : '👤';
        const subLabel = session.phone ? ` (${escapeHtml(session.phone)})` : (session.email ? ` (${escapeHtml(session.email)})` : '');
        container.innerHTML = `
          <div class="customer-logged-pill" style="background: #062b1e; color: #ffffff; border: 1px solid rgba(212,175,55,0.55); padding: 5px 10px; border-radius: 999px; display: inline-flex; align-items: center; gap: 6px; font-size: 0.8rem;" title="Signed in as ${escapeHtml(session.name)}">
            <span style="color: #ffffff; display:inline-flex; align-items:center; gap:5px;">${avatarImg} <strong style="color: #f4df91;">${escapeHtml(session.name)}</strong>${subLabel}</span>
            <button type="button" class="customer-edit-btn" id="editProfileBtn" title="Edit your delivery address or contact info">✏️ Edit</button>
            <button type="button" class="customer-logout-btn" id="logoutCustBtn" title="Sign out from this device">Logout</button>
          </div>
        `;
        document.getElementById('editProfileBtn')?.addEventListener('click', openEditCustomerProfileModal);
        document.getElementById('logoutCustBtn')?.addEventListener('click', clearCustomerSession);
      } else {
        container.innerHTML = `
          <button type="button" class="nav-link-btn" id="customerLoginBtn" style="font-weight: 700;">
            <span>👤 Sign In</span>
          </button>
        `;
        document.getElementById('customerLoginBtn')?.addEventListener('click', () => {
          openCustomerLoginModal();
        });
      }
    } catch (e) {
      console.warn('Error rendering customer auth UI:', e);
    }
  }

  // Active Google SMS OTP state
  let activeOtpState = {
    phone: '',
    name: '',
    otp: '',
    method: 'GOOGLE_SMS',
    expiresAt: 0,
    timerInterval: null
  };

  function openCustomerLoginModal() {
    const session = getCustomerSession() || {};
    if (elements.custPhoneInput) elements.custPhoneInput.value = session.phone || '';
    if (elements.custNameInput) elements.custNameInput.value = session.name || '';

    const smsBox = document.getElementById('smsFallbackContainer');
    if (smsBox) smsBox.style.display = 'none';

    // Reset SMS sub-steps if user toggles fallback
    const s1 = document.getElementById('custLoginStep1');
    const s2 = document.getElementById('custLoginStep2');
    if (s1) s1.style.display = 'block';
    if (s2) s2.style.display = 'none';

    elements.custLoginModal?.classList.add('open');
    elements.custLoginBackdrop?.classList.add('visible');
    document.body.style.overflow = 'hidden';
    syncOverlayState();
  }

  function closeCustomerLoginModal() {
    if (activeOtpState.timerInterval) clearInterval(activeOtpState.timerInterval);
    elements.custLoginModal?.classList.remove('open');
    elements.custLoginBackdrop?.classList.remove('visible');
    document.body.style.overflow = '';
    syncOverlayState();
  }

  function initCustomerGoogleAuth() {
    if (typeof ShalomGoogleAuth === 'undefined' || typeof firebase === 'undefined' || !firebase.auth) return;

    // Render Google Identity Services button directly on store.shalomconnect.in (avoids firebaseapp.com popup)
    let gsiRetries = 0;
    function renderCustomerGsiButton() {
      const box = document.getElementById('custGsiButtonBox');
      const fallbackBtn = document.getElementById('custGoogleSignInBtn');
      if (!box) return;
      if (typeof window.google === 'undefined' || !window.google.accounts || !window.google.accounts.id) {
        if (gsiRetries++ < 25) {
          setTimeout(renderCustomerGsiButton, 300);
        } else if (fallbackBtn) {
          fallbackBtn.style.display = 'flex';
        }
        return;
      }
      const clientId = localStorage.getItem('shalom_google_client_id') || '799568472830-4odid77nfbjb8ca1uac8ps97liccpi1r.apps.googleusercontent.com';
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          const errBox = document.getElementById('custGoogleAuthError');
          if (errBox) errBox.style.display = 'none';
          const user = await ShalomGoogleAuth.signInFirebaseWithGsiToken(response.credential);
          if (!user && errBox) {
            errBox.textContent = 'Could not complete Google Sign-In. Please try again.';
            errBox.style.display = 'block';
          }
        },
        auto_select: false
      });
      box.innerHTML = '';
      window.google.accounts.id.renderButton(box, {
        theme: 'outline',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        width: 300
      });
      if (fallbackBtn) fallbackBtn.style.display = 'none';
    }
    renderCustomerGsiButton();

    const triggerGoogleSignIn = async () => {
      const errBox = document.getElementById('custGoogleAuthError');
      if (errBox) errBox.style.display = 'none';
      try {
        await ShalomGoogleAuth.signInWithGoogle();
      } catch (err) {
        if (errBox) {
          errBox.textContent = err.message || 'Google Sign-In failed. Please try again.';
          errBox.style.display = 'block';
        }
      }
    };

    document.getElementById('custGoogleSignInBtn')?.addEventListener('click', triggerGoogleSignIn);
    document.getElementById('gateGoogleSignInBtn')?.addEventListener('click', triggerGoogleSignIn);

    const completeModal = document.getElementById('custGoogleCompleteModal');
    const completeBackdrop = document.getElementById('custGoogleCompleteBackdrop');
    const closeCompleteModal = () => {
      completeModal?.classList.remove('open');
      completeBackdrop?.classList.remove('visible');
      syncOverlayState();
    };
    document.getElementById('closeCustCompleteBtn')?.addEventListener('click', closeCompleteModal);
    document.getElementById('skipCustCompleteBtn')?.addEventListener('click', closeCompleteModal);

    document.getElementById('custGoogleCompleteForm')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const phone = (document.getElementById('custCompletePhone')?.value || '').replace(/\D/g, '').slice(-10);
      const address = (document.getElementById('custCompleteAddress')?.value || '').trim();
      if (phone.length !== 10 || !address) {
        showToast('Please enter a valid 10-digit WhatsApp number and delivery address.', 'error');
        return;
      }
      const user = firebase.auth().currentUser;
      if (user) {
        try {
          await ShalomGoogleAuth.updateCustomerProfile(user.uid, { phone, address });
        } catch (err) {
          console.warn('Could not update /customers/{uid}:', err);
        }
      }
      const cur = getCustomerSession() || {};
      const updated = { ...cur, phone, address, isVerified: true };
      try { localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(updated)); } catch (err) {}
      renderCustomerAuthUI();
      populateBillingFields(updated);
      closeCompleteModal();
      showToast('Profile saved! Ready for 1-click checkout.', 'success');
    });

    ShalomGoogleAuth.consumeRedirectResult().catch(() => {});

    firebase.auth().onAuthStateChanged(async (user) => {
      if (!user) return;
      try {
        const profile = await ShalomGoogleAuth.ensureCustomerProfile(user);
        if (!profile) return;
        const session = {
          uid: user.uid,
          name: profile.name || user.displayName || 'Customer',
          email: profile.email || user.email || '',
          photoURL: profile.photoURL || user.photoURL || '',
          phone: profile.phone || '',
          address: profile.address || '',
          isVerified: true,
          signedInAt: new Date().toISOString()
        };
        try { localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(session)); } catch (e) {}
        renderCustomerAuthUI();
        populateBillingFields(session);
        checkAndEnforceCustomerAccessGate();
        closeCustomerLoginModal();

        if ((!session.phone || !session.address) && !sessionStorage.getItem('shalom_cust_prompted_' + user.uid)) {
          sessionStorage.setItem('shalom_cust_prompted_' + user.uid, '1');
          const pEl = document.getElementById('custCompletePhone');
          const aEl = document.getElementById('custCompleteAddress');
          if (pEl) pEl.value = session.phone || '';
          if (aEl) aEl.value = session.address || '';
          completeModal?.classList.add('open');
          completeBackdrop?.classList.add('visible');
        }

        if (pendingCheckoutAfterLogin) {
          pendingCheckoutAfterLogin = false;
          openBillingCheckoutView();
        }
      } catch (err) {
        console.warn('[CustomerGoogleAuth] Profile sync warning:', err);
      }
    });
  }

  async function handleCustRequestOtp(e) {
    if (e) e.preventDefault();
    const phone = (elements.custPhoneInput?.value || '').trim().replace(/\D/g, '').slice(-10);
    const name = (elements.custNameInput?.value || '').trim();

    const phoneErr = document.getElementById('custPhoneError');
    const nameErr = document.getElementById('custNameError');
    if (phoneErr) phoneErr.textContent = '';
    if (nameErr) nameErr.textContent = '';

    if (phone.length !== 10) {
      if (phoneErr) phoneErr.textContent = 'Please enter a valid 10-digit Indian mobile number.';
      return;
    }
    if (name.length < 2) {
      if (nameErr) nameErr.textContent = 'Please enter your name.';
      return;
    }

    const submitBtn = document.getElementById('custLoginSubmitBtn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>⏳ Requesting Google SMS...</span>';
    }

    try {
      const res = (typeof ShalomCloudSync !== 'undefined' && ShalomCloudSync.sendGooglePhoneOtp)
        ? await ShalomCloudSync.sendGooglePhoneOtp(phone, name, 'recaptcha-container')
        : (typeof ShalomCloudSync !== 'undefined' && ShalomCloudSync.generateAndSaveOtp)
          ? await ShalomCloudSync.generateAndSaveOtp(phone, name)
          : {
              success: true,
              method: 'FALLBACK_OTP',
              fallbackOtp: Math.floor(100000 + Math.random() * 900000).toString(),
              phone,
              name,
              expiresAt: Date.now() + 300000
            };

      if (!res.success && !res.fallbackOtp) {
        if (phoneErr) phoneErr.textContent = res.error || 'Failed to send SMS. Please try again.';
        return;
      }

      activeOtpState.phone = phone;
      activeOtpState.name = name;
      activeOtpState.method = res.method || 'GOOGLE_SMS';
      activeOtpState.otp = res.fallbackOtp || '';

      // Update UI for Step 2
      const phoneDisp = document.getElementById('custOtpPhoneDisplay');
      if (phoneDisp) phoneDisp.textContent = `+91 ${phone}`;

      const smsNotice = document.getElementById('smsDeliveryNotice');
      const smsSubtitle = document.getElementById('smsDeliverySubtitle');
      const fallbackBox = document.getElementById('custFallbackOtpContainer');
      const fallbackOtpDisp = document.getElementById('custGeneratedOtpDisplay');

      if (res.method === 'GOOGLE_SMS') {
        if (smsSubtitle) smsSubtitle.textContent = `Google has dispatched a 6-digit telecom SMS directly to your phone.`;
        if (fallbackBox) fallbackBox.style.display = 'none';
      } else if (res.fallbackOtp) {
        if (smsSubtitle) smsSubtitle.textContent = res.requiresConsoleEnable
          ? 'Firebase Phone provider pending activation. Use this test verification code:'
          : 'Testing verification code generated for instant access:';
        if (fallbackBox) fallbackBox.style.display = 'block';
        if (fallbackOtpDisp) fallbackOtpDisp.textContent = res.fallbackOtp;
      }

      // Switch to Step 2
      const s1 = document.getElementById('custLoginStep1');
      const s2 = document.getElementById('custLoginStep2');
      if (s1) s1.style.display = 'none';
      if (s2) s2.style.display = 'block';

      // Start 30-second resend countdown timer
      startOtpCountdown(Date.now() + 30000);

      const otpInput = document.getElementById('custOtpInput');
      if (otpInput) {
        otpInput.value = '';
        setTimeout(() => otpInput.focus(), 150);
      }

      if (res.method === 'GOOGLE_SMS') {
        showToast(`📲 Google SMS dispatched to +91 ${phone}! Check your SMS inbox.`, 'success');
      } else if (res.requiresConsoleEnable) {
        showToast('Google Phone Auth not enabled in Firebase Console yet. Test code displayed.', 'info');
      } else {
        showToast(`Verification code ready for +91 ${phone}!`, 'info');
      }
    } catch (err) {
      console.error('SMS request error:', err);
      showToast('Could not dispatch verification SMS. Please retry.', 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>📲 Send Google SMS Code →</span>';
      }
    }
  }

  function startOtpCountdown(expiresAt) {
    if (activeOtpState.timerInterval) clearInterval(activeOtpState.timerInterval);
    const timerDisp = document.getElementById('otpTimerDisplay');
    const resendBtn = document.getElementById('resendOtpBtn');
    if (resendBtn) resendBtn.disabled = true;

    function update() {
      const remainingMs = expiresAt - Date.now();
      if (remainingMs <= 0) {
        clearInterval(activeOtpState.timerInterval);
        if (timerDisp) timerDisp.textContent = 'Resend available';
        if (resendBtn) resendBtn.disabled = false;
        return;
      }
      const totalSec = Math.ceil(remainingMs / 1000);
      if (timerDisp) timerDisp.textContent = `Resend in ${totalSec}s`;
    }

    update();
    activeOtpState.timerInterval = setInterval(update, 1000);
  }

  async function handleCustVerifyOtp(e) {
    if (e) e.preventDefault();
    const otpInput = document.getElementById('custOtpInput');
    const entered = (otpInput?.value || '').trim();
    const errBox = document.getElementById('custOtpError');
    if (errBox) errBox.textContent = '';

    if (!entered || entered.length !== 6) {
      if (errBox) errBox.textContent = 'Please enter the 6-digit verification code.';
      otpInput?.focus();
      return;
    }

    const verifyBtn = document.getElementById('verifyOtpSubmitBtn');
    if (verifyBtn) {
      verifyBtn.disabled = true;
      verifyBtn.textContent = 'Verifying SMS Code...';
    }

    try {
      const res = (typeof ShalomCloudSync !== 'undefined' && ShalomCloudSync.verifyGooglePhoneOtp)
        ? await ShalomCloudSync.verifyGooglePhoneOtp(activeOtpState.phone, entered)
        : (typeof ShalomCloudSync !== 'undefined' && ShalomCloudSync.verifyOtp)
          ? await ShalomCloudSync.verifyOtp(activeOtpState.phone, entered)
          : (entered === activeOtpState.otp ? { success: true, customer: { name: activeOtpState.name, phone: activeOtpState.phone, isVerified: true } } : { success: false, error: 'Incorrect code' });

      if (res.success) {
        if (activeOtpState.timerInterval) clearInterval(activeOtpState.timerInterval);
        const verifiedName = (res.customer && res.customer.name) ? res.customer.name : activeOtpState.name;
        saveCustomerSession(verifiedName, activeOtpState.phone, true);
        closeCustomerLoginModal();
        showToast(`🎉 Welcome, ${verifiedName}! Mobile verified via Google SMS.`, 'success');
      } else {
        if (errBox) errBox.textContent = res.error || 'Invalid verification code.';
        otpInput?.focus();
      }
    } catch (err) {
      if (errBox) errBox.textContent = 'Verification error. Please retry.';
    } finally {
      if (verifyBtn) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = '✓ Verify Code & Sign In';
      }
    }
  }

  /**
   * Mobile Camera Scanner (Scan & Add to Kart)
   */
  let mobileScannerInstance = null;
  let currentMobileFacingMode = 'environment';
  let lastScannedItemCode = null;
  let lastScannedItemTime = 0;

  function playScannerBeep() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const audioCtx = new AudioCtx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1900, audioCtx.currentTime); // 1.9kHz supermarket POS beep
      gain.gain.setValueAtTime(0.35, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.14);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.14);
    } catch (e) {
      // AudioContext might be restricted until first user interaction
    }
  }

  function triggerScannerHaptic() {
    try {
      if (window.ShalomAndroidBridge && typeof window.ShalomAndroidBridge.vibratePhone === 'function') {
        window.ShalomAndroidBridge.vibratePhone(90);
      } else if (navigator.vibrate) {
        navigator.vibrate(90);
      }
    } catch (e) {}
  }

  function getProductSearchIdentifiers(p) {
    if (!p) return [];
    const fields = [p.barcode, p.ean, p.gtin, p.productCode, p.sku, p.code, p.id];
    const out = [];
    for (const val of fields) {
      const s = String(val || '').trim();
      if (s && !out.includes(s)) out.push(s);
    }
    return out;
  }

  function findProductByBarcode(scannedCode) {
    if (!scannedCode) return null;
    const raw = String(scannedCode).trim();
    const query = raw.toLowerCase();
    const digitsOnly = raw.replace(/\D/g, '');
    const strippedLeadingZeros = digitsOnly.replace(/^0+/, '');

    // Prefer in-stock matches first, then fall back to full catalog so out-of-stock items are still recognized
    const inStockPool = SHALOM_PRODUCTS.filter(p => Number(p.stock) > 0);
    const searchPools = [inStockPool, SHALOM_PRODUCTS];

    for (const pool of searchPools) {
      // 1. Exact match on barcode, ean, gtin, productCode, sku, code, or id
      let product = pool.find(p =>
        getProductSearchIdentifiers(p).some(val => val.toLowerCase() === query)
      );
      if (product) return product;

      // 2. Numeric match (EAN-13, UPC-A, barcode digits)
      if (digitsOnly.length >= 4) {
        product = pool.find(p =>
          getProductSearchIdentifiers(p).some(val => {
            const pDigits = val.replace(/\D/g, '');
            if (!pDigits) return false;
            if (pDigits === digitsOnly) return true;
            // Only normalize leading zeros for 8+ digit retail barcodes (e.g. UPC-A 12 -> EAN-13 0+12)
            if (strippedLeadingZeros.length >= 8 && pDigits.replace(/^0+/, '') === strippedLeadingZeros) return true;
            return false;
          })
        );
        if (product) return product;
      }

      // 3. Match alphanumeric/short SKU without prefix (e.g. SKU0012 -> 0012), never match 8+ digit barcodes as suffix of short SKUs
      if (raw.length >= 3 && !/^\d{8,}$/.test(raw)) {
        product = pool.find(p =>
          getProductSearchIdentifiers(p).some(val => {
            const lower = val.toLowerCase();
            return lower.endsWith(query) || query.endsWith(lower);
          })
        );
        if (product) return product;
      }

      // 4. Keyword fallback in title
      if (query.length >= 3) {
        product = pool.find(p => (p.name || '').toLowerCase().includes(query));
        if (product) return product;
      }
    }

    return null;
  }

  function openMobileScanner() {
    if (elements.scannedProductCardContainer) {
      elements.scannedProductCardContainer.style.display = 'none';
      elements.scannedProductCardContainer.innerHTML = '';
    }
    const feedback = document.getElementById('scannerDetectionFeedback');
    if (feedback) {
      feedback.innerHTML = '📷 Point camera at any barcode in the store to add directly to your kart.';
    }
    lastScannedItemCode = null;
    lastScannedItemTime = 0;
    elements.mobileScannerModal?.classList.add('open');
    elements.mobileScannerBackdrop?.classList.add('visible');
    document.body.style.overflow = 'hidden';
    syncOverlayState();
    startMobileScanner();
  }

  function closeMobileScanner() {
    stopMobileScanner();
    elements.mobileScannerModal?.classList.remove('open');
    elements.mobileScannerBackdrop?.classList.remove('visible');
    document.body.style.overflow = '';
    syncOverlayState();
    if (elements.scannedProductCardContainer) {
      elements.scannedProductCardContainer.style.display = 'none';
    }
  }

  async function startMobileScanner() {
    const feedback = document.getElementById('scannerDetectionFeedback');
    if (feedback) feedback.textContent = 'Starting camera scanner...';

    if (typeof Html5Qrcode === 'undefined') {
      if (feedback) feedback.textContent = 'Scanner engine loading, please retry in a second...';
      return;
    }

    try {
      if (mobileScannerInstance) {
        try {
          if (mobileScannerInstance.isScanning) {
            await mobileScannerInstance.stop();
          }
          mobileScannerInstance.clear();
        } catch (e) {}
      }

      mobileScannerInstance = new Html5Qrcode('scannerVideoContainer');

      const config = {
        fps: 15,
        qrbox: (viewfinderWidth, viewfinderHeight) => {
          const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
          const boxSize = Math.floor(minEdge * 0.8);
          return { width: Math.floor(boxSize * 1.15), height: Math.floor(boxSize * 0.7) };
        },
        aspectRatio: 1.0,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true
        }
      };

      await mobileScannerInstance.start(
        { facingMode: currentMobileFacingMode },
        config,
        (decodedText) => onBarcodeScanned(decodedText),
        (err) => {}
      );

      if (feedback) feedback.innerHTML = '📷 Camera active. Point at barcode or SKU label.';
    } catch (err) {
      console.warn('Mobile camera start error:', err);
      if (feedback) feedback.innerHTML = '⚠️ Please allow camera permission to scan barcodes, or enter code below.';
    }
  }

  function stopMobileScanner() {
    if (mobileScannerInstance && mobileScannerInstance.isScanning) {
      mobileScannerInstance.stop().catch(() => {});
    }
  }

  async function toggleMobileCamera() {
    currentMobileFacingMode = (currentMobileFacingMode === 'environment') ? 'user' : 'environment';
    if (mobileScannerInstance && mobileScannerInstance.isScanning) {
      try {
        await mobileScannerInstance.stop();
        await startMobileScanner();
      } catch (e) {
        startMobileScanner();
      }
    }
  }

  function onBarcodeScanned(scannedCode) {
    const now = Date.now();
    // Debounce duplicate scans within 2 seconds for identical barcode
    if (lastScannedItemCode === scannedCode && (now - lastScannedItemTime) < 2000) {
      return;
    }
    lastScannedItemCode = scannedCode;
    lastScannedItemTime = now;

    const product = findProductByBarcode(scannedCode);
    const feedback = document.getElementById('scannerDetectionFeedback');
    const container = elements.scannedProductCardContainer;

    if (product) {
      // Audio beep & physical vibration
      playScannerBeep();
      triggerScannerHaptic();

      const isOutOfStock = Number(product.stock) <= 0;
      const displayCode = product.barcode || product.sku || product.code || product.id;

      if (isOutOfStock) {
        if (feedback) {
          feedback.innerHTML = `⚠️ <strong>${escapeHtml(product.name)}</strong> is currently <strong>Out of Stock</strong>.`;
        }
        if (container) {
          container.style.display = 'block';
          container.innerHTML = `
            <div class="scanned-product-popup">
              <div class="scanned-badge" style="background:#fee2e2;color:#991b1b;">⚠️ Out of Stock</div>
              <div class="scanned-product-flex">
                <img src="${product.image || 'images/placeholder-product.svg'}" alt="${escapeHtml(product.name)}" class="scanned-product-thumb" onerror="this.src='images/placeholder-product.svg'">
                <div class="scanned-product-details">
                  <div class="scanned-product-title">${escapeHtml(product.name)}</div>
                  <div class="scanned-product-pricing">₹${product.price}</div>
                  <div style="font-size: 0.72rem; color: #64748b; margin-top: 2px;">${product.barcode ? `Barcode: <code>${escapeHtml(product.barcode)}</code>` : `SKU: <code>${escapeHtml(displayCode)}</code>`}</div>
                </div>
              </div>
              <div class="scanned-action-row">
                <button type="button" class="btn-scan-continue" id="btnScanContinueScan">
                  ➕ Scan Next Item
                </button>
              </div>
            </div>
          `;
          document.getElementById('btnScanContinueScan')?.addEventListener('click', () => {
            container.style.display = 'none';
            lastScannedItemCode = null;
            if (feedback) feedback.innerHTML = `📷 Ready. Point camera at next barcode.`;
          });
        }
        showToast(`"${product.name}" is currently out of stock.`, 'error');
        return;
      }

      // Add to cart
      shalomCart.addItem(product, 1);
      showToast(`🛒 Added to Kart: ${product.name} (₹${product.price})`, 'success');

      if (feedback) {
        feedback.innerHTML = `✅ <strong>Scanned successfully!</strong> Item added to your kart.`;
      }

      // Display live scanned product card inside scanner modal
      if (container) {
        const cartItem = (shalomCart.items || []).find(item => item.productId === product.id || item.id === product.id);
        const currentQty = cartItem ? cartItem.quantity : 1;
        const discountPercentage = product.mrp > product.price 
          ? Math.round(((product.mrp - product.price) / product.mrp) * 100) 
          : 0;

        container.style.display = 'block';
        container.innerHTML = `
          <div class="scanned-product-popup">
            <div class="scanned-badge">✅ Just Added to Kart (Qty: ${currentQty})</div>
            <div class="scanned-product-flex">
              <img src="${product.image || 'images/placeholder-product.svg'}" alt="${escapeHtml(product.name)}" class="scanned-product-thumb" onerror="this.src='images/placeholder-product.svg'">
              <div class="scanned-product-details">
                <div class="scanned-product-title">${escapeHtml(product.name)}</div>
                <div class="scanned-product-pricing">
                  ₹${product.price}
                  ${product.mrp > product.price ? `<span class="scanned-product-mrp">₹${product.mrp}</span>` : ''}
                  ${discountPercentage > 0 ? `<span style="color: #15803d; font-size: 0.76rem; margin-left: 4px;">(${discountPercentage}% OFF)</span>` : ''}
                </div>
                <div style="font-size: 0.72rem; color: #64748b; margin-top: 2px;">${product.barcode ? `Barcode: <code>${escapeHtml(product.barcode)}</code>` : `SKU: <code>${escapeHtml(displayCode)}</code>`}</div>
              </div>
            </div>
            <div class="scanned-action-row">
              <button type="button" class="btn-scan-continue" id="btnScanContinueScan">
                ➕ Scan Next Item
              </button>
              <button type="button" class="btn-scan-view-cart" id="btnScanGoToCart">
                🛒 View Kart (${shalomCart.getTotals().itemCount}) →
              </button>
            </div>
          </div>
        `;

        document.getElementById('btnScanContinueScan')?.addEventListener('click', () => {
          container.style.display = 'none';
          lastScannedItemCode = null; // Reset so they can re-scan same item if they want another
          if (feedback) {
            feedback.innerHTML = `📷 Ready. Point camera at next barcode.`;
          }
        });

        document.getElementById('btnScanGoToCart')?.addEventListener('click', () => {
          closeMobileScanner();
          openCartDrawer();
        });
      }

    } else {
      triggerScannerHaptic();
      if (feedback) {
        feedback.innerHTML = `⚠️ Barcode "<strong>${scannedCode}</strong>" not found in catalog. Try manual entry below:`;
      }
      showToast(`Barcode "${scannedCode}" not recognized.`, 'error');
    }
  }

  /**
   * Orders Modal (Reads from Queue & Shows Real-Time Store Status)
   */
  function openOrdersModal() {
    const session = getCustomerSession();
    let orders = [];
    if (typeof shalomOrderQueue !== 'undefined') {
      orders = session?.phone ? shalomOrderQueue.getCustomerOrders(session.phone) : shalomOrderQueue.getOrders();
    } else {
      orders = shalomBilling.pastOrders;
    }

    if (orders.length === 0) {
      elements.ordersListContainer.innerHTML = `
        <div class="empty-orders-view">
          <div class="empty-box-icon">📦</div>
          <h4>No orders found</h4>
          <p>Orders placed on Shalom Kerala Stores will appear here with live store confirmation status.</p>
        </div>
      `;
    } else {
      elements.ordersListContainer.innerHTML = orders.map(order => {
        const isPending = order.status === 'PENDING';
        const isConfirmed = order.status === 'CONFIRMED';
        const isRejected = order.status === 'REJECTED';

        const statusTag = isPending
          ? `<span style="background: #fef3c7; color: #92400e; padding: 4px 10px; border-radius: 20px; font-weight: 800; font-size: 0.74rem;">⏳ Awaiting Store Confirmation</span>`
          : (isConfirmed
              ? `<span style="background: #d1fae5; color: #065f46; padding: 4px 10px; border-radius: 20px; font-weight: 800; font-size: 0.74rem;">✅ Confirmed & Billed (${order.billNo || 'POS-Bill'})</span>`
              : `<span style="background: #fee2e2; color: #991b1b; padding: 4px 10px; border-radius: 20px; font-weight: 800; font-size: 0.74rem;">❌ Cancelled</span>`);

        return `
          <div class="order-history-card">
            <div class="order-hist-header">
              <div>
                <span class="order-hist-id">Order #${order.orderId}</span>
                <span class="order-hist-date">${order.formattedDate || new Date(order.submittedAt || Date.now()).toLocaleDateString('en-IN')}</span>
              </div>
              <div>${statusTag}</div>
            </div>
            <div class="order-hist-items">
              ${order.items.map(it => `
                <div class="order-hist-item-row">
                  <span>${it.name} × ${it.quantity}</span>
                  <span>₹${it.unitPrice * it.quantity}</span>
                </div>
              `).join('')}
            </div>
            <div class="order-hist-footer">
              <span class="order-hist-utr">UPI Ref: ${order.payment?.utr || '7379325499@ybl'}</span>
              ${isConfirmed ? `
                <button class="btn btn-outline btn-sm view-saved-invoice-btn" data-order-id="${order.orderId}">
                  🖨️ View & Print Official Bill
                </button>
              ` : `
                <span style="font-size: 0.76rem; color: #8ba99b;">Awaiting counter confirmation...</span>
              `}
            </div>
          </div>
        `;
      }).join('');

      elements.ordersListContainer.querySelectorAll('.view-saved-invoice-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const oId = btn.getAttribute('data-order-id');
          const found = (typeof shalomOrderQueue !== 'undefined') ? shalomOrderQueue.getOrderById(oId) : null;
          if (found) {
            closeOrdersModal();
            displayInvoice(found);
          }
        });
      });
    }

    elements.ordersModal.classList.add('open');
    elements.ordersModalBackdrop.classList.add('visible');
    document.body.style.overflow = 'hidden';
    syncOverlayState();
  }

  function closeOrdersModal() {
    elements.ordersModal.classList.remove('open');
    elements.ordersModalBackdrop.classList.remove('visible');
    document.body.style.overflow = '';
    syncOverlayState();
  }

  /**
   * Launch UPI Payment Screen
   */
  function startUpiPaymentFlow(order) {
    switchView('upi');

    const grandTotal = order.totals.grandTotal;
    const upiUri = shalomUpi.generateUpiUri(order.orderId, grandTotal, order.customer.name);

    if (elements.upiAmountDisplay) {
      elements.upiAmountDisplay.textContent = `₹${grandTotal.toLocaleString('en-IN')}`;
    }
    const rzpAmtEl = document.getElementById('razorpayPayAmount');
    if (rzpAmtEl) {
      rzpAmtEl.textContent = `₹${grandTotal.toLocaleString('en-IN')}`;
    }
    const rzpBtn = document.getElementById('payRazorpayBtn');
    if (rzpBtn) {
      const rzpBase = (window.STORE_CONFIG && window.STORE_CONFIG.razorpayUrl) || 'https://razorpay.me/@shalomconnect2027';
      const rzpKey = (window.STORE_CONFIG && window.STORE_CONFIG.razorpayKeyId) || 'rzp_live_U6qvORraoz1hJq';
      rzpBtn.onclick = () => {
        if (typeof window.Razorpay !== 'undefined' && rzpKey) {
          const cleanPhone = String(order.customer?.phone || '').replace(/\D/g, '').slice(-10);
          const rzp = new window.Razorpay({
            key: rzpKey,
            amount: Math.round(Number(grandTotal) * 100),
            currency: 'INR',
            name: 'Shalom Kerala Stores',
            description: `Order ${order.orderId}`,
            prefill: {
              name: order.customer?.name || '',
              email: order.customer?.email || '',
              contact: cleanPhone ? `+91${cleanPhone}` : ''
            },
            notes: {
              order_id: order.orderId,
              delivery_type: order.delivery?.type || 'pickup'
            },
            theme: {
              color: '#0c3c2e'
            },
            handler: function (response) {
              if (order && order.payment) {
                order.payment.method = 'Razorpay Checkout';
              }
              const payId = (response && response.razorpay_payment_id) || `RZP-${Date.now()}`;
              showToast(`Payment successful (${payId})! Finalizing order...`, 'success');
              finalizePaymentAndShowInvoice(payId);
            },
            modal: {
              ondismiss: function () {
                showToast('Razorpay checkout closed. You can retry or use UPI below.', 'info');
              }
            }
          });
          rzp.on('payment.failed', function (resp) {
            const errMsg = (resp && resp.error && resp.error.description) || 'Payment failed or cancelled.';
            showToast(`Razorpay: ${errMsg}`, 'error');
          });
          rzp.open();
        } else {
          if (order && order.payment) order.payment.method = 'Razorpay (razorpay.me/@shalomconnect2027)';
          try { if (navigator.clipboard) navigator.clipboard.writeText(String(grandTotal)); } catch (e) {}
          window.open(rzpBase, '_blank');
          showToast(`Amount ₹${grandTotal} copied! Enter ₹${grandTotal} on Razorpay & paste Payment ID below.`, 'info');
        }
      };
    }
    if (elements.upiOrderIdDisplay) {
      elements.upiOrderIdDisplay.textContent = order.orderId;
    }
    if (elements.upiVpaText) {
      elements.upiVpaText.textContent = "7379325499@ybl";
    }

    // Render Dynamic QR Code
    shalomUpi.renderQrCode(elements.upiQrContainer, upiUri, grandTotal);

    // Setup UPI Apps buttons: route through verified Razorpay Checkout (prevents PhonePe/NPCI browser intent declines), fallback to upi://
    const upiApps = ['appGpay', 'appPhonepe', 'appPaytm', 'appBhim'];
    upiApps.forEach(appId => {
      const btn = document.getElementById(appId);
      if (btn) {
        btn.onclick = () => {
          if (typeof window.Razorpay !== 'undefined' && rzpBtn) {
            rzpBtn.click();
          } else {
            window.location.href = upiUri;
            showToast(`Opening UPI Application to pay ₹${grandTotal}...`, 'info');
          }
        };
      }
    });

    // Copy actions
    if (elements.copyUpiVpaBtn) {
      elements.copyUpiVpaBtn.onclick = () => {
        navigator.clipboard.writeText("7379325499@ybl").then(() => {
          showToast('UPI VPA copied: 7379325499@ybl', 'success');
        });
      };
    }

    // 10 min countdown
    shalomUpi.startPaymentTimer(elements.upiTimerDisplay, () => {
      showToast('UPI session expired. Please generate a new order.', 'error');
      switchView('billing');
      const curDel = shalomCart.selectedDelivery || 'upto5km';
      document.querySelectorAll('input[name="checkoutDelivery"]').forEach(r => {
        r.checked = (r.value === curDel);
      });
      handleDeliveryGeoPrompt(curDel, false);
    });
  }

  /**
   * Finalize Payment: Dispatches Order directly to Inventory Page Queue
   * (Per requirement: Stock is deducted and bill is created ONLY after Admin confirms)
   */
  let isSubmittingOrder = false;

  async function finalizePaymentAndShowInvoice(utrNumber = null) {
    if (isSubmittingOrder) return;
    shalomUpi.clearInterval();
    const activeOrder = shalomBilling.activeOrder;
    if (!activeOrder) return;

    isSubmittingOrder = true;
    try {
      const generatedUtr = utrNumber || `UPI${Math.floor(100000000000 + Math.random() * 900000000000)}`;
      const fbUser = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth().currentUser : null;
      if (fbUser && fbUser.uid) {
        activeOrder.customerUid = fbUser.uid;
      }
      activeOrder.payment.status = "AWAITING_STORE_CONFIRMATION";
      activeOrder.payment.utr = generatedUtr;
      activeOrder.payment.paidAt = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });

      // Submit to store order queue & await cloud persistence
      let submittedOrder = activeOrder;
      let cloudSynced = false;
      if (typeof shalomOrderQueue !== 'undefined') {
        if (typeof shalomOrderQueue.submitCustomerOrderAsync === 'function') {
          const res = await shalomOrderQueue.submitCustomerOrderAsync(activeOrder);
          submittedOrder = res.order;
          cloudSynced = res.synced;
        } else {
          submittedOrder = shalomOrderQueue.submitCustomerOrder(activeOrder);
          cloudSynced = true;
        }
      }

      if (!cloudSynced) {
        showToast('Network issue: order saved on this device, retrying sync to store counter...', 'error');
      }

      shalomCart.clear();
      shalomUpi.playSuccessSound();

      displayOrderSubmittedConfirmation(submittedOrder, cloudSynced);
      if (submittedOrder.delivery && submittedOrder.delivery.code !== 'pickup') {
        const waUrl = buildStoreDeliveryWhatsAppUrl(submittedOrder);
        window.open(waUrl, '_blank');
      }
      if (cloudSynced) {
        showToast(`Order #${submittedOrder.orderId} placed! Sent for staff verification.`, 'success');
      }
    } finally {
      isSubmittingOrder = false;
    }
  }

  function buildStoreDeliveryWhatsAppUrl(order) {
    const cust = order.customer || {};
    const del = order.delivery || {};
    const totals = order.totals || {};
    const geo = del.geo || cust.geo || {};
    const mapLink = geo.mapsUrl || cust.address || 'Location not provided';
    const itemsText = (order.items || []).map((it, idx) => {
      const rate = Number(it.unitPrice || it.price || 0);
      const qty = Number(it.quantity) || 1;
      return `${idx + 1}. *${it.name}* (${qty} x ₹${rate.toFixed(0)} = ₹${(rate * qty).toFixed(2)})`;
    }).join('\n');

    const msg =
`🛒 *NEW DELIVERY ORDER — SHALOM KERALA STORES*
*Order ID:* ${order.orderId}
*Date:* ${order.formattedDate || ''} ${order.formattedTime || ''}
*Customer:* ${cust.name || 'Customer'}
*Phone:* +91 ${cust.phone || ''}
*Delivery Mode:* ${del.type || 'Home Delivery'}
📍 *Google Maps Location:* ${mapLink}
━━━━━━━━━━━━━━━━━━━━
*BILL ITEMS:*
${itemsText}
━━━━━━━━━━━━━━━━━━━━
*Subtotal:* ₹${Number(totals.subtotal || 0).toFixed(2)}
*Delivery Fee:* ₹${Number(totals.deliveryFee || 0).toFixed(2)}
${totals.gst > 0 ? `*GST:* ₹${Number(totals.gst).toFixed(2)}\n` : ''}*GRAND TOTAL:* ₹${Number(totals.grandTotal || 0).toFixed(2)}
*UPI UTR:* ${order.payment?.utr || 'Pending'}${(document.getElementById('checkoutBulkOrderCheck')?.checked || order.isBulkOrder) ? '\n⚠️ *BULK ORDER:* 7-Day Advance Notice required for bulk preparation & fresh stock allocation.' : ''}${typeof ShalomAutomations !== 'undefined' ? '\n━━━━━━━━━━━━━━━━━━━━\n' + ShalomAutomations.buildWhatsAppBillFooter() : ''}`;

    return `https://api.whatsapp.com/send?phone=917379325499&text=${encodeURIComponent(msg)}`;
  }

  function displayOrderSubmittedConfirmation(order, cloudSynced = true) {
    switchView('invoice');
    const customer = order.customer || {};
    const delivery = order.delivery || {};
    const totals = order.totals || {};

    const isRazorpayPaid = order.payment && order.payment.method === 'Razorpay Checkout';
    const syncBanner = cloudSynced
      ? `<div style="display: inline-block; background: ${isRazorpayPaid ? '#d1fae5; color: #065f46' : '#fef3c7; color: #92400e'}; padding: 6px 14px; border-radius: 20px; font-weight: 800; font-size: 0.8rem; margin-top: 6px;">
            ${isRazorpayPaid ? 'RAZORPAY PAYMENT VERIFIED • SENT TO STORE COUNTER' : 'AWAITING STORE CONFIRMATION & PAYMENT VERIFICATION'}
          </div>`
      : `<div style="display: inline-block; background: #fee2e2; color: #991b1b; padding: 6px 14px; border-radius: 20px; font-weight: 800; font-size: 0.8rem; margin-top: 6px;">
            ⚠️ SAVED OFFLINE — PENDING NETWORK SYNC TO STORE COUNTER
          </div>`;

    elements.invoiceContainer.innerHTML = `
      <div class="gst-tax-invoice" style="border: 2px solid #d4af37; border-radius: 16px; padding: 32px; background: #fff; max-width: 640px; margin: 0 auto; box-shadow: 0 10px 30px rgba(6, 40, 30, 0.08);">
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="font-size: 3rem; margin-bottom: 8px;">${isRazorpayPaid ? '✅' : '⏳'}</div>
          <h2 style="color: #0c3c2e; margin: 0 0 6px 0; font-family: var(--font-serif);">${isRazorpayPaid ? 'Payment Received Successfully!' : (cloudSynced ? 'Order Sent to Store Counter!' : 'Order Saved Locally (Sync Pending)')}</h2>
          ${syncBanner}
          <p style="color: #5b6f65; font-size: 0.88rem; margin: 12px 0 0 0;">
            Thank you, <strong>${customer.name || 'Customer'}</strong>! Your order request has been received by <strong>Shalom Kerala Stores</strong>.
          </p>
        </div>

        <div style="background: #f8faf9; border: 1px solid #e2ebe5; border-radius: 12px; padding: 18px; margin-bottom: 20px;">
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem;">
            <span>Order Reference:</span>
            <strong style="color: #0c3c2e;">${order.orderId}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem;">
            <span>Total Payable:</span>
            <strong style="color: #0c3c2e; font-size: 1.15rem;">₹${(totals.grandTotal || 0).toLocaleString('en-IN')}</strong>
          </div>
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem;">
            <span>Delivery Option:</span>
            <span>${delivery.type || 'In-Store Pickup'}</span>
          </div>
          ${delivery.code !== 'pickup' && (delivery.geo?.mapsUrl || customer.address) ? `
          <div style="display: flex; justify-content: space-between; margin-bottom: 8px; font-size: 0.9rem; gap: 10px;">
            <span>Location Pin:</span>
            <a href="${delivery.geo?.mapsUrl || customer.address}" target="_blank" style="color: #0c3c2e; font-weight: 700; text-decoration: underline; word-break: break-all;">📍 Open Google Maps ↗</a>
          </div>` : ''}
          <div style="display: flex; justify-content: space-between; font-size: 0.9rem;">
            <span>UPI Reference:</span>
            <code style="background: #e3f3ec; padding: 2px 6px; border-radius: 4px; color: #0c3c2e;">${order.payment?.utr || '7379325499@ybl'}</code>
          </div>
        </div>

        <div style="background: #eef7f2; border: 1px solid #bce1ce; border-radius: 12px; padding: 14px 18px; margin-bottom: 24px; font-size: 0.84rem; color: #0c3c2e; line-height: 1.45;">
          ℹ️ <strong>What happens next?</strong><br>
          Store Manager (John Joyraj) will verify your payment of <strong>₹${(totals.grandTotal || 0).toLocaleString('en-IN')}</strong> on the store counter. Once confirmed, your bill and inventory items will be finalized!
        </div>

        <div style="display: flex; gap: 10px; justify-content: center; flex-wrap: wrap;">
          ${delivery.code !== 'pickup' ? `
          <a href="${buildStoreDeliveryWhatsAppUrl(order)}" target="_blank" class="btn btn-primary" style="background: #25d366; border-color: #25d366; color: #fff; text-decoration: none;">
            💬 Send Bill &amp; Location to 7379325499
          </a>` : ''}
          <button type="button" class="btn btn-primary" id="trackInOrdersBtn">
            📦 Track in "My Orders"
          </button>
          <button type="button" class="btn btn-outline" id="returnCatalogBtn">
            🏪 Continue Shopping
          </button>
        </div>
      </div>
    `;

    document.getElementById('trackInOrdersBtn')?.addEventListener('click', openOrdersModal);
    document.getElementById('returnCatalogBtn')?.addEventListener('click', () => switchView('catalog'));
  }

  function displayInvoice(order) {
    switchView('invoice');
    elements.invoiceContainer.innerHTML = shalomBilling.renderTaxInvoiceHTML(order);
  }

  /**
   * Toast helper
   */
  function showToast(message, type = 'info') {
    if (!elements.toastContainer) return;
    const toast = document.createElement('div');
    toast.className = `toast-bubble toast-${type}`;

    let icon = '🔔';
    if (type === 'success') icon = '✓';
    if (type === 'error') icon = '⚠️';
    if (type === 'info') icon = '🌴';

    toast.innerHTML = `
      <span class="toast-icon">${icon}</span>
      <span class="toast-msg">${message}</span>
    `;

    elements.toastContainer.appendChild(toast);

    setTimeout(() => toast.classList.add('show'), 10);
    setTimeout(() => {
      toast.classList.remove('show');
      setTimeout(() => toast.remove(), 400);
    }, 4000);
  }

  /**
   * Bind DOM Events
   */
  function bindEvents() {
    // Search + Clear + Enter Scroll
    let searchTimeout;
    const searchClearBtn = document.getElementById('searchClearBtn');
    elements.searchInput?.addEventListener('input', (e) => {
      const val = e.target.value;
      if (searchClearBtn) searchClearBtn.style.display = val.length > 0 ? 'inline-block' : 'none';
      clearTimeout(searchTimeout);
      searchTimeout = setTimeout(() => {
        state.searchQuery = val.trim();
        state.page = 1;
        renderProducts();
      }, 200);
    });

    elements.searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        state.searchQuery = e.target.value.trim();
        state.page = 1;
        renderProducts();
        document.getElementById('productsCatalogSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });

    searchClearBtn?.addEventListener('click', () => {
      if (elements.searchInput) elements.searchInput.value = '';
      searchClearBtn.style.display = 'none';
      state.searchQuery = '';
      state.page = 1;
      renderProducts();
      elements.searchInput?.focus();
    });

    // Fulfillment Toggle (Store Pickup vs Home Delivery)
    document.getElementById('fulfillmentPickupBtn')?.addEventListener('click', () => {
      shalomCart.setFulfillmentMethod('pickup');
    });
    document.getElementById('fulfillmentDeliveryBtn')?.addEventListener('click', () => {
      shalomCart.setFulfillmentMethod('delivery');
    });

    // Guest Checkout Fallback
    document.getElementById('guestCheckoutContinueBtn')?.addEventListener('click', () => {
      closeCustomerLoginModal();
      openBillingCheckoutView();
    });

    // Store Policy Modals
    const policyData = {
      privacy: {
        title: 'Privacy Policy',
        html: `<p><strong>Shalom Kerala Stores</strong> (Gorakhpur, UP) respects your privacy. We collect only the name, WhatsApp phone number, email, and delivery address required to fulfill your grocery and devotional orders and generate GST tax invoices.</p><p style="margin-top:10px;">Your data is stored securely in Google Firebase and never sold or shared with third-party marketers. For data removal requests, email <strong>shalomkeralagkp@gmail.com</strong> or call <strong>+91 73793 25499</strong>.</p>`
      },
      terms: {
        title: 'Terms & Conditions',
        html: `<p>By placing an order at <strong>store.shalomconnect.in</strong>, you agree that all prices are in Indian Rupees (INR) and subject to local availability at our Basharatpur, Gorakhpur store.</p><p style="margin-top:10px;">Fresh Friday/Saturday arrivals (sea fish, kappa, Kerala bananas) and bulk/catering orders require advance confirmation. Official UPI payments are accepted strictly at <strong>7379325499@ybl</strong>.</p>`
      },
      refund: {
        title: 'Return & Refund Policy',
        html: `<p>Unopened, non-perishable packaged groceries, books, and church articles may be exchanged or refunded within <strong>48 hours</strong> of purchase at our Basharatpur counter with the original bill.</p><p style="margin-top:10px;">Perishable items (fresh sea fish, tapioca, bananas) must be inspected at the time of pickup or delivery. Approved UPI refunds are processed within 2–3 business days.</p>`
      },
      shipping: {
        title: 'Shipping & Delivery Policy',
        html: `<p><strong>Store Pickup:</strong> Always FREE from Opposite Chaturvedi Cancer Hospital, Medical College Road, Basharatpur, Gorakhpur (Mon–Sat, 10:00 AM – 8:30 PM).</p><p style="margin-top:10px;"><strong>Gorakhpur Home Delivery:</strong> &lt; 5 km: <strong>₹50</strong> &bull; 5–10 km: <strong>₹80</strong> &bull; &gt; 10 km: <strong>₹120</strong>. Same-day delivery for orders placed before 6:00 PM.</p>`
      }
    };
    const policyModal = document.getElementById('policyModal');
    const policyBackdrop = document.getElementById('policyModalBackdrop');
    const closePolicyModal = () => {
      policyModal?.classList.remove('open');
      policyBackdrop?.classList.remove('visible');
      syncOverlayState();
    };
    document.querySelectorAll('.policy-open-btn').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const key = btn.getAttribute('data-policy');
        const info = policyData[key];
        if (!info) return;
        const t = document.getElementById('policyModalTitle');
        const b = document.getElementById('policyModalBody');
        if (t) t.textContent = info.title;
        if (b) b.innerHTML = info.html;
        policyModal?.classList.add('open');
        policyBackdrop?.classList.add('visible');
        syncOverlayState();
      });
    });
    document.getElementById('closePolicyModalBtn')?.addEventListener('click', closePolicyModal);
    policyBackdrop?.addEventListener('click', closePolicyModal);

    // Sort
    elements.sortSelect?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      state.page = 1;
      renderProducts();
    });

    // Stock Filter Toggle
    elements.stockFilterToggle?.addEventListener('change', (e) => {
      state.onlyInStock = e.target.checked;
      state.page = 1;
      renderProducts();
    });

    // Cart Drawer triggers
    elements.cartTriggerBtn?.addEventListener('click', openCartDrawer);
    elements.closeCartDrawerBtn?.addEventListener('click', closeCartDrawer);
    elements.cartDrawerBackdrop?.addEventListener('click', closeCartDrawer);
    elements.brandLogoBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      switchView('catalog');
    });

    // Drawer Delivery Radio change
    if (elements.deliverySelectDrawer) {
      elements.deliverySelectDrawer.querySelectorAll('input[name="drawerDelivery"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
          shalomCart.setDeliveryOption(e.target.value);
          handleDeliveryGeoPrompt(e.target.value);
        });
      });
    }

    // Checkout Delivery Radio change
    if (elements.deliveryOptionsContainer) {
      elements.deliveryOptionsContainer.querySelectorAll('input[name="checkoutDelivery"]').forEach(radio => {
        radio.addEventListener('change', (e) => {
          shalomCart.setDeliveryOption(e.target.value);
          handleDeliveryGeoPrompt(e.target.value);
        });
      });
    }

  let pendingCheckoutAfterLogin = false;

  function openBillingCheckoutView() {
    switchView('billing');
    const curDel = shalomCart.fulfillmentMethod === 'pickup'
      ? 'pickup'
      : (shalomCart.selectedDelivery || 'upto5km');
    document.querySelectorAll('input[name="checkoutDelivery"]').forEach(r => {
      r.checked = (r.value === curDel);
    });
    handleDeliveryGeoPrompt(curDel, false);
    const session = getCustomerSession();
    if (session) {
      if (document.getElementById('billingName')) document.getElementById('billingName').value = session.name || '';
      if (document.getElementById('billingPhone')) document.getElementById('billingPhone').value = session.phone || '';
      if (document.getElementById('billingEmail') && session.email) document.getElementById('billingEmail').value = session.email;
    }
  }

  // Proceed to Checkout (Require Sign-In / Sign-Up only here)
    elements.proceedToCheckoutBtn?.addEventListener('click', () => {
      if (shalomCart.items.length === 0) {
        showToast('Your kart is empty. Please add items first.', 'error');
        return;
      }
      closeCartDrawer();
      const session = getCustomerSession();
      if (!session || !session.phone) {
        pendingCheckoutAfterLogin = true;
        showToast('Please Sign In or Sign Up to continue to checkout.', 'info');
        openCustomerLoginModal();
        return;
      }
      openBillingCheckoutView();
    });

    // Back buttons
    elements.backToCatalogBtn?.addEventListener('click', () => switchView('catalog'));
    elements.backToBillingBtn?.addEventListener('click', () => switchView('billing'));
    elements.backToShopBtn?.addEventListener('click', () => switchView('catalog'));

    // Billing Form Submission
    elements.billingForm?.addEventListener('submit', (e) => {
      e.preventDefault();

      if (shalomCart.items.length === 0) {
        showToast('Your kart is empty! Please add items to order.', 'error');
        switchView('catalog');
        return;
      }

      const formData = {
        customerName: document.getElementById('billingName')?.value,
        phone: document.getElementById('billingPhone')?.value,
        email: document.getElementById('billingEmail')?.value,
        lat: document.getElementById('billingLat')?.value || '',
        lng: document.getElementById('billingLng')?.value || '',
        mapsUrl: document.getElementById('billingMapsUrl')?.value || ''
      };

      const activeDelivery = shalomCart.fulfillmentMethod === 'pickup'
        ? 'pickup'
        : (shalomCart.selectedDelivery || 'upto5km');
      const validation = shalomBilling.validateBillingDetails(formData, activeDelivery);

      document.querySelectorAll('.field-error-msg').forEach(el => el.textContent = '');
      document.querySelectorAll('.input-control').forEach(el => el.classList.remove('has-error'));

      if (!validation.isValid) {
        Object.entries(validation.errors).forEach(([field, msg]) => {
          const errEl = document.getElementById(`${field}Error`);
          const inputEl = document.getElementById(`billing${field.charAt(0).toUpperCase() + field.slice(1)}`) ||
                          document.getElementById('billingMapsUrl');
          if (errEl) errEl.textContent = msg;
          if (inputEl) inputEl.classList.add('has-error');
        });
        showToast('Please check the required billing details.', 'error');
        return;
      }

      const order = shalomBilling.createOrder(formData, shalomCart);
      startUpiPaymentFlow(order);
    });

    // Simulate UPI Payment Button — strictly disabled in production
    const isLocalDevHost = (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (elements.simulatePaymentBtn) {
      if (isLocalDevHost) {
        elements.simulatePaymentBtn.style.display = '';
        elements.simulatePaymentBtn.disabled = false;
        elements.simulatePaymentBtn.addEventListener('click', () => {
          elements.simulatePaymentBtn.disabled = true;
          elements.simulatePaymentBtn.innerHTML = `
            <span class="spinner-inline"></span>
            <span>Simulating Bank UPI Approval for 7379325499@ybl...</span>
          `;

          setTimeout(() => {
            elements.simulatePaymentBtn.disabled = false;
            elements.simulatePaymentBtn.innerHTML = `
              <span>✓ Instant UPI Simulation (Local Dev Only)</span>
            `;
            finalizePaymentAndShowInvoice();
          }, 1300);
        });
      } else {
        elements.simulatePaymentBtn.style.display = 'none';
        elements.simulatePaymentBtn.disabled = true;
      }
    }

    // Manual Verify UTR Button
    elements.manualVerifyBtn?.addEventListener('click', () => {
      const utr = (elements.utrInput?.value || '').trim();
      if (utr.length < 6) {
        showToast('Please enter a valid 12-digit UPI UTR / Ref number from your bank app.', 'error');
        return;
      }
      finalizePaymentAndShowInvoice(utr);
    });

    // Print & Download buttons
    elements.printInvoiceBtn?.addEventListener('click', () => window.print());
    elements.downloadInvoiceBtn?.addEventListener('click', () => window.print());

    // Orders modal
    elements.navOrdersBtn?.addEventListener('click', (e) => {
      e.preventDefault();
      openOrdersModal();
    });

    // Customer Access Gate Form (Name, Phone & Address Sign-In & Device Persistence)
    const gateForm = document.getElementById('customerAccessGateForm');
    gateForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const nameInput = document.getElementById('gateCustName');
      const phoneInput = document.getElementById('gateCustPhone');
      const addrInput = document.getElementById('gateCustAddress');

      const nameErr = document.getElementById('gateCustNameError');
      const phoneErr = document.getElementById('gateCustPhoneError');
      const addrErr = document.getElementById('gateCustAddressError');

      if (nameErr) nameErr.textContent = '';
      if (phoneErr) phoneErr.textContent = '';
      if (addrErr) addrErr.textContent = '';

      const name = (nameInput?.value || '').trim();
      const rawPhone = (phoneInput?.value || '').trim();
      const cleanPhone = rawPhone.replace(/\D/g, '').slice(-10);
      const address = (addrInput?.value || '').trim();

      let hasError = false;

      if (!name || name.length < 2) {
        if (nameErr) nameErr.textContent = 'Please enter your full name.';
        nameInput?.focus();
        hasError = true;
      } else if (cleanPhone.length !== 10) {
        if (phoneErr) phoneErr.textContent = 'Please enter a valid 10-digit Indian mobile number.';
        phoneInput?.focus();
        hasError = true;
      } else if (!address || address.length < 5) {
        if (addrErr) addrErr.textContent = 'Please enter your delivery address (House/Flat, Street, Area).';
        addrInput?.focus();
        hasError = true;
      }

      if (hasError) return;

      const submitBtn = document.getElementById('gateSubmitBtn');
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span>Saving to your device...</span>';
      }

      setTimeout(() => {
        saveCustomerSession(name, cleanPhone, address, true);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = '<span>Enter Store & Start Shopping (പ്രവേശിക്കുക) →</span>';
        }
        showToast(`🎉 Welcome to Shalom Stores, ${name}! Your profile is stored on this device.`, 'success');
      }, 250);
    });

    // Customer WhatsApp Cloud OTP Login
    elements.custLoginForm?.addEventListener('submit', handleCustRequestOtp);
    document.getElementById('custOtpForm')?.addEventListener('submit', handleCustVerifyOtp);
    document.getElementById('editCustPhoneBtn')?.addEventListener('click', () => {
      if (activeOtpState.timerInterval) clearInterval(activeOtpState.timerInterval);
      const s1 = document.getElementById('custLoginStep1');
      const s2 = document.getElementById('custLoginStep2');
      if (s1) s1.style.display = 'block';
      if (s2) s2.style.display = 'none';
      elements.custPhoneInput?.focus();
    });
    document.getElementById('resendOtpBtn')?.addEventListener('click', (e) => {
      e.preventDefault();
      handleCustRequestOtp();
    });
    document.getElementById('custOtpInput')?.addEventListener('input', (e) => {
      if (e.target.value.trim().length === 6) {
        handleCustVerifyOtp();
      }
    });

    elements.closeCustLoginBtn?.addEventListener('click', closeCustomerLoginModal);
    elements.custLoginBackdrop?.addEventListener('click', closeCustomerLoginModal);

    // Mobile Camera Barcode Scanner
    elements.btnMobileScan?.addEventListener('click', openMobileScanner);
    elements.floatingScanFab?.addEventListener('click', openMobileScanner);
    elements.drawerScanAddBtn?.addEventListener('click', () => {
      closeCartDrawer();
      openMobileScanner();
    });
    elements.closeMobileScannerBtn?.addEventListener('click', closeMobileScanner);
    elements.mobileScannerBackdrop?.addEventListener('click', closeMobileScanner);
    elements.flipCameraBtn?.addEventListener('click', toggleMobileCamera);

    // Manual Barcode / SKU fallback entry form inside scanner modal
    elements.scannerManualForm?.addEventListener('submit', (e) => {
      e.preventDefault();
      const code = (elements.scannerManualInput?.value || '').trim();
      if (!code) return;
      onBarcodeScanned(code);
      if (elements.scannerManualInput) elements.scannerManualInput.value = '';
    });

    // Modal close events
    elements.closeQuickViewBtn?.addEventListener('click', closeQuickView);
    elements.quickViewBackdrop?.addEventListener('click', closeQuickView);
    elements.closeOrdersModalBtn?.addEventListener('click', closeOrdersModal);
    elements.ordersModalBackdrop?.addEventListener('click', closeOrdersModal);
  }

  // =========================================================================
  // INVENTORY MANAGEMENT LOGIC
  // =========================================================================

  const STOCK_STORAGE_KEY = 'shalom_live_stock_v1';

  function loadStockOverrides() {
    try {
      const saved = localStorage.getItem(STOCK_STORAGE_KEY);
      if (!saved) return;
      const overrides = JSON.parse(saved);
      SHALOM_PRODUCTS.forEach(p => {
        if (overrides[p.id] !== undefined) {
          const val = (typeof overrides[p.id] === 'object' && overrides[p.id] !== null)
            ? Number(overrides[p.id].stock)
            : Number(overrides[p.id]);
          if (!isNaN(val)) {
            p.stock = Math.max(0, val);
            p.inStock = p.stock > 0;
          }
        }
      });
    } catch (e) {
      console.warn('Failed to load stock overrides', e);
    }
  }

  async function syncStockFromCloud() {
    try {
      const [stockResp, delResp] = await Promise.all([
        fetch('https://adonaibroadcast-11095.firebaseio.com/stock.json', { cache: 'no-store' }),
        fetch('https://adonaibroadcast-11095.firebaseio.com/deleted_products.json', { cache: 'no-store' }).catch(() => null)
      ]);
      if (delResp && delResp.ok) {
        const delData = await delResp.json();
        if (delData && typeof delData === 'object') {
          const delIds = new Set(Object.keys(delData).filter(k => delData[k]));
          localStorage.setItem('shalom_deleted_products_v1', JSON.stringify(Array.from(delIds)));
          for (let i = SHALOM_PRODUCTS.length - 1; i >= 0; i--) {
            if (delIds.has(SHALOM_PRODUCTS[i].id)) SHALOM_PRODUCTS.splice(i, 1);
          }
        }
      }
      if (!stockResp.ok) return;
      const cloudStock = await stockResp.json();
      if (!cloudStock || typeof cloudStock !== 'object') return;

      const overrides = {};
      try {
        const saved = localStorage.getItem(STOCK_STORAGE_KEY);
        if (saved) Object.assign(overrides, JSON.parse(saved));
      } catch (e) {}

      let changed = false;
      const productById = new Map(SHALOM_PRODUCTS.map(p => [p.id, p]));
      Object.keys(cloudStock).forEach(pid => {
        const entry = cloudStock[pid];
        const qty = (typeof entry === 'object' && entry !== null) ? Number(entry.stock) : Number(entry);
        if (!isNaN(qty)) {
          overrides[pid] = Math.max(0, qty);
          changed = true;
        }
        const prod = productById.get(pid);
        if (prod && entry && typeof entry === 'object') {
          if (!prod.barcode && entry.barcode) prod.barcode = String(entry.barcode).trim();
          if (!prod.sku && entry.sku) prod.sku = String(entry.sku).trim();
        }
      });

      if (changed) {
        localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(overrides));
        loadStockOverrides();
        renderCategoryBar();
        renderProducts();
      }
    } catch (e) {
      console.warn('Cloud stock sync skipped (offline):', e);
    }
  }

  function saveStockOverrides() {
    try {
      const overrides = {};
      SHALOM_PRODUCTS.forEach(p => {
        overrides[p.id] = p.stock;
      });
      localStorage.setItem(STOCK_STORAGE_KEY, JSON.stringify(overrides));
    } catch (e) {
      console.warn('Failed to save stock overrides', e);
    }
  }

  function deductStockOnOrder(order) {
    if (!order || !order.items) return;
    let anyChanged = false;

    order.items.forEach(orderItem => {
      const p = SHALOM_PRODUCTS.find(prod => prod.id === orderItem.id || prod.name === orderItem.name);
      if (p) {
        const qty = orderItem.quantity || 1;
        p.stock = Math.max(0, p.stock - qty);
        p.inStock = p.stock > 0;
        anyChanged = true;
      }
    });

    if (anyChanged) {
      saveStockOverrides();
      renderProducts();
      console.log('Real-time inventory updated for order:', order.orderId);
    }
  }

  init();

// Global Geo-Location Helpers for Delivery Orders
window.onManualMapsUrlInput = function (val) {
  const previewEl = document.getElementById('geoMapPreviewLink');
  const trimmed = (val || '').trim();
  if (previewEl) {
    if (trimmed.startsWith('http')) {
      previewEl.style.display = 'block';
      previewEl.innerHTML = `<a href="${trimmed}" target="_blank" style="color: #0369a1; font-weight: 700; text-decoration: underline;">🗺️ Open Location Link in Google Maps ↗</a>`;
    } else {
      previewEl.style.display = 'none';
    }
  }
};

window.handleDeliveryGeoPrompt = function (deliveryCode, autoRequest = true) {
  const box = document.getElementById('geoLocationBox');
  if (!box) return;
  const isDelivery = deliveryCode && deliveryCode !== 'pickup';
  box.style.display = isDelivery ? 'block' : 'none';
  if (isDelivery && autoRequest && !document.getElementById('billingLat')?.value) {
    window.captureDeliveryGeolocation(true);
  }
};

window.captureDeliveryGeolocation = function (silent = false) {
  const statusEl = document.getElementById('geoStatusText');
  const previewEl = document.getElementById('geoMapPreviewLink');
  const latEl = document.getElementById('billingLat');
  const lngEl = document.getElementById('billingLng');
  const urlEl = document.getElementById('billingMapsUrl');

  if (!navigator.geolocation) {
    if (statusEl) statusEl.textContent = 'GPS not supported on this device. Please enter full address & landmark below.';
    return;
  }

  if (statusEl) statusEl.textContent = '📡 Detecting your delivery GPS coordinates...';

  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude.toFixed(6);
      const lng = pos.coords.longitude.toFixed(6);
      const mapsUrl = `https://maps.google.com/?q=${lat},${lng}`;
      if (latEl) latEl.value = lat;
      if (lngEl) lngEl.value = lng;
      if (urlEl) urlEl.value = mapsUrl;
      if (statusEl) statusEl.innerHTML = `✅ Location captured: <strong>${lat}, ${lng}</strong> (Will be sent to billing staff)`;
      if (previewEl) {
        previewEl.style.display = 'block';
        previewEl.innerHTML = `<a href="${mapsUrl}" target="_blank" style="color: #0369a1; font-weight: 700; text-decoration: underline;">🗺️ Verify Pin on Google Maps ↗</a>`;
      }
      if (!silent && typeof showToast === 'function') {
        showToast('Delivery GPS location attached to your order!', 'success');
      }
    },
    () => {
      if (statusEl) {
        statusEl.textContent = 'Location permission declined or unavailable. You can tap "Share GPS Location" to retry or enter landmark below.';
      }
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
};

});
