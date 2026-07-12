export interface OpportunityRun {
  opportunityRunId: string;
  userId: string;
  accountId: string;
  opportunityName: string;
  agency: string;
  solicitationNumber: string;
  sourceFiles: string[];
  createdAt: string;
  updatedAt: string;
  runStatus: "Draft" | "Processing" | "NeedsValidation" | "Complete" | "Failed";
  currentStep: number; // 0: Intake, 1: Validation, 2: ParallelEnrichment, 3: EvidenceCheck, 4: Synthesis, 5: Brief
  modelVersion: string;
  promptVersion: string;
  schemaVersion: string;
  validationStatus: "Pending" | "Validating" | "Validated" | "Failed";
  agentStatuses: {
    agent1: "Pending" | "Running" | "Complete" | "Failed";
    agent2: "Pending" | "Running" | "Complete" | "Failed";
    agent3: "Pending" | "Running" | "Complete" | "Failed";
    agent4: "Pending" | "Running" | "Complete" | "Failed";
    agent5: "Pending" | "Running" | "Complete" | "Failed";
  };
  evidencePackageStatus: "Pending" | "Assembled" | "Failed";
  finalBriefStatus: "Pending" | "Generated" | "Failed";
  exportLinks?: { pdf?: string; pptx?: string };
  errorLog?: string[];
}
