import { createFileRoute } from "@tanstack/react-router";
import { useCallback } from "react";
import {
  ShieldCheck,
  KeyRound,
  Users,
  Code2,
  Settings2,
  Search,
  FileText,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";

import { HeroScrub } from "@/components/ui/hero-scrub";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import heroFrame from "@/assets/hero-scan.jpg";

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

function Index() {
  const frameUrl = useCallback(() => heroFrame, []);

  return (
    <main className="min-h-screen bg-background text-foreground">
      <header className="fixed inset-x-0 top-0 z-50 border-b border-border/60 bg-background/70 backdrop-blur-md">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="font-display text-lg font-semibold tracking-tight">
            first<span className="text-accent">pass</span>
          </span>
          <div className="hidden items-center gap-8 text-sm text-muted-foreground md:flex">
            <a href="#problem" className="transition-colors hover:text-foreground">The problem</a>
            <a href="#how" className="transition-colors hover:text-foreground">How it works</a>
            <a href="#scan" className="transition-colors hover:text-foreground">Scan a site</a>
          </div>
          <Button size="sm" asChild>
            <a href="#scan">Start a scan</a>
          </Button>
        </nav>
      </header>

      <HeroScrub
        frameCount={1}
        frameUrl={frameUrl}
        titleTop="First"
        titleBottom="pass"
        defaultAspect={16 / 9}
      >
        <p className="max-w-xl text-center text-sm text-muted-foreground sm:text-base">
          Automated security scanning for people who ship websites but never hire a security person.
        </p>
      </HeroScrub>

      <section id="problem" className="mx-auto max-w-6xl px-6 py-24">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">The problem</p>
        <h2 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight sm:text-5xl">
          Shipping fast isn't negligence. It just means nobody checked the{" "}
          <span className="text-gradient">attacker's view</span>.
        </h2>
        <p className="mt-6 max-w-2xl text-muted-foreground">
          Solo founders, freelancers, and vibe coders launch real products every day. What's missing
          isn't care — it's a checklist written by someone who breaks things for a living. A
          professional pentest costs thousands. Firstpass costs a few clicks.
        </p>

        <div className="mt-14 grid gap-5 sm:grid-cols-2">
          {flaws.map(({ icon: Icon, title, body }) => (
            <article
              key={title}
              className="group rounded-2xl border border-border bg-card p-6 shadow-card transition-colors hover:border-primary/50"
            >
              <Icon className="h-6 w-6 text-primary" aria-hidden="true" />
              <h3 className="mt-4 text-lg font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="border-y border-border bg-secondary/40 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">How it works</p>
          <h2 className="mt-4 text-3xl font-semibold sm:text-4xl">Three steps, no security degree</h2>
          <ol className="mt-14 grid gap-5 md:grid-cols-3">
            {steps.map(({ icon: Icon, title, body }, i) => (
              <li key={title} className="rounded-2xl border border-border bg-card p-6 shadow-card">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/15 text-sm font-semibold text-primary">
                    {i + 1}
                  </span>
                  <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-24">
        <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-accent">The report</p>
            <h2 className="mt-4 text-3xl font-semibold sm:text-4xl">Written for you, not for auditors</h2>
            <ul className="mt-8 space-y-4">
              {[
                "Plain-English explanation of what an attacker could do",
                "The exact file, route, or setting that's at fault",
                "A copy-pasteable fix, not a CVE reference",
                "Severity ordered so you know what to do first",
              ].map((item) => (
                <li key={item} className="flex gap-3 text-muted-foreground">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-glow">
            <div className="flex items-center gap-2 border-b border-border px-5 py-3 text-xs text-muted-foreground">
              <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
              <span className="h-2.5 w-2.5 rounded-full bg-accent" />
              <span className="h-2.5 w-2.5 rounded-full bg-primary" />
              <span className="ml-2">firstpass-report.md</span>
            </div>
            <div className="space-y-4 p-6 text-sm">
              <div>
                <p className="font-semibold text-destructive">Critical · Exposed API key</p>
                <p className="mt-1 text-muted-foreground">
                  Your Stripe secret key is bundled into <code>assets/index-4f2.js</code>. Anyone can
                  read it and charge cards as you. Move it to a server function and rotate the key.
                </p>
              </div>
              <div>
                <p className="font-semibold text-accent">High · IDOR on /api/orders/:id</p>
                <p className="mt-1 text-muted-foreground">
                  We fetched order 1042 while signed in as a different account. Check the owner id on
                  the server before returning the record.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="scan" className="border-t border-border py-24">
        <div className="mx-auto max-w-2xl px-6 text-center">
          <h2 className="text-3xl font-semibold sm:text-4xl">Scan your site's first pass</h2>
          <p className="mt-4 text-muted-foreground">
            Enter a domain you own. We'll walk you through verification, then run the scan.
          </p>
          <form
            className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row"
            onSubmit={(e) => e.preventDefault()}
          >
            <label className="sr-only" htmlFor="domain">Domain</label>
            <Input id="domain" name="domain" placeholder="yourdomain.com" className="h-11" />
            <Button type="submit" className="h-11">
              Start scan
              <ArrowRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </div>
      </section>

      <footer className="border-t border-border py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-6 text-sm text-muted-foreground sm:flex-row">
          <span className="font-display font-semibold text-foreground">firstpass</span>
          <span>Security basics, covered before launch.</span>
        </div>
      </footer>
    </main>
  );
}
