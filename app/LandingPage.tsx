'use client';

import MapClient from "@/app/components/MapClient";
import Logo from "@/public/tropLogo.png";
import Image from "next/image";
import { FiAlertCircle } from "react-icons/fi";
import { useEffect, useRef, useState } from "react";
function Counter({
                     end,
                     duration = 1200,
                     prefix = "",
                     suffix = "",
                     decimals = 0,
                     start = 0,
                     once = true,
                 }: {
    end: number;
    duration?: number;
    prefix?: string;
    suffix?: string;
    decimals?: number;
    start?: number;
    once?: boolean;
}) {
    const [value, setValue] = useState(start);
    const [inView, setInView] = useState(false);
    const hasRunRef = useRef(false);
    const ref = useRef<HTMLSpanElement | null>(null);
    const frameRef = useRef<number | null>(null);
    const startTimeRef = useRef<number | null>(null);

    // Observe visibility
    useEffect(() => {
        if (!ref.current) return;

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[0];
                if (entry.isIntersecting) {
                    setInView(true);
                    if (once) observer.disconnect();
                }
            },
            { threshold: 0.2 }
        );

        observer.observe(ref.current);
        return () => observer.disconnect();
    }, [once]);

    // Animate with rAF
    useEffect(() => {
        if (!inView) return;
        if (once && hasRunRef.current) return;

        hasRunRef.current = true;
        startTimeRef.current = null;

        const animate = (ts: number) => {
            if (startTimeRef.current === null) startTimeRef.current = ts;
            const elapsed = ts - startTimeRef.current;
            const progress = Math.min(elapsed / Math.max(duration, 1), 1);

            const next = start + (end - start) * progress;
            setValue(next);

            if (progress < 1) {
                frameRef.current = requestAnimationFrame(animate);
            }
        };

        frameRef.current = requestAnimationFrame(animate);

        return () => {
            if (frameRef.current) cancelAnimationFrame(frameRef.current);
        };
    }, [inView, duration, start, end, once]);

    const rounded =
        decimals > 0 ? Number(value.toFixed(decimals)) : Math.round(value);

    const formatted = new Intl.NumberFormat(undefined, {
        maximumFractionDigits: decimals,
        minimumFractionDigits: decimals,
    }).format(rounded);

    return (
        <span ref={ref}>
      {prefix}
            {formatted}
            {suffix}
    </span>
    );
}

export default function LandingPage() {
    return (
<>
            {/* Top gradient / decorative blur */}
            <div className="pointer-events-none absolute inset-0 -z-10">
                <div className="absolute -top-32 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full bg-main/10 blur-3xl" />
            </div>

            <div className="mx-auto max-w-6xl px-6 py-12 md:py-16 lg:py-20">
                <div className="grid items-stretch gap-8 md:grid-cols-2 lg:gap-12">
                    {/* Map card */}
                    <section className="order-2 md:order-1 flex">
                        <div className="relative w-full overflow-hidden rounded-2xl bg-white/40 shadow-xl ring-1 ring-black/5 backdrop-blur-sm dark:bg-white/5">
                            <div className="absolute inset-0 pointer-events-none rounded-2xl ring-1 ring-inset ring-white/40" />
                            <div className="h-full">
                                <MapClient position={[52.2297, 21.0122]} zoom={13} />
                            </div>
                        </div>
                    </section>

                    {/* Content card */}
                    <section className="order-1 md:order-2">
                        <div className="relative overflow-hidden rounded-2xl bg-white/70 p-8 shadow-xl ring-1 ring-black/5 backdrop-blur-sm dark:bg-white/10">
                            {/* Logo */}
                            <div className="mb-6 flex items-center justify-center">
                                <Image
                                    src={Logo}
                                    alt="Trop – logo"
                                    className="h-16 w-auto md:h-20"
                                    priority
                                />
                            </div>

                            {/* Heading & copy */}
                            <h1 className="text-center text-2xl font-bold tracking-tight text-main md:text-3xl">
                                Odtwórz trasę zaginionego pupila
                            </h1>
                            <p className="mt-3 text-center text-base text-foreground/80 md:text-lg">
                                Zwiększ szanse na szybkie odnalezienie. Skorzystaj z mapy, aby prześledzić
                                ostatnie kroki i oznaczyć kluczowe miejsca.
                            </p>

                            {/* CTA */}
                            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                                <a
                                    href={"#report"}
                                    className="inline-flex items-center gap-2 rounded-xl bg-main px-5 py-3 text-base font-semibold text-white shadow-md transition-all hover:-translate-y-0.5 hover:bg-main/90 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-main/50 active:translate-y-0"
                                >
                                    <FiAlertCircle className="shrink-0" size={20} />
                                    Zgłoś zaginięcie
                                </a>

                                <a
                                    href="#jak-to-dziala"
                                    className="rounded-xl px-5 py-3 text-base font-semibold text-main/80 underline-offset-4 transition-colors hover:text-main"
                                >
                                    Jak to działa?
                                </a>
                            </div>

                            {/* Stat boxes */}
                            <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                <div className="rounded-2xl bg-white/70 p-5 ring-1 ring-black/5 shadow-sm dark:bg-white/10">
                                    <div className="text-3xl font-extrabold tracking-tight text-main">
                                        <Counter end={99} suffix="%" />
                                    </div>
                                    <p className="mt-1 text-sm text-foreground/70">Szans na odnalezienie przy szybkim zgłoszeniu</p>
                                </div>

                                <div className="rounded-2xl bg-white/70 p-5 ring-1 ring-black/5 shadow-sm dark:bg-white/10">
                                    <div className="text-3xl font-extrabold tracking-tight text-main">
                                        <Counter end={12} suffix=" min" />
                                    </div>
                                    <p className="mt-1 text-sm text-foreground/70">Średni czas reakcji społeczności</p>
                                </div>

                                <div className="rounded-2xl bg-white/70 p-5 ring-1 ring-black/5 shadow-sm dark:bg-white/10">
                                    <div className="text-3xl font-extrabold tracking-tight text-main">
                                        <Counter end={42} suffix="+" />
                                    </div>
                                    <p className="mt-1 text-sm text-foreground/70">Wolontariuszy w promieniu 5 km</p>
                                </div>

                                <div className="rounded-2xl bg-white/70 p-5 ring-1 ring-black/5 shadow-sm dark:bg-white/10">
                                    <div className="text-3xl font-extrabold tracking-tight text-main">
                                        <Counter end={7.5} decimals={1} suffix=" km" />
                                    </div>
                                    <p className="mt-1 text-sm text-foreground/70">Średni zasięg ostatnich śladów</p>
                                </div>
                            </div>
                        </div>
                    </section>
                </div>
            </div>
        </>
    );
}
