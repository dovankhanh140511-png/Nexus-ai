export type EcosystemAppId = 'nexus' | 'forge' | 'athletix';

export type ConsentFlowId =
  | 'nexus_to_forge'
  | 'forge_to_nexus'
  | 'athletix_to_nexus'
  | 'athletix_to_forge';

export type PacketType =
  | 'research_report'
  | 'document_summary'
  | 'comparison_matrix'
  | 'decision_analysis'
  | 'learning_material'
  | 'athletix_performance_report'
  | 'athletix_training_report';

export type ForgeOutputHint = 'none' | 'report' | 'slides' | 'quiz' | 'study_guide';

export type PacketStatus = 'pending' | 'accepted' | 'rejected' | 'revoked';

export type AppReachabilityStatus = 'unconfigured' | 'online' | 'unreachable' | 'checking';

export type AuditAction =
  | 'consent_updated'
  | 'packet_sent'
  | 'packet_accepted'
  | 'packet_rejected'
  | 'packet_revoked'
  | 'app_url_updated'
  | 'profile_synced';

export interface SharedProfile {
  ownerId: string;
  displayName: string;
  email: string;
  photoURL: string;
  preferredLanguage: 'vi' | 'en';
  preferredTheme: 'dark' | 'light';
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SharingConsent {
  ownerId: string;
  flowId: ConsentFlowId;
  sourceApp: EcosystemAppId;
  targetApp: 'nexus' | 'forge';
  enabled: boolean;
  allowStructuredData: boolean;
  allowCitations: boolean;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface EcosystemAppConfig {
  ownerId: string;
  appId: EcosystemAppId;
  appName: string;
  appUrl: string;
  lastStatus: AppReachabilityStatus;
  lastLatencyMs: number | null;
  lastCheckedAt: string;
  createdAt?: string | null;
  updatedAt?: string | null;
}

export interface SharedCitation {
  title?: string;
  url?: string;
  locationRef?: string;
}

export interface SharedPacketMetadata {
  sourceRecordId?: string;
  depth?: string;
  category?: string;
  modelUsed?: string;
  exportedByApp?: string;
}

export interface SharedPacket {
  id: string;
  ownerId: string;
  sourceApp: EcosystemAppId;
  targetApp: 'nexus' | 'forge';
  packetType: PacketType;
  forgeOutputHint: ForgeOutputHint;
  title: string;
  summary: string;
  contentMarkdown: string;
  citations: SharedCitation[];
  metadata: SharedPacketMetadata;
  status: PacketStatus;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface IntegrationAuditLog {
  id: string;
  ownerId: string;
  action: AuditAction;
  sourceApp: EcosystemAppId | 'ecosystem';
  targetApp: EcosystemAppId | 'ecosystem';
  packetId: string;
  packetType: string;
  title: string;
  citationCount: number;
  detail: string;
  createdAt: string | null;
}

export interface SendToForgeDraft {
  packetType: 'research_report' | 'document_summary' | 'comparison_matrix' | 'decision_analysis';
  title: string;
  summary: string;
  contentMarkdown: string;
  citations: SharedCitation[];
  metadata: SharedPacketMetadata;
}

export const ECOSYSTEM_BOUNDS = {
  DISPLAY_NAME_MAX: 120,
  EMAIL_MAX: 200,
  PHOTO_URL_MAX: 500,
  APP_NAME_MAX: 80,
  APP_URL_MAX: 500,
  TITLE_MAX: 200,
  SUMMARY_MAX: 5000,
  MARKDOWN_MAX: 50000,
  CITATIONS_MAX: 50,
  CITATION_TITLE_MAX: 300,
  CITATION_URL_MAX: 1000,
  CITATION_REF_MAX: 120,
  DETAIL_MAX: 500,
  PACKET_TYPE_MAX: 64,
  PACKET_ID_MAX: 128,
} as const;
