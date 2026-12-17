import type { PaymentTerms } from "@/domain/types";

export const documentTypes = [
  "Contract",
  "Valuation",
  "Variation",
  "Certificate",
  "Delivery note",
  "Photo",
  "Timesheet",
  "Invoice",
  "Other",
] as const;
export type DocumentType = (typeof documentTypes)[number];

export interface Extraction {
  type?: DocumentType;
  amount?: number;
  amounts: number[]; // All amounts are integer pence
  reference?: string;
  expiry?: string;
  confidence: "high" | "medium" | "low";
  excerpt: string;
  source: string;
  note?: string;
}

export interface Evidence {
  id: string;
  name: string;
  size: number;
  mime: string;
  type: DocumentType;
  requirementId?: string;
  verified: boolean;
  expiry?: string;
  reference?: string;
  amountPence?: number;
  extraction?: Extraction;
}

export interface Requirement {
  id: string;
  label: string;
  type: DocumentType;
  needsExpiry: boolean;
}

export interface Pack {
  id: string;
  revision: number;
  name: string;
  reference: string;
  client: string;
  company: string;
  number: number;
  periodEnd: string;
  submissionDate: string;
  terms: PaymentTerms;
  contractPence: number;
  workPence: number; // Cumulative base work, excluding variations and retention
  retentionPercent: number;
  previousPence: number; // Previous NET certified total, after retention
  claimedPence?: number; // Optional stated amount for comparison
  variations: {
    id: string;
    label: string;
    amountPence: number; // Cumulative value of this variation being claimed
    approved: boolean;
    signed: boolean;
  }[];
  requirements: Requirement[];
  documents: Evidence[];
  feedback: {
    id: string;
    date: string;
    text: string;
    documentId?: string;
    requirementId?: string;
  }[];
  history: { date: string; action: string }[];
  approvedAt?: string;
  approvedBy?: string;
}

export interface Review {
  grossPence: number;
  revisedPence: number;
  retentionPence: number;
  duePence: number;
  variationsPence: number;
  dueDate: string;
  finalDate: string;
  noticeDate: string;
  payLessDate: string;
  applicationDate: string;
  checks: {
    id: string;
    title: string;
    message: string;
    status: "pass" | "warning" | "fail" | "missing";
    target: "project" | "evidence";
    documentId?: string;
  }[];
  passed: number;
  ready: boolean;
}
