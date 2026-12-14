import Link from "next/link";
import { ArrowLeft, ArrowRight, BadgeCheck, CalendarDays, Clock3, Heart, LayoutDashboard, Megaphone, Search, ShieldCheck, UserRound } from "lucide-react";
import { SectionHeading } from "@/components/notices";

const userSteps = [
  { icon: Search, title: "Find your mosque", text: "Search the verified directory or use Near me.", href: "/mosques" },
  { icon: Heart, title: "Save a favourite", text: "Your daily schedule follows that mosque on this device.", href: "/mosques" },
  { icon: Clock3, title: "Follow Azaan & Jamaat", text: "See the next Moradabad Namaz and today’s published times.", href: "/home#daily-schedule" },
  { icon: CalendarDays, title: "Stay informed", text: "Check city events and genuine mosque announcements.", href: "/events" },
];

const managerSteps = [
  { icon: ShieldCheck, title: "Register & verify", text: "Confirm your email and submit the mosque for independent review.", href: "/manager/register" },
  { icon: LayoutDashboard, title: "Open your portal", text: "Only your assigned mosque is available after approval.", href: "/manager/login" },
  { icon: Clock3, title: "Publish daily times", text: "Update Azaan and Jamaat separately with a clear audit trail.", href: "/manager/login" },
  { icon: Megaphone, title: "Serve the community", text: "Publish events and announcements directly to public surfaces.", href: "/manager/login" },
];

export function DemoGuide({ compact = false }: { compact?: boolean }) {
  return (
    <section id="demo" className={compact ? "scroll-mt-24" : "page-shell mt-14 scroll-mt-24 sm:mt-20"}>
      {!compact && <SectionHeading
        eyebrow="Interactive product tour"
        title="Two guided demos, one connected community"
        description="See the complete journey for a visitor and a Mosque Manager — no account is needed to explore the user demo."
      />}
      <div className={compact ? "grid gap-5 md:grid-cols-2" : "grid gap-5 lg:grid-cols-2"}>
        <DemoCard
          role="For users"
          title="Your daily mosque companion"
          description="From finding a mosque to following its latest published schedule."
          steps={userSteps}
          primary={{ href: "/mosques", label: "Start user demo" }}
          secondary={{ href: "/home#daily-schedule", label: "View daily schedule" }}
          accent="emerald"
        />
        <DemoCard
          role="For Mosque Managers"
          title="A verified publishing workspace"
          description="A guided path from registration to prayer times, events and announcements."
          steps={managerSteps}
          primary={{ href: "/manager/register", label: "Start manager demo" }}
          secondary={{ href: "/manager/login", label: "Manager sign in" }}
          accent="champagne"
        />
      </div>
    </section>
  );
}

function DemoCard({ role, title, description, steps, primary, secondary, accent }: {
  role: string;
  title: string;
  description: string;
  steps: { icon: typeof Search; title: string; text: string; href: string }[];
  primary: { href: string; label: string };
  secondary: { href: string; label: string };
  accent: "emerald" | "champagne";
}) {
  const dark = accent === "emerald";
  return (
    <article className={dark
      ? "relative overflow-hidden rounded-[30px] bg-emerald-950 p-6 text-white shadow-[0_20px_55px_rgba(6,42,32,.17)] sm:p-8"
      : "relative overflow-hidden rounded-[30px] border border-champagne/40 bg-gradient-to-br from-champagne/[.16] via-white to-emerald-950/[.04] p-6 dark:from-champagne/[.09] dark:via-[#0c211a] dark:to-emerald-950/30 sm:p-8"}>
      <div className="geo-pattern absolute inset-0 opacity-40" />
      <div className="relative">
        <div className="flex items-center justify-between gap-3">
          <span className={dark
            ? "inline-flex items-center gap-2 rounded-full border border-champagne/25 bg-champagne/10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.14em] text-champagne"
            : "inline-flex items-center gap-2 rounded-full border border-emerald-900/10 bg-white/70 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.14em] text-emerald-900 dark:bg-white/[.06] dark:text-champagne"}>
            <UserRound size={13} />{role}
          </span>
          <span className={dark ? "text-[11px] font-semibold text-white/45" : "text-[11px] font-semibold text-slate-400"}>4 steps · 2 min</span>
        </div>
        <h3 className={dark ? "mt-5 font-display text-[27px] font-bold leading-tight tracking-[-.04em] text-white" : "mt-5 font-display text-[27px] font-bold leading-tight tracking-[-.04em]"}>{title}</h3>
        <p className={dark ? "mt-2 text-[14px] leading-6 text-white/60" : "mt-2 text-[14px] leading-6 text-slate-500"}>{description}</p>
        <ol className="mt-6 space-y-3">
          {steps.map(({ icon: Icon, title: stepTitle, text }, index) => {
            return (
              <li key={stepTitle}>
              <Link href={steps[index].href} className={dark
                ? "flex items-start gap-3 rounded-[18px] border border-white/10 bg-white/[.055] p-3.5 transition hover:border-champagne/45 hover:bg-white/[.09]"
                : "flex items-start gap-3 rounded-[18px] border bg-white/75 p-3.5 shadow-sm transition hover:border-champagne/70 hover:bg-white dark:bg-white/[.045] dark:hover:bg-white/[.075]"}>
                <span className={dark
                  ? "flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-champagne text-emerald-950"
                  : "flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-emerald-950 text-champagne dark:bg-champagne dark:text-emerald-950"}>
                  <Icon size={17} />
                </span>
                <span className="min-w-0">
                  <span className={dark ? "flex items-center gap-2 text-[14px] font-bold text-white" : "flex items-center gap-2 text-[14px] font-bold"}>
                    <span className={dark ? "text-[10px] text-champagne" : "text-[10px] text-champagne-dark dark:text-champagne"}>{`0${index + 1}`}</span>{stepTitle}
                  </span>
                  <span className={dark ? "mt-0.5 block text-[12px] leading-5 text-white/55" : "mt-0.5 block text-[12px] leading-5 text-slate-500"}>{text}</span>
                </span>
                <ArrowRight size={16} className={dark ? "ml-auto mt-1 shrink-0 text-champagne/70" : "ml-auto mt-1 shrink-0 text-emerald-700/55 dark:text-champagne/70"} />
              </Link>
              </li>
            );
          })}
        </ol>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href={primary.href} className={dark
            ? "inline-flex min-h-[50px] flex-1 items-center justify-center gap-2 rounded-[16px] bg-champagne px-5 py-3 text-[14px] font-bold text-emerald-950 transition hover:-translate-y-0.5 hover:bg-champagne-light"
            : "primary-button flex-1"}>
            {primary.label}<ArrowRight size={16} />
          </Link>
          <Link href={secondary.href} className={dark
            ? "inline-flex min-h-[50px] items-center justify-center gap-2 rounded-[16px] border border-white/15 bg-white/[.06] px-5 py-3 text-[14px] font-bold text-white transition hover:bg-white/[.1]"
            : "secondary-button"}>
            {secondary.label}
          </Link>
        </div>
        <div className={dark ? "mt-5 flex items-center gap-2 text-[11px] text-white/45" : "mt-5 flex items-center gap-2 text-[11px] text-slate-400"}>
          <BadgeCheck size={14} className={dark ? "text-champagne" : "text-emerald-700 dark:text-champagne"} />No private records are included in this demo.
        </div>
      </div>
    </article>
  );
}