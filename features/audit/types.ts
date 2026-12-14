export interface LiveAuditLog {
  id: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
  userName: string;
  userEmail: string;
  userRole: string;
}
