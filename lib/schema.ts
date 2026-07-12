import { z } from "zod";

export const ConfidenceLevelSchema = z.enum(["High", "Medium", "Low", "Insufficient data"]);
export type ConfidenceLevel = z.infer<typeof ConfidenceLevelSchema>;

export const EvidenceTypeSchema = z.enum([
  "confirmed_fact",
  "inferred_conclusion",
  "estimated_public_data",
  "user_provided_context",
  "model_assumption",
  "gap"
]);
export type EvidenceType = z.infer<typeof EvidenceTypeSchema>;

export const EvidenceItemSchema = z.object({
  id: z.string(),
  type: EvidenceTypeSchema,
  statement: z.string(),
  sourceLabel: z.string().optional(),
  sourceDocumentId: z.string().optional(),
  sourcePage: z.number().optional(),
  sourceUrl: z.string().optional(),
  confidence: ConfidenceLevelSchema,
  ptwImplication: z.string().optional(),
});
export type EvidenceItem = z.infer<typeof EvidenceItemSchema>;

export const BaseAgentArtifactSchema = z.object({
  agentName: z.string(),
  opportunityRunId: z.string(),
  summary: z.string(),
  confirmedFacts: z.array(EvidenceItemSchema),
  inferredFindings: z.array(EvidenceItemSchema),
  estimatedFigures: z.array(EvidenceItemSchema),
  gaps: z.array(EvidenceItemSchema),
  assumptions: z.array(EvidenceItemSchema),
  risks: z.array(EvidenceItemSchema),
  ptwImplications: z.array(z.string()),
  confidenceLevel: ConfidenceLevelSchema,
  recommendedNextActions: z.array(z.string()),
});
export type BaseAgentArtifact = z.infer<typeof BaseAgentArtifactSchema>;

// Agent 1: Deal Intelligence
export const DealIntelligenceSchema = BaseAgentArtifactSchema.extend({
  agency: z.string(),
  scope: z.string(),
  contractType: z.string(),
  vehicle: z.string(),
  evaluationPosture: z.string(),
  pricingInstructions: z.string(),
  dueDates: z.string(),
  incumbentClues: z.string(),
  competitorSignals: z.string(),
  missingFields: z.array(z.string()),
  initialPtwRelevance: z.string(),
});

// Agent 2: Competitive Landscape
export const CompetitorProfileSchema = z.object({
  name: z.string(),
  confirmedVsInferred: z.enum(["Confirmed", "Inferred"]),
  financialStrength: z.string(),
  marginPressure: z.enum(["High", "Medium", "Low", "Unknown"]),
  pricingFlexibility: z.string(),
  likelyBidBehavior: z.string(),
  ptwThreatLevel: z.enum(["High", "Medium", "Low"]),
});

export const CompetitiveLandscapeSchema = BaseAgentArtifactSchema.extend({
  likelyCompetitors: z.array(CompetitorProfileSchema),
});

// Agent 3: Market Benchmark
export const MarketBenchmarkSchema = BaseAgentArtifactSchema.extend({
  comparableAwards: z.string(),
  agencyBuyingHistory: z.string(),
  laborRateSignals: z.string(),
  contractVehicleDynamics: z.string(),
  budgetAndSpendTrends: z.string(),
  pricingRangeIndicators: z.string(),
  marketPressureSignals: z.string(),
});

// Agent 4: Incumbent Assessment
export const IncumbentAssessmentSchema = BaseAgentArtifactSchema.extend({
  incumbentIdentity: z.string(),
  contractHistory: z.string(),
  obligationPatterns: z.string(),
  modificationHistory: z.string(),
  taskOrderTrends: z.string(),
  continuityAdvantage: z.string(),
  performanceRiskIndicators: z.string(),
  classification: z.enum(["Entrenched", "Vulnerable", "Unknown"]),
});

// Master Evidence Package
export const EvidencePackageSchema = z.object({
  opportunityRunId: z.string(),
  validatedDealFacts: z.any().optional(),
  agent1DealSummary: DealIntelligenceSchema.optional(),
  agent2CompetitorAssessment: CompetitiveLandscapeSchema.optional(),
  agent3MarketBenchmarkReport: MarketBenchmarkSchema.optional(),
  agent4IncumbentAssessment: IncumbentAssessmentSchema.optional(),
  normalizedEvidenceItems: z.array(EvidenceItemSchema),
  conflicts: z.array(z.string()),
  gaps: z.array(EvidenceItemSchema),
  assumptions: z.array(EvidenceItemSchema),
  riskFlags: z.array(EvidenceItemSchema),
  confidenceSummary: z.string(),
  recommendedSynthesisConstraints: z.array(z.string()),
});

// Agent 5: PTW Recommendation
export const PtwRecommendationSchema = BaseAgentArtifactSchema.extend({
  recommendedPriceTargetRange: z.object({
    conservative: z.string(),
    competitive: z.string(),
    aggressive: z.string(),
    recommended: z.string(),
  }),
  winCondition: z.string(),
  competitiveRationale: z.string(),
  marketRationale: z.string(),
  incumbentRationale: z.string(),
  pricingRisks: z.array(z.string()),
  intelligenceGaps: z.array(z.string()),
});
