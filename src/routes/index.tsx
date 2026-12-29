import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import {
  ArrowUpRight,
  KeyRound,
  Users,
  Code2,
  Settings2,
  ShieldCheck,
  Search,
  FileText,
  Sparkles,
  Star,
} from "lucide-react";

import heroBuilder from "@/assets/hero-builder.jpg";
import heroDashboard from "@/assets/hero-dashbord.png";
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
  { label: "Scan a site", href: "/sign-in" },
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
  {
    icon: ShieldCheck,
    title: "Verify your domain",
    body: "One DNS or file check proves it's yours. Takes a minute.",
  },
  {
    icon: Search,
    title: "Run the scan",
    body: "Firstpass probes your live site for the flaws builders actually ship.",
  },
  {
    icon: FileText,
    title: "Fix from the report",
    body: "Every finding in plain English, with the specific change to make.",
  },
];

const stats = [
  {
    value: "82",
    suffix: "%",
    body: "of scanned indie sites ship at least one high-severity issue",
  },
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
    variant === "solid" ? "bg-accent text-accent-foreground" : "bg-primary text-primary-foreground";

  const content = (
    <>
      {children}
      <span className={`flex h-7 w-7 items-center justify-center rounded-full ${dot}`}>
        <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
      </span>
    </>
  );

  if (href.startsWith("/")) {
    return (
      <Link to={href} className={`${base} ${styles}`}>
        {content}
      </Link>
    );
  }

  return (
    <a href={href} className={`${base} ${styles}`}>
      {content}
    </a>
  );
}

function Index() {
  const heroSectionRef = useRef<HTMLElement>(null);
  const heroOldImageRef = useRef<HTMLImageElement>(null);
  const heroNewImageRef = useRef<HTMLImageElement>(null);
  const problemCopyRef = useRef<HTMLDivElement>(null);
  const findingsGridRef = useRef<HTMLDivElement>(null);
  const statsSectionRef = useRef<HTMLElement>(null);
  const statsCopyRef = useRef<HTMLDivElement>(null);
  const statsImageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const section = heroSectionRef.current;
    const oldImg = heroOldImageRef.current;
    const newImg = heroNewImageRef.current;
    if (!section || !oldImg || !newImg) return;

    const ctx = gsap.context(() => {
      gsap.set(oldImg, { opacity: 1, scale: 1.05 });
      gsap.set(newImg, { opacity: 0, scale: 1.12 });
    }, section);

    const REVEAL_AT = 60;
    const HIDE_AT = 20;
    let revealed = false;

    const reveal = () => {
      revealed = true;
      gsap.to(newImg, { opacity: 1, scale: 1, duration: 1.2, ease: "power2.out" });
      gsap.to(oldImg, { opacity: 0, scale: 1, duration: 1.2, ease: "power2.out" });
    };

    const hide = () => {
      revealed = false;
      gsap.to(newImg, { opacity: 0, scale: 1.12, duration: 1.2, ease: "power2.out" });
      gsap.to(oldImg, { opacity: 1, scale: 1.05, duration: 1.2, ease: "power2.out" });
    };

    const handleScroll = () => {
      const y = window.scrollY;
      if (!revealed && y > REVEAL_AT) reveal();
      else if (revealed && y < HIDE_AT) hide();
    };

    window.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      ctx.revert();
    };
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const grid = findingsGridRef.current;
    if (!grid) return;

    const cards = gsap.utils.toArray<HTMLElement>("[data-finding-card]", grid);

    const ctx = gsap.context(() => {
      gsap.from(cards, {
        opacity: 0,
        y: 160,
        scale: 0.55,
        rotate: (i: number) => (i % 2 === 0 ? -22 : 22),
        ease: "back.out(2.4)",
        duration: 1.1,
        stagger: 0.2,
        scrollTrigger: {
          trigger: grid,
          start: "top 90%",
          end: "bottom 10%",
          toggleActions: "restart reverse restart reverse",
        },
      });
    }, grid);

    return () => ctx.revert();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const copy = problemCopyRef.current;
    if (!copy) return;

    const words = gsap.utils.toArray<HTMLElement>("[data-problem-word]", copy);

    const ctx = gsap.context(() => {
      gsap.from(words, {
        autoAlpha: 0,
        yPercent: 80,
        duration: 0.5,
        ease: "power3.out",
        stagger: 0.055,
        scrollTrigger: {
          trigger: copy,
          start: "top 80%",
          toggleActions: "play reverse play reverse",
        },
      });
    }, copy);

    return () => ctx.revert();
  }, []);

  useEffect(() => {
    gsap.registerPlugin(ScrollTrigger);

    const section = statsSectionRef.current;
    const copy = statsCopyRef.current;
    const image = statsImageRef.current;
    if (!section || !copy || !image) return;

    const heading = copy.querySelector("h2");
    const cards = gsap.utils.toArray<HTMLElement>("[data-stat-card]", copy);

    const ctx = gsap.context(() => {
      gsap.set(image, { opacity: 0, xPercent: 100 });
      gsap.set([heading, ...cards], { opacity: 0, y: 40 });

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 90%",
          toggleActions: "play reverse play reverse",
        },
      });

      tl.to(heading, { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" })
        .to(cards, { opacity: 1, y: 0, duration: 0.6, ease: "power3.out", stagger: 0.15 }, "-=0.4")
        .to(image, { opacity: 1, xPercent: 0, duration: 1, ease: "power3.out" }, "-=0.6");
    }, section);

    return () => ctx.revert();
  }, []);

  return (
    <div className="min-h-screen bg-mint text-card-foreground">
      <header className="sticky top-0 z-50 bg-mint/85 backdrop-blur-md">
        <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <span className="font-display text-xl font-semibold tracking-tight text-primary">
            Firstpass<span className="text-accent-foreground/40">.</span>
          </span>
          <div className="hidden items-center rounded-full bg-mint-deep/60 px-2 py-1.5 text-sm text-primary/80 lg:flex">
            {navLinks.map((l, i) =>
              l.href.startsWith("/") ? (
                <span key={l.href} className="flex items-center">
                  {i > 0 && <span className="px-1 text-primary/30">·</span>}
                  <Link
                    to={l.href}
                    className="rounded-full px-3 py-1 transition-colors hover:text-primary"
                  >
                    {l.label}
                  </Link>
                </span>
              ) : (
                <span key={l.href} className="flex items-center">
                  {i > 0 && <span className="px-1 text-primary/30">·</span>}
                  <a
                    href={l.href}
                    className="rounded-full px-3 py-1 transition-colors hover:text-primary"
                  >
                    {l.label}
                  </a>
                </span>
              ),
            )}
          </div>
          <PillButton href="/sign-in">Start a scan</PillButton>
        </nav>
      </header>

      {/* Hero */}
      <section
        ref={heroSectionRef}
        className="relative isolate flex min-h-[640px] flex-col justify-center overflow-hidden px-6 py-24 text-center sm:min-h-[760px]"
      >
        <div className="absolute inset-0 -z-10 overflow-hidden">
          <img
            ref={heroNewImageRef}
            src={heroDashboard}
            alt="Indie founder reviewing a security scan dashboard on a laptop"
            width={1600}
            height={1008}
            className="absolute inset-0 h-full w-full object-cover object-[center_25%]"
          />
          <img
            ref={heroOldImageRef}
            src={heroBuilder}
            alt="Indie founder reviewing their site on a laptop"
            width={1600}
            height={1008}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-primary/80 via-primary/55 to-mint" />
        </div>
        <h1 className="mx-auto max-w-4xl text-4xl leading-[1.05] text-primary-foreground sm:text-6xl md:text-7xl">
          A better way to check your site before attackers do
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-base text-primary-foreground/80">
          Automated security scanning for people who ship websites but never hire a security person.
          Verify, scan, fix — in plain English.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <PillButton href="/sign-in">Get started</PillButton>
          <PillButton href="#how" variant="ghost">
            See how it works
          </PillButton>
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
          <div ref={problemCopyRef}>
            <span className="inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-primary">
              The problem
            </span>
            <h2
              className="mt-6 text-4xl leading-[1.08] text-primary sm:text-5xl"
              aria-label="Shipping fast isn't negligence. Nobody showed you the attacker's view."
            >
              {"Shipping fast isn't negligence. Nobody showed you the attacker's view."
                .split(" ")
                .map((word, index) => (
                  <span
                    key={`${word}-${index}`}
                    data-problem-word
                    className="mr-[0.28em] inline-block"
                  >
                    {word}
                  </span>
                ))}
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
        <div className="relative mx-auto max-w-6xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-lime px-3 py-1 text-xs font-medium uppercase tracking-[0.18em] text-primary">
            What we find
          </span>
          <h2 className="relative mx-auto mt-6 max-w-3xl text-4xl leading-tight text-primary sm:text-5xl">
            The flaws that actually get indie sites breached
            <Sparkles
              className="absolute -right-2 top-0 h-8 w-8 rotate-12 text-accent-foreground/60 sm:-right-8"
              aria-hidden="true"
            />
            <Star
              className="absolute -left-2 bottom-0 h-6 w-6 -rotate-12 fill-lime text-lime sm:-left-8"
              aria-hidden="true"
            />
          </h2>
        </div>
        <div ref={findingsGridRef} className="mx-auto mt-16 grid max-w-6xl gap-8 sm:grid-cols-2">
          {flaws.map(({ icon: Icon, title, body }, i) => (
            <div
              key={title}
              data-finding-card
              className={`group relative ${
                i % 4 === 0
                  ? "-rotate-1"
                  : i % 4 === 1
                    ? "rotate-1"
                    : i % 4 === 2
                      ? "rotate-[-2deg]"
                      : "rotate-2"
              }`}
            >
              <div
                className="absolute inset-0 rounded-lg border-2 border-primary bg-mint shadow-[6px_6px_0_0_var(--primary)]
                    transition-all duration-300 group-hover:-translate-x-1 group-hover:-translate-y-1
                    group-hover:shadow-[10px_10px_0_0_var(--primary)]"
              />
              <article className="relative p-8">
                <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-primary text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-6 text-2xl text-primary">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-primary/70">{body}</p>
              </article>
            </div>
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
      <section ref={statsSectionRef} className="overflow-hidden px-6 py-20">
        <div className="mx-auto grid max-w-6xl gap-5 lg:grid-cols-[1.1fr_1fr]">
          <div ref={statsCopyRef}>
            <h2 className="text-4xl leading-tight text-primary sm:text-5xl">
              Why builders trust Firstpass
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {stats.map((s) => (
                <div key={s.value} data-stat-card className="rounded-[1.5rem] bg-lime p-7">
                  <p className="font-display text-6xl leading-none text-primary">
                    {s.value}
                    <span className="text-2xl align-top">{s.suffix}</span>
                  </p>
                  <p className="mt-6 text-sm leading-relaxed text-primary/70">{s.body}</p>
                </div>
              ))}
            </div>
          </div>
          <div ref={statsImageRef} className="overflow-hidden rounded-[1.75rem]">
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
                  <ShieldCheck
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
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

      <footer className="bg-forest px-6 py-14 text-foreground">
        <div className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[1.2fr_1fr_1fr]">
          <h2 className="max-w-sm text-3xl leading-tight text-foreground sm:text-4xl">
            Security basics, covered before launch
          </h2>
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-foreground/50">Product</p>
            <ul className="mt-4 space-y-2 text-sm text-foreground/75">
              <li>
                <a href="#how" className="hover:text-foreground">
                  How it works
                </a>
              </li>
              <li>
                <a href="#findings" className="hover:text-foreground">
                  What we find
                </a>
              </li>
              <li>
                <a href="#report" className="hover:text-foreground">
                  Sample report
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-foreground/50">Company</p>
            <ul className="mt-4 space-y-2 text-sm text-foreground/75">
              <li>
                <a href="#problem" className="hover:text-foreground">
                  The problem
                </a>
              </li>
              <li>
                <Link to="/sign-in" className="hover:text-foreground">
                  Start a scan
                </Link>
              </li>
            </ul>
          </div>
        </div>
        <p className="mx-auto mt-12 max-w-6xl text-xs text-foreground/50">
          © {new Date().getFullYear()} Firstpass
        </p>
      </footer>
    </div>
  );
}
