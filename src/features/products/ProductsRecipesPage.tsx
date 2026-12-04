import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Trash2, DollarSign } from 'lucide-react';
import { AdminLayout } from '@/components/ui/AdminLayout';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Modal } from '@/components/ui/Modal';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { catalogService } from '@/services/catalogService';
import { inventoryService } from '@/services/inventoryService';
import type { Category, Ingredient, InventoryRecord, Product, Recipe, UnitType } from '@/types/domain';
import { formatCurrency, getFriendlyErrorMessage } from '@/utils/format';
import { calculateProductionCapacity, calculateRecipeMargin } from '@/utils/inventoryMath';

export const ProductsRecipesPage: React.FC = () => {
  const { restaurant, branch, can } = useAuth();
  const { notify } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [inventory, setInventory] = useState<InventoryRecord[]>([]);

  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formName, setFormName] = useState('');
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formPrice, setFormPrice] = useState(0);
  const [formPromoPrice, setFormPromoPrice] = useState('');
  const [formPrepMinutes, setFormPrepMinutes] = useState(15);
  const [formDescription, setFormDescription] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');

  const [recipeModalProduct, setRecipeModalProduct] = useState<Product | null>(null);
  const [recipeItemsDraft, setRecipeItemsDraft] = useState<
    Array<{ ingredient_id: string; quantity: number; unit: UnitType; waste_factor: number }>
  >([]);

  const loadAll = useCallback(async () => {
    if (!restaurant?.id || !branch?.id) return;
    try {
      const [menu, recs, invData] = await Promise.all([
        catalogService.fetchMenuCatalog(restaurant.id),
        inventoryService.fetchRecipes(restaurant.id),
        inventoryService.fetchInventoryOverview(branch.id),
      ]);
      setCategories(menu.categories);
      setProducts(menu.products);
      setRecipes(recs);
      setIngredients(invData.ingredients);
      setInventory(invData.inventory);
    } catch (err) {
      notify('ERROR', 'Error cargando catálogo y recetas', getFriendlyErrorMessage(err));
    }
  }, [branch?.id, notify, restaurant?.id]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const invMap = useMemo(() => new Map(inventory.map((i) => [i.ingredient_id, i])), [inventory]);
  const recipeByProduct = useMemo(() => new Map(recipes.map((r) => [r.product_id, r])), [recipes]);
  const ingredientMap = useMemo(() => new Map(ingredients.map((i) => [i.id, i])), [ingredients]);

  const openProductForm = (prod?: Product) => {
    if (prod) {
      setEditingProduct(prod);
      setFormName(prod.name);
      setFormCategoryId(prod.category_id);
      setFormPrice(prod.price);
      setFormPromoPrice(prod.promo_price ? String(prod.promo_price) : '');
      setFormPrepMinutes(prod.prep_time_minutes);
      setFormDescription(prod.description || '');
      setFormImageUrl(prod.image_url || '');
    } else {
      setEditingProduct(null);
      setFormName('');
      setFormCategoryId(categories[0]?.id || '');
      setFormPrice(25000);
      setFormPromoPrice('');
      setFormPrepMinutes(15);
      setFormDescription('');
      setFormImageUrl('');
    }
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!restaurant?.id) return;
    try {
      await catalogService.saveProduct(restaurant.id, {
        id: editingProduct?.id,
        category_id: formCategoryId,
        name: formName,
        price: Number(formPrice),
        promo_price: formPromoPrice ? Number(formPromoPrice) : null,
        prep_time_minutes: Number(formPrepMinutes),
        description: formDescription,
        image_url: formImageUrl,
      });
      notify('SUCCESS', editingProduct ? 'Producto actualizado' : 'Producto creado');
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo guardar el producto', getFriendlyErrorMessage(err));
    }
  };

  const openRecipeModal = (prod: Product) => {
    const existing = recipeByProduct.get(prod.id);
    setRecipeModalProduct(prod);
    setRecipeItemsDraft(
      existing?.items.map((i) => ({
        ingredient_id: i.ingredient_id,
        quantity: i.quantity,
        unit: i.unit,
        waste_factor: i.waste_factor,
      })) ?? []
    );
  };

  const handleSaveRecipe = async () => {
    if (!restaurant?.id || !recipeModalProduct) return;
    try {
      await inventoryService.saveRecipe({
        restaurantId: restaurant.id,
        productId: recipeModalProduct.id,
        yieldQuantity: 1,
        yieldUnit: 'unidad',
        items: recipeItemsDraft,
      });
      notify('SUCCESS', `Receta de ${recipeModalProduct.name} guardada`);
      setRecipeModalProduct(null);
      await loadAll();
    } catch (err) {
      notify('ERROR', 'No se pudo guardar la receta', getFriendlyErrorMessage(err));
    }
  };

  return (
    <AdminLayout
      title="Menú Digital, Recetas (BOM) & Costos"
      subtitle="Control de precios, ingredientes consumidos por plato y margen bruto real"
      actions={
        can('products.write') && (
          <button
            type="button"
            onClick={() => openProductForm()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 to-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950"
          >
            <Plus className="h-4 w-4" /> Nuevo producto
          </button>
        )
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {products.map((prod) => {
          const rec = recipeByProduct.get(prod.id);
          const margin = calculateRecipeMargin(
            prod.promo_price ?? prod.price,
            (rec?.items ?? []).map((i) => ({
              quantity: i.quantity,
              waste_factor: i.waste_factor,
              is_optional: i.is_optional,
              unit_cost: ingredientMap.get(i.ingredient_id)?.unit_cost ?? 0,
            }))
          );
          const capacity = rec ? calculateProductionCapacity(rec.items, invMap) : null;

          return (
            <Card key={prod.id} className="flex flex-col justify-between space-y-4">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h2 className="font-semibold text-stone-100">{prod.name}</h2>
                    <p className="text-xs text-slate-400">
                      {categories.find((c) => c.id === prod.category_id)?.name}
                    </p>
                  </div>
                  <Badge tone={prod.is_available ? 'emerald' : 'rose'}>
                    {prod.is_available ? 'Disponible' : 'Agotado'}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-xl bg-white/5 p-3 text-xs">
                  <div>
                    <p className="text-slate-400">Precio venta</p>
                    <p className="font-bold text-amber-200">
                      {formatCurrency(prod.promo_price ?? prod.price, restaurant?.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Costo receta</p>
                    <p className="font-semibold text-stone-100">
                      {formatCurrency(margin.recipeCost, restaurant?.currency)}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Margen bruto</p>
                    <p className="font-semibold text-emerald-300">
                      {formatCurrency(margin.marginAmount, restaurant?.currency)} ({margin.marginPercent}%)
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-400">Stock producible</p>
                    <p className="font-semibold text-indigo-200">
                      {capacity ? `${capacity.maxUnits} und.` : 'Sin receta'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="flex gap-2">
                {can('products.write') && (
                  <>
                    <button
                      type="button"
                      onClick={() => openProductForm(prod)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 py-2 text-xs font-medium text-stone-100 hover:bg-white/15"
                    >
                      <DollarSign className="h-3.5 w-3.5" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => openRecipeModal(prod)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500/20 border border-indigo-400/30 py-2 text-xs font-medium text-indigo-100 hover:bg-indigo-500/30"
                    >
                      <BookOpen className="h-3.5 w-3.5" /> Receta ({rec?.items.length ?? 0})
                    </button>
                  </>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {/* Modal Producto */}
      <Modal
        open={productModalOpen}
        onClose={() => setProductModalOpen(false)}
        title={editingProduct ? `Editar ${editingProduct.name}` : 'Nuevo producto'}
      >
        <form onSubmit={handleSaveProduct} className="space-y-3.5">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Nombre</label>
            <input
              required
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Categoría</label>
              <select
                value={formCategoryId}
                onChange={(e) => setFormCategoryId(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-stone-100"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Prep. (min)</label>
              <input
                type="number"
                min={1}
                required
                value={formPrepMinutes}
                onChange={(e) => setFormPrepMinutes(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Precio regular</label>
              <input
                type="number"
                min={0}
                required
                value={formPrice}
                onChange={(e) => setFormPrice(Number(e.target.value))}
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Precio promocional</label>
              <input
                type="number"
                min={0}
                value={formPromoPrice}
                onChange={(e) => setFormPromoPrice(e.target.value)}
                placeholder="Opcional"
                className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Descripción</label>
            <textarea
              rows={2}
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">URL de imagen</label>
            <input
              value={formImageUrl}
              onChange={(e) => setFormImageUrl(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-stone-100"
            />
          </div>
          <button type="submit" className="w-full rounded-xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950">
            Guardar producto
          </button>
        </form>
      </Modal>

      {/* Modal Receta / BOM */}
      <Modal
        open={Boolean(recipeModalProduct)}
        onClose={() => setRecipeModalProduct(null)}
        title={`Receta / BOM — ${recipeModalProduct?.name || ''}`}
        subtitle="Define cuánto inventario descuenta cada unidad vendida"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4">
          {recipeItemsDraft.map((item, idx) => (
            <div key={idx} className="grid grid-cols-12 gap-2 items-center rounded-xl bg-white/5 p-2.5">
              <select
                value={item.ingredient_id}
                onChange={(e) => {
                  const ing = ingredientMap.get(e.target.value);
                  setRecipeItemsDraft((prev) =>
                    prev.map((row, i) =>
                      i === idx ? { ...row, ingredient_id: e.target.value, unit: ing?.unit ?? row.unit } : row
                    )
                  );
                }}
                className="col-span-6 rounded-lg border border-white/10 bg-slate-900 px-2.5 py-1.5 text-xs text-stone-100"
              >
                {ingredients.map((ing) => (
                  <option key={ing.id} value={ing.id}>
                    {ing.name} ({ing.unit})
                  </option>
                ))}
              </select>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={item.quantity}
                onChange={(e) =>
                  setRecipeItemsDraft((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, quantity: Number(e.target.value) } : row))
                  )
                }
                className="col-span-3 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1.5 text-xs text-stone-100"
              />
              <span className="col-span-2 text-xs text-slate-400 text-center">{item.unit}</span>
              <button
                type="button"
                onClick={() => setRecipeItemsDraft((prev) => prev.filter((_, i) => i !== idx))}
                className="col-span-1 flex justify-center text-rose-400 hover:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}

          <button
            type="button"
            onClick={() => {
              const first = ingredients[0];
              if (!first) return;
              setRecipeItemsDraft((prev) => [
                ...prev,
                { ingredient_id: first.id, quantity: 1, unit: first.unit, waste_factor: 1 },
              ]);
            }}
            className="w-full rounded-xl border border-dashed border-white/20 py-2 text-xs font-medium text-indigo-200 hover:bg-white/5"
          >
            + Agregar ingrediente a la receta
          </button>

          <button
            type="button"
            onClick={handleSaveRecipe}
            className="w-full rounded-xl bg-emerald-500 py-2.5 text-sm font-bold text-slate-950"
          >
            Guardar receta BOM
          </button>
        </div>
      </Modal>
    </AdminLayout>
  );
};
