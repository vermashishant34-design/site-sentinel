import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Eye, EyeOff, Lock, Mail, ShieldCheck, ArrowRight, Github } from "lucide-react";

export const Route = createFileRoute("/sign-in")({
  head: () => ({
    meta: [
      { title: "Sign in — Firstpass" },
      {
        name: "description",
        content: "Sign in to your Firstpass account to view scans and reports.",
      },
    ],
  }),
  component: SignIn,
});

function GoogleIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" {...props}>
      <path
        fill="#EA4335"
        d="M12 10.2v3.96h5.52c-.24 1.44-1.68 4.2-5.52 4.2-3.32 0-6.02-2.74-6.02-6.12s2.7-6.12 6.02-6.12c1.88 0 3.14.8 3.86 1.48l2.64-2.54C16.86 3.34 14.68 2.4 12 2.4 6.86 2.4 2.7 6.56 2.7 11.7s4.16 9.3 9.3 9.3c5.36 0 8.94-3.76 8.94-9.06 0-.62-.06-1.08-.16-1.56H12z"
      />
    </svg>
  );
}

function SignIn() {
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-mint text-card-foreground">
      <header className="px-6 py-6">
        <Link
          to="/"
          className="font-display text-xl font-semibold tracking-tight text-primary"
        >
          Firstpass<span className="text-accent-foreground/40">.</span>
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-6 pb-16">
        <div className="w-full max-w-md rounded-[2rem] neu-raised p-8 sm:p-10">
          <div className="flex flex-col items-center text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full neu-flat text-primary">
              <ShieldCheck className="h-6 w-6" aria-hidden="true" />
            </span>
            <h1 className="mt-5 text-3xl leading-tight text-primary">Welcome back</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Sign in to check on your scans and reports
            </p>
          </div>

          <form
            className="mt-8 flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              navigate({ to: "/scan" });
            }}
          >
            <div>
              <label htmlFor="email" className="sr-only">
                Email address
              </label>
              <div className="flex items-center gap-3 rounded-2xl neu-inset px-4 py-3.5">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="Email address"
                  className="w-full bg-transparent text-sm text-primary placeholder:text-muted-foreground focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="sr-only">
                Password
              </label>
              <div className="flex items-center gap-3 rounded-2xl neu-inset px-4 py-3.5">
                <Lock className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="Password"
                  className="w-full bg-transparent text-sm text-primary placeholder:text-muted-foreground focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="shrink-0 text-muted-foreground transition-colors hover:text-primary"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between px-1 text-sm">
              <label className="flex items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-none neu-inset accent-primary"
                />
                Remember me
              </label>
              <a href="#" className="font-medium text-primary hover:text-primary/80">
                Forgot password?
              </a>
            </div>

            <button
              type="submit"
              className="group mt-2 inline-flex h-12 items-center justify-center gap-2 rounded-full neu-flat text-sm font-medium text-primary transition-shadow hover:shadow-none active:neu-inset"
            >
              Sign in
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-accent-foreground">
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </button>
          </form>

          <div className="my-7 flex items-center gap-3">
            <span className="h-px flex-1 bg-primary/10" />
            <span className="text-xs uppercase tracking-[0.18em] text-muted-foreground">
              or continue with
            </span>
            <span className="h-px flex-1 bg-primary/10" />
          </div>

          <div className="flex items-center justify-center gap-4">
            <button
              type="button"
              aria-label="Continue with Google"
              className="flex h-12 w-12 items-center justify-center rounded-full neu-flat transition-shadow hover:shadow-none active:neu-inset"
            >
              <GoogleIcon className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Continue with GitHub"
              className="flex h-12 w-12 items-center justify-center rounded-full neu-flat text-primary transition-shadow hover:shadow-none active:neu-inset"
            >
              <Github className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          <p className="mt-8 text-center text-sm text-muted-foreground">
            Don't have an account?{" "}
            <a href="#" className="font-medium text-primary hover:text-primary/80">
              Sign up
            </a>
          </p>
        </div>
      </main>
    </div>
  );
}
