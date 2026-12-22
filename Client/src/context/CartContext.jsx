import React, { createContext, useContext, useState, useEffect } from 'react';

const CartContext = createContext();

export const formatColorLabel = (color, fallback = 'Navy Blue') => {
  if (!color) return fallback;
  if (typeof color === 'object' && color !== null) {
    return String(color.name || color.hex || fallback);
  }
  return String(color);
};

export const CartProvider = ({ children }) => {
  // Load Cart from localStorage (never pre-populate with mock products)
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('anr_cart');
      const parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((item) => item && typeof item === 'object')
        .map((item) => ({
          ...item,
          color: formatColorLabel(item.color),
          size: item.size ? String(item.size) : 'M',
          pocket: item.pocket ? String(item.pocket) : '',
          quantity: Math.max(1, Number(item.quantity) || 1),
        }));
    } catch {
      return [];
    }
  });

  // Load Wishlist from localStorage
  const [wishlistItems, setWishlistItems] = useState(() => {
    try {
      const saved = localStorage.getItem('anr_wishlist');
      const parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && typeof item === 'object' && item.id != null);
    } catch {
      return [];
    }
  });

  // Current logged in customer state
  const [currentUser, setCurrentUser] = useState(() => {
    try {
      const saved = localStorage.getItem('anr_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  // Persist cart
  useEffect(() => {
    try {
      localStorage.setItem('anr_cart', JSON.stringify(cartItems));
    } catch (e) {
      console.warn('Cart persistence error:', e);
    }
  }, [cartItems]);

  // Persist wishlist
  useEffect(() => {
    try {
      localStorage.setItem('anr_wishlist', JSON.stringify(wishlistItems));
    } catch (e) {
      console.warn('Wishlist persistence error:', e);
    }
  }, [wishlistItems]);

  const loginUser = (userData) => {
    setCurrentUser(userData);
    try {
      localStorage.setItem('anr_user', JSON.stringify(userData));
    } catch (e) {
      console.warn('User storage error:', e);
    }
  };

  const logoutUser = () => {
    setCurrentUser(null);
    try {
      localStorage.removeItem('anr_user');
      // Drop the API token too, otherwise the next person on this device stays authorised
      localStorage.removeItem('anr_token');
    } catch (e) {
      console.warn('User storage removal error:', e);
    }
  };

  const addToCart = (product, selectedColor = "Navy Blue", selectedSize = "M", quantity = 1, embroidery = null, pocket = '') => {
    const safeColor = formatColorLabel(selectedColor);
    const safePocket = pocket ? String(pocket).trim() : '';
    const variantId = product.variantId ?? null;
    const variantAttributes =
      product.variantAttributes && typeof product.variantAttributes === 'object'
        ? product.variantAttributes
        : null;

    setCartItems(prev => {
      const isSameLine = (item) =>
        String(item.id) === String(product.id) &&
        (variantId != null || item.variantId != null
          ? String(item.variantId ?? '') === String(variantId ?? '')
          : true) &&
        item.color === safeColor &&
        item.size === selectedSize &&
        (item.pocket || '') === safePocket &&
        JSON.stringify(item.variantAttributes || null) === JSON.stringify(variantAttributes || null) &&
        JSON.stringify(item.embroidery || null) === JSON.stringify(embroidery || null);

      const existing = prev.find(isSameLine);

      const itemBasePrice = Number(product.price || 1299);
      const embAddon = embroidery?.price || 0;
      const finalItemPrice = itemBasePrice + embAddon;
      const parsedStock = product.stock != null && Number.isFinite(Number(product.stock))
        ? Number(product.stock)
        : null;
      const stockLimit = parsedStock !== null && parsedStock > 0 ? parsedStock : null;

      if (existing) {
        const effectiveMax = stockLimit ?? (existing.maxStock > 0 ? existing.maxStock : null);
        return prev.map(item => {
          if (isSameLine(item)) {
            const nextQty = effectiveMax !== null
              ? Math.min(effectiveMax, item.quantity + quantity)
              : item.quantity + quantity;
            return {
              ...item,
              quantity: Math.max(1, nextQty),
              ...(product.gstRate ? { gstRate: product.gstRate } : {}),
              ...(product.gstType ? { gstType: product.gstType === 'exclusive' ? 'exclusive' : 'inclusive' } : {}),
              ...(effectiveMax !== null ? { maxStock: effectiveMax } : {}),
            };
          }
          return item;
        });
      }

      const safeQty = Math.max(1, quantity);
      const initialQty = stockLimit !== null ? Math.min(stockLimit, safeQty) : safeQty;
      return [...prev, {
        id: product.id,
        variantId,
        variantAttributes,
        sku: product.sku || '',
        slug: product.slug || String(product.id),
        name: product.name,
        price: finalItemPrice,
        basePrice: itemBasePrice,
        originalPrice: product.originalPrice,
        color: safeColor,
        size: selectedSize,
        pocket: safePocket,
        quantity: initialQty,
        ...(stockLimit !== null ? { maxStock: stockLimit } : {}),
        image: product.image,
        gstRate: product.gstRate || '0%',
        gstType: product.gstType === 'exclusive' ? 'exclusive' : 'inclusive',
        weight: product.weight ?? null,
        length: product.length ?? null,
        breadth: product.breadth ?? null,
        height: product.height ?? null,
        embroidery: embroidery || null
      }];
    });

    setIsCartOpen(true);
  };

  const removeFromCart = (id, color, size, embroidery = null, pocket = '') => {
    const safeColor = formatColorLabel(color);
    const safePocket = pocket ? String(pocket).trim() : '';

    setCartItems(prev => prev.filter(item => !(
      String(item.id) === String(id) &&
      item.color === safeColor &&
      item.size === size &&
      (item.pocket || '') === safePocket &&
      JSON.stringify(item.embroidery || null) === JSON.stringify(embroidery || null)
    )));
  };

  const updateQuantity = (id, color, size, delta, embroidery = null, pocket = '') => {
    const safeColor = formatColorLabel(color);
    const safePocket = pocket ? String(pocket).trim() : '';

    setCartItems(prev => prev.map(item => {
      if (
        String(item.id) === String(id) &&
        item.color === safeColor &&
        item.size === size &&
        (item.pocket || '') === safePocket &&
        JSON.stringify(item.embroidery || null) === JSON.stringify(embroidery || null)
      ) {
        const rawNext = item.quantity + delta;
        const maxStock = item.maxStock != null && Number.isFinite(Number(item.maxStock))
          ? Math.max(1, Number(item.maxStock))
          : null;
        const newQty = maxStock !== null ? Math.min(maxStock, rawNext) : rawNext;
        return newQty > 0 ? { ...item, quantity: newQty } : item;
      }
      return item;
    }));
  };

  const sameLine = (item, id, color, size, pocket, embroidery) =>
    String(item.id) === String(id) &&
    item.color === color &&
    item.size === size &&
    (item.pocket || '') === pocket &&
    JSON.stringify(item.embroidery || null) === JSON.stringify(embroidery || null);

  // Replace (or, with null, remove) the embroidery on one cart line and re-price it
  const updateEmbroidery = (id, color, size, embroidery = null, pocket = '', nextEmbroidery = null) => {
    const safeColor = formatColorLabel(color);
    const safePocket = pocket ? String(pocket).trim() : '';

    setCartItems(prev => {
      const index = prev.findIndex(item => sameLine(item, id, safeColor, size, safePocket, embroidery));
      if (index === -1) return prev;
      const target = prev[index];
      const base = Number(target.basePrice ?? (Number(target.price) - (Number(target.embroidery?.price) || 0)));
      const updated = {
        ...target,
        basePrice: base,
        price: base + (Number(nextEmbroidery?.price) || 0),
        embroidery: nextEmbroidery || null
      };
      // If the edited line now matches another line exactly, fold the two together
      const twin = prev.findIndex((item, i) => i !== index && sameLine(item, id, safeColor, size, safePocket, updated.embroidery));
      if (twin !== -1) {
        return prev
          .map((item, i) => (i === twin ? { ...item, quantity: item.quantity + updated.quantity } : item))
          .filter((_, i) => i !== index);
      }
      return prev.map((item, i) => (i === index ? updated : item));
    });
  };

  // Bring every embroidered line in step with the current Admin prices.
  // `priceOf(embroidery)` returns the charge for one garment.
  const repriceEmbroidery = (priceOf) => {
    setCartItems(prev => {
      let changed = false;
      const next = prev.map(item => {
        if (!item.embroidery) return item;
        const current = Number(item.embroidery.price) || 0;
        const fresh = Number(priceOf(item.embroidery)) || 0;
        if (fresh === current) return item;
        changed = true;
        const base = Number(item.basePrice ?? (Number(item.price) - current));
        return { ...item, basePrice: base, price: base + fresh, embroidery: { ...item.embroidery, price: fresh } };
      });
      return changed ? next : prev;
    });
  };

  const clearCart = () => {
    setCartItems([]);
  };

  // Wishlist actions
  const addToWishlist = (product) => {
    if (!product || product.id == null) return;
    setWishlistItems(prev => {
      if (prev.some(p => String(p.id) === String(product.id))) return prev;
      return [...prev, product];
    });
  };

  const removeFromWishlist = (productId) => {
    if (productId == null) return;
    setWishlistItems(prev => prev.filter(p => String(p.id) !== String(productId)));
  };

  const isInWishlist = (productId) => {
    if (productId == null) return false;
    return wishlistItems.some(p => String(p.id) === String(productId));
  };

  const toggleWishlist = (product) => {
    if (!product || product.id == null) return;
    if (isInWishlist(product.id)) {
      removeFromWishlist(product.id);
    } else {
      addToWishlist(product);
    }
  };

  const cartCount = cartItems.length;
  const totalItems = cartItems.reduce((acc, item) => acc + item.quantity, 0);
  const subtotal = cartItems.reduce((acc, item) => acc + (item.price * item.quantity), 0);
  const wishlistCount = wishlistItems.length;

  return (
    <CartContext.Provider value={{
      cartItems,
      addToCart,
      removeFromCart,
      updateQuantity,
      updateEmbroidery,
      repriceEmbroidery,
      clearCart,
      cartCount,
      totalItems,
      subtotal,
      isCartOpen,
      setIsCartOpen,
      wishlistItems,
      wishlistCount,
      addToWishlist,
      removeFromWishlist,
      isInWishlist,
      toggleWishlist,
      currentUser,
      loginUser,
      logoutUser,
      searchQuery,
      setSearchQuery
    }}>
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => useContext(CartContext);