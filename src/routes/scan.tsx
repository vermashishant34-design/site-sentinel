import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  Ban,
  Check,
  CheckCircle2,
  Clock3,
  Code2,
  LayoutDashboard,
  ListFilter,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  MinusCircle,
  RefreshCw,
  ScanLine,
  Settings2,
  ShieldCheck,
  Terminal,
  Users,
  XCircle,
} from "lucide-react";
import { scanApi, type Finding, type ScanResult, type ScanStep } from "@/lib/scan-api";

export const Route = createFileRoute("/scan")({
  head: () => ({
    meta: [
      { title: "Run a scan — Firstpass" },
      {
        name: "description",
        content: "Enter your domain, set what's out of scope, and run a Firstpass security scan.",
      },
    ],
  }),
  component: Scan,
});

type Stage = "form" | "scanning" | "report";

const SCAN_STEPS = [
  "Resolving domain",
  "Crawling public routes",
  "Testing for exposed secrets",
  "Checking access control",
  "Compiling report",
];

const CHECK_CATEGORIES = [
  { icon: KeyRound, label: "Exposed keys" },
  { icon: Users, label: "IDOR" },
  { icon: Code2, label: "XSS" },
  { icon: Settings2, label: "Misconfig" },
];

function ScanHeader() {
  return (
    <header className="relative mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
      <Link to="/" className="font-display text-xl font-semibold tracking-tight">
        Firstpass<span className="text-lime/70">.</span>
      </Link>
      <div className="flex items-center gap-3 text-xs text-foreground/60">
        <span className="hidden sm:inline">Security workspace</span>
        <span className="h-1.5 w-1.5 rounded-full bg-lime" />
        <span>Ready to scan</span>
      </div>
    </header>
  );
}

function DarkHero({
  children,
  full = false,
  fade = false,
}: {
  children: React.ReactNode;
  full?: boolean;
  fade?: boolean;
}) {
  return (
    <section
      className={`relative isolate overflow-hidden bg-forest text-foreground ${
        full ? "flex min-h-screen flex-col" : ""
      }`}
    >
      <div className="absolute inset-0 -z-10 bg-grid-dark" aria-hidden="true" />
      <div
        className="absolute -top-40 right-[-10%] -z-10 h-[420px] w-[420px] bg-radial-glow blur-3xl"
        aria-hidden="true"
      />
      {fade && (
        <div
          className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-b from-transparent to-mint"
          aria-hidden="true"
        />
      )}
      <ScanHeader />
      {full ? <div className="flex flex-1 flex-col justify-center">{children}</div> : children}
    </section>
  );
}

function Scan() {
  const [stage, setStage] = useState<Stage>("form");
  const [domain, setDomain] = useState("");
  const [outOfScope, setOutOfScope] = useState("");
  const [scanId, setScanId] = useState<string>();
  const [scanToken, setScanToken] = useState<string>();
  const [scanData, setScanData] = useState<ScanResult>();
  const [findings, setFindings] = useState<Finding[]>([]);
  const [error, setError] = useState<string>();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [verifyInfo, setVerifyInfo] = useState<{
    token: string;
    dnsRecord?: string;
    fileUrl?: string;
  }>();
  const [isExporting, setIsExporting] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    if (stage !== "scanning" || !scanId || !scanToken) return;

    let cancelled = false;
    const poll = async () => {
      try {
        const result = await scanApi.getScan(scanId, scanToken);
        if (cancelled) return;
        setScanData(result);
        if (result.status === "done" || result.status === "incomplete") {
          setFindings(result.findings ?? result.explained ?? []);
          setStage("report");
          navigate({ to: "/scan", search: { scan_id: scanId, view: "report" } as never });
        } else if (result.status === "error") {
          setError(result.error || "The scan could not be completed. Please try again.");
          setStage("form");
        }
      } catch (pollError) {
        if (!cancelled) {
          setError(pollError instanceof Error ? pollError.message : "Unable to check scan status.");
        }
      }
    };

    void poll();
    const interval = window.setInterval(() => void poll(), 1500);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [navigate, scanId, scanToken, stage]);

  const scopeList = outOfScope
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const severityCounts = scanData?.severity_counts ?? {
    critical: findings.filter((f) => f.severity?.toLowerCase() === "critical").length,
    high: findings.filter((f) => f.severity?.toLowerCase() === "high").length,
    medium: findings.filter((f) => f.severity?.toLowerCase() === "medium").length,
    low: findings.filter((f) => f.severity?.toLowerCase() === "low").length,
    info: findings.filter((f) => {
      const s = f.severity?.toLowerCase();
      return s === "info" || s === "informational";
    }).length,
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanDomain = domain.trim();
    if (!cleanDomain) return;
    setError(undefined);
    setIsSubmitting(true);
    try {
      const { scan_id, scan_token } = await scanApi.startScan(cleanDomain, scopeList);
      setScanId(scan_id);
      setScanToken(scan_token);
      setScanData(undefined);
      setStage("scanning");
      navigate({ to: "/scan", search: { scan_id } as never });
    } catch (requestError) {
      const msg =
        requestError instanceof Error ? requestError.message : "Unable to start the scan.";
      if (msg.toLowerCase().includes("not verified")) {
        try {
          const v = await scanApi.startVerification(cleanDomain);
          setVerifyInfo({
            token: v.token,
            dnsRecord: v.methods?.dns_txt?.record,
            fileUrl: v.methods?.file?.url,
          });
          setError("Domain ownership verification is required before scanning.");
        } catch (verifyErr) {
          setError(verifyErr instanceof Error ? verifyErr.message : msg);
        }
      } else {
        setError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleVerifyAndScan() {
    const cleanDomain = domain.trim();
    if (!cleanDomain) return;
    setError(undefined);
    setIsSubmitting(true);
    try {
      const check = await scanApi.checkVerification(cleanDomain);
      if (!check.verified) {
        setError(
          check.note ||
            "Verification token not found yet. Confirm DNS TXT or well-known file and retry.",
        );
        return;
      }
      setVerifyInfo(undefined);
      const { scan_id, scan_token } = await scanApi.startScan(cleanDomain, scopeList);
      setScanId(scan_id);
      setScanToken(scan_token);
      setScanData(undefined);
      setStage("scanning");
      navigate({ to: "/scan", search: { scan_id } as never });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Verification check failed.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleExport() {
    if (!scanId || !scanToken || scanData?.status === "queued" || scanData?.status === "running")
      return;
    setIsExporting(true);
    try {
      const exported = await scanApi.exportReport(scanId, scanToken);
      const blob = new Blob([JSON.stringify(exported, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `firstpass-report-${(scanData?.domain || domain || "scan").replace(/[^a-zA-Z0-9.-]/g, "_")}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to export report.");
    } finally {
      setIsExporting(false);
    }
  }

  function handleReset() {
    setStage("form");
    setScanData(undefined);
    setScanId(undefined);
    setScanToken(undefined);
    setFindings([]);
    setVerifyInfo(undefined);
    setError(undefined);
  }

  return (
    <div
      className={`min-h-screen ${
        stage === "report" ? "bg-mint text-card-foreground" : "bg-forest text-foreground"
      }`}
    >
      {stage === "form" && (
        <DarkHero full>
          <div className="relative mx-auto w-full max-w-6xl px-6 pb-20 pt-8">
            <div className="grid overflow-hidden rounded-[2rem] border border-foreground/10 bg-foreground/[0.035] shadow-glow lg:grid-cols-[0.78fr_1.22fr]">
              <div className="relative overflow-hidden p-7 sm:p-10 lg:p-12">
                <div className="absolute inset-y-0 right-0 w-px bg-foreground/10" />
                <span className="inline-flex items-center gap-2 rounded-full border border-foreground/10 bg-foreground/5 px-3 py-1.5 text-xs font-medium uppercase tracking-[0.18em] text-lime">
                  <ScanLine className="h-3.5 w-3.5" aria-hidden="true" /> 01 / New scan
                </span>
                <h1 className="mt-7 max-w-md text-4xl leading-[1.04] sm:text-5xl">
                  Know what your site exposes.
                </h1>
                <p className="mt-5 max-w-sm text-sm leading-relaxed text-foreground/70">
                  A focused security review for the public app you are shipping today.
                </p>
                <div className="mt-10 space-y-3 border-t border-foreground/10 pt-7">
                  {CHECK_CATEGORIES.map(({ icon: Icon, label }, index) => (
                    <div key={label} className="flex items-center gap-3 text-sm text-foreground/80">
                      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-foreground/5 text-lime">
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <span>{label}</span>
                      <span className="ml-auto text-xs text-foreground/35">0{index + 1}</span>
                    </div>
                  ))}
                </div>
                <p className="mt-10 text-xs text-foreground/45">
                  2,400+ sites scanned &middot; median report in 4 minutes
                </p>
              </div>
              <div className="bg-cream p-7 sm:p-10 lg:p-12">
                <div className="mb-7 flex items-start justify-between gap-4 border-b border-primary/10 pb-6">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Scan target
                    </p>
                    <p className="mt-1 text-sm text-primary/65">
                      Only scan domains you own or are authorized to test.
                    </p>
                  </div>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-lime">
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  </span>
                </div>
                <form className="flex flex-col gap-6" onSubmit={handleSubmit}>
                  <div>
                    <label htmlFor="domain" className="mb-2 block text-sm font-medium text-primary">
                      Domain to scan
                    </label>
                    <div className="flex items-center gap-3 rounded-xl border border-primary/15 bg-mint px-4 py-3.5 transition-colors focus-within:border-primary/45 focus-within:ring-4 focus-within:ring-primary/10">
                      <Globe
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="domain"
                        name="domain"
                        type="text"
                        required
                        value={domain}
                        onChange={(e) => setDomain(e.target.value)}
                        placeholder="yourdomain.com"
                        className="w-full bg-transparent text-sm text-primary placeholder:text-muted-foreground focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="scope" className="mb-2 block text-sm font-medium text-primary">
                      Out of scope{" "}
                      <span className="font-normal text-muted-foreground">(optional)</span>
                    </label>
                    <div className="flex gap-3 rounded-xl border border-primary/15 bg-mint px-4 py-3.5 transition-colors focus-within:border-primary/45 focus-within:ring-4 focus-within:ring-primary/10">
                      <Ban
                        className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <textarea
                        id="scope"
                        name="scope"
                        rows={3}
                        value={outOfScope}
                        onChange={(e) => setOutOfScope(e.target.value)}
                        placeholder={"One path per line, e.g.\n/admin\n/internal-api\n/staging/*"}
                        className="w-full resize-none bg-transparent text-sm text-primary placeholder:text-muted-foreground focus:outline-none"
                      />
                    </div>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Routes and paths listed here won't be touched by the scan.
                    </p>
                  </div>

                  {error && (
                    <p
                      role="alert"
                      className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive"
                    >
                      {error}
                    </p>
                  )}

                  {verifyInfo && (
                    <div className="rounded-xl border border-primary/15 bg-mint p-4 text-xs text-primary">
                      <p className="font-semibold">Verify domain ownership</p>
                      <p className="mt-1 text-primary/75">
                        Add a DNS TXT record on <code>{verifyInfo.dnsRecord}</code> or host{" "}
                        <code>{verifyInfo.fileUrl}</code> with value:
                      </p>
                      <pre className="mt-2 overflow-x-auto rounded-lg bg-primary px-3 py-2 font-mono text-[11px] text-lime">
                        {verifyInfo.token}
                      </pre>
                      <button
                        type="button"
                        onClick={handleVerifyAndScan}
                        disabled={isSubmitting}
                        className="mt-3 inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                      >
                        {isSubmitting ? "Checking…" : "Verify & Start Scan"}
                      </button>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={!domain.trim() || isSubmitting}
                    className="group inline-flex h-12 items-center justify-center gap-2 self-start rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isSubmitting ? "Preparing…" : "Start scan"}
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-foreground">
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </button>
                </form>
                <div className="mt-8 flex items-center gap-3 border-t border-primary/10 pt-6 text-xs text-muted-foreground">
                  <ShieldCheck className="h-4 w-4 text-primary" /> No login pages, private routes,
                  or excluded paths will be tested.
                </div>
              </div>
            </div>
          </div>
        </DarkHero>
      )}

      {stage === "scanning" && (
        <DarkHero full>
          <div className="relative mx-auto w-full max-w-6xl px-6 pb-20 pt-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-lime text-primary shadow-glow">
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
              </span>
              <p className="mt-5 text-xs font-semibold uppercase tracking-[0.18em] text-lime">
                Live security scan
              </p>
              <h1 className="mt-3 text-4xl leading-tight sm:text-5xl">Scanning {domain}</h1>
              <p className="mt-3 text-sm text-foreground/60">
                We are mapping public routes and checking them safely.
              </p>
            </div>

            <div className="mt-10 grid overflow-hidden rounded-[1.75rem] border border-foreground/10 bg-cream shadow-glow lg:grid-cols-[1.05fr_0.95fr]">
              <div className="p-7 text-primary sm:p-9">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Scan activity
                    </p>
                    <p className="mt-1 text-sm text-primary/60">Please keep this tab open.</p>
                  </div>
                  <span className="rounded-full bg-mint px-3 py-1 text-xs font-medium text-primary">
                    {scanData?.status === "done"
                      ? "Complete"
                      : scanData?.status === "incomplete"
                        ? "Incomplete"
                        : scanData?.status === "error"
                          ? "Failed"
                          : scanData?.status === "queued"
                            ? "Queued"
                            : "In progress"}
                  </span>
                </div>
                <div className="mt-8 h-2 overflow-hidden rounded-full bg-mint-deep/60">
                  <div
                    className="h-full rounded-full bg-primary transition-all duration-300"
                    style={{ width: `${scanData?.progress ?? 0}%` }}
                  />
                </div>
                <ul className="mt-8 grid gap-2">
                  {(
                    scanData?.steps ??
                    SCAN_STEPS.map((label, idx) => ({
                      id: `step-${idx}`,
                      label,
                      status: "pending" as const,
                    }))
                  ).map((step: ScanStep) => {
                    const done = step.status === "completed";
                    const active = step.status === "running";
                    const failed = step.status === "failed";
                    const skipped = step.status === "skipped";
                    return (
                      <li
                        key={step.id}
                        className={`flex items-center justify-between rounded-xl px-3 py-3 text-sm ${active ? "bg-mint" : ""}`}
                      >
                        <span className="flex items-center gap-3">
                          <span
                            className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                              done
                                ? "bg-primary text-primary-foreground"
                                : active
                                  ? "bg-lime text-primary"
                                  : failed
                                    ? "bg-destructive text-destructive-foreground"
                                    : "bg-mint-deep text-muted-foreground"
                            }`}
                          >
                            {done ? (
                              <Check className="h-3.5 w-3.5" />
                            ) : active ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : failed ? (
                              <XCircle className="h-3.5 w-3.5" />
                            ) : skipped ? (
                              <MinusCircle className="h-3.5 w-3.5" />
                            ) : (
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            )}
                          </span>
                          <span
                            className={
                              done || active
                                ? "font-medium text-primary"
                                : failed
                                  ? "font-medium text-destructive"
                                  : "text-muted-foreground"
                            }
                          >
                            {step.label}
                          </span>
                        </span>
                        {done && (
                          <CheckCircle2 className="h-4 w-4 text-primary/60" aria-label="Complete" />
                        )}
                        {failed && (
                          <AlertTriangle className="h-4 w-4 text-destructive" aria-label="Failed" />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
              <aside className="border-t border-primary/10 bg-primary p-7 text-primary-foreground sm:p-9 lg:border-l lg:border-t-0">
                <div className="flex items-center justify-between text-lime">
                  <Terminal className="h-5 w-5" aria-hidden="true" />
                  <span className="flex items-center gap-2 text-xs">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-lime" /> LIVE
                  </span>
                </div>
                <div className="mt-7 max-h-44 overflow-y-auto font-mono text-xs leading-7 text-primary-foreground/65">
                  {(scanData?.logs && scanData.logs.length > 0
                    ? scanData.logs
                    : [`> target: ${domain}`, "> waiting for scanner..."]
                  ).map((line, i) => (
                    <div key={`${i}-${line}`}>{line}</div>
                  ))}
                </div>
                <div className="mt-8 border-t border-primary-foreground/10 pt-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary-foreground/45">
                    Current coverage
                  </p>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-primary-foreground/10 p-3">
                      <p className="text-2xl font-semibold text-lime">
                        {scanData?.routes_discovered ?? 0}
                      </p>
                      <p className="mt-1 text-xs text-primary-foreground/55">routes found</p>
                    </div>
                    <div className="rounded-xl bg-primary-foreground/10 p-3">
                      <p className="text-2xl font-semibold text-lime">
                        {(scanData?.steps ?? []).filter((s) => s.status === "completed").length}/
                        {(scanData?.steps ?? SCAN_STEPS).length}
                      </p>
                      <p className="mt-1 text-xs text-primary-foreground/55">steps complete</p>
                    </div>
                  </div>
                  {scopeList.length > 0 && (
                    <p className="mt-5 text-xs text-primary-foreground/55">
                      {scopeList.length} excluded path{scopeList.length > 1 ? "s" : ""} respected.
                    </p>
                  )}
                </div>
              </aside>
            </div>
          </div>
        </DarkHero>
      )}

      {stage === "report" && (
        <main className="min-h-screen bg-mint px-4 py-4 text-card-foreground sm:px-6 sm:py-6">
          <div className="mx-auto min-h-[calc(100vh-3rem)] max-w-[1440px] overflow-hidden rounded-[2rem] border border-primary/10 bg-cream shadow-glow">
            <header className="flex items-center justify-between border-b border-primary/10 px-6 py-5 sm:px-8">
              <Link
                to="/"
                className="font-display text-xl font-semibold tracking-tight text-primary"
              >
                Firstpass<span className="text-lime">.</span>
              </Link>
              <div className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
                <span>Overview</span>
                <span className="rounded-full bg-primary px-4 py-2 text-primary-foreground">
                  Report
                </span>
                <span>Help</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <span className="h-2 w-2 rounded-full bg-lime" />{" "}
                {scanData?.status === "incomplete" ? "Scan incomplete" : "Scan complete"}
              </div>
            </header>
            <div className="grid lg:grid-cols-[220px_1fr]">
              <aside className="border-b border-primary/10 bg-mint/60 p-5 lg:min-h-[720px] lg:border-b-0 lg:border-r lg:p-6">
                <p className="px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                  Workspace
                </p>
                <nav className="mt-4 flex gap-2 overflow-x-auto lg:flex-col">
                  <span className="inline-flex items-center gap-3 whitespace-nowrap rounded-xl bg-primary px-3 py-3 text-sm font-medium text-primary-foreground">
                    <LayoutDashboard className="h-4 w-4" /> Security report
                  </span>
                  <span className="inline-flex items-center gap-3 whitespace-nowrap px-3 py-3 text-sm text-primary/65">
                    <ListFilter className="h-4 w-4" /> All findings{" "}
                    <b className="ml-auto">{findings.length}</b>
                  </span>
                  <span className="inline-flex items-center gap-3 whitespace-nowrap px-3 py-3 text-sm text-primary/65">
                    <ShieldCheck className="h-4 w-4" /> Scan coverage
                  </span>
                </nav>
                <div className="mt-8 rounded-2xl bg-forest p-5 text-foreground">
                  <p className="text-xs text-foreground/55">Scan target</p>
                  <p className="mt-2 break-all text-sm font-medium">{scanData?.domain || domain}</p>
                  <p className="mt-5 border-t border-foreground/10 pt-4 text-xs text-foreground/60">
                    {scanData?.routes_discovered ?? 0} public routes checked
                    <br />
                    {scopeList.length || 0} paths excluded
                    <br />
                    {scanData?.checks_completed ?? 0} completed &middot;{" "}
                    {scanData?.checks_failed ?? 0} failed &middot; {scanData?.checks_skipped ?? 0}{" "}
                    skipped
                  </p>
                </div>
              </aside>
              <section className="min-w-0 p-5 sm:p-8 lg:p-10">
                <div className="flex flex-wrap items-start justify-between gap-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      Security review
                      {scanData?.timestamp
                        ? ` / ${new Date(scanData.timestamp).toLocaleDateString()}`
                        : ""}
                    </p>
                    <h1 className="mt-2 text-3xl text-primary sm:text-4xl">
                      {scanData?.posture || "Security report"}
                    </h1>
                    <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground">
                      {findings.length > 0
                        ? `We found ${findings.length} finding${findings.length === 1 ? "" : "s"} across ${scanData?.routes_discovered ?? 0} discovered routes.`
                        : scanData?.status === "incomplete"
                          ? "The scan did not complete all checks. Partial results cannot confirm that the website is secure."
                          : "No security issues were detected in the checks completed."}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleExport}
                    disabled={
                      isExporting || scanData?.status === "queued" || scanData?.status === "running"
                    }
                    className="inline-flex items-center gap-2 rounded-xl border border-primary/15 px-4 py-2.5 text-sm font-medium text-primary hover:bg-mint/60 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <ArrowDownToLine className="h-4 w-4" />{" "}
                    {isExporting ? "Exporting…" : "Export report"}
                  </button>
                </div>
                <div className="mt-8 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-2xl bg-primary p-5 text-primary-foreground">
                    <p className="text-xs uppercase tracking-wider text-primary-foreground/55">
                      Security posture
                    </p>
                    <p className="mt-6 text-2xl font-semibold text-lime">
                      {scanData?.posture || "Scan incomplete"}
                    </p>
                    <p className="mt-1 text-xs text-primary-foreground/60">
                      {severityCounts.critical} critical &middot; {severityCounts.high} high
                    </p>
                  </div>
                  <div className="rounded-2xl border border-destructive/25 bg-destructive/10 p-5">
                    <p className="text-xs uppercase tracking-wider text-muted-foreground">
                      Critical
                    </p>
                    <p className="mt-5 text-4xl font-semibold text-destructive">
                      {severityCounts.critical}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">fix immediately</p>
                  </div>
                  <div className="rounded-2xl bg-[#e7e3ff] p-5">
                    <p className="text-xs uppercase tracking-wider text-primary/55">High risk</p>
                    <p className="mt-5 text-4xl font-semibold text-primary">
                      {severityCounts.high}
                    </p>
                    <p className="mt-1 text-xs text-primary/60">
                      {severityCounts.medium} medium &middot; {severityCounts.low} low &middot;{" "}
                      {severityCounts.info} info
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#ffe0aa] p-5">
                    <p className="text-xs uppercase tracking-wider text-primary/55">Coverage</p>
                    <p className="mt-5 text-4xl font-semibold text-primary">{findings.length}</p>
                    <p className="mt-1 text-xs text-primary/60">
                      total findings &middot; {scanData?.checks_completed ?? 0} checks done
                    </p>
                  </div>
                </div>
                <div className="mt-9 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                      <FileText className="h-3.5 w-3.5" /> Finding queue
                    </p>
                    <h2 className="mt-1 text-2xl text-primary">Fix these first</h2>
                  </div>
                  <p className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock3 className="h-3.5 w-3.5" />{" "}
                    {scanData?.timestamp
                      ? new Date(scanData.timestamp).toLocaleTimeString()
                      : "Generated just now"}
                  </p>
                </div>
                {findings.length === 0 ? (
                  <div className="mt-5 rounded-2xl border border-primary/10 bg-white/60 p-6 text-primary">
                    {scanData?.status === "incomplete" ? (
                      <>
                        <p className="text-sm font-medium">The scan did not complete all checks.</p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Partial results cannot confirm that the website is secure. Review failed
                          checks and re-run the scan.
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-medium">
                          No security issues were detected in the checks completed.
                        </p>
                        <p className="mt-2 text-xs text-muted-foreground">
                          Passing these checks does not guarantee that the website is completely
                          secure.
                        </p>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="mt-5 grid gap-4 md:grid-cols-2">
                    {findings.map((finding, index) => {
                      const severity = finding.severity || "Unrated";
                      const critical = severity.toLowerCase() === "critical";
                      return (
                        <article
                          key={`${finding.title}-${index}`}
                          className={`rounded-2xl border p-5 transition-transform hover:-translate-y-0.5 ${critical ? "border-forest bg-forest text-foreground" : "border-primary/10 bg-white/60 text-primary"}`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <span
                              className={`flex h-10 w-10 items-center justify-center rounded-xl ${critical ? "bg-lime text-primary" : index % 2 ? "bg-[#e7e3ff]" : "bg-[#ffe0aa]"}`}
                            >
                              <ShieldCheck className="h-4 w-4" />
                            </span>
                            <span
                              className={`rounded-full px-3 py-1 text-xs font-semibold ${critical ? "bg-destructive text-destructive-foreground" : "bg-primary/10 text-primary"}`}
                            >
                              {severity}
                            </span>
                          </div>
                          <h3 className="mt-5 text-lg">{finding.title}</h3>
                          {finding.affected_url && (
                            <p
                              className={`mt-1 break-all font-mono text-xs ${critical ? "text-foreground/60" : "text-primary/60"}`}
                            >
                              {finding.affected_url}
                            </p>
                          )}
                          <p
                            className={`mt-4 text-sm leading-relaxed ${critical ? "text-foreground/75" : "text-primary/70"}`}
                          >
                            <b>What:</b> {finding.what}
                            <br />
                            <b>Why:</b> {finding.why}
                          </p>
                          {finding.evidence && (
                            <pre
                              className={`mt-3 overflow-x-auto rounded-lg p-2.5 font-mono text-xs ${critical ? "bg-primary/40 text-lime" : "bg-mint text-primary"}`}
                            >
                              {finding.evidence}
                            </pre>
                          )}
                          <div
                            className={`mt-5 border-t pt-4 text-xs leading-relaxed ${critical ? "border-foreground/10 text-foreground/75" : "border-primary/10 text-primary/75"}`}
                          >
                            <b className={critical ? "text-lime" : "text-primary"}>Fix:</b>
                            <br />
                            {finding.fix}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
                <div className="mt-8 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground"
                  >
                    <RefreshCw className="h-4 w-4" /> Scan another site
                  </button>
                  <Link
                    to="/"
                    className="inline-flex h-11 items-center rounded-xl border border-primary/15 px-5 text-sm font-medium text-primary"
                  >
                    Back to home
                  </Link>
                </div>
              </section>
            </div>
          </div>
        </main>
      )}
    </div>
  );
}
