export type IssueType = 'Production Issue' | 'Handling / Warehouse Issue';

export type SyncStatus = 'synced' | 'pending_add' | 'pending_delete';

export interface DamageRecord {
  ID: string;
  Date: string; // YYYY-MM-DD (Asia/Colombo)
  Item_Code: string;
  Item_Description: string;
  Quantity: number;
  Issue_Type: IssueType;
  Verified_By: string;
  Remarks: string;
  Logged_At?: string;
  /** Local-only sync metadata; not sent to Google Sheets columns */
  syncStatus?: SyncStatus;
  createdAt?: string;
}

export interface SkuItem {
  code: string;
  description: string;
  prodClass?: string;
  uom?: string;
  smallestUom?: string;
  caseUom?: string;
  eachPerCase?: string;
  activeStatus?: string;
  updatedAt?: string;
  source?: 'default' | 'imported' | 'cloud' | 'manual';
}

export interface SheetConfig {
  apiUrl: string;
  apiToken: string;
  source: 'localStorage' | 'env' | 'none';
}

export type AdminRole = 'Super Admin' | 'Admin';

export type AdminStatus = 'Active' | 'Disabled';

export interface AdminUser {
  username: string;
  role: AdminRole;
  pin: string;
  status: AdminStatus;
  createdAt: string;
  syncStatus?: 'synced' | 'pending_upsert' | 'pending_delete';
}

export type RetentionWindow = '7d' | '30d' | '60d' | 'all';

export type ExportIssueFilter =
  | 'All Issues'
  | 'Production Issue Only - Factory Claim'
  | 'Handling Issue Only';
