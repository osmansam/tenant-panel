export interface DomainScope { tenantId: string; projectId: string; tenantSlug: string; projectSlug: string }
export interface DomainObservation { status: 'unknown' | 'pending' | 'ready' | 'error'; checkedAt: string; source?: string; errorCode?: string }
export interface DomainDNSRecord { type: string; name: string; value: string }
export interface ProjectDomain {
  id: string; tenantId: string; projectId: string; hostname: string;
  status: 'pending' | 'active' | 'failed' | 'removing'; operationState: string;
  version: number; isPrimary: boolean;
  ownershipStatus: DomainObservation; providerOwnershipStatus: DomainObservation;
  dnsStatus: DomainObservation; tlsStatus: DomainObservation; routingStatus: DomainObservation;
  challenge: DomainDNSRecord; dnsRecords: DomainDNSRecord[];
  autoCheckCount: number; autoCheckDeadline: string; reservationExpiresAt: string;
  createdAt: string; updatedAt: string; lastCheckedAt?: string; nextCheckAt?: string;
  nextAttemptAt?: string; verifiedAt?: string; lastErrorCode?: string; error?: string;
}
export interface ProjectDomainPage { items: ProjectDomain[]; total: number; page: number; limit: number; allowance: { projectLimit: number; tenantLimit: number }; platformHostname?: string }
