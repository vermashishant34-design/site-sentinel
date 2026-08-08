import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowUpRight,
  ArrowRight,
  KeyRound,
  Users,
  Code2,
  Settings2,
  ShieldCheck,
  Search,
  FileText,
} from "lucide-react";

import { Input } from "@/components/ui/input";
import heroBuilder from "@/assets/hero-builder.jpg";
import teamReview from "@/assets/team-review.jpg";
import statsPeople from "@/assets/stats-people.jpg";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Firstpass — Automated Security Scans for Indie Builders" },
      {
        name: "description",
        content:
          "Verify your domain, scan it in a few clicks, and get plain-English findings with the exact fix. Security scanning for people who ship sites without a security team.",
      },
      { property: "og:title", content: "Firstpass — Security Scans in Plain English" },
      {
        property: "og:description",
        content:
          "Find exposed API keys, IDOR, XSS and misconfigurations on your site — explained in plain English with the specific fix.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const navLinks = [
  { label: "The problem", href: "#problem" },
  { label: "How it works", href: "#how" },
  { label: "What we find", href: "#findings" },
  { label: "The report", href: "#report" },
  { label: "Scan a site", href: "#scan" },
];

const flaws = [
  {
    icon: KeyRound,
    title: "Exposed API keys",
    body: "Secrets left in frontend bundles. We show the file, the line, and how to move it server-side.",
  },
  {
    icon: Users,
    title: "IDOR",
    body: "One user reading another user's data. We test object access the way an attacker would.",
  },
  {
    icon: Code2,
    title: "Reflected XSS",
    body: "Inputs echoed back into the page unescaped. You get the payload that worked and the patch.",
  },
  {
    icon: Settings2,
    title: "Misconfigurations",
    body: "Open buckets, missing headers, permissive CORS, debug endpoints left live in production.",
  },
];

const steps = [
  { icon: ShieldCheck, title: "Verify your domain", body: "One DNS or file check proves it's yours. Takes a minute." },
  { icon: Search, title: "Run the scan", body: "Firstpass probes your live site for the flaws builders actually ship." },
  { icon: FileText, title: "Fix from the report", body: "Every finding in plain English, with the specific change to make." },
];

const stats = [
  { value: "82", suffix: "%", body: "of scanned indie sites ship at least one high-severity issue" },
  { value: "4", suffix: "min", body: "median time from domain verification to a finished report" },
  { value: "0", suffix: "jargon", body: "CVE codes replaced with the exact change to make" },
];

function PillButton({
  children,
  href,
  variant = "solid",
}: {
  children: React.ReactNode;
  href: string;
  variant?: "solid" | "ghost" | "lime";
}) {
  const base =
    "group inline-flex items-center gap-2 rounded-full pl-5 pr-1.5 py-1.5 text-sm font-medium transition-colors";
  const styles =
    variant === "solid"
      ? "bg-primary text-primary-foreground hover:bg-primary/90"
      : variant === "lime"
        ? "bg-accent text-accent-foreground hover:bg-accent/85"
        : "bg-mint-deep/70 text-primary hover:bg-mint-deep";
  const dot =
    variant === "solid"
      ? "bg-accent text-accent-foreground"
      : "bg-primary text-primary-foreground";

  return (
    <a href={href} className={`${base} ${styles}`}>
      {children}
      <span className={`flex h-7 w-7 items-center justify-center rounded-full ${dot}`}>
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
    </a>
  );
}

function Index() {
  return (
    <div className="min-h-screen bg-background px-3 py-3 sm:px-6 sm:py-6">
      <div className="mx-auto max-w-[1400px] overflow-hidden rounded-[2rem] bg-mint text-card-foreground shadow-glow">
        <header className="sticky top-0 z-50 bg-mint/85 backdrop-blur-md">
          <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-5">
            <span className="font-display text-xl font-semibold tracking-tight text-primary">
              Firstpass<span className="text-accent-foreground/40">.</span>
            </span>
            <div className="hidden items-center rounded-full bg-mint-deep/60 px-2 py-1.5 text-sm text-primary/80 lg:flex">
              {navLinks.map((l, i) => (
                <span key={l.href} className="flex items-center">
                  {i > 0 && <span className="px-1 text-primary/30">·</span>}
                  <a href={l.href} className="rounded-full px-3 py-1 transition-colors hover:text-primary">
                    {l.label}
                  </a>
                </span>
              ))}
            </div>
            <PillButton href="#scan">Start a scan</PillButton>
          </nav>
        </header>

        {/* Hero */}
        <section className="px-6 pb-10 pt-12 text-center sm:pt-16">
          <h1 className="mx-auto max-w-4xl text-4xl leading-[1.05] text-primary sm:text-6xl md:text-7xl">
            A better way to check your site before attackers do
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-muted-foreground">
            Automated security scanning for people who ship websites but never hire a security
            person. Verify, scan, fix — in plain English.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <PillButton href="#scan">Get started</PillButton>
            <PillButton href="#how" variant="ghost">
              See how it works
            </PillButton>
          </div>
          <div className="mx-auto mt-12 max-w-5xl overflow-hidden rounded-[1.75rem]">
            <img
              src={heroBuilder}
              alt="Indie founder reviewing their site on a laptop"
              width={1600}
              height={1008}
              className="h-[280px] w-full object-cover sm:h-[440px]"
            />
          </div>
        </section>

        {/* Trust bar */}
        <div className="border-t border-border/70 px-6 py-5">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 text-sm text-muted-foreground">
            <span className="font-medium text-primary">2,400+ sites scanned</span>
            <span>Trusted by solo founders, freelancers and small studios</span>
            <PillButton href="#report" variant="ghost">
              See a sample report
            </PillButton>
          </div>
        </div>

        {/* Problem — lime band */}
        <section id="problem" className="bg-lime px-6 py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-primary">
                The problem
              </span>
              <h2 className="mt-6 text-4xl leading-[1.08] text-primary sm:text-5xl">
                Shipping fast isn't negligence. Nobody showed you the attacker's view.
              </h2>
              <p className="mt-6 max-w-md text-primary/70">
                Solo founders, freelancers and vibe coders launch real products every day. What's
                missing isn't care — it's a checklist written by someone who breaks things for a
                living. A pentest costs thousands. Firstpass costs a few clicks.
              </p>
              <div className="mt-8">
                <PillButton href="#how">See how it works</PillButton>
              </div>
            </div>
            <div className="overflow-hidden rounded-[1.75rem] shadow-card">
              <img
                src={teamReview}
                alt="Two builders reviewing code on a laptop"
                loading="lazy"
                width={1408}
                height={1008}
                className="h-[320px] w-full object-cover sm:h-[420px]"
              />
            </div>
          </div>
        </section>

        {/* Findings */}
        <section id="findings" className="px-6 py-20">
          <div className="mx-auto max-w-6xl text-center">
            <span className="inline-flex items-center gap-2 rounded-full bg-lime px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-primary">
              What we find
            </span>
            <h2 className="mx-auto mt-6 max-w-3xl text-4xl leading-tight text-primary sm:text-5xl">
              The flaws that actually get indie sites breached
            </h2>
          </div>
          <div className="mx-auto mt-14 grid max-w-6xl gap-5 sm:grid-cols-2">
            {flaws.map(({ icon: Icon, title, body }) => (
              <article
                key={title}
                className="rounded-[1.5rem] bg-forest p-8 text-foreground transition-transform hover:-translate-y-1"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-lime text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-6 text-2xl text-foreground">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-foreground/70">{body}</p>
              </article>
            ))}
          </div>
        </section>

        {/* How it works */}
        <section id="how" className="bg-forest px-6 py-20 text-foreground">
          <div className="mx-auto max-w-6xl">
            <h2 className="max-w-2xl text-4xl leading-tight text-foreground sm:text-5xl">
              Three steps, no security degree
            </h2>
            <ol className="mt-14 grid gap-5 md:grid-cols-3">
              {steps.map(({ icon: Icon, title, body }, i) => (
                <li key={title} className="rounded-[1.5rem] bg-mint p-8 text-card-foreground">
                  <div className="flex items-center justify-between">
                    <span className="font-display text-3xl text-primary/40">0{i + 1}</span>
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-lime text-primary">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <h3 className="mt-6 text-2xl text-primary">{title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Stats */}
        <section className="px-6 py-20">
          <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <h2 className="text-4xl leading-tight text-primary sm:text-5xl">
                Why builders trust Firstpass
              </h2>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {stats.map((s) => (
                  <div key={s.value} className="rounded-[1.5rem] bg-lime p-7">
                    <p className="font-display text-6xl leading-none text-primary">
                      {s.value}
                      <span className="text-2xl align-top">{s.suffix}</span>
                    </p>
                    <p className="mt-6 text-sm leading-relaxed text-primary/70">{s.body}</p>
                  </div>
                ))}
              </div>
            </div>
            <div className="overflow-hidden rounded-[1.75rem]">
              <img
                src={statsPeople}
                alt="Freelancer checking her site's scan report on a phone"
                loading="lazy"
                width={1200}
                height={1200}
                className="h-full min-h-[320px] w-full object-cover"
              />
            </div>
          </div>
        </section>

        {/* Report */}
        <section id="report" className="bg-lime px-6 py-20">
          <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
            <div>
              <h2 className="text-4xl leading-tight text-primary sm:text-5xl">
                Written for you, not for auditors
              </h2>
              <ul className="mt-8 space-y-3">
                {[
                  "Plain-English explanation of what an attacker could do",
                  "The exact file, route, or setting that's at fault",
                  "A copy-pasteable fix, not a CVE reference",
                  "Severity ordered so you know what to do first",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-3 rounded-full bg-primary/5 px-4 py-2 text-sm text-primary/80"
                  >
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="overflow-hidden rounded-[1.5rem] bg-forest text-foreground shadow-card">
              <div className="flex items-center gap-2 border-b border-foreground/10 px-5 py-3 text-xs text-foreground/60">
                <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
                <span className="h-2.5 w-2.5 rounded-full bg-lime" />
                <span className="h-2.5 w-2.5 rounded-full bg-mint" />
                <span className="ml-2">firstpass-report.md</span>
              </div>
              <div className="space-y-5 p-7 text-sm">
                <div>
                  <p className="font-medium text-lime">Critical · Exposed API key</p>
                  <p className="mt-2 text-foreground/70">
                    Your Stripe secret key is bundled into <code>assets/index-4f2.js</code>. Anyone
                    can read it and charge cards as you. Move it to a server function and rotate the
                    key.
                  </p>
                </div>
                <div>
                  <p className="font-medium text-lime">High · IDOR on /api/orders/:id</p>
                  <p className="mt-2 text-foreground/70">
                    We fetched order 1042 while signed in as a different account. Check the owner id
                    on the server before returning the record.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section id="scan" className="px-6 py-20">
          <div className="mx-auto max-w-5xl rounded-[1.75rem] bg-mint-deep/60 p-8 sm:p-12">
            <div className="flex flex-wrap items-start justify-between gap-6">
              <h2 className="max-w-xl text-3xl leading-tight text-primary sm:text-4xl">
                Run your site's first pass today and fix what an attacker would find tonight
              </h2>
              <PillButton href="#scan">Get started</PillButton>
            </div>
            <p className="mt-5 max-w-lg text-sm text-primary/70">
              Enter a domain you own. We'll walk you through verification, then run the scan.
            </p>
            <form
              className="mt-8 flex max-w-lg flex-col gap-3 sm:flex-row"
              onSubmit={(e) => e.preventDefault()}
            >
              <label className="sr-only" htmlFor="domain">
                Domain
              </label>
              <Input
                id="domain"
                name="domain"
                placeholder="yourdomain.com"
                className="h-12 rounded-full border-transparent bg-mint px-5 text-primary placeholder:text-muted-foreground"
              />
              <button
                type="submit"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
              >
                Start scan
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          </div>
        </section>

        <footer className="bg-forest px-6 py-14 text-foreground">
          <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.2fr_1fr_1fr]">
            <h2 className="max-w-sm text-3xl leading-tight text-foreground sm:text-4xl">
              Security basics, covered before launch
            </h2>
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-foreground/50">Product</p>
              <ul className="mt-4 space-y-2 text-sm text-foreground/75">
                <li><a href="#how" className="hover:text-foreground">How it works</a></li>
                <li><a href="#findings" className="hover:text-foreground">What we find</a></li>
                <li><a href="#report" className="hover:text-foreground">Sample report</a></li>
              </ul>
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.18em] text-foreground/50">Company</p>
              <ul className="mt-4 space-y-2 text-sm text-foreground/75">
                <li><a href="#problem" className="hover:text-foreground">The problem</a></li>
                <li><a href="#scan" className="hover:text-foreground">Start a scan</a></li>
              </ul>
            </div>
          </div>
          <p className="mx-auto mt-12 max-w-6xl text-xs text-foreground/50">
            © {new Date().getFullYear()} Firstpass
          </p>
        </footer>
      </div>
    </div>
  );
}
