export interface LaborLineInput {
  id: string;
  category: string;
  baseCostRate: number;
  fteCount: number;
  annualHours: number;
  escalation: number; // e.g. 0.03 for 3%
  poolAssignments: string[];
}

export interface NonLaborLineInput {
  id: string;
  category: string;
  unitCost: number;
  quantity: number;
  escalation: number;
  poolAssignments: string[];
}

export interface IndirectPool {
  id: string;
  name: string;
  percentage: number; // e.g. 0.35 for 35%
  allocationBase: 'direct_labor' | 'direct_labor_fringe' | 'total_direct' | 'total_cost_input' | string;
  applicationOrder: number;
}

export interface FeePolicy {
  methodology: 'markup_on_cost' | 'margin_on_price';
  percentage: number; // e.g. 0.08 for 8%
}

export interface PricingResult {
  totalDirectLabor: number;
  totalDirectNonLabor: number;
  totalDirectCost: number;
  indirectCosts: Record<string, number>;
  totalIndirectCost: number;
  totalCost: number;
  feeAmount: number;
  proposedPrice: number;
  marginPercentage: number;
  costWrap: number;
  sellWrap: number;
  laborLinesOutput: any[];
}

export function calculateScenario(
  laborLines: LaborLineInput[],
  nonLaborLines: NonLaborLineInput[],
  indirectPools: IndirectPool[],
  feePolicy: FeePolicy
): PricingResult {
  // Sort pools by application order
  const sortedPools = [...indirectPools].sort((a, b) => a.applicationOrder - b.applicationOrder);
  
  let totalDirectLabor = 0;
  let totalDirectNonLabor = 0;
  
  const laborLinesOutput = laborLines.map(line => {
    const totalHours = line.fteCount * line.annualHours;
    // For simplicity in this demo engine, we'll calculate Year 1 cost.
    // In a full engine, we'd calculate per period.
    const directLaborCost = line.baseCostRate * totalHours;
    totalDirectLabor += directLaborCost;
    
    return {
      ...line,
      totalHours,
      directLaborCost
    };
  });

  nonLaborLines.forEach(line => {
    totalDirectNonLabor += line.unitCost * line.quantity;
  });

  const totalDirectCost = totalDirectLabor + totalDirectNonLabor;
  
  const indirectCosts: Record<string, number> = {};
  let totalIndirectCost = 0;

  // Simple base accumulator
  // In a robust system, we would track bases dynamically per line
  // This engine tracks at the aggregate level for this scenario.
  
  // Track bases
  let currentCostInput = totalDirectCost;
  let laborCostAccumulator = totalDirectLabor;
  
  for (const pool of sortedPools) {
    let poolBaseAmount = 0;
    if (pool.allocationBase === 'direct_labor') {
      poolBaseAmount = totalDirectLabor;
    } else if (pool.allocationBase === 'direct_labor_fringe') {
       poolBaseAmount = laborCostAccumulator;
    } else if (pool.allocationBase === 'total_cost_input') {
      poolBaseAmount = currentCostInput;
    } else if (pool.allocationBase === 'total_direct') {
      poolBaseAmount = totalDirectCost;
    }
    
    const poolCost = poolBaseAmount * pool.percentage;
    indirectCosts[pool.id] = poolCost;
    totalIndirectCost += poolCost;
    currentCostInput += poolCost;
    
    if (pool.allocationBase === 'direct_labor' || pool.allocationBase === 'direct_labor_fringe') {
      laborCostAccumulator += poolCost;
    }
  }

  const totalCost = totalDirectCost + totalIndirectCost;
  
  let feeAmount = 0;
  let proposedPrice = 0;
  
  if (feePolicy.methodology === 'markup_on_cost') {
    feeAmount = totalCost * feePolicy.percentage;
    proposedPrice = totalCost + feeAmount;
  } else if (feePolicy.methodology === 'margin_on_price') {
    if (feePolicy.percentage >= 1) {
      throw new Error("Margin percentage must be less than 1 (100%)");
    }
    proposedPrice = totalCost / (1 - feePolicy.percentage);
    feeAmount = proposedPrice - totalCost;
  }

  const marginPercentage = proposedPrice > 0 ? (feeAmount / proposedPrice) : 0;
  const costWrap = totalDirectLabor > 0 ? (totalCost / totalDirectLabor) : 0;
  const sellWrap = totalDirectLabor > 0 ? (proposedPrice / totalDirectLabor) : 0;

  return {
    totalDirectLabor,
    totalDirectNonLabor,
    totalDirectCost,
    indirectCosts,
    totalIndirectCost,
    totalCost,
    feeAmount,
    proposedPrice,
    marginPercentage,
    costWrap,
    sellWrap,
    laborLinesOutput
  };
}
