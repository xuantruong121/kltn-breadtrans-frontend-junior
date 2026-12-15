import axiosClient from "../axiosClient";
import type { AuditLogRow, AuditQueryParams } from "@/lib/admin/auditLogLogic";

export interface PaginatedAuditLogs {
  items: AuditLogRow[];
  total: number;
  page: number;
  limit: number;
}

export const adminAuditService = {
  list: (params: AuditQueryParams) =>
    axiosClient.get("/admin/audit-logs", { params }) as Promise<PaginatedAuditLogs>,
};
