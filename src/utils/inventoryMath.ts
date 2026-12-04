import type { RecipeItem, InventoryRecord } from '@/types/domain';

export interface ProductionEstimateResult {
  maxUnits: number;
  limitingIngredient: {
    ingredientId: string;
    name: string;
    available: number;
    requiredPerUnit: number;
    unit: string;
  } | null;
  breakdown: Array<{
    ingredientId: string;
    name: string;
    unit: string;
    available: number;
    requiredPerUnit: number;
    possibleUnits: number;
  }>;
}

export interface TargetProductionPlan {
  targetUnits: number;
  feasible: boolean;
  requirements: Array<{
    ingredientId: string;
    name: string;
    unit: string;
    requiredTotal: number;
    available: number;
    shortfall: number;
  }>;
}

/**
 * Calcula cuántas unidades de un producto se pueden producir según el inventario disponible
 * y cuál ingrediente actúa como factor limitante.
 */
export function calculateProductionCapacity(
  recipeItems: RecipeItem[],
  inventoryByIngredient: Map<string, InventoryRecord>
): ProductionEstimateResult {
  const mandatory = recipeItems.filter((item) => !item.is_optional && item.quantity > 0);
  if (mandatory.length === 0) {
    return { maxUnits: 0, limitingIngredient: null, breakdown: [] };
  }

  let maxUnits = Number.POSITIVE_INFINITY;
  let limitingIngredient: ProductionEstimateResult['limitingIngredient'] = null;
  const breakdown: ProductionEstimateResult['breakdown'] = [];

  for (const item of mandatory) {
    const inv = inventoryByIngredient.get(item.ingredient_id);
    const available = Math.max(0, (inv?.current_stock ?? 0) - (inv?.committed_stock ?? 0));
    const requiredPerUnit = item.quantity * (item.waste_factor || 1);
    const possibleUnits = requiredPerUnit > 0 ? Math.floor(available / requiredPerUnit) : 0;
    const name = item.ingredient?.name ?? inv?.ingredient?.name ?? 'Ingrediente';

    breakdown.push({
      ingredientId: item.ingredient_id,
      name,
      unit: item.unit,
      available,
      requiredPerUnit,
      possibleUnits,
    });

    if (possibleUnits < maxUnits) {
      maxUnits = possibleUnits;
      limitingIngredient = {
        ingredientId: item.ingredient_id,
        name,
        available,
        requiredPerUnit,
        unit: item.unit,
      };
    }
  }

  return {
    maxUnits: Number.isFinite(maxUnits) ? maxUnits : 0,
    limitingIngredient,
    breakdown,
  };
}

/**
 * Simula el consumo estimado antes de confirmar la producción de N unidades.
 */
export function simulateTargetProduction(
  targetUnits: number,
  recipeItems: RecipeItem[],
  inventoryByIngredient: Map<string, InventoryRecord>
): TargetProductionPlan {
  const safeUnits = Math.max(0, Math.floor(targetUnits));
  const requirements = recipeItems
    .filter((item) => !item.is_optional && item.quantity > 0)
    .map((item) => {
      const inv = inventoryByIngredient.get(item.ingredient_id);
      const available = Math.max(0, (inv?.current_stock ?? 0) - (inv?.committed_stock ?? 0));
      const requiredTotal = Number((safeUnits * item.quantity * (item.waste_factor || 1)).toFixed(3));
      const shortfall = Math.max(0, Number((requiredTotal - available).toFixed(3)));
      return {
        ingredientId: item.ingredient_id,
        name: item.ingredient?.name ?? inv?.ingredient?.name ?? 'Ingrediente',
        unit: item.unit,
        requiredTotal,
        available,
        shortfall,
      };
    });

  return {
    targetUnits: safeUnits,
    feasible: requirements.every((r) => r.shortfall === 0),
    requirements,
  };
}

/**
 * Calcula costo de receta, margen y porcentaje de margen.
 */
export function calculateRecipeMargin(
  salePrice: number,
  recipeItems: Array<{ quantity: number; waste_factor?: number; is_optional?: boolean; unit_cost: number }>
): { recipeCost: number; marginAmount: number; marginPercent: number } {
  const recipeCost = recipeItems
    .filter((i) => !i.is_optional)
    .reduce((sum, i) => sum + i.quantity * (i.waste_factor ?? 1) * i.unit_cost, 0);
  const roundedCost = Number(recipeCost.toFixed(2));
  const marginAmount = Number((salePrice - roundedCost).toFixed(2));
  const marginPercent = salePrice > 0 ? Number(((marginAmount / salePrice) * 100).toFixed(2)) : 0;
  return { recipeCost: roundedCost, marginAmount, marginPercent };
}
