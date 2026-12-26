import { z } from "zod";

export const clientInput = z.object({ name: z.string().trim().min(2).max(120), phone: z.string().trim().max(20).optional(), email: z.union([z.email(), z.literal("")]).optional(), address: z.string().trim().max(500).optional() });
export const vendorInput = z.object({ name: z.string().trim().min(2).max(120), type: z.enum(["SUPPLIER", "CONTRACTOR", "LABOUR_CONTRACTOR", "TRANSPORTER", "EQUIPMENT_PROVIDER", "SERVICE_PROVIDER"]), phone: z.string().trim().max(20).optional(), gstNumber: z.string().trim().max(20).optional() });
export const projectInput = z.object({ name: z.string().trim().min(2).max(160), code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9-]+$/), clientId: z.string().min(1), district: z.string().trim().max(80).optional(), address: z.string().trim().max(500).optional(), contractValue: z.string(), estimatedCost: z.string(), status: z.enum(["LEAD", "PLANNING", "NOT_STARTED", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "HANDED_OVER", "CANCELLED"]) });
export const categoryInput = z.object({ name: z.string().trim().min(2).max(80), parentId: z.string().optional() });
export const accountInput = z.object({ name: z.string().trim().min(2).max(100), type: z.enum(["CASH", "BANK", "UPI"]), openingBalance: z.string() });
export const expenseInput = z.object({
  projectId: z.string().min(1), vendorId: z.string().optional(), payeeName: z.string().trim().max(120).optional(), categoryId: z.string().min(1), projectStageId: z.string().optional(),
  date: z.iso.date(), description: z.string().trim().max(500).optional(), amount: z.string(), taxAmount: z.string().optional(), invoiceNumber: z.string().trim().max(80).optional(), invoiceDate: z.union([z.iso.date(), z.literal("")]).optional(), notes: z.string().trim().max(2000).optional(),
  initialPayment: z.enum(["UNPAID", "PAID"]), paymentMethod: z.enum(["CASH", "UPI", "BANK_TRANSFER", "CHEQUE", "CREDIT", "OTHER"]), accountId: z.string().optional(),
});
