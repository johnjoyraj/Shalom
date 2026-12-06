/**
 * Shalom Kerala Stores - Cart State Management
 * Handles additions, quantity controls, delivery options (Store Pickup, <5km: ₹50, 5-10km: ₹80, >10km: ₹120),
 * Per-item GST slabs (0%, 5%, 12%, 18%, 28%), CGST/SGST 50/50 split, and paise-safe 2-decimal rounding.
 */

class ShalomCart {
  constructor() {
    this.storageKey = 'shalom_kerala_cart_v2';
    this.couponKey = 'shalom_kerala_applied_coupon';
    this.deliveryKey = 'shalom_kerala_delivery_option_v2';
    this.deliveryMethodKey = 'shalom_kerala_fulfillment_method'; // 'pickup' | 'delivery'
    
    this.items = this.loadCart();
    this.appliedCoupon = this.loadCoupon();
    this.fulfillmentMethod = this.loadFulfillmentMethod(); // Default 'pickup'
    this.selectedDelivery = this.loadDelivery(); // 'upto5km' (₹50), '5to10km' (₹80), 'above10km' (₹120)

    this.listeners = [];
  }

  loadCart() {
    try {
      const saved = localStorage.getItem(this.storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  }

  saveCart() {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.items));
    } catch (e) {
      console.warn('Error saving cart', e);
    }
    this.notify();
  }

  loadCoupon() {
    try {
      const saved = localStorage.getItem(this.couponKey);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  }

  saveCoupon(coupon) {
    this.appliedCoupon = coupon;
    if (coupon) {
      localStorage.setItem(this.couponKey, JSON.stringify(coupon));
    } else {
      localStorage.removeItem(this.couponKey);
    }
    this.notify();
  }

  loadFulfillmentMethod() {
    try {
      const saved = localStorage.getItem(this.deliveryMethodKey);
      return saved || 'pickup'; // Default Store Pickup (₹0)
    } catch (e) {
      return 'pickup';
    }
  }

  setFulfillmentMethod(method) {
    this.fulfillmentMethod = method === 'delivery' ? 'delivery' : 'pickup';
    try {
      localStorage.setItem(this.deliveryMethodKey, this.fulfillmentMethod);
    } catch (e) {}
    this.notify();
  }

  loadDelivery() {
    try {
      const saved = localStorage.getItem(this.deliveryKey);
      // Support legacy 'upto10km'
      if (saved === 'upto10km') return '5to10km';
      return saved || 'upto5km';
    } catch (e) {
      return 'upto5km';
    }
  }

  setDeliveryOption(optionId) {
    if (optionId === 'pickup') {
      this.fulfillmentMethod = 'pickup';
    } else {
      this.fulfillmentMethod = 'delivery';
      this.selectedDelivery = optionId;
    }
    try {
      localStorage.setItem(this.deliveryMethodKey, this.fulfillmentMethod);
      localStorage.setItem(this.deliveryKey, this.selectedDelivery);
    } catch (e) {}
    this.notify();
  }

  subscribe(listener) {
    this.listeners.push(listener);
    listener(this);
  }

  notify() {
    this.listeners.forEach(fn => fn(this));
  }

  addItem(product, quantity = 1) {
    const cartItemId = `cart_${product.id}`;
    const existingIndex = this.items.findIndex(item => item.cartItemId === cartItemId);

    let rawGst = Number(product.gstRate);
    if (isNaN(rawGst) || rawGst < 0) rawGst = 0;
    // Normalize percentage (e.g., 0.12 or 12 -> 12)
    if (rawGst > 0 && rawGst <= 1) rawGst = Math.round(rawGst * 100);

    // Books and Bibles are exempt from GST in India
    if (product.category === 'books-bibles' || (product.name && product.name.toLowerCase().includes('bible'))) {
      rawGst = 0;
    }

    const priceIncludesGst = product.priceIncludesGst !== undefined ? Boolean(product.priceIncludesGst) : true;

    if (existingIndex > -1) {
      this.items[existingIndex].quantity += quantity;
    } else {
      this.items.push({
        cartItemId,
        productId: product.id,
        code: product.code || '',
        name: product.name,
        category: product.category,
        categoryName: product.categoryName,
        subCategory: product.subCategory || '',
        image: product.image,
        unitPrice: Number(product.price) || 0,
        mrp: Number(product.mrp) || Number(product.price) || 0,
        gstRate: rawGst, // 0, 5, 12, 18, 28
        priceIncludesGst: priceIncludesGst,
        quantity: quantity
      });
    }

    this.saveCart();
    this.playChimeSound();
    return true;
  }

  updateQuantity(cartItemId, delta) {
    const item = this.items.find(i => i.cartItemId === cartItemId);
    if (!item) return;

    item.quantity += delta;
    if (item.quantity <= 0) {
      this.removeItem(cartItemId);
    } else {
      this.saveCart();
    }
  }

  removeItem(cartItemId) {
    this.items = this.items.filter(i => i.cartItemId !== cartItemId);
    this.saveCart();
  }

  clear() {
    this.items = [];
    this.saveCart();
  }

  getTotals() {
    const itemCount = this.items.reduce((sum, item) => sum + item.quantity, 0);

    // Calculate per-item amounts and GST slabs
    let taxableTotal = 0;
    let totalGst = 0;
    let itemsTotal = 0;
    const slabBreakdown = {
      0: { taxable: 0, gst: 0, cgst: 0, sgst: 0 },
      5: { taxable: 0, gst: 0, cgst: 0, sgst: 0 },
      12: { taxable: 0, gst: 0, cgst: 0, sgst: 0 },
      18: { taxable: 0, gst: 0, cgst: 0, sgst: 0 },
      28: { taxable: 0, gst: 0, cgst: 0, sgst: 0 }
    };

    this.items.forEach(item => {
      const linePrice = item.unitPrice * item.quantity;
      const rate = [0, 5, 12, 18, 28].includes(item.gstRate) ? item.gstRate : 0;
      let lineTaxable = 0;
      let lineTax = 0;

      if (item.priceIncludesGst) {
        // MRP inclusive: Price = Taxable + (Taxable * rate / 100)
        // Taxable = Price / (1 + rate / 100)
        if (rate === 0) {
          lineTaxable = linePrice;
          lineTax = 0;
        } else {
          lineTaxable = Math.round((linePrice / (1 + rate / 100)) * 100) / 100;
          lineTax = Math.round((linePrice - lineTaxable) * 100) / 100;
        }
        itemsTotal += linePrice;
      } else {
        // Tax-exclusive
        lineTaxable = linePrice;
        lineTax = Math.round((linePrice * (rate / 100)) * 100) / 100;
        itemsTotal += linePrice + lineTax;
      }

      taxableTotal += lineTaxable;
      totalGst += lineTax;

      if (!slabBreakdown[rate]) {
        slabBreakdown[rate] = { taxable: 0, gst: 0, cgst: 0, sgst: 0 };
      }
      slabBreakdown[rate].taxable += lineTaxable;
      slabBreakdown[rate].gst += lineTax;
    });

    // Compute CGST and SGST per slab (50/50 split)
    Object.keys(slabBreakdown).forEach(slabKey => {
      const slab = slabBreakdown[slabKey];
      slab.taxable = Math.round(slab.taxable * 100) / 100;
      slab.gst = Math.round(slab.gst * 100) / 100;
      slab.cgst = Math.round((slab.gst / 2) * 100) / 100;
      slab.sgst = Math.round((slab.gst - slab.cgst) * 100) / 100;
    });

    taxableTotal = Math.round(taxableTotal * 100) / 100;
    totalGst = Math.round(totalGst * 100) / 100;
    const cgstTotal = Math.round((totalGst / 2) * 100) / 100;
    const sgstTotal = Math.round((totalGst - cgstTotal) * 100) / 100;

    // Subtotal displayed in UI: sum of item line prices (or taxable total)
    const subtotal = Math.round(itemsTotal * 100) / 100;

    // Delivery Fee:
    // Delivery zones:
    // - Store Pickup: ₹0
    // - < 5 km: ₹50
    // - 5–10 km: ₹80
    // - > 10 km: ₹120
    let deliveryFee = 0;
    let deliveryLabel = "Store Pickup (Free)";

    if (itemCount === 0) {
      deliveryFee = 0;
      deliveryLabel = "Cart is Empty";
    } else if (this.fulfillmentMethod === 'pickup') {
      deliveryFee = 0;
      deliveryLabel = "Store Pickup (Free)";
    } else {
      if (this.selectedDelivery === '5to10km') {
        deliveryFee = 80;
        deliveryLabel = "Home Delivery 5–10 km (₹80)";
      } else if (this.selectedDelivery === 'above10km') {
        deliveryFee = 120;
        deliveryLabel = "Home Delivery > 10 km (₹120)";
      } else {
        // Default < 5 km
        deliveryFee = 50;
        deliveryLabel = "Home Delivery < 5 km (₹50)";
      }
    }

    const grandTotal = Math.round((itemsTotal + deliveryFee) * 100) / 100;

    return {
      subtotal,
      taxableTotal,
      itemCount,
      discount: 0,
      couponMessage: '',
      fulfillmentMethod: this.fulfillmentMethod,
      selectedDelivery: this.selectedDelivery,
      deliveryLabel,
      deliveryFee,
      isFreeDelivery: deliveryFee === 0,
      gst: totalGst,
      cgst: cgstTotal,
      sgst: sgstTotal,
      slabBreakdown,
      grandTotal,
      appliedCoupon: null
    };
  }

  applyCouponCode(code) {
    return { success: false, message: 'Discount codes are disabled.' };
  }

  removeCoupon() {
    this.appliedCoupon = null;
  }

  playChimeSound() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, now);
      osc.frequency.exponentialRampToValueAtTime(880.00, now + 0.12);

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.35);
    } catch (e) {}
  }
}

// Global cart instance
const shalomCart = new ShalomCart();
