import React, { createContext, useContext, useState, useEffect } from 'react';

import { fetchProductBySlug } from '../services/api';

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

      const itemBasePrice = Number(product.price ?? 1299);
      const embAddon = Number(embroidery?.price || 0);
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
              price: finalItemPrice,
              basePrice: itemBasePrice,
              originalPrice: product.originalPrice,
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

  const [offer, setOffer] = useState(null);
  const offerKey = JSON.stringify(cartItems.map(i=>[i.id,i.variantId,i.quantity,i.price]));
  const validOffer = offer?.key === offerKey ? offer : null;
  useEffect(()=>{setOffer(previous=>previous?.key === offerKey ? previous : null);},[offerKey]);

  const [checkingCart,setCheckingCart] = useState(false);
  const [cartWarning,setCartWarning] = useState('');
  useEffect(()=>setCartWarning(''),[cartItems.map(i=>[i.id,i.variantId,i.quantity].join('/')).join(',')]);
  const latestCart = React.useRef(cartItems);
  latestCart.current = cartItems;
  async function checkCart() {
    setCheckingCart(true);
    setCartWarning('');
    try {
      const ids = [...new Set(cartItems.map(i=>String(i.id)))];
      const products = await Promise.all(ids.map(id=>fetchProductBySlug(id)));
      if (latestCart.current !== cartItems) return false;
      let warning = '';
      const required = new Map();
      const updated = cartItems.map(line=>{
        const product = products.find(p=>String(p?.id) === String(line.id));
        const variant = product?.variants?.find(v=>String(v.id) === String(line.variantId));
        const stock = Number((line.variantId ? variant : product)?.stock || 0);
        const key = line.id + '/' + line.variantId;
        const qty = (required.get(key) || 0) + Number(line.quantity);
        required.set(key,qty);
        if (qty > stock) warning = line.name + ' has ' + stock + ' available. Adjust your cart.';
        if (!product || (line.variantId && !variant)) return line;
        const basePrice = Number(variant?.price ?? product.price);
        const price = basePrice + Number(line.embroidery?.price || 0);
        if (price !== Number(line.price) && !warning) warning = 'Prices changed. Review the updated total before continuing.';
        return {...line,basePrice,price,maxStock:stock};
      });
      if (!warning) return true;
      setCartItems(updated);
      setCartWarning(warning);
      return false;
    } catch {
      setCartWarning('Could not verify your cart. Please try again.');
      return false;
    } finally {setCheckingCart(false);}
  }

  const replaceVariant = (line, option) => {
    const { product, size, color, pocket } = option;
    setCartItems(previous => {
      if (!previous.includes(line) || line.embroidery) return previous;
      const rest = previous.filter(item => item !== line);
      const others = rest.filter(item => String(item.id) === String(line.id) && String(item.variantId) === String(product.variantId));
      if (others.reduce((n,item)=>n+Number(item.quantity), Number(line.quantity)) > product.stock) return previous;
      const twin = others.find(item=>!item.embroidery);
      const updated = { ...line, color: formatColorLabel(color), size, pocket,
        variantId: product.variantId, variantAttributes: product.variantAttributes,
        quantity: Number(line.quantity) + Number(twin?.quantity || 0),
        price: product.price, basePrice: product.price, originalPrice: product.originalPrice,
        image: product.image, maxStock: product.stock, sku: product.sku,
        gstRate: product.gstRate, gstType: product.gstType };
      return previous.filter(item=>item !== twin).map(item=>item === line ? updated : item);
    });
  };

  const removeFromCart = line => setCartItems(prev => prev.filter(item => item !== line));

  const updateQuantity = (line, delta) => {
    setCartItems(prev => prev.map(item => {
      if (item !== line) return item;
      const quantity = Number(item.quantity) + delta;
      if (quantity < 1 || (delta > 0 && item.maxStock != null && quantity > item.maxStock)) return item;
      return { ...item, quantity };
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

  const updateWishlistOption = (id, option) => {
    setWishlistItems(prev=>prev.map(item=>String(item.id) === String(id)
      ? {...item, variantId:option.product.variantId, color:option.color, size:option.size}
      : item));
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
      validOffer, setOffer, offerKey,
      addToCart, replaceVariant, checkCart, checkingCart, cartWarning,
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
      removeFromWishlist, updateWishlistOption,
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