export type VerificationMethods = {
  dns_txt?: { record: string; type: string; value: string };
  file?: { url: string; contents: string };
};

export type ScanStepStatus = "pending" | "running" | "completed" | "failed" | "skipped";

export type ScanStep = {
  id: string;
  label: string;
  status: ScanStepStatus;
  detail?: string | null;
};

export type SeverityCounts = {
  critical: number;
  high: number;
  medium: number;
  low: number;
  info: number;
};

export type Finding = {
  title: string;
  what: string;
  why: string;
  fix: string;
  affected_url?: string;
  evidence?: string | null;
  code?: string;
  confidence_note?: string;
  confirmed?: boolean;
  severity?: string;
};

export type ScanResult = {
  scan_id?: string;
  status: "queued" | "running" | "done" | "incomplete" | "error";
  domain?: string;
  out_of_scope?: string[];
  progress?: number;
  steps?: ScanStep[];
  logs?: string[];
  routes_discovered?: number;
  routes_list?: string[];
  checks_completed?: number;
  checks_failed?: number;
  checks_skipped?: number;
  findings?: Finding[];
  explained?: Finding[];
  severity_counts?: SeverityCounts;
  posture?: string;
  report?: string | null;
  error?: string | null;
  timestamp?: string;
};

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...options?.headers },
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.detail || payload.message || `Request failed (${response.status})`);
  }
  return payload as T;
}

export const scanApi = {
  startVerification: (domain: string) =>
    request<{ domain: string; token: string; methods: VerificationMethods }>("/verify/start", {
      method: "POST",
      body: JSON.stringify({ domain }),
    }),
  checkVerification: (domain: string) =>
    request<{ domain: string; verified: boolean; method?: string; note?: string }>(
      "/verify/check",
      {
        method: "POST",
        body: JSON.stringify({ domain }),
      },
    ),
  startScan: (domain: string, out_of_scope: string[]) =>
    request<{ scan_id: string; status: string; scan_token: string }>("/scan", {
      method: "POST",
      body: JSON.stringify({ domain, out_of_scope, active_scan: true }),
    }),
  getScan: (scanId: string, scanToken: string) =>
    request<ScanResult>(`/scan/${encodeURIComponent(scanId)}`, {
      headers: { "X-Scan-Token": scanToken },
    }),
  exportReport: (scanId: string, scanToken: string) =>
    request<Record<string, unknown>>(`/scan/${encodeURIComponent(scanId)}/export`, {
      headers: { "X-Scan-Token": scanToken },
    }),
};
