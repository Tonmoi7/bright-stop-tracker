import { createFileRoute, Link } from "@tanstack/react-router";
import { BellRing, Bus, MapPin, QrCode, ShieldCheck, Building2 } from "lucide-react";
import hero from "@/assets/hero-bus.jpg";
import { Button } from "@/components/ui/button";
import { PLANS } from "@/lib/status";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Bright Stop Tracker – Real-Time School Bus Tracking for Parents & Schools" },
      {
        name: "description",
        content:
          "Live school bus tracking, QR boarding verification and instant parent alerts for Indian schools.",
      },
      { property: "og:title", content: "Bright Stop Tracker" },
      {
        property: "og:description",
        content: "Know exactly where your child's school bus is — live.",
      },
    ],
  }),
  component: Landing,
});

const FEATURES = [
  {
    icon: <MapPin />,
    t: "Live GPS tracking",
    d: "See the bus move every few seconds with ETA and distance to your stop.",
  },
  {
    icon: <QrCode />,
    t: "QR boarding check",
    d: "Drivers scan each child on and off. Parents are told instantly.",
  },
  {
    icon: <BellRing />,
    t: "Smart alerts",
    d: "Approaching, boarded, reached school, delays and emergencies.",
  },
  {
    icon: <ShieldCheck />,
    t: "Privacy first",
    d: "Parents only see their own children. GPS shares only during trips.",
  },
];

function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2">
          <div className="flex size-9 items-center justify-center rounded-xl bg-hero text-primary-foreground">
            <Bus className="size-5" />
          </div>
          <span className="font-display font-bold">Bright Stop Tracker</span>
        </div>
        <Button asChild>
          <Link to="/app">Sign in</Link>
        </Button>
      </header>
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pb-16 pt-6 lg:grid-cols-2">
        <div>
          <span className="rounded-full bg-primary-soft px-3 py-1 text-xs font-semibold text-primary">
            For parents, drivers & schools
          </span>
          <h1 className="mt-4 text-4xl font-extrabold leading-tight sm:text-5xl">
            Every school bus, live.
            <br />
            <span className="text-primary">Every child, accounted for.</span>
          </h1>
          <p className="mt-4 max-w-md text-muted-foreground">
            Track your child's bus in real time, get notified the moment they board, and help
            schools run safer transport.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" className="h-12 rounded-xl" asChild>
              <Link to="/app">Try the live demo</Link>
            </Button>
          </div>
        </div>
        <img
          src={hero}
          width={1536}
          height={1024}
          alt="School bus on a city road with a live tracking pin"
          className="w-full rounded-3xl shadow-float"
        />
      </section>
      <section className="mx-auto grid max-w-6xl gap-4 px-5 pb-16 sm:grid-cols-2 lg:grid-cols-4">
        {FEATURES.map((f) => (
          <div key={f.t} className="rounded-2xl border bg-card p-5 shadow-card">
            <div className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary [&_svg]:size-5">
              {f.icon}
            </div>
            <h3 className="mt-3 font-semibold">{f.t}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{f.d}</p>
          </div>
        ))}
      </section>
      <section className="mx-auto max-w-6xl px-5 pb-20">
        <h2 className="flex items-center gap-2 text-2xl font-bold">
          <Building2 className="text-primary" />
          Plans for schools
        </h2>
        <p className="text-sm text-muted-foreground">
          Priced per student per month. ₹25 per student for every school size.
        </p>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PLANS.map((p) => (
            <div key={p.id} className="rounded-2xl border bg-card p-5 shadow-card">
              <div className="font-semibold">{p.name}</div>
              <div className="mt-2 font-display text-3xl font-bold">
                {p.perStudent ? `₹${p.perStudent}` : "Free"}
              </div>
              <div className="text-xs text-muted-foreground">
                {p.perStudent ? "per student / month" : ""}
              </div>
              <p className="mt-3 text-sm text-muted-foreground">{p.note}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
