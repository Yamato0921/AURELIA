import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { CartItem, ModifierOption, Product, ProductVariant } from '@/types/domain';

interface CartContextValue {
  items: CartItem[];
  totalCount: number;
  subtotal: number;
  addItem: (params: {
    product: Product;
    variant: ProductVariant | null;
    selectedModifiers: ModifierOption[];
    quantity: number;
    notes: string;
  }) => void;
  updateQuantity: (cartKey: string, quantity: number) => void;
  removeItem: (cartKey: string) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartItem[]>([]);

  const addItem = useCallback(
    (params: {
      product: Product;
      variant: ProductVariant | null;
      selectedModifiers: ModifierOption[];
      quantity: number;
      notes: string;
    }) => {
      const modIds = params.selectedModifiers
        .map((m) => m.id)
        .sort()
        .join(',');
      const cartKey = `${params.product.id}::${params.variant?.id ?? 'base'}::${modIds}::${params.notes.trim()}`;

      setItems((prev) => {
        const existing = prev.find((i) => i.cartKey === cartKey);
        if (existing) {
          return prev.map((i) =>
            i.cartKey === cartKey ? { ...i, quantity: i.quantity + params.quantity } : i
          );
        }
        return [...prev, { ...params, cartKey }];
      });
    },
    []
  );

  const updateQuantity = useCallback((cartKey: string, quantity: number) => {
    setItems((prev) =>
      quantity <= 0
        ? prev.filter((i) => i.cartKey !== cartKey)
        : prev.map((i) => (i.cartKey === cartKey ? { ...i, quantity } : i))
    );
  }, []);

  const removeItem = useCallback((cartKey: string) => {
    setItems((prev) => prev.filter((i) => i.cartKey !== cartKey));
  }, []);

  const clearCart = useCallback(() => setItems([]), []);

  const totalCount = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);

  const subtotal = useMemo(
    () =>
      items.reduce((sum, item) => {
        const base = item.product.promo_price ?? item.product.price;
        const variantDelta = item.variant?.price_delta ?? 0;
        const modsDelta = item.selectedModifiers.reduce((mSum, m) => mSum + m.price_delta, 0);
        return sum + (base + variantDelta + modsDelta) * item.quantity;
      }, 0),
    [items]
  );

  return (
    <CartContext.Provider value={{ items, totalCount, subtotal, addItem, updateQuantity, removeItem, clearCart }}>
      {children}
    </CartContext.Provider>
  );
};

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart debe usarse dentro de CartProvider');
  return ctx;
}
